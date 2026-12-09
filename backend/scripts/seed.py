"""Create first SUPER_ADMIN + a demo cafe.  Usage: python -m scripts.seed"""
from datetime import date, timedelta

from sqlalchemy import select

from app.db import SessionLocal
from app.models import Category, DiningTable, MenuItem, Organization, Outlet, Role, SubStatus, User
from app.security import hash_pin

with SessionLocal() as db:
    if not db.scalar(select(User).where(User.username == "admin")):
        db.add(User(name="Platform Admin", username="admin", pin_hash=hash_pin("123456"), role=Role.SUPER_ADMIN))
    if not db.scalar(select(Outlet).where(Outlet.slug == "demo-cafe")):
        org = Organization(name="Demo Cafe"); db.add(org); db.flush()
        o = Outlet(org_id=org.id, name="Demo Cafe", slug="demo-cafe", upi_id="demo@upi", paper_width=80,
                   subscription_status=SubStatus.ACTIVE, subscription_expires_on=date.today() + timedelta(days=30))
        db.add(o); db.flush()
        db.add(User(outlet_id=o.id, name="Owner", username="owner", pin_hash=hash_pin("1234"), role=Role.OWNER))
        db.add(User(outlet_id=o.id, name="Cashier", username="cashier", pin_hash=hash_pin("2222"), role=Role.CASHIER))
        db.add(User(outlet_id=o.id, name="Captain", username="captain", pin_hash=hash_pin("3333"), role=Role.CAPTAIN))
        hot = Category(outlet_id=o.id, name="Hot Drinks", color="#ef4444"); db.add(hot); db.flush()
        db.add(MenuItem(outlet_id=o.id, category_id=hot.id, name="Masala Chai", shortcode="MCH", price=40,
                        variants=[{"name": "Small", "price": 40}, {"name": "Large", "price": 60}], addons=[{"name": "Extra ginger", "price": 5}]))
        db.add(MenuItem(outlet_id=o.id, category_id=hot.id, name="Cappuccino", shortcode="CAP", price=120))
        for i in range(1, 9):
            db.add(DiningTable(outlet_id=o.id, label=str(i), section="Main"))
    db.commit()
    print("Seeded. admin/123456, owner/1234, cashier/2222, captain/3333 -> /demo-cafe")
