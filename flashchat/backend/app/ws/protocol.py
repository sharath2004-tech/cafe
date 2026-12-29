"""Wire protocol frames exchanged over WebSocket."""
from typing import Any, Literal
from pydantic import BaseModel, Field


class SendMessageFrame(BaseModel):
    type: Literal["msg.send"] = "msg.send"
    client_msg_id: str = Field(min_length=4, max_length=64)
    chat_id: str
    recipient_id: str  # target user_id (or group_id when is_group=True)
    is_group: bool = False
    body: str = ""
    media_key: str | None = None
    media_iv: str | None = None  # AES-GCM IV when client-side encrypted
    media_mime: str | None = None
    reply_to_id: str | None = None
    created_at: int  # Unix epoch ms from sender


class AckFrame(BaseModel):
    type: Literal["msg.ack"] = "msg.ack"
    msg_id: str
    stream_id: str | None = None  # Redis Stream ID to permanently XDEL
    sender_id: str
    chat_id: str
    status: Literal["DELIVERED", "READ"]


class TypingFrame(BaseModel):
    type: Literal["typing"] = "typing"
    chat_id: str
    recipient_id: str
    is_typing: bool = True


class PresenceQueryFrame(BaseModel):
    type: Literal["presence.query"] = "presence.query"
    user_ids: list[str] = Field(default_factory=list, max_length=100)


class HeartbeatFrame(BaseModel):
    type: Literal["ping"] = "ping"


class Envelope(BaseModel):
    """Generic envelope for Redis Pub/Sub cross-node forwarding."""
    target_user_id: str
    target_device_id: str | None = None
    payload: dict[str, Any]
