"""Vercel Python Serverless entrypoint exposing FastAPI backend under /api/*."""
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ.setdefault("UPLOAD_DIR", "/tmp/uploads")

from app.main import app as fastapi_app  # noqa: E402


class StripApiPrefixASGI:
    """Strips the /api prefix so FastAPI routes work identically on Vercel and local Vite proxy."""

    def __init__(self, asgi_app):
        self.asgi_app = asgi_app

    async def __call__(self, scope, receive, send):
        if scope["type"] in ("http", "websocket"):
            path = scope.get("path", "")
            if path == "/api":
                scope = {**scope, "path": "/"}
            elif path.startswith("/api/"):
                scope = {**scope, "path": path[4:]}
        await self.asgi_app(scope, receive, send)


app = StripApiPrefixASGI(fastapi_app)
