"""Login, logout, and resident registration endpoints."""
import re
import time

from flask import Blueprint, jsonify, request
from flask_jwt_extended import create_access_token, set_access_cookies, unset_jwt_cookies

from .core import db, err, full_name, one, run, table_read, user_view
from .security import hash_password, verify_password

bp = Blueprint("auth", __name__)
_fails = {}


@bp.post("/api/login")
def login():
    body = request.get_json(silent=True) or {}
    username = str(body.get("username", "")).strip()
    password = str(body.get("password", ""))
    key = (request.remote_addr, username.lower())
    failure = _fails.get(key)
    if failure and failure[0] >= 5 and time.time() - failure[1] < 300:
        return err("Too many attempts. Try again in 5 minutes.", 429)
    record = one("SELECT * FROM users WHERE username=%s", (username,))
    if not record:
        _fails.setdefault(key, [0, time.time()])[0] += 1
        return err("Incorrect username or password.", 401)
    verified, upgraded_hash = verify_password(record["password_hash"], password)
    if not verified:
        _fails.setdefault(key, [0, time.time()])[0] += 1
        return err("Incorrect username or password.", 401)
    if upgraded_hash:
        run("UPDATE users SET password_hash=%s WHERE username=%s", (upgraded_hash, username))
        db().commit()
    _fails.pop(key, None)
    response = jsonify(user=user_view(record))
    set_access_cookies(response, create_access_token(identity=record["username"]))
    return response


@bp.post("/api/logout")
def logout():
    response = jsonify(ok=True)
    unset_jwt_cookies(response)
    return response


@bp.post("/api/signup")
def signup():
    body = request.get_json(silent=True) or {}
    first, last, username, password = (
        str(body.get(field, "")).strip() for field in ("first", "last", "username", "password")
    )
    if not (first and last and username and password):
        return err("Fill in every field.")
    if len(password) < 6:
        return err("Password must be at least 6 characters.")
    if not re.fullmatch(r"[\w.\-@]{3,40}", username):
        return err("Username must be 3-40 letters, numbers or . _ - @")
    resident = next(
        (
            record
            for record in table_read("brgy4_residents")
            if record["firstName"].lower() == first.lower()
            and record["lastName"].lower() == last.lower()
        ),
        None,
    )
    if not resident:
        return err("Your name is not in the Residents registry. Ask the barangay office to add you first.")
    if one("SELECT 1 FROM users WHERE username=%s", (username,)):
        return err("That username is taken. Choose another.")
    run(
        "INSERT INTO users(username,password_hash,role,first_name,last_name,display_name) "
        "VALUES(%s,%s,'resident',%s,%s,%s)",
        (username, hash_password(password), first, last, full_name(resident)),
    )
    db().commit()
    return jsonify(ok=True)
