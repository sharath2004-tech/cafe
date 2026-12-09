"""Meta WhatsApp Cloud API helpers."""
import logging

import httpx

from ..config import settings
from ..models import Order, Outlet

log = logging.getLogger("whatsapp")
GRAPH = "https://graph.facebook.com/v21.0"


async def _post(phone_number_id: str, payload: dict):
    if not settings.wa_access_token:
        log.warning("WA token not configured; skipping %s", payload.get("type"))
        return
    async with httpx.AsyncClient(timeout=10) as c:
        r = await c.post(f"{GRAPH}/{phone_number_id}/messages", json=payload,
                         headers={"Authorization": f"Bearer {settings.wa_access_token}"})
        if r.status_code >= 400:
            log.error("WA send failed %s %s", r.status_code, r.text)


def normalize_phone(p: str) -> str:
    d = "".join(ch for ch in p if ch.isdigit())
    return d if len(d) > 10 else "91" + d


async def send_text(phone_number_id: str, to: str, body: str):
    await _post(phone_number_id, {"messaging_product": "whatsapp", "to": to,
                                  "type": "text", "text": {"body": body, "preview_url": True}})


async def send_order_link(outlet: Outlet, to: str):
    link = f"{settings.public_web_url}/{outlet.slug}"
    await send_text(outlet.wa_phone_number_id or settings.wa_phone_number_id, to,
                    f"Welcome to {outlet.name}! 🍽️\nOrder here: {link}")


async def send_wa_confirmation(db, order: Order):
    """Utility template (pre-approved in Meta Business Manager): {{1}}=name {{2}}=order no {{3}}=total."""
    outlet = db.get(Outlet, order.outlet_id)
    await _post(outlet.wa_phone_number_id or settings.wa_phone_number_id, {
        "messaging_product": "whatsapp", "to": normalize_phone(order.customer_phone), "type": "template",
        "template": {"name": settings.wa_confirm_template, "language": {"code": "en"},
                     "components": [{"type": "body", "parameters": [
                         {"type": "text", "text": order.customer_name or "Customer"},
                         {"type": "text", "text": str(order.id)[:8].upper()},
                         {"type": "text", "text": f"{float(order.total):.2f}"}]}]}})
