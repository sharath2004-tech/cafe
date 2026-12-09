import uuid
from datetime import datetime, timedelta, timezone

import bcrypt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from sqlalchemy.orm import Session

from .config import settings
from .db import get_db
from .models import Outlet, Role, SubStatus, User

bearer = HTTPBearer(auto_error=False)


def hash_pin(pin: str) -> str:
    return bcrypt.hashpw(pin.encode(), bcrypt.gensalt()).decode()


def verify_pin(pin: str, hashed: str) -> bool:
    return bcrypt.checkpw(pin.encode(), hashed.encode())


def make_token(user: User) -> str:
    exp = datetime.now(timezone.utc) + timedelta(hours=settings.jwt_expire_hours)
    return jwt.encode(
        {"sub": str(user.id), "outlet_id": str(user.outlet_id) if user.outlet_id else None,
         "role": user.role.value, "exp": exp},
        settings.jwt_secret, algorithm="HS256")


def decode_token(token: str) -> dict:
    try:
        return jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
    except JWTError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid token")


class Ctx:
    """Authenticated request context. outlet_id ALWAYS comes from the JWT, never from client input."""
    def __init__(self, user: User, outlet_id: uuid.UUID | None):
        self.user, self.outlet_id = user, outlet_id


def current_ctx(cred: HTTPAuthorizationCredentials | None = Depends(bearer),
                db: Session = Depends(get_db)) -> Ctx:
    if not cred:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")
    data = decode_token(cred.credentials)
    user = db.get(User, uuid.UUID(data["sub"]))
    if not user or not user.active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "User disabled")
    return Ctx(user, user.outlet_id)


def tenant_ctx(ctx: Ctx = Depends(current_ctx), db: Session = Depends(get_db)) -> Ctx:
    """Tenant endpoints: require an outlet and an active subscription."""
    if ctx.outlet_id is None:
        raise HTTPException(403, "Tenant endpoint requires an outlet user")
    outlet = db.get(Outlet, ctx.outlet_id)
    if (outlet.subscription_status == SubStatus.SUSPENDED):
        raise HTTPException(403, "Outlet suspended. Contact support.")
    exp = outlet.subscription_expires_on
    if outlet.subscription_status == SubStatus.EXPIRED or (exp and exp < datetime.now().date()):
        raise HTTPException(402, "Subscription expired. Please renew.")
    return ctx


def roles(*allowed: Role):
    def dep(ctx: Ctx = Depends(tenant_ctx)) -> Ctx:
        if ctx.user.role not in allowed and ctx.user.role != Role.SUPER_ADMIN:
            raise HTTPException(403, "Insufficient role")
        return ctx
    return dep


def super_admin(ctx: Ctx = Depends(current_ctx)) -> Ctx:
    if ctx.user.role != Role.SUPER_ADMIN:
        raise HTTPException(403, "Super admin only")
    return ctx
