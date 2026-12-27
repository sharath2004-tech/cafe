"""Phone normalization, cross-provider user lookup, and safe customer account merging."""
import re
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from ..models import Order, RefreshToken, Role, User


def normalize_e164(raw: str | None) -> str | None:
    """Normalize a phone string to E.164 (defaults 10-digit numbers to +91)."""
    if not raw or not isinstance(raw, str):
        return None
    s = raw.strip()
    if not s:
        return None
    digits = re.sub(r"\D", "", s)
    if len(digits) == 10:
        return f"+91{digits}"
    if 8 <= len(digits) <= 15:
        return f"+{digits}"
    return None


def phone_tail10(raw: str | None) -> str:
    """Return the last 10 digits of a phone number, or '' if fewer than 10 digits."""
    if not raw or not isinstance(raw, str):
        return ""
    digits = re.sub(r"\D", "", raw)
    return digits[-10:] if len(digits) >= 10 else ""


def find_user_by_phone(
    db: Session,
    phone: str | None,
    *,
    include_profile_fallback: bool = True,
    customer_only_fallback: bool = True,
) -> User | None:
    """Find a user by normalized phone, 10-digit tail, or (optionally) profile_data.default_phone.

    Only returns a profile_data fallback match when there is a single unambiguous user
    (and only CUSTOMER accounts when customer_only_fallback=True) so public OTP login
    can never accidentally link into a staff/admin account.
    """
    if not phone or not phone.strip():
        return None
    norm = normalize_e164(phone)
    candidates = [c for c in {norm, phone.strip()} if c]
    if candidates:
        u = db.scalar(select(User).where(User.phone.in_(candidates)))
        if u:
            return u

    tail = phone_tail10(phone)
    if not tail:
        return None

    tail_matches = list(db.scalars(select(User).where(User.phone.is_not(None), User.phone.like(f"%{tail}"))))
    if len(tail_matches) == 1:
        return tail_matches[0]
    if len(tail_matches) > 1:
        active_matches = [m for m in tail_matches if m.active]
        if len(active_matches) == 1:
            return active_matches[0]
        return None

    if not include_profile_fallback:
        return None

    stmt = select(User).where(User.phone.is_(None), User.active.is_(True))
    if customer_only_fallback:
        stmt = stmt.where(User.role == Role.CUSTOMER)
    profile_matches: list[User] = []
    for candidate in db.scalars(stmt):
        pdata = candidate.profile_data if isinstance(candidate.profile_data, dict) else {}
        if phone_tail10(str(pdata.get("default_phone") or "")) == tail:
            profile_matches.append(candidate)
    return profile_matches[0] if len(profile_matches) == 1 else None


def merge_phone_customer_into(db: Session, primary: User, duplicate: User) -> bool:
    """Merge a phone-only CUSTOMER account into an existing primary account (e.g. Gmail).

    Transfers orders and saved addresses, revokes duplicate refresh tokens, and removes
    the duplicate row so `primary` can own the phone number cleanly.
    """
    if primary.id == duplicate.id:
        return False
    if duplicate.role != Role.CUSTOMER or duplicate.email is not None:
        return False

    db.execute(update(Order).where(Order.created_by == duplicate.id).values(created_by=primary.id))
    db.execute(delete(RefreshToken).where(RefreshToken.user_id == duplicate.id))

    p_data = dict(primary.profile_data) if isinstance(primary.profile_data, dict) else {}
    d_data = duplicate.profile_data if isinstance(duplicate.profile_data, dict) else {}
    p_addrs = list(p_data.get("addresses")) if isinstance(p_data.get("addresses"), list) else []
    d_addrs = list(d_data.get("addresses")) if isinstance(d_data.get("addresses"), list) else []
    seen_ids = {a.get("id") for a in p_addrs if isinstance(a, dict) and a.get("id")}
    for addr in d_addrs:
        if isinstance(addr, dict) and addr.get("id") not in seen_ids:
            p_addrs.append(addr)
            if addr.get("id"):
                seen_ids.add(addr.get("id"))
    if p_addrs:
        p_data["addresses"] = p_addrs[:20]
    if not p_data.get("default_phone") and duplicate.phone:
        p_data["default_phone"] = duplicate.phone
    primary.profile_data = p_data

    duplicate.phone = None
    db.flush()
    db.delete(duplicate)
    db.flush()
    return True
