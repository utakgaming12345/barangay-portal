"""Application entry point. Run with: python server.py"""
import os

import pymysql

from portal import CFG, app, init_db

try:
    init_db()
except pymysql.err.OperationalError as e:
    raise SystemExit(
        f"\nCannot connect to MySQL ({CFG['host']}:{CFG['port']} as '{CFG['user']}'): {e}\n"
        "Start MySQL (XAMPP: click Start next to MySQL) and set DB_USER / DB_PASSWORD if needed.\n"
    )

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)), debug=os.environ.get("DEBUG") == "1")
