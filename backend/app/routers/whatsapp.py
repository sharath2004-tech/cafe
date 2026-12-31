"""Meta WhatsApp Cloud API webhook: interactive food ordering + table booking inside WhatsApp chat."""
import hashlib
import hmac
import time
import uuid
from datetime import datetime, timedelta, timezone
from urllib.parse import quote

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..models import Category, MenuItem, Order, OrderItem, OrderStatus, OrderType, Outlet, OutletState
from ..services.gst import compute_totals
from ..services.hub import hub
from ..services.identity import find_user_by_phone, normalize_e164
from ..services.whatsapp import send_buttons, send_list, send_order_link, send_text

router = APIRouter(prefix="/webhooks/whatsapp", tags=["whatsapp"])

# Per-(outlet_id, customer_phone) conversational state (expires after 30 min idle)
_sessions: dict[tuple, dict] = {}
_opted_out_phones: set[str] = set()
_seen_msg_ids: dict[str, float] = {}
SESSION_TTL = 1800
MSG_DEDUPE_TTL = 3600
MAX_MSG_AGE_SEC = 120

# Short 60s in-memory cache for outlet & menu reads so browsing replies need 0 DB round-trips
CACHE_TTL = 60.0
_outlet_cache: dict[str, tuple[float, dict]] = {}
_menu_cache: dict[uuid.UUID, tuple[float, dict]] = {}


def _resolve_outlet_cached(db: Session, pnid: str) -> dict | None:
    now_ts = time.time()
    cached = _outlet_cache.get(pnid)
    if cached and now_ts - cached[0] < CACHE_TTL:
        return cached[1]
    outlet = db.scalar(select(Outlet).where(Outlet.wa_phone_number_id == pnid)) if pnid else None
    env_pnid = (settings.wa_phone_number_id or "").strip()
    if not outlet and (not env_pnid or pnid == env_pnid):
        outlet = (
            db.scalar(select(Outlet).where(Outlet.slug == "urban-crave"))
            or db.scalar(select(Outlet).order_by(Outlet.created_at.asc()))
        )
    if not outlet:
        return None
    snap = {
        "id": outlet.id,
        "name": outlet.name,
        "slug": outlet.slug,
        "upi_id": outlet.upi_id or "",
        "wa_phone_number_id": outlet.wa_phone_number_id or "",
        "default_gst_rate": float(outlet.default_gst_rate or 5),
    }
    _outlet_cache[pnid] = (now_ts, snap)
    return snap


def _get_menu_cached(db: Session, outlet_id: uuid.UUID) -> dict:
    now_ts = time.time()
    cached = _menu_cache.get(outlet_id)
    if cached and now_ts - cached[0] < CACHE_TTL:
        return cached[1]
    cats = list(
        db.scalars(
            select(Category)
            .where(Category.outlet_id == outlet_id)
            .order_by(Category.sort, Category.name)
        )
    )
    items = list(
        db.scalars(
            select(MenuItem)
            .where(MenuItem.outlet_id == outlet_id, MenuItem.available.is_(True))
            .order_by(MenuItem.name)
        )
    )
    cat_list = [{"id": str(c.id), "name": c.name} for c in cats]
    cat_names = {str(c.id): c.name for c in cats}
    items_by_cat: dict[str, list[dict]] = {}
    items_by_id: dict[str, dict] = {}
    for it in items:
        row = {
            "id": str(it.id),
            "category_id": str(it.category_id),
            "name": it.name,
            "description": it.description or "",
            "is_veg": bool(it.is_veg),
            "price": float(it.price),
        }
        items_by_cat.setdefault(row["category_id"], []).append(row)
        items_by_id[row["id"]] = row
    snap = {
        "categories": cat_list,
        "cat_names": cat_names,
        "items_by_cat": items_by_cat,
        "items_by_id": items_by_id,
    }
    _menu_cache[outlet_id] = (now_ts, snap)
    return snap

