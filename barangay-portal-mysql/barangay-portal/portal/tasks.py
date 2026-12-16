"""Durable RabbitMQ publishing and OTP delivery helpers."""
import email.message
import email.utils
import json
import os
import re
import smtplib
import ssl
import time

import pika

from .core import DATA

TASK_EXCHANGE = "barangay.tasks"
RETRY_EXCHANGE = "barangay.tasks.retry"
DEAD_EXCHANGE = "barangay.tasks.dead"
TASK_QUEUE = "barangay.otp"
RETRY_QUEUE = "barangay.otp.retry"
DEAD_QUEUE = "barangay.otp.dlq"


class TaskUnavailable(RuntimeError):
    """Raised when an OTP task cannot be durably queued."""


def otp_delivery_mode() -> str:
    mode = os.environ.get("OTP_DELIVERY_MODE", "smtp").strip().lower()
    if mode not in {"mock", "smtp"}:
        raise ValueError("OTP_DELIVERY_MODE must be 'mock' or 'smtp'.")
    return mode


def _smtp_settings() -> dict:
    required = ("SMTP_HOST", "SMTP_USERNAME", "SMTP_PASSWORD", "SMTP_FROM_EMAIL")
    missing = [key for key in required if not os.environ.get(key, "").strip()]
    if missing:
        raise ValueError(f"Missing SMTP settings: {', '.join(missing)}.")
    try:
        port = int(os.environ.get("SMTP_PORT", "587"))
    except ValueError as error:
        raise ValueError("SMTP_PORT must be a valid port number.") from error
    if not 1 <= port <= 65535:
        raise ValueError("SMTP_PORT must be between 1 and 65535.")

    return {
        "host": os.environ["SMTP_HOST"].strip(),
        "port": port,
        "username": os.environ["SMTP_USERNAME"].strip(),
        "password": os.environ["SMTP_PASSWORD"],
        "from_email": os.environ["SMTP_FROM_EMAIL"].strip(),
        "from_name": os.environ.get("SMTP_FROM_NAME", "Brgy. 4 Poblacion").strip(),
    }


def validate_otp_delivery_config(mode: str) -> None:
    if mode == "smtp":
        _smtp_settings()


def is_valid_email_address(address: str) -> bool:
    return bool(
        re.fullmatch(r"[^@\s,<>;]+@[^@\s,<>;]+\.[^@\s,<>;]+", address.strip())
    )


def _parameters() -> pika.URLParameters:
    parameters = pika.URLParameters(
        os.environ.get("RABBITMQ_URL", "amqp://guest:guest@127.0.0.1:5672/%2F")
    )
    parameters.connection_attempts = 1
    parameters.retry_delay = 0
    parameters.socket_timeout = 2
    parameters.blocked_connection_timeout = 2
    return parameters


def declare_topology(channel) -> None:
    channel.exchange_declare(exchange=TASK_EXCHANGE, exchange_type="direct", durable=True)
    channel.exchange_declare(exchange=RETRY_EXCHANGE, exchange_type="direct", durable=True)
    channel.exchange_declare(exchange=DEAD_EXCHANGE, exchange_type="direct", durable=True)
    channel.queue_declare(queue=TASK_QUEUE, durable=True)
    channel.queue_bind(exchange=TASK_EXCHANGE, queue=TASK_QUEUE, routing_key="otp")
    channel.queue_declare(
        queue=RETRY_QUEUE,
        durable=True,
        arguments={
            "x-message-ttl": 15000,
            "x-dead-letter-exchange": TASK_EXCHANGE,
            "x-dead-letter-routing-key": "otp",
        },
    )
    channel.queue_bind(exchange=RETRY_EXCHANGE, queue=RETRY_QUEUE, routing_key="otp.retry")
    channel.queue_declare(queue=DEAD_QUEUE, durable=True)
    channel.queue_bind(exchange=DEAD_EXCHANGE, queue=DEAD_QUEUE, routing_key="otp.dead")


