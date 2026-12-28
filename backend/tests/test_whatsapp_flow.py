import os
import uuid
from unittest.mock import AsyncMock, patch

os.environ["CAFE_DATABASE_URL"] = "sqlite:///./test_wa_flow.db"
if os.path.exists("test_wa_flow.db"):
    os.remove("test_wa_flow.db")

from fastapi.testclient import TestClient
from sqlalchemy import select

from app.db import Base, SessionLocal, engine
from app.main import app
from app.models import Category, MenuItem, Order, Organization, Outlet, OutletState
from app.routers import whatsapp as wa_router

client = TestClient(app)
Base.metadata.create_all(engine)


def _seed_menu():
    with SessionLocal() as db:
        outlet = db.scalar(select(Outlet).where(Outlet.slug == "urban-crave"))
        if not outlet:
            org = Organization(name="Urban Crave")
            db.add(org)
            db.flush()
            outlet = Outlet(
                org_id=org.id,
                name="Urban Crave",
                slug="urban-crave",
                wa_phone_number_id="1557252080809352",
                upi_id="urbancrave@upi",
            )
            db.add(outlet)
            db.flush()
        cat = db.scalar(select(Category).where(Category.outlet_id == outlet.id))
        if not cat:
            cat = Category(outlet_id=outlet.id, name="Pizzas", sort=1)
            db.add(cat)
            db.flush()
        item = db.scalar(select(MenuItem).where(MenuItem.outlet_id == outlet.id))
        if not item:
            item = MenuItem(
                outlet_id=outlet.id,
                category_id=cat.id,
                name="Margherita Pizza",
                shortcode="MP1",
                is_veg=True,
                price=299,
                available=True,
            )
            db.add(item)
            db.commit()
            db.refresh(item)
        return outlet.id, str(cat.id), str(item.id)


def _wa_payload(sender: str, msg: dict):
    return {
        "entry": [{
            "changes": [{
                "value": {
                    "metadata": {"phone_number_id": "1557252080809352"},
                    "contacts": [{"wa_id": sender, "profile": {"name": "Ranjith"}}],
                    "messages": [{"from": sender, **msg}],
                }
            }]
        }]
    }


def test_whatsapp_full_order_and_table_booking_flow():
    outlet_id, cat_id, item_id = _seed_menu()
    wa_router._sessions.clear()
    wa_router._outlet_cache.clear()
    wa_router._menu_cache.clear()
    sender = "917659889283"

    sent_payloads = []

    async def fake_post(pnid, payload):
        sent_payloads.append(payload)
        return True

    with patch("app.services.whatsapp._post", side_effect=fake_post):
        # 1. Order flow: hi -> Order Food -> Category -> Add item -> Checkout -> Takeaway -> Pay at Cafe
        steps = [
            {"type": "text", "text": {"body": "hi"}},
            {"type": "interactive", "interactive": {"button_reply": {"id": "act:order"}}},
            {"type": "interactive", "interactive": {"list_reply": {"id": f"cat:{cat_id}:0"}}},
            {"type": "interactive", "interactive": {"list_reply": {"id": f"add:{item_id}"}}},
            {"type": "interactive", "interactive": {"button_reply": {"id": "act:checkout"}}},
            {"type": "interactive", "interactive": {"button_reply": {"id": "ord:TAKEAWAY"}}},
            {"type": "interactive", "interactive": {"button_reply": {"id": "pay:COD"}}},
        ]
        for step in steps:
            r = client.post("/webhooks/whatsapp", json=_wa_payload(sender, step))
            assert r.status_code == 200

        # Confirm final order confirmation text was sent!
        assert any("Order Received!" in str(p) for p in sent_payloads)

        with SessionLocal() as db:
            orders = list(db.scalars(select(Order).where(Order.outlet_id == outlet_id, Order.source == "WHATSAPP")))
            assert len(orders) == 1
            assert float(orders[0].subtotal) == 299.0
            assert float(orders[0].tax_amount) > 0
            assert float(orders[0].total) > 299.0

        # 2. Table booking flow: Book a Table -> Date -> Time -> Guests
        sent_payloads.clear()
        booking_steps = [
            {"type": "interactive", "interactive": {"button_reply": {"id": "act:book"}}},
            {"type": "interactive", "interactive": {"button_reply": {"id": "bdate:2026-12-29"}}},
            {"type": "interactive", "interactive": {"list_reply": {"id": "btime:19:00"}}},
            {"type": "interactive", "interactive": {"list_reply": {"id": "bguests:4"}}},
        ]
        for step in booking_steps:
            r = client.post("/webhooks/whatsapp", json=_wa_payload(sender, step))
            assert r.status_code == 200

        assert any("Table Reserved" in str(p) for p in sent_payloads)
        with SessionLocal() as db:
            st = db.scalar(select(OutletState).where(OutletState.outlet_id == outlet_id, OutletState.key == "reservations"))
            assert st is not None and isinstance(st.data, list) and len(st.data) == 1
            assert st.data[0]["partySize"] == 4
