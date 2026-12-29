import redis.asyncio as redis

from .config import settings

redis_client: redis.Redis = redis.from_url(settings.redis_url, decode_responses=True)


def k_ws_user(user_id: str) -> str:
    """Hash: device_id -> gateway node_id for all active sockets of a user."""
    return f"ws:user:{user_id}"


def k_presence(user_id: str) -> str:
    """String 'online' with 35s TTL refreshed by 15s heartbeat."""
    return f"presence:{user_id}"


def k_last_seen(user_id: str) -> str:
    """String Unix epoch ms recorded on disconnect."""
    return f"last_seen:{user_id}"


def k_typing(chat_id: str, user_id: str) -> str:
    """Ephemeral typing indicator key with 5s TTL."""
    return f"typing:{chat_id}:{user_id}"


def k_inbox(device_id: str) -> str:
    """Redis Stream holding undelivered messages for an offline device (30-day TTL, XDEL on ACK)."""
    return f"inbox:{device_id}"


def k_node_channel(node_id: str) -> str:
    """Redis Pub/Sub channel for routing frames horizontally to a specific WS gateway node."""
    return f"pubsub:node:{node_id}"


def k_dedup(client_msg_id: str) -> str:
    """Short-TTL idempotency key preventing duplicate delivery on flaky reconnects."""
    return f"dedup:{client_msg_id}"
