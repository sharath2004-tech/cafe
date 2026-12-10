import os
import uuid

os.environ["CAFE_DATABASE_URL"] = "sqlite:///./test.db"
if os.path.exists("test.db"):
    os.remove("test.db")

import pytest
from fastapi.testclient import TestClient

from app.db import Base, SessionLocal, engine
from app.main import app
from app.models import Organization, Outlet, Role, SubStatus, User
from app.security import hash_pin

client = TestClient(app)


def mk_outlet(slug, owner):
    with SessionLocal() as db:
        org = Organization(name=slug); db.add(org); db.flush()
        o = Outlet(org_id=org.id, name=slug, slug=slug, subscription_status=SubStatus.ACTIVE)
        db.add(o); db.flush()
        db.add(User(outlet_id=o.id, name=owner, username=owner, pin_hash=hash_pin("1234"), role=Role.OWNER))
        db.commit()


@pytest.fixture(scope="module", autouse=True)
def setup():
    Base.metadata.create_all(engine)
    mk_outlet("cafe-a", "owner_a")
    mk_outlet("cafe-b", "owner_b")
    with SessionLocal() as db:
        db.add(User(name="root", username="root", pin_hash=hash_pin("9999"), role=Role.SUPER_ADMIN)); db.commit()


def login(u, pin="1234"):
    r = client.post("/auth/login", json={"username": u, "pin": pin})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


def order(item_id, kot_id=None, **kw):
    return {"id": str(uuid.uuid4()), "items": [{"id": item_id, "name": "Tea", "qty": 2, "unit_price": 100,
            "tax_rate": 5, "kot_id": kot_id}], "kots": [{"id": kot_id, "kot_no": 1}] if kot_id else [], **kw}


def test_flow_void_reason_and_isolation():
    a, b = login("owner_a"), login("owner_b")
    iid, kid = str(uuid.uuid4()), str(uuid.uuid4())
    o = order(iid, kid, status="RUNNING")
    assert client.post("/orders/sync", json=[o], headers=a).json()[0]["ok"]
    assert client.post("/orders/sync", json=[o], headers=a).json()[0]["ok"]  # idempotent replay

    # void after KOT without reason -> rejected
    o["items"][0]["is_void"] = True
    r = client.post("/orders/sync", json=[o], headers=a).json()[0]
    assert not r["ok"] and "Reason" in r["error"]
    o["voids"] = [{"item_id": iid, "reason": "Customer left"}]
    assert client.post("/orders/sync", json=[o], headers=a).json()[0]["ok"]
    assert client.get("/dashboard", headers=a).json()["voids"][0]["reason"] == "Customer left"

    # other tenant can't see or hijack it
    assert client.get("/orders", headers=b).json() == []
    assert client.post("/orders/sync", json=[o], headers=b).json()[0]["ok"] is False


def test_settle_and_dashboard():
    a = login("owner_a")
    o = order(str(uuid.uuid4()), status="PAID", payments=[{"mode": "CASH", "amount": 100}, {"mode": "UPI", "amount": 110}])
    r = client.post("/orders/sync", json=[o], headers=a).json()[0]
    assert r["ok"], r
    d = client.get("/dashboard", headers=a).json()
    assert d["today"]["total"] == 210 and d["today"]["cash"] == 100 and d["today"]["upi"] == 110
    bad = order(str(uuid.uuid4()), status="PAID", payments=[{"mode": "CASH", "amount": 5}])
    assert not client.post("/orders/sync", json=[bad], headers=a).json()[0]["ok"]


def test_super_admin_and_suspend():
    s = login("root", "9999")
    r = client.post("/admin/outlets", headers=s, json={"cafe_name": "New", "slug": "new-cafe", "owner_name": "N",
                    "owner_username": "newowner", "owner_pin": "4321"})
    assert r.status_code == 200
    oid = r.json()["outlet_id"]
    h = login("newowner", "4321")
    assert client.get("/menu", headers=h).status_code == 200
    client.patch(f"/admin/outlets/{oid}", headers=s, json={"status": "SUSPENDED"})
    assert client.get("/menu", headers=h).status_code == 403
    assert client.get("/admin/outlets", headers=h).status_code == 403


def test_public_order_uses_server_prices_and_csv():
    a = login("owner_a")
    cat = client.post("/categories", json={"name": "Hot"}, headers=a).json()["id"]
    csvf = "category,name,shortcode,veg,price,variants\nHot,Masala Chai,MCH,Y,40,Small:40|Large:60\n"
    assert client.post("/menu-items/import-csv", files={"file": ("m.csv", csvf)}, headers=a).json()["created"] == 1
    m = client.get("/public/cafe-a/menu").json()["items"][0]
    r = client.post("/public/cafe-a/orders", json={"customer_name": "R", "customer_phone": "9999999999",
                    "lines": [{"menu_item_id": m["id"], "qty": 1, "variant": "Large"}], "pay_online": False})
    assert r.status_code == 200 and r.json()["total"] == 63  # 60 + 5% GST
    oid = r.json()["order_id"]
    acc = client.post(f"/orders/{oid}/accept", headers=a)
    assert acc.status_code == 200 and acc.json()["kot"]["kot_no"] == 2  # 1 was used by earlier test


def test_expenses_bill_capture_and_pnl():
    a = login("owner_a")
    mi = client.post("/expenses/master-items", headers=a, json={"name": "Cooking Oil", "base_unit": "ml"}).json()
    ext = client.post("/expenses/extract", headers=a, files={"file": ("bill.jpg", b"\xff\xd8\xff\xe0test", "image/jpeg")})
    assert ext.status_code == 200
    bill_id = ext.json()["id"]
    conf = client.post(f"/expenses/{bill_id}/confirm", headers=a, json={
        "vendor_name": "Metro Cash", "bill_date": "2026-12-10", "invoice_number": "INV-1",
        "cost_type": "COGS", "category": "Groceries", "subtotal": 2000, "tax_amount": 100, "total_amount": 2100,
        "payment_mode": "UPI", "line_items": [{
            "raw_text": "Sunflower Oil Tin", "master_item_id": mi["id"], "quantity": 1, "unit": "tin",
            "unit_price": 2000, "line_total": 2000, "unit_multiplier": 15000, "remember_alias": True,
        }],
    })
    assert conf.status_code == 200 and conf.json()["status"] == "APPROVED"
    items = client.get("/expenses/master-items", headers=a).json()
    assert items[0]["current_stock_qty"] == 15000
    assert client.post("/expenses/manual", headers=a, json={
        "vendor_name": "Indane", "cost_type": "OPEX", "category": "LPG Gas", "amount": 1850, "payment_mode": "CASH"
    }).status_code == 200
    s = client.get("/expenses/summary?start_date=2026-12-01&end_date=2026-12-31&total_sales=10000", headers=a).json()
    assert s["total_cogs"] == 2100 and s["total_opex"] == 1850
    assert s["food_cost_pct"] == 21.0 and s["gross_profit"] == 7900 and s["net_profit"] == 6050
