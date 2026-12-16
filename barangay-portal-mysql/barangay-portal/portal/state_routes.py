"""State and key-value API endpoints used by the frontend."""
import time

from flask import Blueprint, jsonify, request

from .core import (
    RESIDENT_READS,
    SETTINGS,
    SPEC,
    USERKEY,
    append_audit,
    accounts_list,
    conv,
    db,
    err,
    me,
    one,
    owner_of,
    resident_view,
    rows,
    run,
    setting_get,
    setting_set,
    table_read,
    table_write,
    v_set,
    views_read,
    view_add,
    vstatus,
)
from .otp_routes import consume_approval_grant

bp = Blueprint("state", __name__)


@bp.get("/api/state")
def state():
    user = me()
    if not user:
        return jsonify(me=None, data={})
    data = {}
    if user["role"] == "admin":
        for key in SPEC:
            data[key] = table_read(key)
        for key, name in SETTINGS.items():
            value = setting_get(name)
            if value is not None:
                data[key] = value
        data["brgy4_ann_views"] = views_read()
        data["brgy4_user_accounts"] = accounts_list()
        for record in rows("SELECT username,status FROM account_verifications"):
            data["account_verification_status_" + record["username"]] = record["status"]
    else:
        for key in (
            "brgy4_residents",
            "barangay_officials_roster",
            "brgy4_requests",
            "brgy4_user_accounts",
            "brgy4_announcements",
            "brgy4_ann_views",
        ):
            data[key] = resident_view(key, user)
        status = vstatus(user["username"])
        if status:
            data["account_verification_status_" + user["username"]] = status
    return jsonify(me=user, data=data)


@bp.get("/api/kv/<path:key>")
def kv_read(key):
    user = me()
    if not user:
        return err("Sign in required.", 401)
    match = USERKEY.match(key)
    if match:
        if user["role"] != "admin" and match.group(2).lower() != user["username"].lower():
            return err("Forbidden.", 403)
        record = one(
            "SELECT status,id_image FROM account_verifications WHERE username=%s",
            (match.group(2),),
        )
        value = (
            record["status"] if match.group(1) == "account_verification_status" else record["id_image"]
        ) if record else None
        return jsonify(value=value)
    if user["role"] != "admin" and key not in RESIDENT_READS:
        return err("Forbidden.", 403)
    if key in SPEC:
        value = resident_view(key, user) if user["role"] != "admin" else table_read(key)
        return jsonify(value=value)
    return err("Forbidden.", 403)


