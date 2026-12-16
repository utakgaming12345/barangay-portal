"""Shared Flask setup, database access, and application helpers."""
import json
import os
import re
import secrets
import time
from pathlib import Path

import pymysql
import redis
from flask import Flask, g, jsonify, request
from flask_jwt_extended import JWTManager, get_jwt_identity, verify_jwt_in_request

from .cache import delete as cache_delete
from .cache import get_json as cache_get_json
from .cache import set_json as cache_set_json
from .security import hash_password, verify_password

BASE = Path(__file__).resolve().parent.parent
DATA = BASE / "data"
DATA.mkdir(exist_ok=True)


def load_local_env():
    env_file = BASE / ".env"
    if not env_file.exists():
        return
    for line in env_file.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip("\"").strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


load_local_env()

CFG = dict(
    host=os.environ.get("DB_HOST", "127.0.0.1"),
    port=int(os.environ.get("DB_PORT", 3306)),
    user=os.environ.get("DB_USER", "root"),
    password=os.environ.get("DB_PASSWORD", ""),
)
DB_NAME = os.environ.get("DB_NAME", "barangay")

app = Flask(__name__, static_folder=None)
key_file = DATA / "secret.key"
if not key_file.exists():
    key_file.write_text(secrets.token_hex(32))
app.secret_key = key_file.read_text().strip()
app.config.update(
    JWT_SECRET_KEY=os.environ.get("JWT_SECRET_KEY", app.secret_key),
    JWT_TOKEN_LOCATION=["cookies"],
    JWT_COOKIE_SECURE=os.environ.get("SECURE_COOKIES") == "1",
    JWT_COOKIE_SAMESITE="Lax",
    JWT_COOKIE_CSRF_PROTECT=True,
    JWT_ACCESS_COOKIE_PATH="/",
    JWT_ACCESS_TOKEN_EXPIRES=60 * 60 * 8,
    MAX_CONTENT_LENGTH=8 * 1024 * 1024,
)
jwt = JWTManager(app)

SPEC = {
    "brgy4_residents": dict(
        t="residents",
        ints=True,
        cols=[
            ("firstName", "first_name"),
            ("middleName", "middle_name"),
            ("lastName", "last_name"),
            ("suffix", "suffix"),
            ("gender", "gender"),
            ("civil", "civil"),
            ("purok", "purok"),
            ("contact", "contact"),
            ("date", "date_registered"),
        ],
    ),
    "barangay_officials_roster": dict(
        t="officials",
        ints=True,
        cols=[
            ("name", "name"),
            ("position", "position"),
            ("committee", "committee"),
            ("status", "status"),
            ("start", "start_date"),
        ],
    ),
    "brgy4_requests": dict(
        t="certificate_requests",
        ints=True,
        cols=[
            ("ref", "ref"),
            ("user", "username"),
            ("name", "resident_name"),
            ("type", "cert_type"),
            ("purpose", "purpose"),
            ("qty", "qty"),
            ("date", "request_date"),
            ("status", "status"),
            ("note", "note"),
            ("approvedBy", "approved_by"),
            ("approvedAt", "approved_at"),
        ],
    ),
    "brgy4_businesses": dict(
        t="businesses",
        ints=False,
        cols=[
            ("name", "name"),
            ("owner", "owner"),
            ("contact", "contact"),
            ("address", "address"),
            ("permit", "permit_no"),
            ("reg", "reg_date"),
            ("status", "status"),
        ],
    ),
    "brgy4_announcements": dict(
        t="announcements",
        ints=False,
        cols=[
            ("title", "title"),
            ("category", "category"),
            ("body", "body"),
            ("pub", "pub_date"),
            ("exp", "exp_date"),
            ("status", "status"),
        ],
    ),
    "brgy4_audit_log": dict(
        t="audit_log",
        ints=False,
        cols=[
            ("at", "logged_at"),
            ("account", "account"),
            ("action", "action"),
            ("target", "target"),
            ("result", "result"),
        ],
    ),
}
SETTINGS = {"brgy4_admin_contact": "admin_contact", "brgy4_otp_lock": "otp_lock"}
USERKEY = re.compile(r"^(account_verification_status|verification_id_image)_(.{1,64})$")
RESIDENT_READS = {"barangay_officials_roster", "brgy4_announcements"}

