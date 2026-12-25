"""Simple in-memory sliding-window rate limiter."""

from collections import defaultdict, deque
import threading
import time

from fastapi import HTTPException, status

_lock = threading.Lock()
_buckets: dict[str, deque[float]] = defaultdict(deque)


def check_rate_limit(
    key: str,
    *,
    max_requests: int = 5,
    window_seconds: int = 900,
) -> None:
    """Raise 429 if `key` exceeded `max_requests` within `window_seconds`."""
    now = time.monotonic()
    cutoff = now - window_seconds

    with _lock:
        dq = _buckets[key]
        while dq and dq[0] <= cutoff:
            dq.popleft()

        if len(dq) >= max_requests:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau ít phút.",
            )
        dq.append(now)


def reset_rate_limits() -> None:
    """Clear all rate limit buckets (useful in unit tests)."""
    with _lock:
        _buckets.clear()