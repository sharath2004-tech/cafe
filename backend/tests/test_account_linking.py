import os
import uuid

os.environ["CAFE_DATABASE_URL"] = "sqlite:///./test_linking.db"
if os.path.exists("test_linking.db"):
    os.remove("test_linking.db")

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.db import Base, SessionLocal, engine
from app.main import app
from app.models import Order, OrderStatus, OrderType, Organization, Outlet, Role, User
from app.security import hash_pin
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
        outlet = Outlet(org_id=org.id, name="Urban Crave", slug="urban-crave")
        db.add(outlet)
        db.commit()
        db.refresh(outlet)
        return outlet


def test_gmail_profile_phone_links_and_phone_otp_logs_into_same_account():
    _seed_outlet()
    # 1. Create a Gmail-style customer via email OTP
    req = client.post("/auth/email-otp/request", json={"email": "priya@gmail.com"})
    assert req.status_code == 200
    ver = client.post("/auth/email-otp/verify", json={"email": "priya@gmail.com", "code": req.json()["dev_code"], "name": "Priya"})
    assert ver.status_code == 200
    tok = ver.json()["token"]
    h = {"Authorization": f"Bearer {tok}"}

    # 2. Save phone in customer profile (10-digit format)
    prof = client.put("/public/me/profile", headers=h, json={"default_phone": "9876543210", "addresses": []})
    assert prof.status_code == 200
    me = client.get("/auth/me", headers=h).json()
    assert me["email"] == "priya@gmail.com"
    assert me["phone"] == "+919876543210"

    # 3. Log in with Phone OTP -> must resolve to the exact same Gmail account
    otp_req = client.post("/auth/otp/request", json={"phone": "+919876543210"})
    assert otp_req.status_code == 200
    otp_ver = client.post("/auth/otp/verify", json={"phone": "+919876543210", "code": otp_req.json()["dev_code"], "auto_create_customer": True})
    assert otp_ver.status_code == 200
    assert otp_ver.json()["email"] == "priya@gmail.com"
    assert otp_ver.json()["phone"] == "+919876543210"


def test_legacy_gmail_user_with_only_profile_data_phone_links_on_otp():
    outlet = _seed_outlet()
    with SessionLocal() as db:
        u = User(
            outlet_id=outlet.id,
            name="Legacy Gmail",
            username="legacy_gmail",
            email="legacy@gmail.com",
            phone=None,
            email_verified=True,
            auth_provider="google",
            pin_hash=hash_pin("1234"),
            role=Role.CUSTOMER,
            profile_data={"default_phone": "9123456789", "addresses": []},
        )
        db.add(u)
        db.commit()
        legacy_id = str(u.id)

    otp_req = client.post("/auth/otp/request", json={"phone": "+919123456789"})
    assert otp_req.status_code == 200
    otp_ver = client.post("/auth/otp/verify", json={"phone": "+919123456789", "code": otp_req.json()["dev_code"], "auto_create_customer": True})
    assert otp_ver.status_code == 200
    assert otp_ver.json()["email"] == "legacy@gmail.com"
    me = client.get("/auth/me", headers={"Authorization": f"Bearer {otp_ver.json()['token']}"}).json()
    assert me["id"] == legacy_id
    assert me["phone"] == "+919123456789"


def test_link_phone_merges_phone_only_customer_and_transfers_orders():
    outlet = _seed_outlet()
    # 1. Phone-only customer signs up via WhatsApp/Phone OTP
    otp_req = client.post("/auth/otp/request", json={"phone": "+919988776655"})
    otp_ver = client.post("/auth/otp/verify", json={"phone": "+919988776655", "code": otp_req.json()["dev_code"], "auto_create_customer": True})
    assert otp_ver.status_code == 200
    phone_me = client.get("/auth/me", headers={"Authorization": f"Bearer {otp_ver.json()['token']}"}).json()
    phone_user_id = uuid.UUID(phone_me["id"])

    # Attach an order to the phone-only customer
    order_id = uuid.uuid4()
    with SessionLocal() as db:
        db.add(Order(
            id=order_id,
            outlet_id=outlet.id,
            order_type=OrderType.ONLINE,
            source="WHATSAPP",
            status=OrderStatus.PAID,
            customer_name="Guest",
            customer_phone="+919988776655",
            created_by=phone_user_id,
            total=250,
        ))
        db.commit()

    # 2. Same person signs in with Gmail
    em_req = client.post("/auth/email-otp/request", json={"email": "arjun@gmail.com"})
    em_ver = client.post("/auth/email-otp/verify", json={"email": "arjun@gmail.com", "code": em_req.json()["dev_code"], "name": "Arjun"})
    h_gmail = {"Authorization": f"Bearer {em_ver.json()['token']}"}
    gmail_id = uuid.UUID(client.get("/auth/me", headers=h_gmail).json()["id"])

    # 3. Gmail user links the phone via OTP -> merges phone-only account & transfers order
    link_otp = client.post("/auth/otp/request", json={"phone": "+919988776655"}).json()["dev_code"]
    linked = client.post("/auth/link-phone", headers=h_gmail, json={"phone": "+919988776655", "code": link_otp})
    assert linked.status_code == 200
    assert linked.json()["email"] == "arjun@gmail.com"
    assert linked.json()["phone"] == "+919988776655"

    with SessionLocal() as db:
        assert db.get(User, phone_user_id) is None
        order = db.get(Order, order_id)
        assert order is not None and order.created_by == gmail_id

    # 4. Another Gmail user cannot steal that linked phone -> 409 Conflict
    other_req = client.post("/auth/email-otp/request", json={"email": "other@gmail.com"})
    other_ver = client.post("/auth/email-otp/verify", json={"email": "other@gmail.com", "code": other_req.json()["dev_code"], "name": "Other"})
    h_other = {"Authorization": f"Bearer {other_ver.json()['token']}"}
    steal_otp = client.post("/auth/otp/request", json={"phone": "+919988776655"}).json()["dev_code"]
    conflict = client.post("/auth/link-phone", headers=h_other, json={"phone": "+919988776655", "code": steal_otp})
    assert conflict.status_code == 409
