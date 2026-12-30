"""Firebase Cloud Messaging (FCM) HTTP v1 sender — zero extra deps (uses jose RS256 + httpx)."""
import json
import time
from typing import Any

import httpx
from jose import jwt
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..models import Order, Outlet, Role, User

_OAUTH_URL = "https://oauth2.googleapis.com/token"
_FCM_SCOPE = "https://www.googleapis.com/auth/firebase.messaging"

_cached_access_token: str = ""
_cached_token_exp: float = 0.0
_http_client: httpx.AsyncClient | None = None


def _get_client() -> httpx.AsyncClient:
    global _http_client
    if _http_client is None or _http_client.is_closed:
        _http_client = httpx.AsyncClient(timeout=10)
    return _http_client


def _load_service_account() -> dict[str, Any] | None:
    raw = (settings.firebase_service_account_json or "").strip()
    if not raw:
        return None
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        print("[FCM] FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON", flush=True)
        return None


async def _get_access_token(sa: dict[str, Any]) -> str | None:
    global _cached_access_token, _cached_token_exp
    now = time.time()
    if _cached_access_token and now < _cached_token_exp - 60:
        return _cached_access_token

    assertion = jwt.encode(
        {
            "iss": sa["client_email"],
            "scope": _FCM_SCOPE,
            "aud": _OAUTH_URL,
            "iat": int(now),
            "exp": int(now) + 3600,
        },
        sa["private_key"],
        algorithm="RS256",
    )
    c = _get_client()
    r = await c.post(
        _OAUTH_URL,
        data={
            "grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer",
            "assertion": assertion,
        },
    )
    if r.status_code != 200:
        print(f"[FCM] OAuth token failed status={r.status_code} body={r.text}", flush=True)
        return None
    data = r.json()
    _cached_access_token = data.get("access_token", "")
    _cached_token_exp = now + int(data.get("expires_in", 3600))
    return _cached_access_token or None


def _user_tokens(u: User | None) -> list[str]:
    if not u or not isinstance(u.profile_data, dict):
        return []
    toks = u.profile_data.get("fcm_tokens")
    if not isinstance(toks, list):
        return []
    return [str(t).strip() for t in toks if isinstance(t, str) and t.strip()]


async def send_fcm_to_tokens(
    tokens: list[str],
    *,
    title: str,
    body: str,
    image_url: str = "",
    deep_link: str = "#/menu",
    tag: str = "",
) -> int:
    """Send a rich Zomato-style FCM push notification to a list of device tokens."""
    clean_tokens = list(dict.fromkeys(t for t in tokens if t))
    if not clean_tokens:
        return 0
    sa = _load_service_account()
    if not sa or not sa.get("project_id"):
        print("[FCM] skipped: FIREBASE_SERVICE_ACCOUNT_JSON not configured", flush=True)
        return 0
    access_token = await _get_access_token(sa)
    if not access_token:
        return 0

    url = f"https://fcm.googleapis.com/v1/projects/{sa['project_id']}/messages:send"
    headers = {"Authorization": f"Bearer {access_token}", "Content-Type": "application/json"}
    c = _get_client()
    sent = 0
    for tok in clean_tokens:
        notif: dict[str, Any] = {"title": title[:120], "body": body[:300]}
        if image_url and image_url.startswith("http"):
            notif["image"] = image_url
        android_notif: dict[str, Any] = {
            "channel_id": "urban_crave_orders",
            "sound": "default",
            "click_action": "FCM_PLUGIN_ACTIVITY",
        }
        if tag:
            android_notif["tag"] = tag
        if image_url and image_url.startswith("http"):
            android_notif["image"] = image_url
        payload = {
            "message": {
                "token": tok,
                "notification": notif,
                "android": {"priority": "HIGH", "notification": android_notif},
                "data": {"deep_link": deep_link, "title": title[:120], "body": body[:300]},
            }
        }
        try:
            r = await c.post(url, json=payload, headers=headers)
            if r.status_code == 200:
                sent += 1
            else:
                print(f"[FCM] send failed status={r.status_code} body={r.text[:200]}", flush=True)
        except Exception as exc:
            print(f"[FCM] send error: {exc}", flush=True)
    return sent


def _resolve_order_user(db: Session, order: Order) -> User | None:
    if order.created_by:
        u = db.get(User, order.created_by)
        if u:
            return u
    if order.customer_phone:
        from .identity import find_user_by_phone
        return find_user_by_phone(db, order.customer_phone, include_profile_fallback=True, customer_only_fallback=True)
    return None


async def send_push_order_update(db: Session, order: Order, *, title: str, body: str) -> int:
    u = _resolve_order_user(db, order)
    tokens = _user_tokens(u)
    if not tokens:
        return 0
    return await send_fcm_to_tokens(
        tokens,
        title=title,
        body=body,
        deep_link="#/menu",
        tag=f"order-{str(order.id)[:8]}",
    )


async def send_push_table_assigned(
    db: Session,
    outlet_id,
    *,
    phone: str,
    guest_name: str,
    table_label: str,
    date_iso: str = "",
    time_val: str = "",
) -> int:
    from .identity import find_user_by_phone
    u = find_user_by_phone(db, phone, include_profile_fallback=True, customer_only_fallback=True)
    tokens = _user_tokens(u)
    if not tokens:
        return 0
    outlet = db.get(Outlet, outlet_id)
    when = f" ({date_iso} {time_val})".strip() if (date_iso or time_val) else ""
    return await send_fcm_to_tokens(
        tokens,
        title=f"Table {table_label} Assigned! 🪑",
        body=f"Hi {guest_name or 'there'}, your table at {outlet.name if outlet else 'Urban Crave'} is ready{when}.",
        deep_link="#/menu",
        tag="table-booking",
    )


async def broadcast_push_to_outlet_customers(
    db: Session,
    outlet_id,
    *,
    title: str,
    body: str,
    image_url: str = "",
    deep_link: str = "#/menu",
) -> dict[str, int]:
    """Send a Zomato-style promotional push notification to all app customers of this outlet."""
    users = db.scalars(
        select(User).where(User.outlet_id == outlet_id, User.role == Role.CUSTOMER, User.active.is_(True))
    ).all()
    all_tokens: list[str] = []
    for u in users:
        all_tokens.extend(_user_tokens(u))
    sent = await send_fcm_to_tokens(
        all_tokens,
        title=title,
        body=body,
        image_url=image_url,
        deep_link=deep_link,
    )
    return {"targeted_devices": len(set(all_tokens)), "sent": sent}