SEED_RESIDENTS = [
    {"id": 1, "firstName": "Maria", "middleName": "Santos", "lastName": "Reyes", "suffix": "None", "gender": "Female", "civil": "Married", "purok": "Nueva Street", "contact": "0917 555 0101", "date": "2026/01/12"},
    {"id": 2, "firstName": "Juan", "middleName": "Martinez", "lastName": "Dela Cruz", "suffix": "Jr.", "gender": "Male", "civil": "Single", "purok": "Taft Street", "contact": "0918 555 0102", "date": "2026/02/03"},
    {"id": 3, "firstName": "Grace", "middleName": "Lopez", "lastName": "Gomez", "suffix": "None", "gender": "Female", "civil": "Single", "purok": "Colon Street", "contact": "0919 555 0103", "date": "2026/03/21"},
    {"id": 4, "firstName": "Pedro", "middleName": "Cruz", "lastName": "Tan", "suffix": "Sr.", "gender": "Male", "civil": "Widowed", "purok": "Rizal Avenue", "contact": "0920 555 0104", "date": "2026/04/09"},
]
SEED_OFFICIALS = [
    {"id": 1, "name": "Caasi, Reynaldo M.", "position": "Punong Barangay", "committee": "General Administration", "status": "Active", "start": "2023/11/01"},
    {"id": 2, "name": "Abad, Liza T.", "position": "Barangay Kagawad", "committee": "Health and Sanitation", "status": "Active", "start": "2023/11/01"},
    {"id": 3, "name": "Lim, Roberto C.", "position": "Barangay Secretary", "committee": "Records", "status": "Active", "start": "2023/11/01"},
]
CACHE_BYPASS_TABLES = {"brgy4_audit_log", "brgy4_businesses"}
CACHE_BYPASS_SETTINGS = {"admin_contact", "otp_lock"}


def connect(database=DB_NAME):
    return pymysql.connect(
        **CFG,
        database=database,
        charset="utf8mb4",
        cursorclass=pymysql.cursors.DictCursor,
        autocommit=False,
        max_allowed_packet=64 * 1024 * 1024,
    )


def db():
    if "db" not in g:
        g.db = connect()
    return g.db


@app.teardown_appcontext
def close_db(_):
    connection = g.pop("db", None)
    if connection:
        connection.close()


def run(sql, args=()):
    cursor = db().cursor()
    cursor.execute(sql, args)
    return cursor


def rows(sql, args=()):
    return run(sql, args).fetchall()


def one(sql, args=()):
    return run(sql, args).fetchone()


def generate_admin_password(usernames):
    password = secrets.token_urlsafe(24)
    username_list = ", ".join(usernames)
    credential_file = DATA / "initial-admin-credentials.txt"
    credential_file.write_text(
        f"Admin username(s): {username_list}\nPassword: {password}\n",
        encoding="utf-8",
    )
    return password


def init_db():
    boot = pymysql.connect(**CFG, charset="utf8mb4")
    boot.cursor().execute(
        f"CREATE DATABASE IF NOT EXISTS `{DB_NAME}` CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci"
    )
    boot.close()
    connection = connect()
    cursor = connection.cursor()
    for statement in (BASE / "schema.sql").read_text(encoding="utf-8").split(";"):
        cleaned = "\n".join(
            line for line in statement.splitlines() if not line.strip().startswith("--")
        ).strip()
        if cleaned and not re.match(r"(?i)(create database|use)\b", cleaned):
            cursor.execute(cleaned)
    cursor.execute("SELECT 1 FROM settings WHERE name='seeded'")
    if not cursor.fetchone():
        admin_user = os.environ.get("ADMIN_USERNAME", "admin")
        admin_password = os.environ.get("ADMIN_PASSWORD") or None
        if admin_password and len(admin_password) < 12:
            connection.close()
            raise RuntimeError(
                "ADMIN_PASSWORD must contain at least 12 characters."
            )
        if not admin_password:
            admin_password = generate_admin_password([admin_user])
        cursor.execute(
            "INSERT IGNORE INTO users(username,password_hash,role,display_name) "
            "VALUES(%s,%s,'admin','Administrator')",
            (admin_user, hash_password(admin_password)),
        )
        connection.commit()
        with app.app_context():
            g.db = connection
            table_write("brgy4_residents", SEED_RESIDENTS)
            table_write("barangay_officials_roster", SEED_OFFICIALS)
            g.pop("db")
        cursor.execute("INSERT INTO settings(name,value) VALUES('seeded','1')")
    cursor.execute("SELECT username,password_hash FROM users WHERE role='admin'")
    admin_accounts = cursor.fetchall()
    default_admins = [
        account["username"]
        for account in admin_accounts
        if verify_password(account["password_hash"], "admin")[0]
    ]
    replacement_password = os.environ.get("ADMIN_PASSWORD") or None
    if default_admins:
        if replacement_password and len(replacement_password) < 12:
            connection.close()
            raise RuntimeError("ADMIN_PASSWORD must contain at least 12 characters.")
        if not replacement_password:
            replacement_password = generate_admin_password(default_admins)
        for username in default_admins:
            cursor.execute(
                "UPDATE users SET password_hash=%s WHERE username=%s",
                (hash_password(replacement_password), username),
            )
    connection.commit()
    connection.close()


