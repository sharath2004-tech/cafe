"""Full-state sync endpoints: settings, catalog (categories/menu), tables, image uploads, and extended POS state."""
import uuid
from pathlib import Path
from typing import Any, Literal

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..models import Category, DiningTable, MenuItem, Outlet, OutletState, Role
from ..security import Ctx, roles, tenant_ctx
from ..services.storage_svc import get_storage

router = APIRouter(tags=["sync"])
staff = roles(Role.OWNER, Role.CAFE_ADMIN, Role.CASHIER, Role.CAPTAIN)
manager = roles(Role.OWNER, Role.CAFE_ADMIN, Role.CASHIER)

ALLOWED_STATE_KEYS = {
    "operators", "modifierGroups", "customers", "shifts",
    "reservations", "waitlist", "discountRules", "stockLog",
}


class SettingsIn(BaseModel):
    name: str
    address: str = ""
    phone: str = ""
    gstin: str = ""
    fssai: str = ""
    upi_id: str = ""
    paper_width: Literal[58, 80] = 80
    default_gst_rate: float = Field(5, ge=0, le=28)
    ui_settings: dict[str, Any] = {}


@router.get("/settings")
def get_settings(ctx: Ctx = Depends(tenant_ctx), db: Session = Depends(get_db)):
    o = db.get(Outlet, ctx.outlet_id)
    return {
        "name": o.name, "slug": o.slug, "address": o.address, "phone": o.phone,
        "gstin": o.gstin, "fssai": o.fssai, "upi_id": o.upi_id,
        "paper_width": o.paper_width, "default_gst_rate": float(o.default_gst_rate),
        "ui_settings": o.ui_settings or {},
    }


@router.put("/settings")
def update_settings(p: SettingsIn, ctx: Ctx = Depends(roles(Role.OWNER, Role.CAFE_ADMIN)), db: Session = Depends(get_db)):
    o = db.get(Outlet, ctx.outlet_id)
    o.name, o.address, o.phone = p.name, p.address, p.phone
    o.gstin, o.fssai, o.upi_id = p.gstin, p.fssai, p.upi_id
    o.paper_width, o.default_gst_rate = p.paper_width, p.default_gst_rate
    o.ui_settings = p.ui_settings
    db.commit()
    return {"ok": True}


@router.post("/upload")
async def upload_image(file: UploadFile = File(...), ctx: Ctx = Depends(manager)):
    import base64

    ext = Path(file.filename or "").suffix.lower()
    if ext not in (".jpg", ".jpeg", ".png", ".webp"):
        raise HTTPException(422, "Only .jpg, .png, or .webp images are supported")
    data = await file.read()
    if len(data) > 5_000_000:
        raise HTTPException(413, "Image must be under 5 MB")
    mime = file.content_type or ("image/png" if ext == ".png" else "image/webp" if ext == ".webp" else "image/jpeg")
    key = f"{ctx.outlet_id}/{uuid.uuid4()}{ext}"
    try:
        storage = get_storage()
        if storage.__class__.__name__ != "LocalDiskStorage":
            stored = storage.upload_file(key, data, mime)
            return {"url": stored.url, "storage_provider": stored.storage_provider, "object_key": stored.object_key}
    except Exception:
        pass
    # Safe persistent fallback (works on ephemeral Render Free Tier & syncs to both Web + Android APK)
    b64 = base64.b64encode(data).decode("ascii")
    return {"url": f"data:{mime};base64,{b64}", "storage_provider": "inline", "object_key": key}


class CatSync(BaseModel):
    name: str
    color: str = "#6366f1"
    sort: int = 0


class ItemSync(BaseModel):
    category_name: str
    name: str
    shortcode: str = Field(min_length=1, max_length=10)
    is_veg: bool = True
    price: float = Field(ge=0)
    tax_rate: float | None = None
    variants: list[dict] = []
    addons: list[dict] = []
    image_url: str = ""
    available: bool = True


class CatalogSyncIn(BaseModel):
    categories: list[CatSync]
    items: list[ItemSync]


