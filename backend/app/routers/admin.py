import re
import uuid
from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Organization, Outlet, Role, SubStatus, User
from ..security import Ctx, hash_pin, super_admin

router = APIRouter(prefix="/admin", tags=["super-admin"])


class OnboardIn(BaseModel):
    cafe_name: str
    slug: str = Field(pattern=r"^[a-z0-9-]{3,40}$")
    gstin: str = ""
    fssai: str = ""
    paper_width: Literal[58, 80] = 80
    owner_name: str
    owner_username: str
    owner_pin: str = Field(pattern=r"^\d{4,6}$")
    subscription_expires_on: date | None = None


class SubUpdate(BaseModel):
    status: SubStatus | None = None
    expires_on: date | None = None


@router.post("/outlets")
def onboard(p: OnboardIn, ctx: Ctx = Depends(super_admin), db: Session = Depends(get_db)):
    if db.scalar(select(Outlet).where(Outlet.slug == p.slug)):
        raise HTTPException(409, "Slug taken")
    if db.scalar(select(User).where(User.username == p.owner_username.lower())):
        raise HTTPException(409, "Username taken")
    if p.gstin and not re.fullmatch(r"\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]", p.gstin):
        raise HTTPException(422, "Invalid GSTIN")
    org = Organization(name=p.cafe_name)
    db.add(org); db.flush()
    o = Outlet(org_id=org.id, name=p.cafe_name, slug=p.slug, gstin=p.gstin, fssai=p.fssai,
               paper_width=p.paper_width, subscription_status=SubStatus.ACTIVE,
               subscription_expires_on=p.subscription_expires_on)
    db.add(o); db.flush()
    db.add(User(outlet_id=o.id, name=p.owner_name, username=p.owner_username.lower(),
                pin_hash=hash_pin(p.owner_pin), role=Role.OWNER))
    db.commit()
    return {"outlet_id": str(o.id), "url": f"/{o.slug}"}


@router.get("/outlets")
def list_outlets(ctx: Ctx = Depends(super_admin), db: Session = Depends(get_db)):
    return [{"id": str(o.id), "name": o.name, "slug": o.slug, "status": o.subscription_status,
             "expires_on": o.subscription_expires_on} for o in db.scalars(select(Outlet).order_by(Outlet.created_at.desc()))]


@router.patch("/outlets/{outlet_id}")
def update_subscription(outlet_id: uuid.UUID, p: SubUpdate, ctx: Ctx = Depends(super_admin), db: Session = Depends(get_db)):
    o = db.get(Outlet, outlet_id)
    if not o:
        raise HTTPException(404, "Not found")
    if p.status:
        o.subscription_status = p.status
    if p.expires_on:
        o.subscription_expires_on = p.expires_on
    db.commit()
    return {"ok": True}
