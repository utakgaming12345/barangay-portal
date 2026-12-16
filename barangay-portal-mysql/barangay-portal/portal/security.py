"""Password hashing helpers with a bcrypt migration path for existing accounts."""
import hashlib

import bcrypt
from werkzeug.security import check_password_hash

_BCRYPT_SHA256_PREFIX = "bcrypt-sha256$"


def _password_digest(password: str) -> bytes:
    return hashlib.sha256(password.encode("utf-8")).digest()


def hash_password(password: str) -> str:
    encoded = bcrypt.hashpw(_password_digest(password), bcrypt.gensalt(rounds=12)).decode("ascii")
    return _BCRYPT_SHA256_PREFIX + encoded


def verify_password(stored_hash: str, password: str) -> tuple[bool, str | None]:
    if stored_hash.startswith(_BCRYPT_SHA256_PREFIX):
        encoded = stored_hash[len(_BCRYPT_SHA256_PREFIX):].encode("ascii")
        try:
            return bcrypt.checkpw(_password_digest(password), encoded), None
        except ValueError:
            return False, None

    if check_password_hash(stored_hash, password):
        return True, hash_password(password)
    return False, None
