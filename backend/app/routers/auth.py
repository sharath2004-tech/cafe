import re
import secrets
from datetime import date, datetime, timedelta, timezone

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import delete as sa_delete, or_, select, update as sa_update
from sqlalchemy.orm import Session, selectinload

from typing import Literal
import uuid

from ..config import settings
from ..db import get_db
from ..models import Order, Organization, Outlet, RefreshToken, Role, SubStatus, User
from ..security import (Ctx, current_ctx, decode_signup_token, hash_password, hash_pin, make_signup_token,
                        make_token, require_role, verify_password, verify_pin)
from ..services.authkit import (check_otp, client_ip, deliver_code, issue_otp, issue_refresh, rate_limit,
                                revoke_all_refresh, revoke_refresh, rotate_refresh)
from ..services.identity import find_user_by_phone, merge_phone_customer_into, normalize_e164

router = APIRouter(prefix="/auth", tags=["auth"])

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
GENERIC_LOGIN_ERROR = "Invalid email or password"


# ---------- helpers ----------
def _norm_email(v: str) -> str:
    v = v.strip().lower()
    if not EMAIL_RE.match(v) or len(v) > 200:
        raise ValueError("Enter a valid email address")
    return v


def _norm_phone(v: str) -> str:
    digits = re.sub(r"[^\d+]", "", v.strip())
    if not re.fullmatch(r"\+\d{8,15}", digits):
        raise ValueError("Enter a valid phone number with country code")
    return digits


def _check_password(v: str) -> str:
    if len(v) < 8:
        raise ValueError("Password must be at least 8 characters")
    if not re.search(r"\d", v):
        raise ValueError("Password must include a number")
    if not re.search(r"[^A-Za-z0-9]", v):
        raise ValueError("Password must include a symbol")
    if len(v) > 128:
        raise ValueError("Password is too long")
    return v


def _auth_payload(u: User, db: Session) -> dict:
    outlet = db.get(Outlet, u.outlet_id) if u.outlet_id else None
    return {
        "token": make_token(u),
        "refresh_token": issue_refresh(db, u),
        "role": u.role,
        "name": u.name,
        "email": u.email,
        "phone": u.phone,
        "cafe_id": str(u.outlet_id) if u.outlet_id else None,
        "must_change_password": bool(u.must_change_password),
        "outlet": None if not outlet else {
            "id": str(outlet.id), "name": outlet.name, "slug": outlet.slug, "gstin": outlet.gstin,
            "fssai": outlet.fssai, "address": outlet.address, "phone": outlet.phone,
            "upi_id": outlet.upi_id, "paper_width": outlet.paper_width,
            "default_gst_rate": float(outlet.default_gst_rate),
        },
    }


def _dev(code: str | None) -> dict:
    return {"dev_code": code} if code and settings.auth_dev_return_codes else {}


def _unique_username(db: Session, base: str) -> str:
    base = re.sub(r"[^a-z0-9_]", "", base.lower())[:36] or "user"
    name = base
    while db.scalar(select(User).where(User.username == name)):
        name = f"{base}_{secrets.randbelow(10000)}"
    return name


def _create_owner(db: Session, *, name: str, cafe_name: str, email: str | None, phone: str | None,
                  password_hash: str | None, provider: str, verified: bool) -> User:
    cafe = cafe_name.strip() or f"{name.strip()}'s Cafe"
    org = Organization(name=cafe)
    db.add(org)
    db.flush()
    slug_base = re.sub(r"[^a-z0-9]+", "-", cafe.lower()).strip("-")[:32] or "cafe"
    slug = slug_base
    while db.scalar(select(Outlet).where(Outlet.slug == slug)):
        slug = f"{slug_base}-{secrets.randbelow(10000)}"
    outlet = Outlet(org_id=org.id, name=cafe, slug=slug, subscription_status=SubStatus.TRIAL,
                    subscription_expires_on=date.today() + timedelta(days=14))
    db.add(outlet)
    db.flush()
    u = User(
        outlet_id=outlet.id, name=name.strip(), username=_unique_username(db, (email or phone or name).split("@")[0]),
        email=email, phone=phone, email_verified=verified, auth_provider=provider,
        password_hash=password_hash, pin_hash=hash_pin(secrets.token_hex(8)), role=Role.OWNER,
    )
    db.add(u)
    db.commit()
    return u


# ---------- staff PIN login (counter devices) ----------
class LoginIn(BaseModel):
    username: str  # username OR email
    pin: str


