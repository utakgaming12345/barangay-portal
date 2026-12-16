import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from werkzeug.security import generate_password_hash

from portal import core
from portal.security import hash_password, verify_password


class PasswordSecurityTests(unittest.TestCase):
    def test_bcrypt_hash_verifies_without_migration(self):
        stored = hash_password("a-longer-test-password")

        valid, replacement = verify_password(stored, "a-longer-test-password")

        self.assertTrue(stored.startswith("bcrypt-sha256$"))
        self.assertTrue(valid)
        self.assertIsNone(replacement)

    def test_legacy_hash_is_upgraded_after_successful_login(self):
        legacy = generate_password_hash("legacy-password", method="pbkdf2:sha256")

        valid, replacement = verify_password(legacy, "legacy-password")

        self.assertTrue(valid)
        self.assertIsNotNone(replacement)
        self.assertTrue(replacement.startswith("bcrypt-sha256$"))
        self.assertFalse(verify_password(legacy, "wrong-password")[0])

    def test_generated_admin_password_is_saved_locally(self):
        with tempfile.TemporaryDirectory() as directory:
            with patch.object(core, "DATA", Path(directory)):
                password = core.generate_admin_password(["admin"])
                credentials = (
                    Path(directory) / "initial-admin-credentials.txt"
                ).read_text(encoding="utf-8")

        self.assertGreaterEqual(len(password), 12)
        self.assertIn("Admin username(s): admin", credentials)
        self.assertIn(password, credentials)


if __name__ == "__main__":
    unittest.main()
