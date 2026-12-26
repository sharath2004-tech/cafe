import hashlib
import hmac
import time

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..models import Outlet
from ..services.whatsapp import send_order_link

router = APIRouter(prefix="/webhooks/whatsapp", tags=["whatsapp"])
_last_sent: dict[tuple, float] = {}  # simple per-customer cooldown (use Redis when scaling out)


@router.get("")
def verify(request: Request):
    q = request.query_params
    if q.get("hub.mode") == "subscribe" and q.get("hub.verify_token") == settings.wa_verify_token:
        return Response(q.get("hub.challenge", ""), media_type="text/plain")
    raise HTTPException(403, "Bad verify token")


@router.post("")
async def incoming(request: Request, db: Session = Depends(get_db)):
    raw = await request.body()
    if settings.wa_app_secret:
        sig = request.headers.get("x-hub-signature-256", "")
        want = "sha256=" + hmac.new(settings.wa_app_secret.encode(), raw, hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, want):
            raise HTTPException(403, "Bad signature")
    body = await request.json()
    for entry in body.get("entry", []):
        for ch in entry.get("changes", []):
            v = ch.get("value", {})
            pnid = v.get("metadata", {}).get("phone_number_id", "")
            outlet = db.scalar(select(Outlet).where(Outlet.wa_phone_number_id == pnid))
            if not outlet and settings.wa_phone_number_id and pnid == settings.wa_phone_number_id:
                outlet = db.scalar(select(Outlet).where(Outlet.slug == "urban-crave"))
            if not outlet:
                continue  # unknown number -> no tenant, ignore
            for m in v.get("messages", []):
                key = (outlet.id, m["from"])
                if time.time() - _last_sent.get(key, 0) < 600:
                    continue
                _last_sent[key] = time.time()
                await send_order_link(outlet, m["from"])
    return {"ok": True}  # always 200 so Meta doesn't retry-storm
