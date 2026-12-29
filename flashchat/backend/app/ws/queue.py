"""Store-and-Delete ephemeral queue backed by Redis Streams.

Messages are queued ONLY when a target device is offline, with a 30-day TTL,
and permanently deleted via XDEL the instant the recipient ACKs delivery.
"""
import json
from typing import Any

from ..config import settings
from ..redis_client import k_inbox, redis_client


async def enqueue_for_device(device_id: str, payload: dict[str, Any]) -> str:
    """Push an undelivered message onto a device's Redis Stream with 30-day TTL."""
    key = k_inbox(device_id)
    stream_id = await redis_client.xadd(key, {"payload": json.dumps(payload)})
    await redis_client.expire(key, settings.offline_queue_ttl_sec)
    return str(stream_id)


async def read_pending_for_device(device_id: str, count: int = 200) -> list[tuple[str, dict[str, Any]]]:
    """Read all queued offline messages for a reconnecting device."""
    key = k_inbox(device_id)
    entries = await redis_client.xrange(key, min="-", max="+", count=count)
    out: list[tuple[str, dict[str, Any]]] = []
    for stream_id, fields in entries:
        raw = fields.get("payload")
        if not raw:
            continue
        try:
            out.append((stream_id, json.loads(raw)))
        except json.JSONDecodeError:
            await redis_client.xdel(key, stream_id)
    return out


async def ack_and_delete(device_id: str, stream_id: str) -> None:
    """Permanently delete a delivered message from the server (Store-and-Delete)."""
    if not stream_id:
        return
    await redis_client.xdel(k_inbox(device_id), stream_id)