IST = timezone(timedelta(hours=5, minutes=30))
TIME_SLOTS = [
    ("12:00", "12:00 PM"),
    ("13:00", "1:00 PM"),
    ("14:00", "2:00 PM"),
    ("18:00", "6:00 PM"),
    ("19:00", "7:00 PM"),
    ("20:00", "8:00 PM"),
    ("21:00", "9:00 PM"),
    ("22:00", "10:00 PM"),
]


def _get_sess(key: tuple) -> dict:
    s = _sessions.get(key)
    now_ts = time.time()
    if not s or now_ts - s.get("ts", 0) > SESSION_TTL:
        s = {"step": "idle", "cart": {}, "booking": {}, "ts": now_ts}
        _sessions[key] = s
    else:
        s["ts"] = now_ts
    return s


def _cart_summary(cart: dict[str, dict]) -> tuple[str, float, int]:
    lines = []
    sub = 0.0
    qty_total = 0
    for item in cart.values():
        line_total = item["price"] * item["qty"]
        sub += line_total
        qty_total += item["qty"]
        lines.append(f"• {item['qty']}× {item['name']} — ₹{int(round(line_total))}")
    return "\n".join(lines), sub, qty_total


async def _send_welcome(pnid: str, to: str, outlet: dict | Outlet, guest_name: str):
    name = outlet["name"] if isinstance(outlet, dict) else outlet.name
    greeting = f"Hi {guest_name}! " if guest_name else "Hi! "
    await send_buttons(
        pnid,
        to,
        f"{greeting}Welcome to *{name}* 🍕☕\nHow can we help you today?",
        [
            ("act:order", "🍽️ Order Food"),
            ("act:book", "📅 Book a Table"),
            ("act:web", "🌐 Open Menu"),
        ],
        header=name,
        footer="Reply 'hi' anytime to restart",
    )


async def _send_categories(db: Session, pnid: str, to: str, outlet: dict):
    cats = _get_menu_cached(db, outlet["id"])["categories"]
    if not cats:
        await send_text(pnid, to, f"Our menu is being updated. Visit {settings.public_web_url.rstrip('/')}/#/menu")
        return
    rows = [
        {"id": f"cat:{c['id']}:0", "title": c["name"][:24], "description": "Tap to view dishes"}
        for c in cats[:10]
    ]
    await send_list(
        pnid,
        to,
        "Choose a category to browse our fresh dishes:",
        "View Categories",
        [{"title": "Menu Categories", "rows": rows}],
        header=f"{outlet['name']} Menu",
    )


async def _send_category_items(db: Session, pnid: str, to: str, outlet: dict, cat_id: str, page: int = 0):
    menu_data = _get_menu_cached(db, outlet["id"])
    cat_name = menu_data["cat_names"].get(cat_id)
    items = menu_data["items_by_cat"].get(cat_id, [])
    if not items:
        await send_text(pnid, to, "No dishes available in this category right now.")
        await _send_categories(db, pnid, to, outlet)
        return

    page_size = 9 if len(items) > 10 else 10
    start = page * page_size
    chunk = items[start : start + page_size]
    rows = []
    for it in chunk:
        veg_dot = "🟢" if it["is_veg"] else "🔴"
        desc = (it["description"] or "Freshly prepared")[:60]
        rows.append({
            "id": f"add:{it['id']}",
            "title": f"{veg_dot} {it['name']}"[:24],
            "description": f"₹{int(round(it['price']))} · {desc}"[:72],
        })
    if start + page_size < len(items):
        rows.append({
            "id": f"cat:{cat_id}:{page + 1}",
            "title": "➡️ More dishes…",
            "description": f"View remaining {len(items) - (start + page_size)} items",
        })
    await send_list(
        pnid,
        to,
        f"Select a dish from *{cat_name or 'Menu'}* to add to your basket:",
        "Select Dish",
        [{"title": (cat_name or "Dishes")[:24], "rows": rows}],
        header=cat_name or outlet["name"],
    )


