"""Redis queue producer and Pub/Sub helpers for asynchronous code judging jobs."""

import json
from typing import Any

from redis import Redis
from redis.exceptions import RedisError

from app.schemas.submission import JudgeJobPayload


def submission_events_channel(submission_id: int) -> str:
    """Return the Redis Pub/Sub channel name for a submission's real-time status events."""
    return f"antoj:submission:{submission_id}:events"


def publish_submission_event(redis_client: Redis, payload: dict[str, Any]) -> None:
    """Publish a submission status snapshot to Redis Pub/Sub (best-effort, non-fatal)."""
    submission_id = payload.get("submission_id")
    if not isinstance(submission_id, int) or submission_id <= 0:
        return
    try:
        redis_client.publish(
            submission_events_channel(submission_id),
            json.dumps(payload),
        )
    except RedisError:
        return


class JudgeQueueProducer:
    """Pushes serialized judge jobs onto a Redis List consumed FIFO by ANTOJ-48 workers."""

    def __init__(self, redis_client: Redis, queue_key: str) -> None:
        self._redis = redis_client
        self._queue_key = queue_key

    @property
    def queue_key(self) -> str:
        return self._queue_key

    def enqueue_submission(self, job: JudgeJobPayload) -> int:
        """Append a judge job to the tail of the Redis queue (FIFO via RPUSH/BLPOP)."""
        return int(self._redis.rpush(self._queue_key, job.model_dump_json()))
