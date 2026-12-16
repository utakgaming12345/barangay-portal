import unittest
from unittest.mock import patch

from portal import auth_routes, state_routes
from portal import core
from portal.core import app
from portal.security import hash_password


class JwtAuthenticationTests(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()
        self.user = {
            "username": "admin",
            "password_hash": hash_password("a-test-admin-password"),
            "role": "admin",
            "display_name": "Administrator",
            "first_name": None,
            "last_name": None,
        }

    def test_login_sets_jwt_and_csrf_cookies(self):
        with patch.object(auth_routes, "one", return_value=self.user):
            response = self.client.post(
                "/api/login",
                json={"username": "admin", "password": "a-test-admin-password"},
            )

        self.assertEqual(response.status_code, 200)
        cookies = "\n".join(response.headers.getlist("Set-Cookie"))
        self.assertIn("access_token_cookie=", cookies)
        self.assertIn("csrf_access_token=", cookies)

    def test_state_change_rejects_missing_csrf_header(self):
        with (
            patch.object(auth_routes, "one", return_value=self.user),
            patch.object(core, "one", return_value=self.user),
            patch.object(state_routes, "table_write") as write_table,
            patch.object(state_routes, "append_audit"),
        ):
            login = self.client.post(
                "/api/login",
                json={"username": "admin", "password": "a-test-admin-password"},
            )
            self.assertEqual(login.status_code, 200)
            denied = self.client.put(
                "/api/kv/brgy4_residents",
                json={"value": []},
            )

        self.assertEqual(denied.status_code, 401)
        write_table.assert_not_called()

    def test_state_change_accepts_csrf_header_from_cookie(self):
        with (
            patch.object(auth_routes, "one", return_value=self.user),
            patch.object(core, "one", return_value=self.user),
            patch.object(state_routes, "table_write"),
            patch.object(state_routes, "append_audit"),
        ):
            self.client.post(
                "/api/login",
                json={"username": "admin", "password": "a-test-admin-password"},
            )
            csrf_cookie = self.client.get_cookie("csrf_access_token")
            response = self.client.put(
                "/api/kv/brgy4_residents",
                json={"value": []},
                headers={"X-CSRF-TOKEN": csrf_cookie.value},
            )

        self.assertEqual(response.status_code, 200)


if __name__ == "__main__":
    unittest.main()