@bp.put("/api/kv/<path:key>")
def kv_write(key):
    user = me()
    if not user:
        return err("Sign in required.", 401)
    body = request.get_json(silent=True) or {}
    if "value" not in body:
        return err("Missing value.")
    value = body["value"]
    admin = user["role"] == "admin"
    match = USERKEY.match(key)

    if match:
        kind, owner = match.groups()
        if not admin and owner.lower() != user["username"].lower():
            return err("Forbidden.", 403)
        owner = owner_of(owner)
        if not owner:
            return err("Unknown account.", 404)
        if kind == "account_verification_status":
            if value not in ("Pending", "Verified", "Rejected", "Unverified"):
                return err("Bad status.")
            if not admin and value != "Pending":
                return err("Only the barangay office can verify accounts.", 403)
            if admin and value == "Verified" and not consume_approval_grant(
                user["username"],
                "verification",
                owner,
                str(body.get("approval_grant", "")),
            ):
                return err("Verify this account with an OTP before approving it.", 403)
            v_set(owner, status=value)
            if admin:
                append_audit("Account verification updated", owner, value)
        else:
            if not isinstance(value, str) or not value.startswith("data:image/") or len(value) > 6_000_000:
                return err("Invalid image.")
            if not admin and vstatus(owner) == "Verified":
                return err("Account already verified.", 403)
            v_set(owner, image=value)
        return jsonify(ok=True)

    if key == "brgy4_user_accounts":
        if not admin:
            return err("Forbidden.", 403)
        if not isinstance(value, list):
            return err("Bad data.")
        keep = {str(account.get("username", "")).lower() for account in value}
        for record in rows("SELECT username FROM users WHERE role='resident'"):
            if record["username"].lower() not in keep:
                run("DELETE FROM users WHERE username=%s", (record["username"],))
        db().commit()
        append_audit("Resident accounts updated", "account registry", "Updated")
        return jsonify(ok=True)

    if key in SETTINGS:
        if not admin:
            return err("Forbidden.", 403)
        if key == "brgy4_admin_contact" and setting_get(SETTINGS[key]) != value:
            if setting_get(SETTINGS[key]) and not consume_approval_grant(
                user["username"],
                "contact",
                "admin_contact",
                str(body.get("approval_grant", "")),
            ):
                return err("Verify the contact change with an OTP.", 403)
        setting_set(SETTINGS[key], value)
        if key == "brgy4_admin_contact":
            append_audit("Approver contact updated", "masked contact details", "Updated")
        return jsonify(ok=True)

    if key == "brgy4_ann_views":
        if admin:
            run("DELETE FROM announcement_views")
            for announcement_id, views in (value or {}).items():
                for view in views:
                    view_add(
                        announcement_id,
                        view.get("user"),
                        view.get("name"),
                        view.get("at"),
                    )
            db().commit()
            return jsonify(ok=True)
        for announcement_id, views in (value or {}).items():
            if any(view.get("user") == user["username"] for view in views):
                view_add(
                    announcement_id,
                    user["username"],
                    user["name"],
                    time.strftime("%Y-%m-%dT%H:%M:%S"),
                )
        db().commit()
        return jsonify(ok=True, value=views_read(user["username"]))

    if key not in SPEC:
        return err("Unknown key.", 404)
    if admin:
        if key == "brgy4_audit_log":
            return err("The audit log is managed by the server.", 403)
        if key == "brgy4_requests":
            if not isinstance(value, list):
                return err("Bad data.")
            before = {str(item["id"]): item for item in table_read(key)}
            approvals = [
                item
                for item in value
                if isinstance(item, dict)
                and item.get("status") == "Approved"
                and before.get(str(item.get("id")), {}).get("status") != "Approved"
            ]
            if approvals:
                if len(approvals) != 1 or not consume_approval_grant(
                    user["username"],
                    "request",
                    str(approvals[0].get("id")),
                    str(body.get("approval_grant", "")),
                ):
                    return err("Verify each certificate approval with an OTP.", 403)
            for item in value:
                if not isinstance(item, dict):
                    continue
                existing = before.get(str(item.get("id")))
                if (
                    item.get("status") == "Approved"
                    and approvals
                    and str(item.get("id")) == str(approvals[0].get("id"))
                ):
                    item["approvedBy"] = user["name"]
                    item["approvedAt"] = time.strftime("%Y-%m-%dT%H:%M:%S")
                elif (
                    existing
                    and existing.get("status") in ("Approved", "Completed")
                    and existing.get("approvedAt")
                ):
                    item["approvedBy"] = existing.get("approvedBy")
                    item["approvedAt"] = existing.get("approvedAt")
        if key == "brgy4_businesses":
            if not isinstance(value, list):
                return err("Bad data.")
            before = {str(item["id"]): item for item in table_read(key)}
            activations = [
                item
                for item in value
                if isinstance(item, dict)
                and item.get("status") == "Active"
                and before.get(str(item.get("id")), {}).get("status") != "Active"
            ]
            if activations and (
                len(activations) != 1
                or not consume_approval_grant(
                    user["username"],
                    "business",
                    str(activations[0].get("id")),
                    str(body.get("approval_grant", "")),
                )
            ):
                return err("Verify each business activation with an OTP.", 403)
        table_write(key, value)
        if key == "brgy4_requests" and approvals:
            append_audit("Certificate request approved", str(approvals[0]["id"]), "Approved")
            return jsonify(ok=True, value=table_read(key))
        if key == "brgy4_businesses" and activations:
            append_audit("Business registration activated", str(activations[0]["id"]), "Approved")
        else:
            append_audit("Admin updated records", key, "Updated")
        return jsonify(ok=True)

    if key == "brgy4_requests":
        if not isinstance(value, list):
            return err("Bad data.")
        username = user["username"]
        if vstatus(username) != "Verified":
            return err("Verify your account first.", 403)
        current = table_read(key)
        existing_ids = {record["id"] for record in current}
        requested_ids = {record.get("id") for record in value if isinstance(record, dict)}
        output = [
            record
            for record in current
            if str(record.get("user")).lower() != username.lower()
            or record["id"] in requested_ids
            or record.get("status") != "Request"
        ]
        next_id = max([record["id"] for record in current] + [0])
        year = time.strftime("%Y")
        for record in value:
            if isinstance(record, dict) and record.get("id") not in existing_ids:
                next_id += 1
                output.append(
                    {
                        "id": next_id,
                        "ref": f"BR4-{year}-{next_id:04d}",
                        "user": username,
                        "name": user["name"],
                        "type": record.get("type"),
                        "purpose": record.get("purpose"),
                        "qty": conv("qty", record.get("qty")),
                        "date": time.strftime("%Y-%m-%d"),
                        "status": "Request",
                        "note": "",
                    }
                )
        table_write(key, output)
        append_audit("Resident submitted certificate request", username, "Created")
        return jsonify(ok=True, value=resident_view(key, user))
    return err("Forbidden.", 403)


@bp.delete("/api/kv/<path:key>")
def kv_remove(key):
    user = me()
    match = USERKEY.match(key)
    if not user or user["role"] != "admin" or not match:
        return err("Forbidden.", 403)
    if match.group(1) == "account_verification_status":
        run("DELETE FROM account_verifications WHERE username=%s", (match.group(2),))
    else:
        run("UPDATE account_verifications SET id_image=NULL WHERE username=%s", (match.group(2),))
    db().commit()
    append_audit("Account verification data removed", match.group(2), "Updated")
    return jsonify(ok=True)
