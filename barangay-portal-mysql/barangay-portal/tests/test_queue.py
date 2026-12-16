import json
import os
import smtplib
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import worker
from portal import tasks
from portal.tasks import DEAD_EXCHANGE, RETRY_EXCHANGE, declare_topology


class FakeChannel:
    def __init__(self):
        self.exchanges = []
        self.queues = []
        self.bindings = []
        self.published = []
        self.acked = []

    def exchange_declare(self, **kwargs):
        self.exchanges.append(kwargs)

    def queue_declare(self, **kwargs):
        self.queues.append(kwargs)

    def queue_bind(self, **kwargs):
        self.bindings.append(kwargs)

    def basic_publish(self, **kwargs):
        self.published.append(kwargs)
        return True

    def basic_ack(self, **kwargs):
        self.acked.append(kwargs)


class QueueTests(unittest.TestCase):
    def test_smtp_is_the_default_and_missing_configuration_fails(self):
        with patch.dict(os.environ, {}, clear=True):
            self.assertEqual(tasks.otp_delivery_mode(), "smtp")
            with self.assertRaisesRegex(ValueError, "Missing SMTP settings"):
                tasks.validate_otp_delivery_config("smtp")

    def test_topology_includes_durable_dead_letter_queue(self):
        channel = FakeChannel()

        declare_topology(channel)

        self.assertTrue(all(queue["durable"] for queue in channel.queues))
        retry = next(queue for queue in channel.queues if queue["queue"].endswith(".retry"))
        self.assertIn("x-dead-letter-exchange", retry["arguments"])
        self.assertTrue(any(queue["queue"].endswith(".dlq") for queue in channel.queues))

    def test_failed_delivery_retries_then_routes_to_dlq(self):
        for retries, expected_exchange in ((0, RETRY_EXCHANGE), (3, DEAD_EXCHANGE)):
            channel = FakeChannel()
            properties = SimpleNamespace(headers={"x-retry-count": retries}, message_id="id")
            method = SimpleNamespace(delivery_tag=1)
            with patch.object(worker, "deliver_otp", side_effect=OSError("test failure")):
                worker.process_message(channel, method, properties, json.dumps({"code": "123456"}).encode())

            self.assertEqual(channel.published[0]["exchange"], expected_exchange)
            self.assertEqual(len(channel.acked), 1)

    def test_mock_delivery_writes_only_to_local_outbox(self):
        with tempfile.TemporaryDirectory() as directory:
            with patch.object(tasks, "DATA", Path(directory)):
                tasks.deliver_mock_otp(
                    {
                        "challenge_id": "test-id",
                        "recipient": "a***@example.test",
                        "code": "123456",
                        "expires_at": 9999999999,
                    }
                )
                outbox = (Path(directory) / "mock-outbox.jsonl").read_text(encoding="utf-8")

        self.assertIn("123456", outbox)
        self.assertIn("a***@example.test", outbox)

    def test_smtp_delivery_sends_code_over_starttls(self):
        sent = []

        class FakeSMTP:
            def __init__(self, host, port, timeout):
                self.connection = (host, port, timeout)

            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

            def ehlo(self):
                pass

            def starttls(self, context):
                self.secure = context

            def login(self, username, password):
                self.credentials = (username, password)

            def send_message(self, message):
                sent.append(message)

        settings = {
            "SMTP_HOST": "smtp.example.test",
            "SMTP_PORT": "587",
            "SMTP_USERNAME": "portal",
            "SMTP_PASSWORD": "test-secret",
            "SMTP_FROM_EMAIL": "no-reply@example.test",
        }
        with patch.dict(os.environ, settings, clear=False):
            with patch.object(smtplib, "SMTP", FakeSMTP):
                tasks.deliver_smtp_otp(
                    {
                        "recipient": "admin@example.test",
                        "code": "123456",
                        "expires_at": 9999999999,
                    }
                )

        self.assertEqual(len(sent), 1)
        self.assertEqual(sent[0]["To"], "admin@example.test")
        self.assertIn("123456", sent[0].get_content())

    def test_smtp_delivery_rejects_non_email_recipient(self):
        with patch.dict(
            os.environ,
            {
                "SMTP_HOST": "smtp.example.test",
                "SMTP_USERNAME": "portal",
                "SMTP_PASSWORD": "test-secret",
                "SMTP_FROM_EMAIL": "no-reply@example.test",
            },
            clear=False,
        ):
            with self.assertRaisesRegex(ValueError, "one valid email address"):
                tasks.deliver_smtp_otp(
                    {
                        "recipient": "not-an-email",
                        "code": "123456",
                        "expires_at": 9999999999,
                    }
                )

    def test_expired_mock_codes_are_removed(self):
        with tempfile.TemporaryDirectory() as directory:
            with patch.object(tasks, "DATA", Path(directory)):
                with patch.object(tasks.time, "time", return_value=100):
                    tasks.deliver_mock_otp(
                        {
                            "challenge_id": "expired",
                            "recipient": "***123",
                            "code": "111111",
                            "expires_at": 110,
                        }
                    )
                    tasks.deliver_mock_otp(
                        {
                            "challenge_id": "active",
                            "recipient": "***123",
                            "code": "222222",
                            "expires_at": 120,
                        }
                    )
                tasks.cleanup_mock_outbox(now=115)
                outbox = (Path(directory) / "mock-outbox.jsonl").read_text(
                    encoding="utf-8"
                )

        self.assertNotIn("111111", outbox)
        self.assertIn("222222", outbox)


if __name__ == "__main__":
    unittest.main()
