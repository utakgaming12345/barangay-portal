"""Frontend page and static-file routes."""
from flask import Blueprint, send_from_directory

from .core import BASE, err

bp = Blueprint("pages", __name__)


@bp.get("/")
def root():
    return send_from_directory(BASE / "public", "login.html")


@bp.get("/<path:name>")
def files(name):
    if name.startswith("api/"):
        return err("Not found", 404)
    return send_from_directory(BASE / "public", name)
