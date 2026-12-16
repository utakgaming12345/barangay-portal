"""Redis-backed cache-aside helpers for read-heavy MySQL data."""
import json
import os

import redis
from flask import current_app

_redis_warning_logged = False


def client() -> redis.Redis:
    return redis.Redis.from_url(
        os.environ.get("REDIS_URL", "redis://127.0.0.1:6379/0"),
        decode_responses=True,
        socket_connect_timeout=0.5,
        socket_timeout=0.5,
    )


def _warn_unavailable(error: redis.exceptions.RedisError) -> None:
    global _redis_warning_logged
    if not _redis_warning_logged:
        current_app.logger.warning("Redis cache unavailable; using MySQL reads: %s", error)
        _redis_warning_logged = True


def _mark_available() -> None:
    global _redis_warning_logged
    _redis_warning_logged = False


def _enabled() -> bool:
    return os.environ.get("CACHE_ENABLED", "1") != "0"


def get_json(key: str):
    if not _enabled():
        return None
    try:
        value = client().get(key)
    except redis.exceptions.RedisError as error:
        _warn_unavailable(error)
        return None
    _mark_available()
    if value is None:
        return None
    try:
        return json.loads(value)
    except json.JSONDecodeError as error:
        current_app.logger.warning("Discarding invalid Redis cache entry %s: %s", key, error)
        delete(key)
        return None


def set_json(key: str, value, ttl: int = 300) -> None:
    if not _enabled():
        return
    try:
        client().set(key, json.dumps(value, separators=(",", ":")), ex=ttl)
    except redis.exceptions.RedisError as error:
        _warn_unavailable(error)
    else:
        _mark_available()


def delete(key: str) -> None:
    if not _enabled():
        return
    try:
        client().delete(key)
    except redis.exceptions.RedisError as error:
        _warn_unavailable(error)
    else:
        _mark_available()
