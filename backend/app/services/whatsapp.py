"""Meta WhatsApp Cloud API helpers."""
import logging

import httpx

from ..config import settings
from ..models import Order, Outlet

log = logging.getLogger("whatsapp")
GRAPH = "https://graph.facebook.com/v21.0"


async def _post(phone_number_id: str, payload: dict) -> bool:
    if not settings.wa_access_token or not phone_number_id:
        log.warning("WA token or phone_number_id not configured; skipping %s", payload.get("type"))
        return False
    async with httpx.AsyncClient(timeout=10) as c:
        r = await c.post(f"{GRAPH}/{phone_number_id}/messages", json=payload,
                         headers={"Authorization": f"Bearer {settings.wa_access_token}"})
        if r.status_code >= 400:
            log.error("WA send failed %s %s", r.status_code, r.text)
            return False
        return True


def normalize_phone(p: str) -> str:
    d = "".join(ch for ch in p if ch.isdigit())
    return d if len(d) > 10 else "91" + d


async def send_text(phone_number_id: str, to: str, body: str) -> bool:
    return await _post(phone_number_id, {"messaging_product": "whatsapp", "to": to,
                                         "type": "text", "text": {"body": body, "preview_url": True}})


async def send_wa_otp(phone: str, code: str) -> bool:
    """Send a 6-digit login OTP via Meta WhatsApp Authentication template (with text fallback for sandbox)."""
    pnid = settings.wa_phone_number_id
    to = normalize_phone(phone)
    ok = await _post(pnid, {
        "messaging_product": "whatsapp",
        "to": to,
        "type": "template",
        "template": {
            "name": settings.wa_otp_template,
            "language": {"code": settings.wa_template_lang},
            "components": [
                {"type": "body", "parameters": [{"type": "text", "text": code}]},
                {"type": "button", "sub_type": "url", "index": "0", "parameters": [{"type": "text", "text": code}]},
            ],
        },
    })
    if not ok:
        ok = await send_text(
            pnid, to,
            f"Your Urban Crave sign-in code is {code}. It expires in 10 minutes. Do not share it with anyone.",
        )
    return ok


async def send_order_link(outlet: Outlet, to: str):
    link = f"{settings.public_web_url.rstrip('/')}/#/menu"
    await send_text(outlet.wa_phone_number_id or settings.wa_phone_number_id, to,
                    f"Welcome to {outlet.name}! 🍽️\nOrder fresh food here: {link}")


async def send_wa_confirmation(db, order: Order):
    """Utility template (pre-approved in Meta Business Manager): {{1}}=name {{2}}=order no {{3}}=total."""
    if not order.customer_phone:
        return
    outlet = db.get(Outlet, order.outlet_id)
    await _post((outlet.wa_phone_number_id if outlet else "") or settings.wa_phone_number_id, {
        "messaging_product": "whatsapp", "to": normalize_phone(order.customer_phone), "type": "template",
        "template": {"name": settings.wa_confirm_template, "language": {"code": settings.wa_template_lang},
                     "components": [{"type": "body", "parameters": [
                         {"type": "text", "text": order.customer_name or "Customer"},
                         {"type": "text", "text": str(order.id)[:8].upper()},
                         {"type": "text", "text": f"{float(order.total):.2f}"}]}]}})