async def _send_cart_actions(pnid: str, to: str, sess: dict, added_name: str = ""):
    summary, sub, qty = _cart_summary(sess["cart"])
    prefix = f"Added *{added_name}*! ✅\n\n" if added_name else ""
    body = f"{prefix}*Your Basket ({qty} {'item' if qty == 1 else 'items'}):*\n{summary}\n\nSubtotal: *₹{int(round(sub))}* (+ GST)"
    await send_buttons(
        pnid,
        to,
        body,
        [
            ("act:order", "➕ Add More"),
            ("act:checkout", f"✅ Checkout ₹{int(round(sub))}"[:20]),
            ("act:clear", "🗑️ Clear Cart"),
        ],
    )


async def _finalize_wa_order(
    db: Session,
    pnid: str,
    to: str,
    outlet: Outlet,
    sess: dict,
    guest_name: str,
    payment_method: str,
):
    cart = sess.get("cart") or {}
    if not cart:
        await _send_welcome(pnid, to, outlet, guest_name)
        return

    order_type_str = sess.get("order_type", "TAKEAWAY")
    if order_type_str == "DELIVERY":
        order_type = OrderType.ONLINE
    elif order_type_str in OrderType.__members__:
        order_type = OrderType[order_type_str]
    else:
        order_type = OrderType.TAKEAWAY
    delivery_address = sess.get("delivery_address", "")

    order_items: list[OrderItem] = []
    calc_lines = []
    for item_id_str, entry in cart.items():
        mi = db.get(MenuItem, uuid.UUID(item_id_str))
        if not mi or mi.outlet_id != outlet.id or not mi.available:
            continue
        unit_price = float(mi.price)
        tax_rate = float(mi.tax_rate) if mi.tax_rate is not None else float(outlet.default_gst_rate or 5)
        calc_lines.append({"unit_price": unit_price, "qty": entry["qty"], "tax_rate": tax_rate})
        order_items.append(
            OrderItem(
                id=uuid.uuid4(),
                outlet_id=outlet.id,
                menu_item_id=mi.id,
                name=mi.name,
                qty=entry["qty"],
                unit_price=unit_price,
                tax_rate=tax_rate,
            )
        )

    if not order_items:
        await send_text(pnid, to, "Sorry, those items are no longer available. Reply *hi* to browse the menu.")
        sess["cart"] = {}
        sess["step"] = "idle"
        return

    totals = compute_totals(calc_lines, "FLAT", 0)
    customer_phone = normalize_e164(to) or (f"+{to}" if not to.startswith("+") else to)
    matched_user = find_user_by_phone(db, customer_phone, include_profile_fallback=True, customer_only_fallback=True)
    order = Order(
        id=uuid.uuid4(),
        outlet_id=outlet.id,
        order_type=order_type,
        source="WHATSAPP",
        status=OrderStatus.PENDING_ACCEPT,
        customer_name=guest_name or (matched_user.name if matched_user else f"WhatsApp {to[-4:]}"),
        customer_phone=customer_phone,
        created_by=matched_user.id if matched_user else None,
        payment_method=payment_method,
        delivery_address=delivery_address,
        subtotal=totals["subtotal"],
        discount_amount=0,
        tax_amount=totals["tax_amount"],
        total=totals["total"],
        items=order_items,
    )
    db.add(order)
    db.commit()

    # Clear cart immediately after commit so double-tapping payment buttons cannot create duplicate orders
    sess["cart"] = {}
    sess["step"] = "idle"

    await hub.emit(outlet.id, "order.new", {
        "id": str(order.id),
        "customer_name": order.customer_name,
        "customer_phone": order.customer_phone,
        "total": float(order.total),
        "source": "WHATSAPP",
        "table": None,
        "payment_method": payment_method,
        "delivery_address": delivery_address,
        "upi_ref": "",
        "prepaid": False,
        "items": [{"name": i.name, "qty": i.qty} for i in order_items],
    })

    summary = "\n".join(
        f"• {i.qty}× {i.name} — ₹{int(round(float(i.unit_price) * i.qty))}"
        for i in order_items
    )
    short_id = str(order.id)[:8].upper()
    total_int = int(round(float(order.total)))
    msg = (
        f"🎉 *Order Received! (#{short_id})*\n\n"
        f"{summary}\n"
        f"GST: ₹{int(round(float(order.tax_amount)))}\n"
        f"*Total: ₹{total_int}*\n"
        f"Type: *{order_type.value.replace('_', ' ').title()}*"
    )
    if delivery_address:
        msg += f"\nAddress: {delivery_address}"

    if payment_method == "UPI" and (outlet.upi_id or "").strip():
        upi_id = outlet.upi_id.strip()
        upi_uri = (
            f"upi://pay?pa={quote(upi_id)}&pn={quote(outlet.name)}"
            f"&am={total_int}&cu=INR&tn={quote(f'Order {short_id}')}"
        )
        msg += (
            f"\n\n📱 *Pay ₹{total_int} via UPI:*\n"
            f"UPI ID: `{upi_id}`\n"
            f"Pay Link: {upi_uri}\n\n"
            "Our cashier has received your order and will confirm shortly!"
        )
    else:
        msg += "\n\n💵 *Cash / Pay at Cafe* — Our cashier has received your order and will confirm shortly!"

    await send_text(pnid, to, msg)
    sess["cart"] = {}
    sess["step"] = "idle"
    sess.pop("order_type", None)
    sess.pop("delivery_address", None)