def tid(value):
    return int(value) if isinstance(value, str) and value.isdigit() else value


def conv(column, value):
    if column == "qty":
        try:
            return max(1, int(value))
        except (TypeError, ValueError):
            return 1
    return None if value is None else str(value)


def table_read(key):
    cache_key = f"barangay:table:{key}"
    cacheable = key not in CACHE_BYPASS_TABLES
    if cacheable:
        cached = cache_get_json(cache_key)
        if isinstance(cached, list):
            return cached
    spec = SPEC[key]
    output = []
    for record in rows(f"SELECT * FROM {spec['t']} ORDER BY seq"):
        item = {"id": record["id"] if spec["ints"] else tid(record["id"])}
        for field, column in spec["cols"]:
            item[field] = "" if record[column] is None else record[column]
        item.update(json.loads(record["extra"] or "{}"))
        output.append(item)
    if key == "brgy4_businesses":
        documents = {}
        for document in rows("SELECT business_id,payload FROM business_documents ORDER BY id"):
            documents.setdefault(document["business_id"], []).append(json.loads(document["payload"]))
        for item in output:
            item["docs"] = documents.get(str(item["id"]), [])
    if cacheable:
        cache_set_json(cache_key, output)
    return output


def table_write(key, items):
    spec = SPEC[key]
    table = spec["t"]
    columns = spec["cols"]
    if not isinstance(items, list):
        raise ValueError("Bad data.")
    known = {field for field, _ in columns} | {"id", "docs"}
    names = ",".join(["id"] + [column for _, column in columns] + ["extra"])
    updates = ",".join(f"{column}=VALUES({column})" for _, column in columns) + ",extra=VALUES(extra)"
    sql = (
        f"INSERT INTO {table}({names}) VALUES"
        f"({','.join(['%s'] * (len(columns) + 2))}) ON DUPLICATE KEY UPDATE {updates}"
    )
    ids = []
    for item in items:
        if not isinstance(item, dict) or "id" not in item:
            raise ValueError("Bad record.")
        record_id = int(item["id"]) if spec["ints"] else str(item["id"])
        run(
            sql,
            [record_id]
            + [conv(column, item.get(field)) for field, column in columns]
            + [json.dumps({key: value for key, value in item.items() if key not in known})],
        )
        ids.append(record_id)
        if key == "brgy4_businesses" and "docs" in item:
            run("DELETE FROM business_documents WHERE business_id=%s", (record_id,))
            for document in item["docs"] or []:
                run(
                    "INSERT INTO business_documents(business_id,name,payload) VALUES(%s,%s,%s)",
                    (record_id, str(document.get("name", ""))[:255], json.dumps(document)),
                )
    if ids:
        run(f"DELETE FROM {table} WHERE id NOT IN ({','.join(['%s'] * len(ids))})", ids)
    else:
        run(f"DELETE FROM {table}")
    db().commit()
    cache_delete(f"barangay:table:{key}")


def setting_get(name, default=None):
    cache_key = f"barangay:setting:{name}"
    cacheable = name not in CACHE_BYPASS_SETTINGS
    if cacheable:
        cached = cache_get_json(cache_key)
        if cached is not None:
            return cached
    record = one("SELECT value FROM settings WHERE name=%s", (name,))
    value = json.loads(record["value"]) if record else default
    if cacheable and value is not None:
        cache_set_json(cache_key, value)
    return value


def setting_set(name, value):
    run(
        "INSERT INTO settings(name,value) VALUES(%s,%s) "
        "ON DUPLICATE KEY UPDATE value=VALUES(value)",
        (name, json.dumps(value)),
    )
    db().commit()
    if name not in CACHE_BYPASS_SETTINGS:
        cache_set_json(f"barangay:setting:{name}", value)


