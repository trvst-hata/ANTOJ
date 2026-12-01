"""Redis client management for queue production and health checks."""

from functools import lru_cache

from redis import Redis

from app.core.config import Settings, get_settings


@lru_cache(maxsize=1)
def _build_redis_client(
    redis_url: str | None,
    host: str,
    port: int,
    db: int,
    password: str | None,
) -> Redis:
    if redis_url:
        return Redis.from_url(
            redis_url,
            decode_responses=True,
            socket_connect_timeout=3,
            socket_timeout=3,
        )
    return Redis(
        host=host,
        port=port,
        db=db,
        password=password,
        decode_responses=True,
        socket_connect_timeout=3,
        socket_timeout=3,
    )


def get_redis_client(settings: Settings | None = None) -> Redis:
    """Return a configured Redis client instance."""
    cfg = settings or get_settings()
    return _build_redis_client(
        cfg.redis_url,
        cfg.redis_host,
        cfg.redis_port,
        cfg.redis_db,
        cfg.redis_password,
    )
