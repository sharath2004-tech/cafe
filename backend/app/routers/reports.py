import csv
import io
import uuid
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..models import Bill, BillStatus, DayClosing, Expense, Order, OrderItem, OrderStatus, Role, VoidLog
from ..security import Ctx, roles, tenant_ctx

router = APIRouter(tags=["reports"])
owner = roles(Role.OWNER)
staff = roles(Role.OWNER, Role.CASHIER)

EXPENSE_CATEGORIES = ["Milk", "Beans", "Packaging", "Rent", "Salary", "Other"]


def day_range(d: date):
    # Business day in IST (UTC+5:30)
    s = datetime(d.year, d.month, d.day, tzinfo=timezone(timedelta(hours=5, minutes=30)))
    return s, s + timedelta(days=1)


def paid_orders(outlet_id, start, end):
    return select(Order).where(Order.outlet_id == outlet_id, Order.status == OrderStatus.PAID,
                               Order.paid_at >= start, Order.paid_at < end)


def sales_split(db, outlet_id, start, end):
    cash = upi = total = 0.0
    n = 0
    for o in db.scalars(paid_orders(outlet_id, start, end)):
        n += 1
        total += float(o.total)
        for p in o.payments:
            if p["mode"] == "CASH":
                cash += float(p["amount"])
            else:
                upi += float(p["amount"])
    return {"orders": n, "total": round(total, 2), "cash": round(cash, 2), "upi": round(upi, 2)}


def expense_sum(db, outlet_id, d1: date, d2: date):
    legacy = float(db.scalar(select(func.coalesce(func.sum(Expense.amount), 0)).where(
        Expense.outlet_id == outlet_id, Expense.spent_on >= d1, Expense.spent_on <= d2)))
    bills_total = float(db.scalar(select(func.coalesce(func.sum(Bill.total_amount), 0)).where(
        Bill.outlet_id == outlet_id, Bill.status == BillStatus.APPROVED,
        Bill.bill_date >= d1, Bill.bill_date <= d2)))
    return round(legacy + bills_total, 2)


# ---------- Expenses ----------
@router.post("/expenses")
async def add_expense(category: str = Form(...), amount: float = Form(..., gt=0), note: str = Form(""),
                      receipt: UploadFile | None = File(None), ctx: Ctx = Depends(staff), db: Session = Depends(get_db)):
    if category not in EXPENSE_CATEGORIES:
        raise HTTPException(422, "Bad category")
    path = ""
    if receipt:
        ext = Path(receipt.filename or "").suffix.lower()
        if ext not in (".jpg", ".jpeg", ".png", ".webp"):
            raise HTTPException(422, "Receipt must be an image")
        data = await receipt.read()
        if len(data) > 5_000_000:
            raise HTTPException(413, "Image too large")
        d = Path(settings.upload_dir) / str(ctx.outlet_id)
        d.mkdir(parents=True, exist_ok=True)
        path = str(d / f"{uuid.uuid4()}{ext}")
        Path(path).write_bytes(data)
    e = Expense(outlet_id=ctx.outlet_id, category=category, amount=amount, note=note, receipt_path=path,
                user_id=ctx.user.id, spent_on=datetime.now(timezone(timedelta(hours=5, minutes=30))).date())
    db.add(e); db.commit()
    return {"id": str(e.id)}


@router.get("/expenses")
def list_expenses(day: date | None = None, ctx: Ctx = Depends(staff), db: Session = Depends(get_db)):
    day = day or date.today()
    rows = db.scalars(select(Expense).where(Expense.outlet_id == ctx.outlet_id, Expense.spent_on == day))
    return [{"id": str(e.id), "category": e.category, "amount": float(e.amount), "note": e.note,
             "has_receipt": bool(e.receipt_path)} for e in rows]


# ---------- Day-end cash tally ----------
@router.get("/day-closing/summary")
def closing_summary(day: date | None = None, ctx: Ctx = Depends(staff), db: Session = Depends(get_db)):
    day = day or date.today()
    s, e = day_range(day)
    sales = sales_split(db, ctx.outlet_id, s, e)
    cash_exp = float(db.scalar(select(func.coalesce(func.sum(Expense.amount), 0)).where(
        Expense.outlet_id == ctx.outlet_id, Expense.spent_on == day)))
    closed = db.scalar(select(DayClosing).where(DayClosing.outlet_id == ctx.outlet_id, DayClosing.business_date == day))
    return {"date": day, "cash_sales": sales["cash"], "upi_sales": sales["upi"], "cash_expenses": cash_exp,
            "already_closed": bool(closed)}


