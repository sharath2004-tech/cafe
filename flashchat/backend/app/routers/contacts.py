import uuid
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..db import get_db
from ..models import Contact, Group, GroupMember, User
from ..security import get_current_user

router = APIRouter(prefix="/directory", tags=["directory"])


class AddContactIn(BaseModel):
    username: str


class CreateGroupIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    member_ids: list[str] = Field(default_factory=list)


@router.get("/users")
async def search_users(q: str = "", user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    stmt = select(User).where(User.id != user.id).order_by(User.username).limit(50)
    if q.strip():
        like = f"%{q.strip().lower()}%"
        stmt = stmt.where(User.username.ilike(like) | User.display_name.ilike(like))
    rows = (await db.scalars(stmt)).all()
    return [{"id": str(u.id), "username": u.username, "display_name": u.display_name} for u in rows]


@router.post("/contacts")
async def add_contact(p: AddContactIn, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    target = await db.scalar(select(User).where(User.username == p.username.strip().lower()))
    if not target or target.id == user.id:
        raise HTTPException(404, "User not found")
    existing = await db.scalar(
        select(Contact).where(Contact.owner_id == user.id, Contact.contact_user_id == target.id)
    )
    if not existing:
        db.add(Contact(owner_id=user.id, contact_user_id=target.id, nickname=target.display_name))
        await db.commit()
    return {"id": str(target.id), "username": target.username, "display_name": target.display_name}


@router.post("/groups")
async def create_group(p: CreateGroupIn, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    grp = Group(name=p.name.strip(), created_by=user.id)
    db.add(grp)
    await db.flush()
    ids = {user.id}
    for mid in p.member_ids:
        try:
            ids.add(uuid.UUID(mid))
        except ValueError:
            continue
    for uid in ids:
        db.add(GroupMember(group_id=grp.id, user_id=uid, role="ADMIN" if uid == user.id else "MEMBER"))
    await db.commit()
    return {"id": str(grp.id), "name": grp.name, "member_ids": [str(u) for u in ids]}
