from contextlib import asynccontextmanager

from pathlib import Path
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .config import settings
from .db import SessionLocal
from .models import Outlet, SubStatus, User
from .routers import admin, auth, bills, kds, menu, orders, public, reports, sync_state, whatsapp
from .security import decode_token
from .services.hub import hub

@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        from scripts.seed import seed_initial_data
        seed_initial_data()
    except Exception as exc:
        print(f"Startup seed skipped: {exc}")
    yield


app = FastAPI(title="Urban Crave POS API", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
for r in (auth, menu, orders, reports, public, whatsapp, admin, sync_state, bills, kds):
    app.include_router(r.router)

upload_path = Path(settings.upload_dir)
try:
    upload_path.mkdir(parents=True, exist_ok=True)
except OSError:
    upload_path = Path("/tmp/uploads")
    upload_path.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(upload_path)), name="uploads")


@app.api_route("/health", methods=["GET", "HEAD"])
def health():
    return {"ok": True}


@app.websocket("/ws")
async def ws_endpoint(ws: WebSocket, token: str):
    """Room = outlet_id from the verified JWT; clients cannot choose a room."""
    try:
        data = decode_token(token)
    except Exception:
        await ws.accept()
        await ws.close(code=4401)
        return
    import uuid
    with SessionLocal() as db:
        u = db.get(User, uuid.UUID(data["sub"]))
        if not u or not u.active or not u.outlet_id:
            await ws.accept()
            await ws.close(code=4401)
            return
        oid = u.outlet_id
        o = db.get(Outlet, oid)
        if not o:
            await ws.accept()
            await ws.close(code=4401)
            return
        if o.subscription_status == SubStatus.SUSPENDED:
            await ws.accept()
            await ws.close(code=4403)
            return
    await hub.join(oid, ws)
    try:
        while True:
            await ws.receive_text()  # keepalive pings only
    except WebSocketDisconnect:
        hub.leave(oid, ws)
