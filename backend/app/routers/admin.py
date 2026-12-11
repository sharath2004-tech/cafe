import re
import secrets
import uuid
from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import ApplicationStatus, CafeApplication, Organization, Outlet, Role, SubStatus, User
from ..security import Ctx, hash_password, hash_pin, super_admin

router = APIRouter(prefix="/admin", tags=["super-admin"])


class OnboardIn(BaseModel):
    cafe_name: str
    slug: str = Field(pattern=r"^[a-z0-9-]{3,40}$")
    gstin: str = ""
    fssai: str = ""
    paper_width: Literal[58, 80] = 80
    owner_name: str
    owner_email: str = ""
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
    owner_email = p.owner_email.strip().lower() or None
    if owner_email and db.scalar(select(User).where(User.email == owner_email)):
        raise HTTPException(409, "Owner email already in use")
    org = Organization(name=p.cafe_name)
    db.add(org); db.flush()
    o = Outlet(org_id=org.id, name=p.cafe_name, slug=p.slug, owner_email=owner_email, gstin=p.gstin, fssai=p.fssai,
               paper_width=p.paper_width, subscription_status=SubStatus.ACTIVE,
               subscription_expires_on=p.subscription_expires_on)
    db.add(o); db.flush()
    db.add(User(outlet_id=o.id, name=p.owner_name, username=p.owner_username.lower(),
                email=owner_email, email_verified=bool(owner_email), auth_provider="email_otp",
                pin_hash=hash_pin(p.owner_pin), role=Role.OWNER))
    db.commit()
    return {"outlet_id": str(o.id), "slug": o.slug, "url": f"/#/c/{o.slug}"}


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


class ApplicationIn(BaseModel):
    cafe_name: str
    owner_name: str
    owner_email: str
    owner_phone: str = ""
    city: str = ""
    table_count: int = 10


class ApplicationReviewIn(BaseModel):
    decision: Literal["APPROVED", "REJECTED"]
    temp_password: str = "Cafe@1234"


@router.post("/applications")
def submit_application(p: ApplicationIn, db: Session = Depends(get_db)):
    app_row = CafeApplication(
        cafe_name=p.cafe_name.strip(),
        owner_name=p.owner_name.strip(),
        owner_email=p.owner_email.strip().lower(),
        owner_phone=p.owner_phone.strip(),
        city=p.city.strip(),
        table_count=max(1, min(200, p.table_count)),
        status=ApplicationStatus.PENDING,
    )
    db.add(app_row)
    db.commit()
    return {"id": str(app_row.id), "status": app_row.status.value}


@router.get("/applications")
def list_applications(ctx: Ctx = Depends(super_admin), db: Session = Depends(get_db)):
    rows = db.scalars(select(CafeApplication).order_by(CafeApplication.created_at.desc())).all()
    return [
        {
            "id": str(a.id), "cafe_name": a.cafe_name, "owner_name": a.owner_name,
            "owner_email": a.owner_email, "owner_phone": a.owner_phone, "city": a.city,
            "table_count": a.table_count, "status": a.status.value, "created_at": a.created_at,
        }
        for a in rows
    ]


@router.post("/applications/{app_id}/review")
def review_application(app_id: uuid.UUID, p: ApplicationReviewIn, ctx: Ctx = Depends(super_admin), db: Session = Depends(get_db)):
    app_row = db.get(CafeApplication, app_id)
    if not app_row:
        raise HTTPException(404, "Application not found")
    app_row.status = ApplicationStatus(p.decision)
    app_row.reviewed_by = ctx.user.id
    created_slug = None
    if p.decision == "APPROVED":
        slug_base = re.sub(r"[^a-z0-9]+", "-", app_row.cafe_name.lower()).strip("-")[:32] or "cafe"
        slug = slug_base
        while db.scalar(select(Outlet).where(Outlet.slug == slug)):
            slug = f"{slug_base}-{secrets.randbelow(1000)}"
        org = Organization(name=app_row.cafe_name)
        db.add(org); db.flush()
        cafe = Outlet(
            org_id=org.id, name=app_row.cafe_name, slug=slug, owner_email=app_row.owner_email,
            city=app_row.city, phone=app_row.owner_phone, subscription_status=SubStatus.ACTIVE,
            subscription_expires_on=date.today() + timedelta(days=365),
        )
        db.add(cafe); db.flush()
        existing_owner = db.scalar(select(User).where(User.email == app_row.owner_email))
        if existing_owner:
            existing_owner.outlet_id = cafe.id
            existing_owner.role = Role.CAFE_ADMIN
            existing_owner.email_verified = True
        else:
            db.add(User(
                outlet_id=cafe.id, name=app_row.owner_name,
                username=re.sub(r"[^a-z0-9_]", "", app_row.owner_email.split("@")[0])[:30] + f"_{secrets.randbelow(999)}",
                email=app_row.owner_email, phone=app_row.owner_phone or None,
                email_verified=True, auth_provider="email_otp",
                password_hash=None, pin_hash=hash_pin("1234"),
                role=Role.CAFE_ADMIN, must_change_password=False,
            ))
        created_slug = slug
    db.commit()
    return {"ok": True, "status": app_row.status.value, "cafe_slug": created_slug}
