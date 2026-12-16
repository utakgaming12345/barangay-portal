import unittest
from unittest.mock import patch

from flask import Flask

from portal import otp_routes, state_routes
from portal.tasks import TaskUnavailable


class FakeRedis:
    def __init__(self):
        self.values = {}

    def get(self, key):
        return self.values.get(key)

    def set(self, key, value, nx=False, ex=None, keepttl=False):
        if nx and key in self.values:
            return None
        self.values[key] = value
        return True

    def delete(self, *keys):
        deleted = 0
        for key in keys:
            deleted += self.values.pop(key, None) is not None
        return deleted

    def getdel(self, key):
        return self.values.pop(key, None)


class OtpRouteTests(unittest.TestCase):
    def setUp(self):
        self.app = Flask(__name__)
        self.app.secret_key = "test-only-signing-key"
        self.app.register_blueprint(otp_routes.bp)
        self.client = self.app.test_client()
        self.redis = FakeRedis()
        self.delivery = []
        self.admin = {"role": "admin", "name": "Admin", "username": "admin"}
        self.patches = [
            patch.object(otp_routes, "me", return_value=self.admin),
            patch.object(otp_routes, "setting_get", return_value={"email": "a@example.test"}),
            patch.object(otp_routes, "otp_delivery_mode", return_value="mock"),
            patch.object(otp_routes, "validate_otp_delivery_config"),
            patch.object(otp_routes, "redis_client", return_value=self.redis),
            patch.object(otp_routes, "enqueue_otp", side_effect=self.delivery.append),
            patch.object(otp_routes, "append_audit"),
        ]
        for mocked in self.patches:
            mocked.start()
            self.addCleanup(mocked.stop)

    def request_code(self):
        response = self.client.post(
            "/api/otp/request",
            json={
                "action": "Approve request",
                "scope": {"kind": "request", "target": "12"},
            },
        )
        return response

    def test_otp_is_queued_not_returned_and_grant_is_one_use(self):
        queued = self.request_code()
        payload = queued.get_json()

        self.assertEqual(queued.status_code, 202)
        self.assertNotIn("code", payload)
        self.assertEqual(len(self.delivery), 1)
        self.assertEqual(self.delivery[0]["recipient"], "a***@example.test")

        verified = self.client.post(
            "/api/otp/verify",
            json={
                "challenge_id": payload["challenge_id"],
                "code": self.delivery[0]["code"],
            },
        )
        grant = verified.get_json()["approval_grant"]

        self.assertEqual(verified.status_code, 200)
        self.assertTrue(
            otp_routes.consume_approval_grant("admin", "request", "12", grant)
        )
        self.assertFalse(
            otp_routes.consume_approval_grant("admin", "request", "12", grant)
        )

    def test_smtp_delivery_queues_real_approver_email(self):
        with (
            patch.object(otp_routes, "otp_delivery_mode", return_value="smtp"),
            patch.object(otp_routes, "setting_get", return_value={"email": "admin@example.test"}),
        ):
            response = self.request_code()

        self.assertEqual(response.status_code, 202)
        self.assertEqual(self.delivery[0]["recipient"], "admin@example.test")

    def test_smtp_delivery_requires_approver_email(self):
        with (
            patch.object(otp_routes, "otp_delivery_mode", return_value="smtp"),
            patch.object(otp_routes, "setting_get", return_value={"mobile": "09175550101"}),
        ):
            response = self.request_code()

        self.assertEqual(response.status_code, 400)
        self.assertEqual(self.delivery, [])

    def test_smtp_configuration_failure_never_falls_back_to_mock(self):
        with (
            patch.object(otp_routes, "otp_delivery_mode", return_value="smtp"),
            patch.object(
                otp_routes,
                "validate_otp_delivery_config",
                side_effect=ValueError("missing SMTP settings"),
            ),
        ):
            response = self.request_code()

        self.assertEqual(response.status_code, 503)
        self.assertEqual(self.delivery, [])

    def test_only_one_active_code_can_be_issued(self):
        first = self.request_code()
        second = self.request_code()

        self.assertEqual(first.status_code, 202)
        self.assertEqual(second.status_code, 429)
        self.assertEqual(len(self.delivery), 1)

    def test_wrong_codes_lock_otp_approvals(self):
        challenge = self.request_code().get_json()
        correct_code = self.delivery[0]["code"]
        wrong_code = "999999" if correct_code != "999999" else "888888"

        for attempt in range(3):
            response = self.client.post(
                "/api/otp/verify",
                json={"challenge_id": challenge["challenge_id"], "code": wrong_code},
            )
            self.assertEqual(response.status_code, 429 if attempt == 2 else 400)

        locked = self.client.post(
            "/api/otp/verify",
            json={"challenge_id": challenge["challenge_id"], "code": correct_code},
        )
        self.assertEqual(locked.status_code, 429)

    def test_delivery_failure_is_reported_and_challenge_removed(self):
        with patch.object(otp_routes, "enqueue_otp", side_effect=TaskUnavailable("offline")):
            response = self.request_code()

        self.assertEqual(response.status_code, 503)
        self.assertFalse(any(key.startswith("otp:challenge:") for key in self.redis.values))


