"""Auth helpers: OTP issue/verify, delivery (SMTP / Twilio / console), rate limiting, refresh tokens."""
import hashlib
import hmac
import logging
import secrets
import smtplib
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage

import anyio
import httpx
from fastapi import HTTPException, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import settings
from ..models import OtpCode, RefreshToken, User

log = logging.getLogger("auth")
OTP_TTL_MIN = 10
OTP_MAX_ATTEMPTS = 5


# ---------- rate limiting (in-memory; use Redis when running multiple instances) ----------
_hits: dict[str, deque] = defaultdict(deque)


def rate_limit(key: str, limit: int, window_s: int):
    now = time.monotonic()
    q = _hits[key]
    while q and now - q[0] > window_s:
        q.popleft()
    if len(q) >= limit:
        raise HTTPException(429, "Too many attempts. Please wait a few minutes and try again.")
    q.append(now)


def client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


# ---------- OTP ----------
def _hash_code(identifier: str, purpose: str, code: str) -> str:
    return hmac.new(settings.jwt_secret.encode(), f"{identifier}|{purpose}|{code}".encode(), hashlib.sha256).hexdigest()


def issue_otp(db: Session, identifier: str, purpose: str) -> str:
    for old in db.scalars(select(OtpCode).where(
        OtpCode.identifier == identifier, OtpCode.purpose == purpose, OtpCode.consumed.is_(False)
    )):
        old.consumed = True
    code = f"{secrets.randbelow(10**6):06d}"
    db.add(OtpCode(
        identifier=identifier, purpose=purpose, code_hash=_hash_code(identifier, purpose, code),
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=OTP_TTL_MIN),
    ))
    db.commit()
    return code


def check_otp(db: Session, identifier: str, purpose: str, code: str) -> bool:
    row = db.scalar(select(OtpCode).where(
        OtpCode.identifier == identifier, OtpCode.purpose == purpose, OtpCode.consumed.is_(False)
    ).order_by(OtpCode.created_at.desc()))
    if not row:
        return False
    exp = row.expires_at if row.expires_at.tzinfo else row.expires_at.replace(tzinfo=timezone.utc)
    if exp < datetime.now(timezone.utc) or row.attempts >= OTP_MAX_ATTEMPTS:
        row.consumed = True
        db.commit()
        return False
    row.attempts += 1
    ok = hmac.compare_digest(row.code_hash, _hash_code(identifier, purpose, code.strip()))
    if ok:
        row.consumed = True
    db.commit()
    return ok


# ---------- delivery ----------
def _send_email_sync(to: str, subject: str, body: str):
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = settings.smtp_from, to, subject
    msg.set_content(body)
    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as s:
        s.starttls()
        if settings.smtp_user:
            s.login(settings.smtp_user, settings.smtp_password)
        s.send_message(msg)


def _parse_sender(raw: str) -> tuple[str, str]:
    raw = (raw or "").strip()
    if "<" in raw and ">" in raw:
        name, addr = raw.split("<", 1)
        return (name.strip().strip('"') or "Urban Crave", addr.split(">", 1)[0].strip())
    return ("Urban Crave", raw or "no-reply@urbancrave.in")


async def deliver_code(identifier: str, code: str, purpose: str):
    label = {"verify": "verify your email", "reset": "reset your password", "login": "sign in"}[purpose]
    subject = "Your Urban Crave sign-in code"
    text = f"Your Urban Crave code to {label} is {code}. It expires in {OTP_TTL_MIN} minutes. Never share it with anyone."
    try:
        if "@" in identifier:
            # 1. Brevo HTTP API (port 443 — works on Render Free Tier where SMTP ports are blocked)
            if settings.brevo_api_key:
                sender_name, sender_email = _parse_sender(settings.smtp_from)
                async with httpx.AsyncClient(timeout=15) as c:
                    r = await c.post(
                        "https://api.brevo.com/v3/smtp/email",
                        headers={"api-key": settings.brevo_api_key, "Content-Type": "application/json"},
                        json={
                            "sender": {"name": sender_name, "email": sender_email},
                            "to": [{"email": identifier}],
                            "subject": subject,
                            "textContent": text,
                        },
                    )
                if r.status_code >= 400:
                    log.error("Brevo OTP delivery failed (%s) for %s: %s", r.status_code, identifier, r.text)
                return
            # 2. Resend HTTP API (port 443 — works on Render Free Tier)
            if settings.resend_api_key:
                async with httpx.AsyncClient(timeout=15) as c:
                    r = await c.post(
                        "https://api.resend.com/emails",
                        headers={"Authorization": f"Bearer {settings.resend_api_key}", "Content-Type": "application/json"},
                        json={
                            "from": settings.smtp_from,
                            "to": [identifier],
                            "subject": subject,
                            "text": text,
                        },
                    )
                if r.status_code >= 400:
                    log.error("Resend OTP delivery failed (%s) for %s: %s", r.status_code, identifier, r.text)
                return
            # 3. Direct SMTP fallback (for local dev or paid servers with open port 587)
            if settings.smtp_host:
                await anyio.to_thread.run_sync(_send_email_sync, identifier, subject, text)
                return
        if "@" not in identifier and settings.wa_access_token and settings.wa_phone_number_id:
            from .whatsapp import send_wa_otp
            if await send_wa_otp(identifier, code):
                return
        if identifier.startswith("+") and settings.twilio_account_sid:
            async with httpx.AsyncClient(timeout=15) as c:
                await c.post(
                    f"https://api.twilio.com/2010-04-01/Accounts/{settings.twilio_account_sid}/Messages.json",
                    auth=(settings.twilio_account_sid, settings.twilio_auth_token),
                    data={"To": identifier, "From": settings.twilio_from_number, "Body": text},
                )
            return
    except Exception as exc:  # never fail the request because a provider is down
        log.error("OTP delivery failed for %s: %s", identifier, exc)
        return
    log.warning("[DEV] No SMTP/SMS provider configured. Code for %s (%s): %s", identifier, purpose, code)


# ---------- refresh tokens ----------
def _rt_hash(raw: str) -> str:
    return hashlib.sha256(raw.encode()).hexdigest()


def issue_refresh(db: Session, user: User) -> str:
    raw = secrets.token_urlsafe(48)
    db.add(RefreshToken(
        user_id=user.id, token_hash=_rt_hash(raw),
        expires_at=datetime.now(timezone.utc) + timedelta(days=settings.refresh_token_days),
    ))
    db.commit()
    return raw


def rotate_refresh(db: Session, raw: str) -> User | None:
    row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == _rt_hash(raw)))
    if not row or row.revoked:
        return None
    exp = row.expires_at if row.expires_at.tzinfo else row.expires_at.replace(tzinfo=timezone.utc)
    if exp < datetime.now(timezone.utc):
        return None
    row.revoked = True
    user = db.get(User, row.user_id)
    db.commit()
    return user if user and user.active else None


def revoke_refresh(db: Session, raw: str):
    row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == _rt_hash(raw)))
    if row:
        row.revoked = True
        db.commit()


def revoke_all_refresh(db: Session, user_id):
    for row in db.scalars(select(RefreshToken).where(RefreshToken.user_id == user_id, RefreshToken.revoked.is_(False))):
        row.revoked = True
    db.commit()
