from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .db import SessionLocal
from .models import Outlet, SubStatus, User
from .routers import admin, auth, menu, orders, public, reports, whatsapp
from .security import decode_token
from .services.hub import hub

app = FastAPI(title="Bunty POS API")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
for r in (auth, menu, orders, reports, public, whatsapp, admin):
    app.include_router(r.router)


@app.get("/health")
def health():
    return {"ok": True}


@app.websocket("/ws")
async def ws_endpoint(ws: WebSocket, token: str):
    """Room = outlet_id from the verified JWT; clients cannot choose a room."""
    try:
        data = decode_token(token)
    except Exception:
        await ws.close(code=4401)
        return
    outlet_id = data.get("outlet_id")
    if not outlet_id:
        await ws.close(code=4403)
        return
    import uuid
    oid = uuid.UUID(outlet_id)
    with SessionLocal() as db:
        u, o = db.get(User, uuid.UUID(data["sub"])), db.get(Outlet, oid)
        if not u or not u.active or o.subscription_status == SubStatus.SUSPENDED:
            await ws.close(code=4403)
            return
    await hub.join(oid, ws)
    try:
        while True:
            await ws.receive_text()  # keepalive pings only
    except WebSocketDisconnect:
        hub.leave(oid, ws)