class ApprovalGuardTests(unittest.TestCase):
    def setUp(self):
        self.app = Flask(__name__)
        self.app.register_blueprint(state_routes.bp)
        self.client = self.app.test_client()
        self.admin = {"role": "admin", "name": "Admin", "username": "admin"}

    def test_verified_account_cannot_be_approved_without_grant(self):
        with (
            patch.object(state_routes, "me", return_value=self.admin),
            patch.object(state_routes, "owner_of", return_value="resident"),
            patch.object(state_routes, "consume_approval_grant", return_value=False),
            patch.object(state_routes, "v_set") as set_status,
        ):
            response = self.client.put(
                "/api/kv/account_verification_status_resident",
                json={"value": "Verified"},
            )

        self.assertEqual(response.status_code, 403)
        set_status.assert_not_called()

    def test_request_approval_cannot_bypass_server_otp(self):
        requests = [
            {"id": 12, "status": "Request", "user": "resident", "type": "Clearance"}
        ]
        with (
            patch.object(state_routes, "me", return_value=self.admin),
            patch.object(state_routes, "table_read", return_value=requests),
            patch.object(state_routes, "consume_approval_grant", return_value=False),
            patch.object(state_routes, "table_write") as write_table,
        ):
            response = self.client.put(
                "/api/kv/brgy4_requests",
                json={
                    "value": [
                        {"id": 12, "status": "Approved", "user": "resident", "type": "Clearance"}
                    ]
                },
            )

        self.assertEqual(response.status_code, 403)
        write_table.assert_not_called()

    def test_request_approval_returns_server_stamped_record(self):
        before = [{"id": 12, "status": "Request", "user": "resident", "type": "Clearance"}]
        after = [
            {
                "id": 12,
                "status": "Approved",
                "user": "resident",
                "type": "Clearance",
                "approvedBy": "Admin",
                "approvedAt": "2026-12-15T00:00:00",
            }
        ]
        with (
            patch.object(state_routes, "me", return_value=self.admin),
            patch.object(state_routes, "table_read", side_effect=[before, after]),
            patch.object(state_routes, "consume_approval_grant", return_value=True),
            patch.object(state_routes, "table_write"),
            patch.object(state_routes, "append_audit"),
        ):
            response = self.client.put(
                "/api/kv/brgy4_requests",
                json={
                    "approval_grant": "single-use-test-grant",
                    "value": [
                        {"id": 12, "status": "Approved", "user": "resident", "type": "Clearance"}
                    ],
                },
            )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()["value"], after)

    def test_existing_approval_metadata_cannot_be_forged(self):
        stored = [
            {
                "id": 12,
                "status": "Approved",
                "approvedBy": "Real Admin",
                "approvedAt": "2026-12-15T00:00:00",
            }
        ]
        submitted = [
            {
                "id": 12,
                "status": "Completed",
                "approvedBy": "Forged Name",
                "approvedAt": "1900-01-01",
            }
        ]
        with (
            patch.object(state_routes, "me", return_value=self.admin),
            patch.object(state_routes, "table_read", side_effect=[stored, stored]),
            patch.object(state_routes, "table_write") as write_table,
            patch.object(state_routes, "append_audit"),
        ):
            response = self.client.put(
                "/api/kv/brgy4_requests",
                json={"value": submitted},
            )

        self.assertEqual(response.status_code, 200)
        written = write_table.call_args.args[1]
        self.assertEqual(written[0]["approvedBy"], "Real Admin")
        self.assertEqual(written[0]["approvedAt"], "2026-12-15T00:00:00")

    def test_business_activation_cannot_bypass_server_otp(self):
        businesses = [{"id": "B-1", "status": "Pending"}]
        with (
            patch.object(state_routes, "me", return_value=self.admin),
            patch.object(state_routes, "table_read", return_value=businesses),
            patch.object(state_routes, "consume_approval_grant", return_value=False),
            patch.object(state_routes, "table_write") as write_table,
        ):
            response = self.client.put(
                "/api/kv/brgy4_businesses",
                json={"value": [{"id": "B-1", "status": "Active"}]},
            )

        self.assertEqual(response.status_code, 403)
        write_table.assert_not_called()

    def test_audit_log_is_not_client_writable(self):
        with patch.object(state_routes, "me", return_value=self.admin):
            response = self.client.put(
                "/api/kv/brgy4_audit_log",
                json={"value": [{"action": "forged"}]},
            )

        self.assertEqual(response.status_code, 403)


if __name__ == "__main__":
    unittest.main()
