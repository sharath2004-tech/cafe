import csv
import io
import uuid

from fastapi import APIRouter, Depends, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import Category, DiningTable, MenuItem, Role, User
from ..security import Ctx, hash_pin, roles, tenant_ctx

router = APIRouter(tags=["menu"])
owner_only = roles(Role.OWNER)

PALETTE = ["#ef4444", "#f59e0b", "#10b981", "#3b82f6", "#8b5cf6", "#ec4899", "#14b8a6", "#f97316"]


class CategoryIn(BaseModel):
    name: str
    color: str = "#6366f1"
    sort: int = 0


class ItemIn(BaseModel):
    category_id: uuid.UUID
    name: str
    description: str = ""
    shortcode: str = Field(min_length=3, max_length=3)
    is_veg: bool = True
    price: float = Field(ge=0)
    tax_rate: float | None = Field(default=None, ge=0, le=28)
    variants: list[dict] = []
    addons: list[dict] = []
    available: bool = True


class TableIn(BaseModel):
    label: str
    section: str = "Main"
    seats: int = 4
    x: int = 0
    y: int = 0


class StaffIn(BaseModel):
    name: str
    username: str
    pin: str = Field(pattern=r"^\d{4,6}$")
    role: Role


def row(m, *cols):
    return {c: (str(getattr(m, c)) if isinstance(getattr(m, c), uuid.UUID) else getattr(m, c)) for c in cols}


@router.get("/menu")
def full_menu(ctx: Ctx = Depends(tenant_ctx), db: Session = Depends(get_db)):
    cats = db.scalars(select(Category).where(Category.outlet_id == ctx.outlet_id).order_by(Category.sort, Category.name))
    items = db.scalars(select(MenuItem).where(MenuItem.outlet_id == ctx.outlet_id))
    return {"categories": [row(c, "id", "name", "color", "sort") for c in cats],
            "items": [row(i, "id", "category_id", "name", "description", "shortcode", "is_veg",
                          "variants", "addons", "image_url", "available") | {
                          "price": float(i.price),
                          "tax_rate": float(i.tax_rate) if i.tax_rate is not None else None,
                      } for i in items]}


@router.post("/categories")
def add_category(p: CategoryIn, ctx: Ctx = Depends(owner_only), db: Session = Depends(get_db)):
    c = Category(outlet_id=ctx.outlet_id, **p.model_dump())
    db.add(c); db.commit()
    return row(c, "id", "name", "color")


@router.post("/menu-items")
def add_item(p: ItemIn, ctx: Ctx = Depends(owner_only), db: Session = Depends(get_db)):
    cat = db.get(Category, p.category_id)
    if not cat or cat.outlet_id != ctx.outlet_id:
        raise HTTPException(404, "Category not found")
    i = MenuItem(outlet_id=ctx.outlet_id, **p.model_dump() | {"shortcode": p.shortcode.upper()})
    db.add(i); db.commit()
    return row(i, "id")


@router.put("/menu-items/{item_id}")
def edit_item(item_id: uuid.UUID, p: ItemIn, ctx: Ctx = Depends(owner_only), db: Session = Depends(get_db)):
    i = db.get(MenuItem, item_id)
    if not i or i.outlet_id != ctx.outlet_id:
        raise HTTPException(404, "Item not found")
    for k, v in p.model_dump().items():
        setattr(i, k, v.upper() if k == "shortcode" else v)
    db.commit()
    return row(i, "id")


@router.post("/menu-items/import-csv")
async def import_csv(file: UploadFile, ctx: Ctx = Depends(owner_only), db: Session = Depends(get_db)):
    """CSV columns: category,name,shortcode,veg(Y/N),price,tax_rate(optional),variants(optional 'Small:100|Large:150'),addons('Cheese:20|...')
    All-or-nothing: any invalid row aborts the import and returns row errors."""
    text = (await file.read()).decode("utf-8-sig")
    rows = list(csv.DictReader(io.StringIO(text)))
    cats = {c.name.lower(): c for c in db.scalars(select(Category).where(Category.outlet_id == ctx.outlet_id))}
    codes = {m.shortcode for m in db.scalars(select(MenuItem).where(MenuItem.outlet_id == ctx.outlet_id))}
    errors, created = [], 0

    def parse_opts(s):
        out = []
        for part in filter(None, (s or "").split("|")):
            n, _, pr = part.partition(":")
            out.append({"name": n.strip(), "price": float(pr or 0)})
        return out

    for ln, r in enumerate(rows, start=2):
        try:
            r = {k.strip().lower(): (v or "").strip() for k, v in r.items() if k}
            code = r["shortcode"].upper()
            if len(code) != 3:
                raise ValueError("shortcode must be 3 letters")
            if code in codes:
                raise ValueError(f"duplicate shortcode {code}")
            cat = cats.get(r["category"].lower())
            if not cat:
                cat = Category(outlet_id=ctx.outlet_id, name=r["category"], color=PALETTE[len(cats) % len(PALETTE)])
                db.add(cat); db.flush(); cats[cat.name.lower()] = cat
            db.add(MenuItem(outlet_id=ctx.outlet_id, category_id=cat.id, name=r["name"], shortcode=code,
                            is_veg=r.get("veg", "Y").upper().startswith("Y"), price=float(r["price"]),
                            tax_rate=float(r["tax_rate"]) if r.get("tax_rate") else None,
                            variants=parse_opts(r.get("variants")), addons=parse_opts(r.get("addons"))))
            codes.add(code); created += 1
        except (KeyError, ValueError) as e:
            errors.append({"line": ln, "error": str(e)})
    if errors:
        db.rollback()
        raise HTTPException(422, {"message": "Import aborted", "errors": errors[:50]})
    db.commit()
    return {"created": created}


@router.get("/tables")
def list_tables(ctx: Ctx = Depends(tenant_ctx), db: Session = Depends(get_db)):
    return [row(t, "id", "label", "section", "seats", "x", "y")
            for t in db.scalars(select(DiningTable).where(DiningTable.outlet_id == ctx.outlet_id))]


@router.post("/tables")
def add_table(p: TableIn, ctx: Ctx = Depends(owner_only), db: Session = Depends(get_db)):
    t = DiningTable(outlet_id=ctx.outlet_id, **p.model_dump())
    db.add(t); db.commit()
    return row(t, "id", "label")


@router.post("/staff")
def add_staff(p: StaffIn, ctx: Ctx = Depends(owner_only), db: Session = Depends(get_db)):
    if p.role in (Role.SUPER_ADMIN, Role.OWNER):
        raise HTTPException(403, "Cannot create this role")
    if db.scalar(select(User).where(User.username == p.username.lower())):
        raise HTTPException(409, "Username taken")
    u = User(outlet_id=ctx.outlet_id, name=p.name, username=p.username.lower(), pin_hash=hash_pin(p.pin), role=p.role)
    db.add(u); db.commit()
    return row(u, "id", "username")
