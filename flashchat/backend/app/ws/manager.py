"""Horizontally scalable WebSocket ConnectionManager with Redis Pub/Sub & Store-and-Delete delivery."""
import asyncio
import json
import time
import uuid
from typing import Any

from fastapi import WebSocket
from sqlalchemy import select

from ..config import settings
from ..db import AsyncSessionLocal
from ..models import Device, GroupMember
from ..redis_client import (
    k_dedup,
    k_last_seen,
    k_node_channel,
    k_presence,
    k_typing,
    k_ws_user,
    redis_client,
)
from .queue import ack_and_delete, enqueue_for_device, read_pending_for_device


class ConnectionManager:
    def __init__(self) -> None:
        # Local in-memory map on THIS gateway node: user_id -> {device_id: WebSocket}
        self._local: dict[str, dict[str, WebSocket]] = {}
        self._pubsub_task: asyncio.Task | None = None

    async def start_pubsub_listener(self) -> None:
        """Subscribe to this node's Redis Pub/Sub channel for cross-node message delivery."""
        if self._pubsub_task and not self._pubsub_task.done():
            return
        self._pubsub_task = asyncio.create_task(self._listen_loop())

    async def stop_pubsub_listener(self) -> None:
        if self._pubsub_task:
            self._pubsub_task.cancel()
            try:
                await self._pubsub_task
            except asyncio.CancelledError:
                pass

    async def _listen_loop(self) -> None:
        pubsub = redis_client.pubsub()
        await pubsub.subscribe(k_node_channel(settings.node_id))
        try:
            async for message in pubsub.listen():
                if message.get("type") != "message":
                    continue
                try:
                    env = json.loads(message["data"])
                    await self._deliver_local(
                        env["target_user_id"],
                        env["payload"],
                        target_device_id=env.get("target_device_id"),
                    )
                except Exception:
                    continue
        finally:
            await pubsub.unsubscribe(k_node_channel(settings.node_id))
            await pubsub.close()

    async def connect(self, user_id: str, device_id: str, ws: WebSocket) -> None:
        await ws.accept()
        self._local.setdefault(user_id, {})[device_id] = ws
        # Register device -> gateway node in Redis + mark user online
        pipe = redis_client.pipeline()
        pipe.hset(k_ws_user(user_id), device_id, settings.node_id)
        pipe.set(k_presence(user_id), "online", ex=settings.presence_ttl_sec)
        await pipe.execute()

        # Drain any offline messages stored in Redis Streams for this device
        pending = await read_pending_for_device(device_id)
        for stream_id, payload in pending:
            frame = {**payload, "stream_id": stream_id}
            await self._safe_send(ws, frame)

    async def disconnect(self, user_id: str, device_id: str) -> None:
        user_sockets = self._local.get(user_id)
        if user_sockets:
            user_sockets.pop(device_id, None)
            if not user_sockets:
                self._local.pop(user_id, None)

        await redis_client.hdel(k_ws_user(user_id), device_id)
        remaining = await redis_client.hlen(k_ws_user(user_id))
        if remaining == 0:
            now_ms = int(time.time() * 1000)
            pipe = redis_client.pipeline()
            pipe.delete(k_presence(user_id))
            pipe.set(k_last_seen(user_id), str(now_ms))
            await pipe.execute()

    async def heartbeat(self, user_id: str, device_id: str, ws: WebSocket) -> None:
        pipe = redis_client.pipeline()
        pipe.hset(k_ws_user(user_id), device_id, settings.node_id)
        pipe.set(k_presence(user_id), "online", ex=settings.presence_ttl_sec)
        await pipe.execute()
        await self._safe_send(ws, {"type": "pong", "ts": int(time.time() * 1000)})

    async def _safe_send(self, ws: WebSocket, payload: dict[str, Any]) -> bool:
        try:
            await ws.send_json(payload)
            return True
        except Exception:
            return False

    async def _deliver_local(
        self,
        user_id: str,
        payload: dict[str, Any],
        target_device_id: str | None = None,
    ) -> bool:
        sockets = self._local.get(user_id) or {}
        if target_device_id:
            ws = sockets.get(target_device_id)
            return await self._safe_send(ws, payload) if ws else False
        sent_any = False
        for ws in list(sockets.values()):
            if await self._safe_send(ws, payload):
                sent_any = True
        return sent_any

    async def route_to_user_devices(self, user_id: str, payload: dict[str, Any], persist_if_offline: bool = True) -> None:
        """Deliver to every registered device of `user_id` (live via WS/PubSub, or Redis Stream if offline)."""
        active_routes: dict[str, str] = await redis_client.hgetall(k_ws_user(user_id))

        # Fetch all registered devices for multi-device fan-out
        async with AsyncSessionLocal() as db:
            dev_ids = [
                str(d)
                for d in (await db.scalars(select(Device.id).where(Device.user_id == uuid.UUID(user_id)))).all()
            ]
        # Include any active device IDs even if cache-only
        all_device_ids = set(dev_ids) | set(active_routes.keys())
        if not all_device_ids:
            # User has no registered devices yet; queue under user_id fallback
            if persist_if_offline:
                await enqueue_for_device(user_id, payload)
            return

        for dev_id in all_device_ids:
            node_id = active_routes.get(dev_id)
            if node_id == settings.node_id:
                ok = await self._deliver_local(user_id, payload, target_device_id=dev_id)
                if not ok and persist_if_offline:
                    await enqueue_for_device(dev_id, payload)
            elif node_id:
                # Forward horizontally via Redis Pub/Sub to the gateway holding that socket
                env = {"target_user_id": user_id, "target_device_id": dev_id, "payload": payload}
                await redis_client.publish(k_node_channel(node_id), json.dumps(env))
            elif persist_if_offline:
                # Device is offline -> Store-and-Delete Redis Stream (30-day TTL)
                await enqueue_for_device(dev_id, payload)

    async def handle_send_message(self, sender_id: str, sender_device_id: str, ws: WebSocket, frame: dict[str, Any]) -> None:
        client_msg_id = frame["client_msg_id"]
        # Idempotency check so flaky retries never duplicate messages
        is_new = await redis_client.set(k_dedup(client_msg_id), "1", ex=settings.dedup_ttl_sec, nx=True)
        server_ts = int(time.time() * 1000)

        # Immediately ACK SENT (single tick) back to sender
        await self._safe_send(ws, {
            "type": "msg.status",
            "client_msg_id": client_msg_id,
            "msg_id": client_msg_id,
            "chat_id": frame["chat_id"],
            "status": "SENT",
            "server_ts": server_ts,
        })
        if not is_new:
            return

        outgoing = {
            "type": "msg.new",
            "msg_id": client_msg_id,
            "chat_id": frame["chat_id"],
            "sender_id": sender_id,
            "is_group": bool(frame.get("is_group", False)),
            "body": frame.get("body", ""),
            "media_key": frame.get("media_key"),
            "media_iv": frame.get("media_iv"),
            "media_mime": frame.get("media_mime"),
            "reply_to_id": frame.get("reply_to_id"),
            "created_at": frame.get("created_at", server_ts),
            "server_ts": server_ts,
        }

        if outgoing["is_group"]:
            async with AsyncSessionLocal() as db:
                member_ids = [
                    str(uid)
                    for uid in (
                        await db.scalars(
                            select(GroupMember.user_id).where(GroupMember.group_id == uuid.UUID(frame["recipient_id"]))
                        )
                    ).all()
                ]
            for member_id in member_ids:
                if member_id != sender_id:
                    await self.route_to_user_devices(member_id, outgoing, persist_if_offline=True)
        else:
            await self.route_to_user_devices(frame["recipient_id"], outgoing, persist_if_offline=True)

        # Also sync to sender's OTHER devices (phone <-> web)
        active_sender_devs = await redis_client.hgetall(k_ws_user(sender_id))
        for dev_id, node_id in active_sender_devs.items():
            if dev_id == sender_device_id:
                continue
            sync_payload = {**outgoing, "type": "msg.sync"}
            if node_id == settings.node_id:
                await self._deliver_local(sender_id, sync_payload, target_device_id=dev_id)
            else:
                await redis_client.publish(
                    k_node_channel(node_id),
                    json.dumps({"target_user_id": sender_id, "target_device_id": dev_id, "payload": sync_payload}),
                )

    async def handle_ack(self, ack_user_id: str, ack_device_id: str, frame: dict[str, Any]) -> None:
        """Recipient acknowledged receipt (DELIVERED or READ) -> permanently XDEL from Redis + notify sender."""
        stream_id = frame.get("stream_id")
        if stream_id:
            await ack_and_delete(ack_device_id, stream_id)

        receipt = {
            "type": "msg.status",
            "msg_id": frame["msg_id"],
            "client_msg_id": frame["msg_id"],
            "chat_id": frame["chat_id"],
            "by_user_id": ack_user_id,
            "status": frame["status"],  # DELIVERED | READ
            "ts": int(time.time() * 1000),
        }
        await self.route_to_user_devices(frame["sender_id"], receipt, persist_if_offline=True)

    async def handle_typing(self, sender_id: str, frame: dict[str, Any]) -> None:
        chat_id = frame["chat_id"]
        is_typing = bool(frame.get("is_typing", True))
        if is_typing:
            await redis_client.set(k_typing(chat_id, sender_id), "1", ex=settings.typing_ttl_sec)
        else:
            await redis_client.delete(k_typing(chat_id, sender_id))

        await self.route_to_user_devices(
            frame["recipient_id"],
            {"type": "typing", "chat_id": chat_id, "user_id": sender_id, "is_typing": is_typing},
            persist_if_offline=False,
        )

    async def get_presence(self, user_ids: list[str]) -> dict[str, dict[str, Any]]:
        if not user_ids:
            return {}
        pipe = redis_client.pipeline()
        for uid in user_ids:
            pipe.exists(k_presence(uid))
            pipe.get(k_last_seen(uid))
        results = await pipe.execute()
        out: dict[str, dict[str, Any]] = {}
        for idx, uid in enumerate(user_ids):
            is_online = bool(results[idx * 2])
            last_seen = results[idx * 2 + 1]
            out[uid] = {
                "status": "ONLINE" if is_online else "OFFLINE",
                "last_seen": int(last_seen) if last_seen else None,
            }
        return out


manager = ConnectionManager()
