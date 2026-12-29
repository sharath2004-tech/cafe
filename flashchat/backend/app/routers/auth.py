import uuid
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..db import get_db
from ..models import Device, User
from ..security import create_access_token, get_current_user, hash_password, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])


class RegisterIn(BaseModel):
    username: str = Field(min_length=3, max_length=40)
    display_name: str = Field(min_length=1, max_length=100)
    password: str = Field(min_length=6, max_length=128)
    device_name: str = "Web Browser"


class LoginIn(BaseModel):
    username: str
    password: str
    device_name: str = "Web Browser"
    device_id: str | None = None


@router.post("/register")
async def register(p: RegisterIn, db: AsyncSession = Depends(get_db)):
    uname = p.username.strip().lower()
    if await db.scalar(select(User).where(User.username == uname)):
        raise HTTPException(409, "Username already taken")
    user = User(
        username=uname,
        display_name=p.display_name.strip(),
        password_hash=hash_password(p.password),
    )
    db.add(user)
    await db.flush()
    device = Device(user_id=user.id, device_name=p.device_name[:80])
    db.add(device)
    await db.commit()
    return {
        "token": create_access_token(user.id, device.id),
        "user": {"id": str(user.id), "username": user.username, "display_name": user.display_name},
        "device_id": str(device.id),
    }


@router.post("/login")
async def login(p: LoginIn, db: AsyncSession = Depends(get_db)):
    uname = p.username.strip().lower()
    user = await db.scalar(select(User).where(User.username == uname))
    if not user or not verify_password(p.password, user.password_hash):
        raise HTTPException(401, "Invalid username or password")

    device = None
    if p.device_id:
        try:
            device = await db.scalar(
                select(Device).where(Device.id == uuid.UUID(p.device_id), Device.user_id == user.id)
            )
        except ValueError:
            device = None
    if not device:
        device = Device(user_id=user.id, device_name=p.device_name[:80])
        db.add(device)
        await db.commit()

    return {
        "token": create_access_token(user.id, device.id),
        "user": {"id": str(user.id), "username": user.username, "display_name": user.display_name},
        "device_id": str(device.id),
    }


@router.get("/me")
async def me(user: User = Depends(get_current_user)):
    return {"id": str(user.id), "username": user.username, "display_name": user.display_name}
