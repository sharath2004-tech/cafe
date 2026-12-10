from datetime import date, datetime, timedelta, timezone

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..models import Organization, Outlet, Role, SubStatus, User
from ..security import Ctx, current_ctx, hash_pin, make_token, verify_pin

router = APIRouter(prefix="/auth", tags=["auth"])


def _auth_payload(u: User, db: Session) -> dict:
    outlet = db.get(Outlet, u.outlet_id) if u.outlet_id else None
    return {
        "token": make_token(u),
        "role": u.role,
        "name": u.name,
        "email": u.email,
        "outlet": None if not outlet else {
            "id": str(outlet.id), "name": outlet.name, "slug": outlet.slug, "gstin": outlet.gstin,
            "fssai": outlet.fssai, "address": outlet.address, "phone": outlet.phone,
            "upi_id": outlet.upi_id, "paper_width": outlet.paper_width,
            "default_gst_rate": float(outlet.default_gst_rate),
        },
    }


class LoginIn(BaseModel):
    username: str  # accepts username OR email (e.g. Gmail)
    pin: str


@router.post("/login")
def login(p: LoginIn, db: Session = Depends(get_db)):
    ident = p.username.strip().lower()
    u = db.scalar(select(User).where(or_(User.username == ident, User.email == ident)))
    now = datetime.now(timezone.utc)
    if u and u.locked_until and u.locked_until.replace(tzinfo=timezone.utc) > now:
        raise HTTPException(429, "Too many attempts. Try again later.")
    if not u or not u.active or not verify_pin(p.pin, u.pin_hash):
        if u:
            u.failed_attempts += 1
            if u.failed_attempts >= 5:
                u.locked_until, u.failed_attempts = now + timedelta(minutes=5), 0
            db.commit()
        raise HTTPException(401, "Invalid email/username or PIN")
    u.failed_attempts = 0
    db.commit()
    return _auth_payload(u, db)


class GoogleIn(BaseModel):
    id_token: str
    cafe_name: str | None = None


async def _verify_google_token(id_token: str) -> dict:
    async with httpx.AsyncClient(timeout=10) as c:
        r = await c.get("https://oauth2.googleapis.com/tokeninfo", params={"id_token": id_token})
    if r.status_code != 200:
        raise HTTPException(401, "Invalid Google token")
    info = r.json()
    if info.get("email_verified") != "true" or not info.get("email"):
        raise HTTPException(401, "Google account email is not verified")
    if settings.google_client_id and info.get("aud") != settings.google_client_id:
        raise HTTPException(401, "Google token audience mismatch")
    return info


@router.post("/google")
async def google_login(p: GoogleIn, db: Session = Depends(get_db)):
    info = await _verify_google_token(p.id_token)
    email = info["email"].strip().lower()
    name = (info.get("name") or email.split("@")[0]).strip()
    u = db.scalar(select(User).where(User.email == email))
    if not u:
        if not p.cafe_name:
            return {"needs_onboarding": True, "email": email, "name": name}
        slug_base = "".join(ch if ch.isalnum() else "-" for ch in p.cafe_name.lower()).strip("-")[:32] or "cafe"
        slug = slug_base
        if db.scalar(select(Outlet).where(Outlet.slug == slug)):
            slug = f"{slug_base}-{int(datetime.now(timezone.utc).timestamp()) % 10000}"
        org = Organization(name=p.cafe_name.strip())
        db.add(org)
        db.flush()
        outlet = Outlet(
            org_id=org.id, name=p.cafe_name.strip(), slug=slug,
            subscription_status=SubStatus.TRIAL,
            subscription_expires_on=date.today() + timedelta(days=14),
        )
        db.add(outlet)
        db.flush()
        uname = email.split("@")[0][:40]
        if db.scalar(select(User).where(User.username == uname)):
            uname = f"{uname}_{int(datetime.now(timezone.utc).timestamp()) % 1000}"
        u = User(
            outlet_id=outlet.id, name=name, username=uname, email=email,
            auth_provider="google", pin_hash=hash_pin("0000"), role=Role.OWNER,
        )
        db.add(u)
        db.commit()
    if not u.active:
        raise HTTPException(403, "User disabled")
    return _auth_payload(u, db)


@router.get("/me")
def me(ctx: Ctx = Depends(current_ctx)):
    return {"id": str(ctx.user.id), "name": ctx.user.name, "email": ctx.user.email, "role": ctx.user.role}