class CloseIn(BaseModel):
    day: date
    opening_cash: float = 0
    physical_cash: float
    notes: str = ""


@router.post("/day-closing")
def close_day(p: CloseIn, ctx: Ctx = Depends(staff), db: Session = Depends(get_db)):
    s = closing_summary(p.day, ctx, db)
    if s["already_closed"]:
        raise HTTPException(409, "Day already closed")
    expected = p.opening_cash + s["cash_sales"] - s["cash_expenses"]
    dc = DayClosing(outlet_id=ctx.outlet_id, business_date=p.day, opening_cash=p.opening_cash,
                    system_cash=s["cash_sales"], cash_expenses=s["cash_expenses"],
                    physical_cash=p.physical_cash, difference=round(p.physical_cash - expected, 2),
                    notes=p.notes, closed_by=ctx.user.id)
    db.add(dc); db.commit()
    return {"expected_cash": expected, "physical_cash": p.physical_cash, "difference": float(dc.difference)}


# ---------- Owner dashboard ----------
@router.get("/dashboard")
def dashboard(ctx: Ctx = Depends(owner), db: Session = Depends(get_db)):
    ist = timezone(timedelta(hours=5, minutes=30))
    today = datetime.now(ist).date()
    s, e = day_range(today)
    month_start = today.replace(day=1)
    ms, _ = day_range(month_start)
    month = sales_split(db, ctx.outlet_id, ms, e)
    top = db.execute(
        select(OrderItem.name, func.sum(OrderItem.qty).label("q"), func.sum(OrderItem.qty * OrderItem.unit_price).label("rev"))
        .join(Order, Order.id == OrderItem.order_id)
        .where(OrderItem.outlet_id == ctx.outlet_id, Order.status == OrderStatus.PAID, Order.paid_at >= s,
               Order.paid_at < e, OrderItem.is_void.is_(False))
        .group_by(OrderItem.name).order_by(func.sum(OrderItem.qty).desc()).limit(5)).all()
    voids = db.scalars(select(VoidLog).where(VoidLog.outlet_id == ctx.outlet_id, VoidLog.created_at >= s)
                       .order_by(VoidLog.created_at.desc()).limit(20))
    expenses = expense_sum(db, ctx.outlet_id, month_start, today)
    return {"today": sales_split(db, ctx.outlet_id, s, e),
            "top_items": [{"name": n, "qty": int(q), "revenue": float(r)} for n, q, r in top],
            "voids": [{"item": v.item_name, "qty": v.qty, "amount": float(v.amount), "reason": v.reason,
                       "at": v.created_at} for v in voids],
            "month": {"sales": month["total"], "expenses": expenses, "net_profit": round(month["total"] - expenses, 2)}}


@router.get("/export/sales.csv")
def export_sales(month: str, ctx: Ctx = Depends(owner), db: Session = Depends(get_db)):
    """month=YYYY-MM. GST-ready sales register (Tally-importable columns)."""
    try:
        y, m = map(int, month.split("-"))
        d1 = date(y, m, 1)
    except ValueError:
        raise HTTPException(422, "month must be YYYY-MM")
    d2 = date(y + (m == 12), (m % 12) + 1, 1)
    s, _ = day_range(d1); e, _ = day_range(d2)
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(["Date", "Voucher No", "Voucher Type", "Party", "Taxable Value", "CGST", "SGST", "Round Off", "Total", "Payment Mode"])
    for o in db.scalars(paid_orders(ctx.outlet_id, s, e).order_by(Order.paid_at)):
        taxable = float(o.subtotal - o.discount_amount)
        half = float(o.tax_amount) / 2
        modes = "+".join(sorted({p["mode"] for p in o.payments}))
        w.writerow([o.paid_at.astimezone(timezone(timedelta(hours=5, minutes=30))).strftime("%d-%m-%Y"),
                    o.bill_no, "Sales", o.customer_name or "Cash Sales", f"{taxable:.2f}", f"{half:.2f}",
                    f"{half:.2f}", f"{float(o.total) - taxable - float(o.tax_amount):.2f}", f"{float(o.total):.2f}", modes])
    buf.seek(0)
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv",
                             headers={"Content-Disposition": f"attachment; filename=sales-{month}.csv"})