@router.put("/menu/sync")
def sync_catalog(p: CatalogSyncIn, ctx: Ctx = Depends(manager), db: Session = Depends(get_db)):
    oid = ctx.outlet_id
    existing_cats = {c.name.lower(): c for c in db.scalars(select(Category).where(Category.outlet_id == oid))}
    for idx, c in enumerate(p.categories):
        row = existing_cats.get(c.name.lower())
        if not row:
            row = Category(outlet_id=oid, name=c.name, color=c.color, sort=c.sort or idx)
            db.add(row)
            db.flush()
            existing_cats[c.name.lower()] = row
        else:
            row.color, row.sort = c.color, c.sort or idx

    existing_items = {m.shortcode: m for m in db.scalars(select(MenuItem).where(MenuItem.outlet_id == oid))}
    used_codes = set()
    for idx, it in enumerate(p.items):
        base = "".join(ch for ch in it.shortcode.upper() if ch.isalnum())[:3].ljust(3, "X")
        code = base
        attempt = 0
        while code in used_codes:
            attempt += 1
            suffix = str(attempt)
            code = f"{base[:max(1, 3 - len(suffix))]}{suffix}"[:3]
            if attempt > 99:
                code = f"{(idx + attempt) % 1000:03d}"
                if code not in used_codes:
                    break
        used_codes.add(code)
        cat = existing_cats.get(it.category_name.lower())
        if not cat:
            cat = Category(outlet_id=oid, name=it.category_name or "General")
            db.add(cat)
            db.flush()
            existing_cats[cat.name.lower()] = cat
        row = existing_items.get(code)
        if not row:
            row = MenuItem(outlet_id=oid, category_id=cat.id, shortcode=code, name=it.name, price=it.price)
            db.add(row)
        row.category_id, row.name, row.is_veg = cat.id, it.name, it.is_veg
        row.price, row.tax_rate = it.price, it.tax_rate
        row.variants, row.addons = it.variants, it.addons
        row.image_url, row.available = it.image_url, it.available
    db.commit()
    return {"ok": True, "items": len(p.items)}


class TableSync(BaseModel):
    label: str
    section: str = "Main"
    seats: int = 4
    x: int = 0
    y: int = 0


@router.put("/tables/sync")
def sync_tables(tables: list[TableSync], ctx: Ctx = Depends(staff), db: Session = Depends(get_db)):
    oid = ctx.outlet_id
    rows = list(db.scalars(select(DiningTable).where(DiningTable.outlet_id == oid)))
    existing_by_norm: dict[str, DiningTable] = {}
    for r in rows:
        num = r.label.strip().lstrip("Tt").strip()
        key = f"T{num}" if num.isdigit() else r.label.strip().upper()
        # Prefer canonical T-prefixed row if both exist
        if key not in existing_by_norm or r.label.upper().startswith("T"):
            existing_by_norm[key] = r
    for t in tables:
        num = t.label.strip().lstrip("Tt").strip()
        norm_label = f"T{num}" if num.isdigit() else t.label.strip().upper()[:20]
        row = existing_by_norm.get(norm_label)
        if not row:
            row = DiningTable(outlet_id=oid, label=norm_label)
            db.add(row)
            existing_by_norm[norm_label] = row
        row.section, row.seats, row.x, row.y = t.section, t.seats, t.x, t.y
    db.commit()
    return {"ok": True}


@router.get("/state")
def get_all_state(ctx: Ctx = Depends(tenant_ctx), db: Session = Depends(get_db)):
    rows = db.scalars(select(OutletState).where(OutletState.outlet_id == ctx.outlet_id))
    return {r.key: r.data for r in rows}


class StateIn(BaseModel):
    data: Any


@router.put("/state/{key}")
def put_state(key: str, p: StateIn, ctx: Ctx = Depends(staff), db: Session = Depends(get_db)):
    if key not in ALLOWED_STATE_KEYS:
        raise HTTPException(422, f"Unsupported state key: {key}")
    row = db.scalar(select(OutletState).where(OutletState.outlet_id == ctx.outlet_id, OutletState.key == key))
    if not row:
        row = OutletState(outlet_id=ctx.outlet_id, key=key, data=p.data)
        db.add(row)
    else:
        row.data = p.data
    db.commit()
    return {"ok": True}
