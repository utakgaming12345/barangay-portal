"""Server-side OTP challenges and one-time approval grants."""
import hashlib
import hmac
import json
import secrets
import time

import redis
from flask import Blueprint, current_app, jsonify, request

from .cache import client as redis_client
from .core import append_audit, err, me, setting_get
from .tasks import (
    TaskUnavailable,
    enqueue_otp,
    is_valid_email_address,
    otp_delivery_mode,
    validate_otp_delivery_config,
)

bp = Blueprint("otp", __name__)
OTP_TTL_SECONDS = 300
OTP_MAX_ATTEMPTS = 3
OTP_LOCK_SECONDS = 300
ALLOWED_SCOPES = {"request", "verification", "business", "contact"}


def _code_digest(challenge_id: str, code: str) -> str:
    key = current_app.secret_key.encode("utf-8")
    return hmac.new(key, f"{challenge_id}:{code}".encode("utf-8"), hashlib.sha256).hexdigest()


def _mask_contact(contact: dict) -> str:
    if contact.get("email"):
        local, _, domain = contact["email"].partition("@")
        return f"{local[:1]}***@{domain}"
    digits = "".join(character for character in contact.get("mobile", "") if character.isdigit())
    return f"***{digits[-3:]}"


def _redis_error(error: redis.exceptions.RedisError):
    current_app.logger.error("Redis OTP operation failed: %s", error)
    return err("OTP service is unavailable. Try again after Redis is restored.", 503)


@bp.post("/api/otp/request")
def request_otp():
    user = me()
    if not user:
        return err("Sign in required.", 401)
    if user["role"] != "admin":
        return err("Forbidden.", 403)

    body = request.get_json(silent=True) or {}
    action = str(body.get("action", "")).strip()
    scope = body.get("scope")
    if (
        not action
        or len(action) > 80
        or not isinstance(scope, dict)
        or scope.get("kind") not in ALLOWED_SCOPES
        or not str(scope.get("target", "")).strip()
    ):
        return err("Invalid approval request.")

    contact = setting_get("admin_contact", {})
    if not isinstance(contact, dict) or not (contact.get("email") or contact.get("mobile")):
        return err("Register an approver contact before requesting an OTP.")

    try:
        delivery_mode = otp_delivery_mode()
        validate_otp_delivery_config(delivery_mode)
    except ValueError as error:
        current_app.logger.error("OTP delivery configuration is invalid: %s", error)
        return err("OTP email delivery is not configured correctly.", 503)

    if delivery_mode == "smtp":
        recipient = str(contact.get("email") or "").strip()
        if not recipient:
            return err("Add an approver email address before requesting an OTP.")
        if not is_valid_email_address(recipient):
            return err("The approver email address is invalid.")
    else:
        recipient = _mask_contact(contact)

    challenge_id = secrets.token_urlsafe(24)
    code = f"{secrets.randbelow(1_000_000):06d}"
    challenge = {
        "username": user["username"],
        "scope": {"kind": scope["kind"], "target": str(scope["target"])},
        "code_hash": _code_digest(challenge_id, code),
        "attempts": 0,
    }

    client = redis_client()
    active_key = f"otp:active:{user['username']}"
    challenge_key = f"otp:challenge:{challenge_id}"
    try:
        if client.get(f"otp:lock:{user['username']}"):
            return err("Too many incorrect codes. Try again in 5 minutes.", 429)
        if not client.set(active_key, challenge_id, nx=True, ex=OTP_TTL_SECONDS):
            return err("An approval code is already active. Use it or wait for it to expire.", 429)
        client.set(challenge_key, json.dumps(challenge), ex=OTP_TTL_SECONDS)
    except redis.exceptions.RedisError as error:
        return _redis_error(error)

    try:
        enqueue_otp(
            {
                "challenge_id": challenge_id,
                "recipient": recipient,
                "code": code,
                "expires_at": time.time() + OTP_TTL_SECONDS,
            }
        )
    except TaskUnavailable as error:
        try:
            client.delete(challenge_key, active_key)
        except redis.exceptions.RedisError as redis_error:
            current_app.logger.error("Could not clear undelivered OTP: %s", redis_error)
        current_app.logger.error("OTP task was not queued: %s", error)
        return err("OTP delivery is unavailable. Start the RabbitMQ worker and try again.", 503)

    return jsonify(challenge_id=challenge_id, expires_in=OTP_TTL_SECONDS), 202


@bp.post("/api/otp/verify")
def verify_otp():
    user = me()
    if not user:
        return err("Sign in required.", 401)
    if user["role"] != "admin":
        return err("Forbidden.", 403)

    body = request.get_json(silent=True) or {}
    challenge_id = str(body.get("challenge_id", ""))
    code = str(body.get("code", ""))
    if not challenge_id or len(challenge_id) > 100 or not code.isdigit() or len(code) != 6:
        return err("Enter the 6-digit code.")

    client = redis_client()
    challenge_key = f"otp:challenge:{challenge_id}"
    lock_key = f"otp:lock:{user['username']}"
    try:
        if client.get(lock_key):
            return err("Too many incorrect codes. Try again in 5 minutes.", 429)
        raw_challenge = client.get(challenge_key)
        if raw_challenge is None:
            return err("The code has expired. Request a new code.", 410)
        challenge = json.loads(raw_challenge)
        if challenge.get("username") != user["username"]:
            return err("This code belongs to another account.", 403)
        if not hmac.compare_digest(
            challenge["code_hash"], _code_digest(challenge_id, code)
        ):
            challenge["attempts"] += 1
            if challenge["attempts"] >= OTP_MAX_ATTEMPTS:
                client.set(lock_key, "1", ex=OTP_LOCK_SECONDS)
                client.delete(challenge_key, f"otp:active:{user['username']}")
                append_audit("OTP verification blocked", "approval challenge", "Blocked")
                return err("Too many incorrect codes. Approvals are locked for 5 minutes.", 429)
            client.set(challenge_key, json.dumps(challenge), keepttl=True)
            return err("Incorrect code.")

        grant = secrets.token_urlsafe(32)
        grant_key = f"otp:grant:{user['username']}:{grant}"
        client.set(
            grant_key,
            json.dumps({"username": user["username"], **challenge["scope"]}),
            ex=120,
        )
        client.delete(challenge_key, f"otp:active:{user['username']}")
    except redis.exceptions.RedisError as error:
        return _redis_error(error)

    append_audit("OTP verified", challenge["scope"]["kind"], "Approved")
    return jsonify(approval_grant=grant)


def consume_approval_grant(username: str, kind: str, target: str, grant: str | None) -> bool:
    if not grant:
        return False
    raw = redis_client().getdel(f"otp:grant:{username}:{grant}")
    if raw is None:
        return False
    approval = json.loads(raw)
    return (
        approval.get("username") == username
        and approval.get("kind") == kind
        and approval.get("target") == str(target)
    )