@router.post("/login")
def login(p: LoginIn, request: Request, db: Session = Depends(get_db)):
    rate_limit(f"pin:{client_ip(request)}", 30, 300)
    ident = p.username.strip().lower()
    u = db.scalar(select(User).where(or_(User.username == ident, User.email == ident)))
    now = datetime.now(timezone.utc)
    if u and u.locked_until and u.locked_until.replace(tzinfo=timezone.utc) > now:
        raise HTTPException(429, "Too many attempts. Try again later.")
    if not u or not u.active or not verify_pin(p.pin, u.pin_hash):
        if u:
            u.failed_attempts += 1
            if u.failed_attempts >= 5:
                u.locked_until, u.failed_attempts = now + timedelta(minutes=5), 0
            db.commit()
        raise HTTPException(401, "Invalid username or PIN")
    u.failed_attempts = 0
    db.commit()
    return _auth_payload(u, db)


# ---------- email OTP (passwordless login & customer signup) ----------
class EmailOtpRequestIn(BaseModel):
    email: str

    _e = field_validator("email")(lambda cls, v: _norm_email(v))


class EmailOtpVerifyIn(BaseModel):
    email: str
    code: str
    name: str | None = None
    cafe_slug: str = "urban-crave"

    _e = field_validator("email")(lambda cls, v: _norm_email(v))


@router.post("/email-otp/request")
async def email_otp_request(p: EmailOtpRequestIn, request: Request, db: Session = Depends(get_db)):
    rate_limit(f"eotpreq:{client_ip(request)}", 10, 600)
    rate_limit(f"eotpreq:{p.email}", 5, 600)
    existing = db.scalar(select(User).where(User.email == p.email))
    code = issue_otp(db, p.email, "login")
    await deliver_code(p.email, code, "login")
    return {"status": "sent", "is_new_user": existing is None, **_dev(code)}


@router.post("/email-otp/verify")
def email_otp_verify(p: EmailOtpVerifyIn, request: Request, db: Session = Depends(get_db)):
    rate_limit(f"eotpver:{client_ip(request)}:{p.email}", 10, 600)
    if not check_otp(db, p.email, "login", p.code):
        raise HTTPException(400, "Invalid or expired OTP code. Please try again.")
    u = db.scalar(select(User).where(User.email == p.email))
    if u:
        if not u.active:
            raise HTTPException(403, "This account is disabled")
        if not u.email_verified:
            u.email_verified = True
            db.commit()
        return _auth_payload(u, db)
    cafe = db.scalar(select(Outlet).where(Outlet.slug == p.cafe_slug)) or db.scalar(
        select(Outlet).where(Outlet.slug == "urban-crave")
    )
    display_name = (p.name.strip() if p.name and p.name.strip() else p.email.split("@")[0])[:100]
    u = User(
        outlet_id=cafe.id if cafe else None,
        name=display_name,
        username=_unique_username(db, p.email.split("@")[0]),
        email=p.email,
        phone=None,
        email_verified=True,
        auth_provider="email_otp",
        password_hash=None,
        pin_hash=hash_pin(secrets.token_hex(8)),
        role=Role.CUSTOMER,  # HARDCODED — public signup can NEVER choose staff/admin roles
    )
    db.add(u)
    db.commit()
    return _auth_payload(u, db)


