"""Redis session/cache helpers."""

import json
from typing import Optional

import redis.asyncio as redis

from .config import settings

redis_client: Optional[redis.Redis] = None


async def init_redis():
    """Create the global Redis connection pool."""
    global redis_client
    redis_client = redis.from_url(
        settings.REDIS_URL,
        decode_responses=True,
        socket_connect_timeout=2,
        socket_timeout=2,
    )
    try:
        await redis_client.ping()
        print("[OK] Redis connected")
    except Exception as e:
        print(f"[WARN] Redis connection failed: {e}")
        redis_client = None


async def close_redis():
    """Gracefully close the Redis connection pool."""
    global redis_client
    if redis_client:
        await redis_client.close()
        redis_client = None


# ─── Session helpers ──────────────────────────────────────────────────
async def cache_user_session(user_id: str, data: dict, ttl: int = 86400):
    """Cache user session data for 24h."""
    if redis_client:
        await redis_client.setex(f"session:{user_id}", ttl, json.dumps(data))


async def get_cached_session(user_id: str) -> Optional[dict]:
    """Retrieve cached session data."""
    if redis_client:
        raw = await redis_client.get(f"session:{user_id}")
        if raw:
            return json.loads(raw)
    return None


async def invalidate_session(user_id: str):
    """Remove user session from cache."""
    if redis_client:
        await redis_client.delete(f"session:{user_id}")


# ─── Analytics cache ─────────────────────────────────────────────────
async def cache_analytics(key: str, data: dict, ttl: int = 60):
    """Cache analytics results for 60s."""
    if redis_client:
        await redis_client.setex(f"analytics:{key}", ttl, json.dumps(data))


async def get_cached_analytics(key: str) -> Optional[dict]:
    """Retrieve cached analytics."""
    if redis_client:
        raw = await redis_client.get(f"analytics:{key}")
        if raw:
            return json.loads(raw)
    return None
