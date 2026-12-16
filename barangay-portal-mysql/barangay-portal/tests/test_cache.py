import os
import unittest
from unittest.mock import patch

import redis
from flask import Flask

from portal import cache


class FakeRedis:
    def __init__(self):
        self.values = {}

    def get(self, key):
        return self.values.get(key)

    def set(self, key, value, ex=None):
        self.values[key] = value
        self.ttl = ex

    def delete(self, key):
        self.values.pop(key, None)


class RedisCacheTests(unittest.TestCase):
    def setUp(self):
        self.redis = FakeRedis()
        self.app = Flask(__name__)

    def test_json_cache_round_trip_and_delete(self):
        with (
            patch.dict(os.environ, {"CACHE_ENABLED": "1"}),
            patch.object(cache, "client", return_value=self.redis),
        ):
            cache.set_json("table:test", [{"id": 1}], ttl=120)
            cached = cache.get_json("table:test")
            cache.delete("table:test")

        self.assertEqual(cached, [{"id": 1}])
        self.assertEqual(self.redis.ttl, 120)
        self.assertIsNone(self.redis.get("table:test"))

    def test_cache_failure_falls_back_to_database_path(self):
        with (
            self.app.app_context(),
            patch.dict(os.environ, {"CACHE_ENABLED": "1"}),
            patch.object(cache, "client", side_effect=redis.ConnectionError("offline")),
        ):
            self.assertIsNone(cache.get_json("table:test"))


if __name__ == "__main__":
    unittest.main()