def enqueue_otp(payload: dict) -> None:
    try:
        connection = pika.BlockingConnection(_parameters())
        try:
            channel = connection.channel()
            declare_topology(channel)
            channel.confirm_delivery()
            confirmed = channel.basic_publish(
                exchange=TASK_EXCHANGE,
                routing_key="otp",
                body=json.dumps(payload),
                properties=pika.BasicProperties(
                    content_type="application/json",
                    delivery_mode=2,
                    message_id=payload["challenge_id"],
                ),
                mandatory=True,
            )
            if not confirmed:
                raise TaskUnavailable("RabbitMQ did not confirm the OTP delivery task.")
        finally:
            connection.close()
    except (pika.exceptions.AMQPError, OSError, ValueError) as error:
        raise TaskUnavailable("RabbitMQ is unavailable; the OTP was not queued.") from error


def deliver_mock_otp(payload: dict) -> None:
    """Write a mock delivery to a local inbox; the code is never returned to the browser."""
    outbox = DATA / "mock-outbox.jsonl"
    now = time.time()
    if payload["expires_at"] <= now:
        cleanup_mock_outbox(now)
        return
    message = {
        "challenge_id": payload["challenge_id"],
        "recipient": payload["recipient"],
        "expires_at": payload["expires_at"],
        "message": (
            "Brgy. 4 Poblacion approval code: "
            f'{payload["code"]}. It expires in 5 minutes.'
        ),
    }
    active_messages = [
        saved_message
        for saved_message in _read_outbox()
        if saved_message["expires_at"] > now
        and saved_message["challenge_id"] != message["challenge_id"]
    ]
    active_messages.append(message)
    _write_outbox(active_messages)


def deliver_smtp_otp(payload: dict) -> None:
    """Deliver an OTP through an authenticated SMTP server using STARTTLS."""
    now = time.time()
    if float(payload["expires_at"]) <= now:
        return

    settings = _smtp_settings()
    recipient = str(payload["recipient"]).strip()
    if not is_valid_email_address(recipient):
        raise ValueError("SMTP OTP recipient must be one valid email address.")
    code = str(payload["code"])
    if not re.fullmatch(r"\d{6}", code):
        raise ValueError("OTP email payload must contain a six-digit code.")

    message = email.message.EmailMessage()
    message["Subject"] = "Your Brgy. 4 Poblacion approval code"
    message["From"] = email.utils.formataddr(
        (settings["from_name"], settings["from_email"])
    )
    message["To"] = recipient
    message.set_content(
        "Your approval verification code is "
        f"{code}. It expires in 5 minutes. If you did not request this code, "
        "you can ignore this email."
    )

    with smtplib.SMTP(settings["host"], settings["port"], timeout=15) as smtp:
        smtp.ehlo()
        smtp.starttls(context=ssl.create_default_context())
        smtp.ehlo()
        smtp.login(settings["username"], settings["password"])
        smtp.send_message(message)


def deliver_otp(payload: dict) -> None:
    if otp_delivery_mode() == "smtp":
        deliver_smtp_otp(payload)
    else:
        deliver_mock_otp(payload)


def _read_outbox() -> list[dict]:
    outbox = DATA / "mock-outbox.jsonl"
    if not outbox.exists():
        return []
    return [
        json.loads(line)
        for line in outbox.read_text(encoding="utf-8").splitlines()
    ]


def _write_outbox(messages: list[dict]) -> None:
    outbox = DATA / "mock-outbox.jsonl"
    if not messages:
        if outbox.exists():
            outbox.unlink()
        return
    temporary = outbox.with_suffix(".tmp")
    temporary.write_text(
        "".join(json.dumps(item, ensure_ascii=True) + "\n" for item in messages),
        encoding="utf-8",
    )
    temporary.replace(outbox)


def cleanup_mock_outbox(now: float | None = None) -> None:
    """Remove expired mock OTP messages from local storage."""
    current_time = time.time() if now is None else now
    active = [
        message for message in _read_outbox() if message["expires_at"] > current_time
    ]
    _write_outbox(active)