def views_read(username=None):
    sql = "SELECT * FROM announcement_views"
    if username:
        sql += " WHERE username=%s"
    sql += " ORDER BY viewed_at"
    viewed = {}
    for record in rows(sql, (username,) if username else ()):
        viewed.setdefault(record["announcement_id"], []).append(
            {"user": record["username"], "name": record["name"], "at": record["viewed_at"]}
        )
    return viewed


def view_add(announcement_id, username, name, viewed_at):
    if one("SELECT 1 FROM announcements WHERE id=%s", (str(announcement_id),)):
        run(
            "INSERT IGNORE INTO announcement_views VALUES(%s,%s,%s,%s)",
            (str(announcement_id), username, name, viewed_at),
        )


def vstatus(username):
    record = one("SELECT status FROM account_verifications WHERE username=%s", (username,))
    return record["status"] if record else None


def v_set(username, status=None, image=None):
    run(
        "INSERT INTO account_verifications(username,status,id_image) VALUES(%s,%s,%s) "
        "ON DUPLICATE KEY UPDATE status=COALESCE(%s,status), id_image=COALESCE(%s,id_image)",
        (username, status or "Unverified", image, status, image),
    )
    db().commit()


def user_view(record):
    if record["role"] == "admin":
        return {"role": "admin", "name": "Administrator", "username": record["username"]}
    return {
        "role": "resident",
        "name": record["display_name"],
        "username": record["username"],
        "first": record["first_name"],
        "last": record["last_name"],
    }


def me():
    verify_jwt_in_request(optional=True)
    username = get_jwt_identity()
    if not username:
        return None
    record = one("SELECT * FROM users WHERE username=%s", (username,))
    return user_view(record) if record else None


def append_audit(action, target, result="Success"):
    username = get_jwt_identity() or "system"
    run(
        "INSERT INTO audit_log(id,logged_at,account,action,target,result,extra) "
        "VALUES(%s,%s,%s,%s,%s,%s,%s)",
        (
            secrets.token_urlsafe(18),
            time.strftime("%Y-%m-%dT%H:%M:%S"),
            username,
            action[:255],
            target[:255],
            result[:255],
            "{}",
        ),
    )
    db().commit()


def err(message, code=400):
    return jsonify(error=message), code


@app.before_request
def need_json():
    if request.method in ("POST", "PUT", "DELETE") and request.content_length and not request.is_json:
        return err("JSON required", 415)


@app.errorhandler(ValueError)
def bad(error):
    db().rollback()
    return err(str(error) or "Bad data.")


@app.errorhandler(pymysql.MySQLError)
def dberr(error):
    try:
        db().rollback()
    except Exception:
        pass
    app.logger.exception(error)
    return err("Database error. Check the server window.", 500)


@app.errorhandler(redis.exceptions.RedisError)
def rediserr(error):
    app.logger.error("Redis operation failed: %s", type(error).__name__)
    return err("A required Redis service is unavailable. Check the server configuration.", 503)


def full_name(resident):
    suffix = resident.get("suffix")
    return (
        f'{resident["firstName"]}'
        f'{" " + resident["middleName"] if resident.get("middleName") else ""}'
        f' {resident["lastName"]}'
        f'{" " + suffix if suffix and suffix != "None" else ""}'
    )


def accounts_list():
    return [
        {
            "firstName": record["first_name"],
            "lastName": record["last_name"],
            "username": record["username"],
            "displayName": record["display_name"],
        }
        for record in rows("SELECT * FROM users WHERE role='resident' ORDER BY created_at, username")
    ]


def resident_view(key, user):
    if key == "brgy4_requests":
        return [record for record in table_read(key) if str(record.get("user")).lower() == user["username"].lower()]
    if key == "brgy4_ann_views":
        return views_read(user["username"])
    if key == "brgy4_residents":
        return [
            record
            for record in table_read(key)
            if record["firstName"].lower() == user["first"].lower()
            and record["lastName"].lower() == user["last"].lower()
        ]
    if key == "brgy4_user_accounts":
        return [
            {
                "firstName": user["first"],
                "lastName": user["last"],
                "username": user["username"],
                "displayName": user["name"],
            }
        ]
    if key == "brgy4_announcements":
        return [announcement for announcement in table_read(key) if announcement.get("status") != "Draft"]
    return table_read(key)


def owner_of(name):
    record = one("SELECT username FROM users WHERE username=%s", (name,))
    return record["username"] if record else None
