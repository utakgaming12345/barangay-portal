"""Run the RabbitMQ worker: python worker.py."""
import json
import os
import smtplib

import pika

from portal.tasks import (
    DEAD_EXCHANGE,
    RETRY_EXCHANGE,
    TASK_QUEUE,
    cleanup_mock_outbox,
    declare_topology,
    deliver_otp,
    otp_delivery_mode,
    validate_otp_delivery_config,
)

MAX_RETRIES = 3


def process_message(channel, method, properties, body) -> None:
    try:
        payload = json.loads(body)
        deliver_otp(payload)
    except (
        OSError,
        KeyError,
        TypeError,
        ValueError,
        UnicodeDecodeError,
        smtplib.SMTPException,
    ) as error:
        headers = properties.headers or {}
        retries = int(headers.get("x-retry-count", 0))
        if retries < MAX_RETRIES:
            exchange = RETRY_EXCHANGE
            routing_key = "otp.retry"
            next_headers = {"x-retry-count": retries + 1}
        else:
            exchange = DEAD_EXCHANGE
            routing_key = "otp.dead"
            next_headers = {"x-retry-count": retries}
        channel.basic_publish(
            exchange=exchange,
            routing_key=routing_key,
            body=body,
            properties=pika.BasicProperties(
                content_type="application/json",
                delivery_mode=2,
                message_id=properties.message_id,
                headers=next_headers,
            ),
            mandatory=True,
        )
        channel.basic_ack(delivery_tag=method.delivery_tag)
        print(f"OTP task routed after delivery failure: {type(error).__name__}")
        return

    channel.basic_ack(delivery_tag=method.delivery_tag)


def main() -> None:
    delivery_mode = otp_delivery_mode()
    validate_otp_delivery_config(delivery_mode)
    parameters = pika.URLParameters(
        os.environ.get("RABBITMQ_URL", "amqp://guest:guest@127.0.0.1:5672/%2F")
    )
    parameters.connection_attempts = 1
    parameters.retry_delay = 0
    parameters.socket_timeout = 2
    connection = pika.BlockingConnection(parameters)
    channel = connection.channel()
    declare_topology(channel)
    channel.confirm_delivery()
    channel.basic_qos(prefetch_count=1)
    channel.basic_consume(queue=TASK_QUEUE, on_message_callback=process_message)

    def clean_expired_messages() -> None:
        if delivery_mode == "mock":
            try:
                cleanup_mock_outbox()
            except (OSError, KeyError, ValueError) as error:
                print(f"Mock outbox cleanup failed: {type(error).__name__}")
        connection.call_later(30, clean_expired_messages)

    connection.call_later(30, clean_expired_messages)
    print(f"OTP worker is waiting for RabbitMQ tasks (delivery mode: {delivery_mode}).")
    channel.start_consuming()


if __name__ == "__main__":
    main()
