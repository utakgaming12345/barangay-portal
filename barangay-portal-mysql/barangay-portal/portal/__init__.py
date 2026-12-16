from .core import CFG, app, init_db
from . import auth_routes, otp_routes, page_routes, state_routes

app.register_blueprint(auth_routes.bp)
app.register_blueprint(otp_routes.bp)
app.register_blueprint(state_routes.bp)
app.register_blueprint(page_routes.bp)

__all__ = ["CFG", "app", "init_db"]