# ---------- email + password ----------
class RegisterIn(BaseModel):
    name: str
    email: str
    password: str
    phone: str | None = None
    cafe_slug: str = "urban-crave"

    _e = field_validator("email")(lambda cls, v: _norm_email(v))
    _p = field_validator("password")(lambda cls, v: _check_password(v))

    @field_validator("name")
    @classmethod
    def _n(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 2:
            raise ValueError("Enter your full name")
        return v[:100]


@router.post("/register")
async def register(p: RegisterIn, request: Request, db: Session = Depends(get_db)):
    """Public customer registration — strictly hardcodes role=CUSTOMER on the backend."""
    rate_limit(f"reg:{client_ip(request)}", 10, 600)
    existing = db.scalar(select(User).where(User.email == p.email))
    if existing is not None:
        raise HTTPException(409, "An account with this email already exists. Please sign in.")
    cafe = db.scalar(select(Outlet).where(Outlet.slug == p.cafe_slug)) or db.scalar(select(Outlet).where(Outlet.slug == "urban-crave"))
    phone = None
    if p.phone and p.phone.strip():
        try:
            phone = _norm_phone(p.phone)
        except ValueError:
            phone = None
    if phone and db.scalar(select(User).where(User.phone == phone)):
        raise HTTPException(409, "An account with this mobile number already exists. Please sign in with WhatsApp OTP.")
    u = User(
        outlet_id=cafe.id if cafe else None,
        name=p.name,
        username=_unique_username(db, p.email.split("@")[0]),
        email=p.email,
        phone=phone,
        email_verified=True,
        auth_provider="password",
        password_hash=hash_password(p.password),
        pin_hash=hash_pin(secrets.token_hex(8)),
        role=Role.CUSTOMER,  # HARDCODED — public signup can NEVER choose staff/admin roles
    )
    db.add(u)
    db.commit()
    return _auth_payload(u, db)


class VerifyIn(BaseModel):
    email: str
    code: str

    _e = field_validator("email")(lambda cls, v: _norm_email(v))


@router.post("/verify-email")
def verify_email(p: VerifyIn, request: Request, db: Session = Depends(get_db)):
    rate_limit(f"ver:{client_ip(request)}:{p.email}", 10, 600)
    u = db.scalar(select(User).where(User.email == p.email))
    if not u or not check_otp(db, p.email, "verify", p.code):
        raise HTTPException(400, "That code is invalid or has expired")
    u.email_verified = True
    db.commit()
    return _auth_payload(u, db)


class ResendIn(BaseModel):
    email: str
    purpose: str = "verify"

    _e = field_validator("email")(lambda cls, v: _norm_email(v))


@router.post("/resend")
async def resend(p: ResendIn, request: Request, db: Session = Depends(get_db)):
    rate_limit(f"resend:{client_ip(request)}:{p.email}", 5, 600)
    purpose = "reset" if p.purpose == "reset" else "verify"
    u = db.scalar(select(User).where(User.email == p.email))
    code = None
    if u and (purpose == "reset" or not u.email_verified):
        code = issue_otp(db, p.email, purpose)
        await deliver_code(p.email, code, purpose)
    return {"status": "sent", **_dev(code)}


class PasswordLoginIn(BaseModel):
    email: str
    password: str

    _e = field_validator("email")(lambda cls, v: _norm_email(v))


class StaffCreateIn(BaseModel):
    name: str
    email: str
    password: str
    phone: str | None = None
    pin: str = "1234"
    role: Literal["CASHIER", "KITCHEN"]

    _e = field_validator("email")(lambda cls, v: _norm_email(v))
    _p = field_validator("password")(lambda cls, v: _check_password(v))


class StaffUpdateIn(BaseModel):
    active: bool | None = None
    role: Literal["CASHIER", "KITCHEN"] | None = None


@router.get("/staff")
def list_cafe_staff(ctx: Ctx = Depends(require_role(Role.CAFE_ADMIN, Role.OWNER)), db: Session = Depends(get_db)):
    """List CASHIER & KITCHEN staff scoped strictly to the caller's cafe_id."""
    rows = db.scalars(
        select(User)
        .where(User.outlet_id == ctx.outlet_id, User.role.in_([Role.CASHIER, Role.KITCHEN]))
        .order_by(User.created_at.desc())
    ).all()
    return [
        {"id": str(u.id), "name": u.name, "email": u.email, "phone": u.phone, "role": u.role.value, "is_active": u.active}
        for u in rows
    ]


@router.post("/staff")
def create_cafe_staff(p: StaffCreateIn, ctx: Ctx = Depends(require_role(Role.CAFE_ADMIN, Role.OWNER)), db: Session = Depends(get_db)):
    """CAFE_ADMIN creates CASHIER or KITCHEN staff bound automatically to their cafe_id."""
    if db.scalar(select(User).where(User.email == p.email)):
        raise HTTPException(409, "Email already in use")
    staff_phone = p.phone.strip() if p.phone and p.phone.strip() else None
    if staff_phone and db.scalar(select(User).where(User.phone == staff_phone)):
        raise HTTPException(409, "Phone number already in use by another account")
    u = User(
        outlet_id=ctx.outlet_id,
        name=p.name.strip()[:100],
        username=_unique_username(db, p.email.split("@")[0]),
        email=p.email,
        phone=staff_phone,
        email_verified=True,
        auth_provider="password",
        password_hash=hash_password(p.password),
        pin_hash=hash_pin(p.pin if re.fullmatch(r"\d{4,6}", p.pin) else "1234"),
        role=Role(p.role),
        must_change_password=True,
        active=True,
    )
    db.add(u)
    db.commit()
    return {"id": str(u.id), "name": u.name, "email": u.email, "role": u.role.value, "is_active": u.active}


@router.patch("/staff/{user_id}")
def update_cafe_staff(user_id: uuid.UUID, p: StaffUpdateIn, ctx: Ctx = Depends(require_role(Role.CAFE_ADMIN, Role.OWNER)), db: Session = Depends(get_db)):
    u = db.get(User, user_id)
    if not u or u.outlet_id != ctx.outlet_id or u.role not in (Role.CASHIER, Role.KITCHEN):
        raise HTTPException(404, "Staff member not found in your cafe")
    if p.active is not None:
        u.active = p.active
    if p.role is not None:
        u.role = Role(p.role)
    db.commit()
    return {"ok": True, "id": str(u.id), "role": u.role.value, "is_active": u.active}


@router.post("/login-password")
def login_password(p: PasswordLoginIn, request: Request, db: Session = Depends(get_db)):
    rate_limit(f"pw:{client_ip(request)}", 20, 300)
    u = db.scalar(select(User).where(User.email == p.email))
    now = datetime.now(timezone.utc)
    if u and u.locked_until and u.locked_until.replace(tzinfo=timezone.utc) > now:
        raise HTTPException(429, "Too many attempts. Try again in a few minutes.")
    ok = verify_password(p.password, u.password_hash if u else None)
    if not u or not u.active or not ok:
        if u:
            u.failed_attempts += 1
            if u.failed_attempts >= 5:
                u.locked_until, u.failed_attempts = now + timedelta(minutes=5), 0
            db.commit()
        raise HTTPException(401, GENERIC_LOGIN_ERROR)
    if not u.email_verified:
        raise HTTPException(403, {"code": "email_unverified", "message": "Please verify your email to continue."})
    u.failed_attempts = 0
    db.commit()
    return _auth_payload(u, db)


class ForgotIn(BaseModel):
    email: str

    _e = field_validator("email")(lambda cls, v: _norm_email(v))


@router.post("/forgot")
async def forgot(p: ForgotIn, request: Request, db: Session = Depends(get_db)):
    rate_limit(f"forgot:{client_ip(request)}", 8, 600)
    u = db.scalar(select(User).where(User.email == p.email))
    code = None
    if u and u.active:
        code = issue_otp(db, p.email, "reset")
        await deliver_code(p.email, code, "reset")
    return {"status": "sent", **_dev(code)}  # identical response for unknown emails


class ResetIn(BaseModel):
    email: str
    code: str
    new_password: str

    _e = field_validator("email")(lambda cls, v: _norm_email(v))
    _p = field_validator("new_password")(lambda cls, v: _check_password(v))


@router.post("/reset")
def reset(p: ResetIn, request: Request, db: Session = Depends(get_db)):
    rate_limit(f"reset:{client_ip(request)}:{p.email}", 10, 600)
    u = db.scalar(select(User).where(User.email == p.email))
    if not u or not check_otp(db, p.email, "reset", p.code):
        raise HTTPException(400, "That code is invalid or has expired")
    u.password_hash = hash_password(p.new_password)
    u.email_verified = True
    u.failed_attempts, u.locked_until = 0, None
    db.commit()
    revoke_all_refresh(db, u.id)  # sign out every other session
    return {"status": "password_updated"}


# ---------- phone OTP (mobile) ----------
class PhoneIn(BaseModel):
    phone: str

    _ph = field_validator("phone")(lambda cls, v: _norm_phone(v))


@router.post("/otp/request")
async def otp_request(p: PhoneIn, request: Request, db: Session = Depends(get_db)):
    rate_limit(f"otpreq:{client_ip(request)}", 10, 600)
    rate_limit(f"otpreq:{p.phone}", 5, 600)
    code = issue_otp(db, p.phone, "login")
    await deliver_code(p.phone, code, "login")
    return {"status": "sent", **_dev(code)}


class PhoneVerifyIn(BaseModel):
    phone: str
    code: str
    name: str | None = None
    cafe_slug: str = "urban-crave"
    auto_create_customer: bool = False

    _ph = field_validator("phone")(lambda cls, v: _norm_phone(v))


@router.post("/otp/verify")
def otp_verify(p: PhoneVerifyIn, request: Request, db: Session = Depends(get_db)):
    rate_limit(f"otpver:{client_ip(request)}:{p.phone}", 10, 600)
    if not check_otp(db, p.phone, "login", p.code):
        raise HTTPException(400, "Invalid OTP, please try again")
    u = find_user_by_phone(db, p.phone, include_profile_fallback=True, customer_only_fallback=True)
    if u:
        if not u.active:
            raise HTTPException(403, "This account is disabled")
        if not u.phone:
            u.phone = p.phone
            pdata = dict(u.profile_data) if isinstance(u.profile_data, dict) else {}
            if not pdata.get("default_phone"):
                pdata["default_phone"] = p.phone
                u.profile_data = pdata
            db.commit()
        return _auth_payload(u, db)
    if p.auto_create_customer:
        cafe = db.scalar(select(Outlet).where(Outlet.slug == p.cafe_slug)) or db.scalar(
            select(Outlet).where(Outlet.slug == "urban-crave")
        )
        digits = "".join(ch for ch in p.phone if ch.isdigit())[-10:]
        display_name = (p.name.strip() if p.name and p.name.strip() else f"Guest {digits[-4:]}")[:100]
        u = User(
            outlet_id=cafe.id if cafe else None,
            name=display_name,
            username=_unique_username(db, f"wa_{digits[-6:]}"),
            email=None,
            phone=p.phone,
            email_verified=True,
            auth_provider="whatsapp_otp",
            password_hash=None,
            pin_hash=hash_pin(secrets.token_hex(8)),
            role=Role.CUSTOMER,
        )
        db.add(u)
        db.commit()
        return _auth_payload(u, db)
    return {"needs_profile": True, "signup_token": make_signup_token(p.phone)}


class ProfileIn(BaseModel):
    signup_token: str
    name: str
    email: str | None = None
    cafe_name: str = ""

    @field_validator("email")
    @classmethod
    def _e(cls, v):
        return _norm_email(v) if v and v.strip() else None

    @field_validator("name")
    @classmethod
    def _n(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 2:
            raise ValueError("Enter your full name")
        return v[:100]


@router.post("/profile-setup")
def profile_setup(p: ProfileIn, db: Session = Depends(get_db)):
    phone = decode_signup_token(p.signup_token)
    if db.scalar(select(User).where(User.phone == phone)):
        raise HTTPException(409, "This number is already registered. Please sign in.")
    if p.email and db.scalar(select(User).where(User.email == p.email)):
        raise HTTPException(409, "That email is already in use")
    u = _create_owner(db, name=p.name, cafe_name=p.cafe_name, email=p.email, phone=phone,
                      password_hash=None, provider="phone", verified=False)
    return _auth_payload(u, db)


# ---------- social ----------
def _social_login(db: Session, email: str, name: str, provider: str, cafe_name: str | None, cafe_slug: str = "urban-crave"):
    u = db.scalar(select(User).where(User.email == email))
    if not u:
        if cafe_name and cafe_name.strip():
            u = _create_owner(db, name=name, cafe_name=cafe_name, email=email, phone=None,
                              password_hash=None, provider=provider, verified=True)
        else:
            cafe = db.scalar(select(Outlet).where(Outlet.slug == cafe_slug)) or db.scalar(
                select(Outlet).where(Outlet.slug == "urban-crave")
            )
            u = User(
                outlet_id=cafe.id if cafe else None,
                name=(name or email.split("@")[0]).strip()[:100],
                username=_unique_username(db, email.split("@")[0]),
                email=email,
                phone=None,
                email_verified=True,
                auth_provider=provider,
                password_hash=None,
                pin_hash=hash_pin(secrets.token_hex(8)),
                role=Role.CUSTOMER,
            )
            db.add(u)
            db.commit()
    if not u.active:
        raise HTTPException(403, "User disabled")
    if not u.email_verified:
        u.email_verified = True
        db.commit()
    return _auth_payload(u, db)


class GoogleIn(BaseModel):
    id_token: str
    cafe_name: str | None = None
    cafe_slug: str = "urban-crave"


async def _verify_google_token(id_token: str) -> dict:
    async with httpx.AsyncClient(timeout=10) as c:
        r = await c.get("https://oauth2.googleapis.com/tokeninfo", params={"id_token": id_token})
    if r.status_code != 200:
        raise HTTPException(401, "Invalid Google token")
    info = r.json()
    if info.get("email_verified") != "true" or not info.get("email"):
        raise HTTPException(401, "Google account email is not verified")
    if settings.google_client_id and info.get("aud") != settings.google_client_id:
        raise HTTPException(401, "Google token audience mismatch")
    return info


@router.post("/google")
async def google_login(p: GoogleIn, db: Session = Depends(get_db)):
    info = await _verify_google_token(p.id_token)
    email = info["email"].strip().lower()
    name = (info.get("name") or email.split("@")[0]).strip()
    return _social_login(db, email, name, "google", p.cafe_name, p.cafe_slug)


class FirebasePhoneIn(BaseModel):
    id_token: str
    name: str | None = None
    cafe_slug: str = "urban-crave"


@router.post("/firebase-phone")
async def firebase_phone_login(p: FirebasePhoneIn, request: Request, db: Session = Depends(get_db)):
    """Verify a Firebase Phone Auth ID token via Google Identity Toolkit and sign in / register."""
    rate_limit(f"fbphone:{client_ip(request)}", 20, 300)
    if not settings.firebase_api_key:
        raise HTTPException(501, "Firebase Phone Auth is not configured on this server (set FIREBASE_API_KEY)")
    async with httpx.AsyncClient(timeout=10) as c:
        r = await c.post(
            "https://identitytoolkit.googleapis.com/v1/accounts:lookup",
            params={"key": settings.firebase_api_key},
            json={"idToken": p.id_token},
        )
    if r.status_code != 200:
        raise HTTPException(401, "Invalid or expired Firebase phone token")
    users = r.json().get("users") or []
    phone_raw = (users[0].get("phoneNumber") or "").strip() if users else ""
    if not phone_raw:
        raise HTTPException(401, "No verified phone number found on Firebase token")
    try:
        phone = _norm_phone(phone_raw)
    except ValueError:
        raise HTTPException(401, "Invalid phone number format")

    u = find_user_by_phone(db, phone, include_profile_fallback=True, customer_only_fallback=True)
    if u:
        if not u.active:
            raise HTTPException(403, "This account is disabled")
        if not u.phone:
            u.phone = phone
            pdata = dict(u.profile_data) if isinstance(u.profile_data, dict) else {}
            if not pdata.get("default_phone"):
                pdata["default_phone"] = phone
                u.profile_data = pdata
            db.commit()
        return _auth_payload(u, db)

    cafe = db.scalar(select(Outlet).where(Outlet.slug == p.cafe_slug)) or db.scalar(
        select(Outlet).where(Outlet.slug == "urban-crave")
    )
    display_name = (p.name.strip() if p.name and p.name.strip() else f"Guest {phone[-4:]}")[:100]
    u = User(
        outlet_id=cafe.id if cafe else None,
        name=display_name,
        username=_unique_username(db, f"guest_{phone[-6:]}"),
        email=None,
        phone=phone,
        email_verified=False,
        auth_provider="firebase_phone",
        password_hash=None,
        pin_hash=hash_pin(secrets.token_hex(8)),
        role=Role.CUSTOMER,  # HARDCODED — public signup can NEVER choose staff/admin roles
    )
    db.add(u)
    db.commit()
    return _auth_payload(u, db)


class GithubIn(BaseModel):
    code: str
    cafe_name: str | None = None


@router.post("/github")
async def github_login(p: GithubIn, db: Session = Depends(get_db)):
    if not settings.github_client_id or not settings.github_client_secret:
        raise HTTPException(501, "GitHub sign-in is not configured on this server")
    async with httpx.AsyncClient(timeout=10) as c:
        t = await c.post("https://github.com/login/oauth/access_token", headers={"Accept": "application/json"},
                         data={"client_id": settings.github_client_id, "client_secret": settings.github_client_secret,
                               "code": p.code})
        token = t.json().get("access_token") if t.status_code == 200 else None
        if not token:
            raise HTTPException(401, "GitHub sign-in failed. Please try again.")
        h = {"Authorization": f"Bearer {token}", "Accept": "application/vnd.github+json"}
        emails = (await c.get("https://api.github.com/user/emails", headers=h)).json()
        user = (await c.get("https://api.github.com/user", headers=h)).json()
    primary = next((e for e in emails if isinstance(e, dict) and e.get("primary") and e.get("verified")), None)
    if not primary:
        raise HTTPException(401, "Your GitHub account has no verified primary email")
    email = primary["email"].strip().lower()
    return _social_login(db, email, user.get("name") or user.get("login") or email.split("@")[0], "github", p.cafe_name)


# ---------- sessions ----------
class RefreshIn(BaseModel):
    refresh_token: str


@router.post("/refresh")
def refresh(p: RefreshIn, request: Request, db: Session = Depends(get_db)):
    rate_limit(f"refresh:{client_ip(request)}", 120, 300)
    u = rotate_refresh(db, p.refresh_token)
    if not u:
        raise HTTPException(401, "Session expired. Please sign in again.")
    return {"token": make_token(u), "refresh_token": issue_refresh(db, u)}


@router.post("/logout")
def logout(p: RefreshIn, db: Session = Depends(get_db)):
    revoke_refresh(db, p.refresh_token)
    return {"status": "signed_out"}


class LinkPhoneIn(BaseModel):
    phone: str
    code: str

    _ph = field_validator("phone")(lambda cls, v: _norm_phone(v))


@router.post("/link-phone")
def link_phone(p: LinkPhoneIn, request: Request, ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    """Verify an OTP and link a phone number to the signed-in account (merging a phone-only customer if present)."""
    rate_limit(f"linkph:{client_ip(request)}:{p.phone}", 10, 600)
    if not check_otp(db, p.phone, "login", p.code):
        raise HTTPException(400, "Invalid or expired OTP code. Please try again.")
    u = db.get(User, ctx.user.id)
    if not u or not u.active:
        raise HTTPException(404, "User not found")
    norm = normalize_e164(p.phone) or p.phone
    other = find_user_by_phone(db, norm, include_profile_fallback=False)
    if other and other.id != u.id:
        if other.role == Role.CUSTOMER and other.email is None:
            merge_phone_customer_into(db, u, other)
        else:
            raise HTTPException(409, "This phone number is already linked to another account.")
    u.phone = norm
    pdata = dict(u.profile_data) if isinstance(u.profile_data, dict) else {}
    pdata["default_phone"] = norm
    u.profile_data = pdata
    db.commit()
    return _auth_payload(u, db)


class ConsentIn(BaseModel):
    consent_version: str = "2026-12-dpdp-v1"
    accepted: bool = True
    whatsapp_opt_in: bool | None = None


@router.post("/me/consent")
def record_consent(p: ConsentIn, ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    """Record explicit DPDP Act (2023) data processing & WhatsApp consent."""
    u = db.get(User, ctx.user.id)
    if not u:
        raise HTTPException(404, "User not found")
    pdata = dict(u.profile_data) if isinstance(u.profile_data, dict) else {}
    now_iso = datetime.now(timezone.utc).isoformat()
    pdata["consent_version"] = p.consent_version[:40]
    pdata["consent_accepted"] = bool(p.accepted)
    if p.accepted:
        pdata["consent_accepted_at"] = now_iso
        pdata.pop("consent_withdrawn_at", None)
    else:
        pdata["consent_withdrawn_at"] = now_iso
    if p.whatsapp_opt_in is not None:
        pdata["whatsapp_opt_in"] = bool(p.whatsapp_opt_in)
        pdata["whatsapp_opt_updated_at"] = now_iso
    u.profile_data = pdata
    db.commit()
    return {
        "ok": True,
        "consent_version": pdata.get("consent_version"),
        "consent_accepted": pdata.get("consent_accepted"),
        "consent_accepted_at": pdata.get("consent_accepted_at"),
        "whatsapp_opt_in": pdata.get("whatsapp_opt_in", True),
    }


@router.get("/me/export")
def export_my_data(ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    """DPDP Act Section 11: export all personal data & order history held for the signed-in user."""
    u = db.get(User, ctx.user.id)
    if not u:
        raise HTTPException(404, "User not found")
    pdata = u.profile_data if isinstance(u.profile_data, dict) else {}
    orders = db.scalars(
        select(Order)
        .options(selectinload(Order.items))
        .where(Order.created_by == u.id)
        .order_by(Order.created_at.desc())
        .limit(200)
    ).all()
    return {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "account": {
            "id": str(u.id),
            "name": u.name,
            "email": u.email,
            "phone": u.phone,
            "role": u.role.value if hasattr(u.role, "value") else str(u.role),
            "auth_provider": u.auth_provider,
            "created_at": u.created_at.isoformat() if u.created_at else None,
        },
        "consent": {
            "version": pdata.get("consent_version"),
            "accepted": pdata.get("consent_accepted"),
            "accepted_at": pdata.get("consent_accepted_at"),
            "whatsapp_opt_in": pdata.get("whatsapp_opt_in", True),
        },
        "saved_profile": {
            "default_phone": pdata.get("default_phone", ""),
            "addresses": pdata.get("addresses", []),
        },
        "orders": [
            {
                "id": str(o.id),
                "bill_no": o.bill_no,
                "source": o.source,
                "status": o.status.value if hasattr(o.status, "value") else str(o.status),
                "total": float(o.total),
                "tax_amount": float(o.tax_amount),
                "payment_method": o.payment_method,
                "delivery_address": o.delivery_address,
                "created_at": o.created_at.isoformat() if o.created_at else None,
                "items": [{"name": i.name, "qty": i.qty, "unit_price": float(i.unit_price)} for i in o.items if not i.is_void],
            }
            for o in orders
        ],
    }


@router.delete("/me")
def delete_my_account(ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    """DPDP Right to Erasure & Google Play Account Deletion.

    Erases personal data (account, email, phone, saved addresses, refresh tokens) while
    anonymizing historical order PII so statutory GST invoice totals remain intact.
    """
    u = db.get(User, ctx.user.id)
    if not u:
        raise HTTPException(404, "User not found")
    if u.role != Role.CUSTOMER:
        raise HTTPException(
            403,
            "Staff and cafe owner accounts must be deactivated by your Cafe Admin or Platform Support to preserve audit trails.",
        )
    # Anonymize PII on historical orders (both user-linked and phone-matched guest/WhatsApp orders)
    from sqlalchemy import or_
    from ..services.identity import phone_tail10
    pdata = u.profile_data if isinstance(u.profile_data, dict) else {}
    anon_conds = [Order.created_by == u.id]
    for raw_ph in (u.phone, str(pdata.get("default_phone") or "")):
        tail = phone_tail10(raw_ph)
        if tail:
            anon_conds.append(Order.customer_phone.like(f"%{tail}"))
    db.execute(
        sa_update(Order)
        .where(or_(*anon_conds))
        .values(
            customer_name="Deleted User",
            customer_phone="",
            delivery_address="",
            created_by=None,
        )
    )
    db.execute(sa_delete(RefreshToken).where(RefreshToken.user_id == u.id))
    db.delete(u)
    db.commit()
    return {"ok": True, "status": "account_deleted"}


class PushTokenIn(BaseModel):
    token: str = Field(min_length=10, max_length=512)
    platform: str = "android"


@router.post("/me/push-token")
def register_push_token(p: PushTokenIn, ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)):
    """Save the user's native Android/iOS FCM push token (up to 5 devices)."""
    u = db.get(User, ctx.user.id)
    if not u:
        raise HTTPException(404, "User not found")
    pdata = dict(u.profile_data) if isinstance(u.profile_data, dict) else {}
    existing = [t for t in (pdata.get("fcm_tokens") or []) if isinstance(t, str) and t.strip()]
    tok = p.token.strip()
    updated = [tok] + [t for t in existing if t != tok]
    pdata["fcm_tokens"] = updated[:5]
    pdata["push_platform"] = p.platform[:20]
    u.profile_data = pdata
    db.commit()
    return {"ok": True, "registered_devices": len(pdata["fcm_tokens"])}


class BroadcastPushIn(BaseModel):
    title: str = Field(min_length=2, max_length=120)
    body: str = Field(min_length=2, max_length=300)
    image_url: str = Field(default="", max_length=500)
    deep_link: str = Field(default="#/menu", max_length=120)


@router.post("/notifications/broadcast")
async def broadcast_offer_push(
    p: BroadcastPushIn,
    ctx: Ctx = Depends(require_role(Role.OWNER, Role.CAFE_ADMIN)),
    db: Session = Depends(get_db),
):
    """Send a Zomato-style promotional push notification to all app customers of this cafe."""
    from ..services.fcm import broadcast_push_to_outlet_customers
    result = await broadcast_push_to_outlet_customers(
        db,
        ctx.outlet_id,
        title=p.title.strip(),
        body=p.body.strip(),
        image_url=p.image_url.strip(),
        deep_link=p.deep_link.strip() or "#/menu",
    )
    return {"ok": True, **result}


@router.get("/me")
def me(ctx: Ctx = Depends(current_ctx)):
    pdata = ctx.user.profile_data if isinstance(ctx.user.profile_data, dict) else {}
    return {
        "id": str(ctx.user.id),
        "name": ctx.user.name,
        "email": ctx.user.email,
        "phone": ctx.user.phone,
        "role": ctx.user.role,
        "consent_accepted": bool(pdata.get("consent_accepted", False)),
        "consent_version": pdata.get("consent_version"),
        "whatsapp_opt_in": pdata.get("whatsapp_opt_in", True),
    }
