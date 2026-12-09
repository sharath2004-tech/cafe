from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Outlet, User
from ..security import Ctx, current_ctx, make_token, verify_pin

router = APIRouter(prefix="/auth", tags=["auth"])


class LoginIn(BaseModel):
    username: str
    pin: str


@router.post("/login")
def login(p: LoginIn, db: Session = Depends(get_db)):
    u = db.scalar(select(User).where(User.username == p.username.lower()))
    now = datetime.now(timezone.utc)
    if u and u.locked_until and u.locked_until.replace(tzinfo=timezone.utc) > now:
        raise HTTPException(429, "Too many attempts. Try again later.")
    if not u or not u.active or not verify_pin(p.pin, u.pin_hash):
        if u:
            u.failed_attempts += 1
            if u.failed_attempts >= 5:
                u.locked_until, u.failed_attempts = now + timedelta(minutes=5), 0
            db.commit()
        raise HTTPException(401, "Invalid username or PIN")
    u.failed_attempts = 0
    db.commit()
    outlet = db.get(Outlet, u.outlet_id) if u.outlet_id else None
    return {"token": make_token(u), "role": u.role, "name": u.name,
            "outlet": None if not outlet else {
                "id": str(outlet.id), "name": outlet.name, "slug": outlet.slug, "gstin": outlet.gstin,
                "fssai": outlet.fssai, "address": outlet.address, "phone": outlet.phone,
                "upi_id": outlet.upi_id, "paper_width": outlet.paper_width,
                "default_gst_rate": float(outlet.default_gst_rate)}}


@router.get("/me")
def me(ctx: Ctx = Depends(current_ctx)):
    return {"id": str(ctx.user.id), "name": ctx.user.name, "role": ctx.user.role}
