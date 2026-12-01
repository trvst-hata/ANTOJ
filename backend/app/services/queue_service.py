"""Redis queue producer for asynchronous code judging jobs."""

from redis import Redis

from app.schemas.submission import JudgeJobPayload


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