async def _send_booking_dates(pnid: str, to: str, outlet: dict):
    now_ist = datetime.now(IST)
    d0 = now_ist.date()
    d1 = d0 + timedelta(days=1)
    d2 = d0 + timedelta(days=2)
    await send_buttons(
        pnid,
        to,
        f"📅 *Book a Table at {outlet['name']}*\nWhich day would you like to visit?",
        [
            (f"bdate:{d0.isoformat()}", f"Today ({d0.strftime('%d %b')})"[:20]),
            (f"bdate:{d1.isoformat()}", f"Tomorrow ({d1.strftime('%d %b')})"[:20]),
            (f"bdate:{d2.isoformat()}", d2.strftime("%a, %d %b")[:20]),
        ],
    )


async def _send_booking_times(pnid: str, to: str, date_iso: str):
    rows = [
        {"id": f"btime:{val}", "title": label, "description": f"Reserve for {date_iso}"}
        for val, label in TIME_SLOTS
    ]
    await send_list(
        pnid,
        to,
        f"Select your preferred time on *{date_iso}*:",
        "Choose Time",
        [{"title": "Available Time Slots", "rows": rows}],
    )


async def _send_booking_guests(pnid: str, to: str, date_iso: str, time_val: str):
    rows = [
        {"id": f"bguests:{n}", "title": f"{n} Guests" if n < 8 else "8+ Guests", "description": f"{date_iso} at {time_val}"}
        for n in (2, 3, 4, 5, 6, 8)
    ]
    await send_list(
        pnid,
        to,
        "How many guests will be joining?",
        "Party Size",
        [{"title": "Number of Guests", "rows": rows}],
    )


