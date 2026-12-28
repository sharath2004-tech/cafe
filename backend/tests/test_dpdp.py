import os
import uuid

os.environ["CAFE_DATABASE_URL"] = "sqlite:///./test_dpdp.db"
if os.path.exists("test_dpdp.db"):
    os.remove("test_dpdp.db")

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.db import Base, SessionLocal, engine
from app.main import app
from app.models import Order, OrderStatus, OrderType, Organization, Outlet, User
from app.services import authkit

client = TestClient(app)
Base.metadata.create_all(engine)


def setup_function(_):
    authkit._hits.clear()


def _seed_outlet() -> Outlet:
    with SessionLocal() as db:
        outlet = db.scalar(select(Outlet).where(Outlet.slug == "urban-crave"))
        if outlet:
            return outlet
        org = Organization(name="Urban Crave")
        db.add(org)
        db.flush()
        outlet = Outlet(org_id=org.id, name="Urban Crave", slug="urban-crave", fssai="13625008000330")
        db.add(outlet)
        db.commit()
        db.refresh(outlet)
        return outlet


def test_dpdp_consent_export_and_gst_safe_account_deletion():
    outlet = _seed_outlet()

    # 1. Customer signs in
    req = client.post("/auth/email-otp/request", json={"email": "dpdp_user@gmail.com"})
    ver = client.post(
        "/auth/email-otp/verify",
        json={"email": "dpdp_user@gmail.com", "code": req.json()["dev_code"], "name": "Ananya"},
    )
    assert ver.status_code == 200
    h = {"Authorization": f"Bearer {ver.json()['token']}"}
    user_id = uuid.UUID(client.get("/auth/me", headers=h).json()["id"])

    # 2. Record explicit DPDP consent
    c = client.post(
        "/auth/me/consent",
        headers=h,
        json={"consent_version": "2026-12-dpdp-v1", "accepted": True, "whatsapp_opt_in": False},
    )
    assert c.status_code == 200
    assert c.json()["consent_accepted"] is True
    assert c.json()["whatsapp_opt_in"] is False

    # 3. Create an order with PII
    order_id = uuid.uuid4()
    with SessionLocal() as db:
        db.add(
            Order(
                id=order_id,
                outlet_id=outlet.id,
                order_type=OrderType.ONLINE,
                source="WEB",
                status=OrderStatus.PAID,
                customer_name="Ananya",
                customer_phone="+919876543210",
                delivery_address="Near Vivekananda Statue, Nalgonda",
                created_by=user_id,
                total=525,
                tax_amount=25,
            )
        )
        db.commit()

    # 4. Export data (DPDP Section 11)
    exp = client.get("/auth/me/export", headers=h)
    assert exp.status_code == 200
    data = exp.json()
    assert data["account"]["email"] == "dpdp_user@gmail.com"
    assert data["consent"]["version"] == "2026-12-dpdp-v1"
    assert len(data["orders"]) == 1 and data["orders"][0]["total"] == 525.0

    # 5. Delete account (DPDP Erasure + Play Store) -> user deleted, order PII anonymized, GST totals preserved
    d = client.delete("/auth/me", headers=h)
    assert d.status_code == 200 and d.json()["status"] == "account_deleted"
    assert client.get("/auth/me", headers=h).status_code == 401

    with SessionLocal() as db:
        assert db.get(User, user_id) is None
        order = db.get(Order, order_id)
        assert order is not None
        assert order.customer_name == "Deleted User"
        assert order.customer_phone == ""
        assert order.delivery_address == ""
        assert order.created_by is None
        assert float(order.total) == 525.0
        assert float(order.tax_amount) == 25.0