async def _finalize_wa_booking(
    db: Session,
    pnid: str,
    to: str,
    outlet: Outlet,
    sess: dict,
    guest_name: str,
    party_size: int,
):
    booking = sess.get("booking") or {}
    date_iso = booking.get("date") or datetime.now(IST).date().isoformat()
    time_val = booking.get("time") or "19:00"
    res_id = f"res-wa-{uuid.uuid4().hex[:8]}"
    new_res = {
        "id": res_id,
        "guestName": guest_name or f"WhatsApp Guest {to[-4:]}",
        "phone": f"+{to}" if not to.startswith("+") else to,
        "partySize": party_size,
        "date": date_iso,
        "time": time_val,
        "durationMin": 90,
        "tableId": None,
        "status": "booked",
        "notes": "Booked directly via WhatsApp",
        "customerId": None,
        "createdAt": datetime.now(timezone.utc).isoformat(),
        "arrivedAt": None,
        "seatedAt": None,
        "orderId": None,
    }

    state_row = db.scalar(
        select(OutletState).where(OutletState.outlet_id == outlet.id, OutletState.key == "reservations")
    )
    if state_row:
        existing = state_row.data if isinstance(state_row.data, list) else []
        state_row.data = [*existing, new_res]
    else:
        db.add(OutletState(outlet_id=outlet.id, key="reservations", data=[new_res]))
    db.commit()

    await hub.emit(outlet.id, "state.updated", {
        "key": "reservations",
        "guest_name": new_res["guestName"],
        "party_size": party_size,
        "date": date_iso,
        "time": time_val,
    })

    time_label = next((lbl for v, lbl in TIME_SLOTS if v == time_val), time_val)
    await send_text(
        pnid,
        to,
        f"✅ *Table Reserved at {outlet.name}!*\n\n"
        f"• Name: {new_res['guestName']}\n"
        f"• Date: *{date_iso}*\n"
        f"• Time: *{time_label}*\n"
        f"• Guests: *{party_size}*\n\n"
        "We look forward to hosting you! Reply *hi* anytime to order food or make another booking.",
    )
    sess["booking"] = {}
    sess["step"] = "idle"


@router.get("")
def verify(request: Request):
    q = request.query_params
    mode = q.get("hub.mode")
    token = q.get("hub.verify_token")
    expected = (settings.wa_verify_token or "").strip()
    print(f"[WA] GET verify mode={mode} token_match={token == expected}", flush=True)
    if mode == "subscribe" and token == expected:
        return Response(q.get("hub.challenge", ""), media_type="text/plain")
    raise HTTPException(403, "Bad verify token")


@router.post("")
async def incoming(request: Request, db: Session = Depends(get_db)):
    raw = await request.body()
    app_secret = (settings.wa_app_secret or "").strip()
    if app_secret:
        sig = request.headers.get("x-hub-signature-256", "")
        want = "sha256=" + hmac.new(app_secret.encode(), raw, hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, want):
            print("[WA] POST rejected: bad x-hub-signature-256 (check WA_APP_SECRET)", flush=True)
            raise HTTPException(403, "Bad signature")
    body = await request.json()
    entries = body.get("entry", [])
    print(f"[WA] POST received entries={len(entries)}", flush=True)
    for entry in entries:
        for ch in entry.get("changes", []):
            v = ch.get("value", {})
            pnid = str(v.get("metadata", {}).get("phone_number_id", "")).strip()
            msgs = v.get("messages", [])
            if not msgs:
                statuses = v.get("statuses", [])
                if statuses:
                    print(f"[WA] status update pnid={pnid} count={len(statuses)}", flush=True)
                continue

            outlet = _resolve_outlet_cached(db, pnid)
            if not outlet:
                env_pnid = (settings.wa_phone_number_id or "").strip()
                print(f"[WA] no outlet matched pnid={pnid!r} env_pnid={env_pnid!r}", flush=True)
                continue

            contacts = {c.get("wa_id"): c.get("profile", {}).get("name", "") for c in v.get("contacts", [])}
            now_ts = time.time()
            if len(_seen_msg_ids) > 500:
                _seen_msg_ids.clear()
            for m in msgs:
                sender = m.get("from", "")
                if not sender:
                    continue
                mid = m.get("id", "")
                if mid:
                    if mid in _seen_msg_ids and now_ts - _seen_msg_ids[mid] < MSG_DEDUPE_TTL:
                        print(f"[WA] duplicate msg skipped id={mid}", flush=True)
                        continue
                    _seen_msg_ids[mid] = now_ts
                raw_ts = m.get("timestamp")
                if raw_ts and str(raw_ts).isdigit() and (now_ts - int(raw_ts)) > MAX_MSG_AGE_SEC:
                    print(f"[WA] stale retry skipped id={mid} age={int(now_ts - int(raw_ts))}s", flush=True)
                    continue
                mtype = m.get("type", "")
                if mtype not in ("text", "interactive"):
                    print(f"[WA] non-chat msg ignored type={mtype} from={sender}", flush=True)
                    continue
                print(f"[WA] msg from={sender} type={mtype} pnid={pnid} outlet={outlet['slug']}", flush=True)
                guest_name = contacts.get(sender, "")
                sess = _get_sess((outlet["id"], sender))

                # Extract interactive reply ID or plain text
                action_id = ""
                text_body = ""
                if mtype == "interactive":
                    inter = m.get("interactive", {})
                    action_id = (
                        inter.get("button_reply", {}).get("id")
                        or inter.get("list_reply", {}).get("id")
                        or ""
                    )
                elif mtype == "text":
                    text_body = (m.get("text", {}).get("body") or "").strip()

                # DPDP / Meta WhatsApp Opt-Out & Opt-In
                if text_body.lower() in ("stop", "unsubscribe", "optout", "opt out"):
                    norm_sender = normalize_e164(sender) or sender
                    _opted_out_phones.add(norm_sender)
                    from ..services.whatsapp import set_wa_opt_out
                    set_wa_opt_out(norm_sender, True)
                    matched_u = find_user_by_phone(db, norm_sender, include_profile_fallback=True, customer_only_fallback=True)
                    if matched_u:
                        pdata = dict(matched_u.profile_data) if isinstance(matched_u.profile_data, dict) else {}
                        pdata["whatsapp_opt_in"] = False
                        pdata["whatsapp_opt_updated_at"] = datetime.now(timezone.utc).isoformat()
                        matched_u.profile_data = pdata
                        db.commit()
                    sess["step"] = "idle"
                    await send_text(
                        pnid,
                        sender,
                        f"You have been unsubscribed from {outlet['name']} WhatsApp messages. Reply *START* anytime to opt back in.",
                    )
                    continue

                if text_body.lower() == "start":
                    norm_sender = normalize_e164(sender) or sender
                    _opted_out_phones.discard(norm_sender)
                    from ..services.whatsapp import set_wa_opt_out
                    set_wa_opt_out(norm_sender, False)
                    matched_u = find_user_by_phone(db, norm_sender, include_profile_fallback=True, customer_only_fallback=True)
                    if matched_u:
                        pdata = dict(matched_u.profile_data) if isinstance(matched_u.profile_data, dict) else {}
                        pdata["whatsapp_opt_in"] = True
                        pdata["whatsapp_opt_updated_at"] = datetime.now(timezone.utc).isoformat()
                        matched_u.profile_data = pdata
                        db.commit()

                # Reset keywords
                if text_body.lower() in ("hi", "hello", "hey", "menu", "start", "cancel", "reset"):
                    sess["step"] = "idle"
                    await _send_welcome(pnid, sender, outlet, guest_name)
                    continue

                # Handle Delivery address text input
                if sess.get("step") == "await_address" and text_body:
                    sess["delivery_address"] = text_body[:380]
                    sess["step"] = "await_payment"
                    await send_buttons(
                        pnid,
                        sender,
                        "How would you like to pay?",
                        [
                            ("pay:UPI", "📱 Pay via UPI"),
                            ("pay:COD", "💵 Cash on Delivery"),
                        ],
                    )
                    continue

                # Interactive actions
                if action_id == "act:web":
                    link = f"{settings.public_web_url.rstrip('/')}/#/menu"
                    await send_text(pnid, sender, f"Welcome to {outlet['name']}! 🍽️\nOrder fresh food here: {link}")
                elif action_id == "act:order":
                    sess["step"] = "ordering"
                    await _send_categories(db, pnid, sender, outlet)
                elif action_id == "act:clear":
                    sess["cart"] = {}
                    sess["step"] = "idle"
                    await send_text(pnid, sender, "🗑️ Cart cleared.")
                    await _send_welcome(pnid, sender, outlet, guest_name)
                elif action_id.startswith("cat:"):
                    parts = action_id.split(":")
                    cat_id = parts[1] if len(parts) > 1 else ""
                    page = int(parts[2]) if len(parts) > 2 and parts[2].isdigit() else 0
                    await _send_category_items(db, pnid, sender, outlet, cat_id, page)
                elif action_id.startswith("add:"):
                    item_id = action_id.split(":", 1)[1]
                    mi = _get_menu_cached(db, outlet["id"])["items_by_id"].get(item_id)
                    if mi:
                        cur = sess["cart"].get(item_id)
                        if cur:
                            cur["qty"] += 1
                        else:
                            sess["cart"][item_id] = {"name": mi["name"], "price": mi["price"], "qty": 1}
                        await _send_cart_actions(pnid, sender, sess, added_name=mi["name"])
                    else:
                        await _send_categories(db, pnid, sender, outlet)
                elif action_id == "act:checkout":
                    if not sess.get("cart"):
                        await _send_categories(db, pnid, sender, outlet)
                    else:
                        sess["step"] = "await_order_type"
                        await send_buttons(
                            pnid,
                            sender,
                            "How would you like to receive your order?",
                            [
                                ("ord:DELIVERY", "🛵 Delivery"),
                                ("ord:TAKEAWAY", "🥡 Takeaway"),
                                ("ord:DINE_IN", "🍽️ Dine-In"),
                            ],
                        )
                elif action_id.startswith("ord:"):
                    otype = action_id.split(":", 1)[1]
                    sess["order_type"] = otype
                    if otype == "DELIVERY":
                        sess["step"] = "await_address"
                        await send_text(pnid, sender, "📍 Please reply with your *delivery address* (flat, street & landmark):")
                    else:
                        sess["delivery_address"] = ""
                        sess["step"] = "await_payment"
                        await send_buttons(
                            pnid,
                            sender,
                            "How would you like to pay?",
                            [
                                ("pay:UPI", "📱 Pay via UPI"),
                                ("pay:COD", "💵 Pay at Cafe"),
                            ],
                        )
                elif action_id.startswith("pay:"):
                    pm = action_id.split(":", 1)[1]
                    db_outlet = db.get(Outlet, outlet["id"])
                    if db_outlet:
                        await _finalize_wa_order(db, pnid, sender, db_outlet, sess, guest_name, pm)
                elif action_id == "act:book":
                    sess["step"] = "booking"
                    sess["booking"] = {}
                    await _send_booking_dates(pnid, sender, outlet)
                elif action_id.startswith("bdate:"):
                    date_iso = action_id.split(":", 1)[1]
                    sess["booking"]["date"] = date_iso
                    await _send_booking_times(pnid, sender, date_iso)
                elif action_id.startswith("btime:"):
                    tval = action_id.split(":", 1)[1]
                    sess["booking"]["time"] = tval
                    await _send_booking_guests(pnid, sender, sess["booking"].get("date", ""), tval)
                elif action_id.startswith("bguests:"):
                    guests = int(action_id.split(":", 1)[1])
                    db_outlet = db.get(Outlet, outlet["id"])
                    if db_outlet:
                        await _finalize_wa_booking(db, pnid, sender, db_outlet, sess, guest_name, guests)
                else:
                    # Any other message -> show welcome menu
                    await _send_welcome(pnid, sender, outlet, guest_name)

    return {"ok": True}  # always 200 so Meta doesn't retry-storm
