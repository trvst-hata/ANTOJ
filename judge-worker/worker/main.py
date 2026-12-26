"""Redis queue consumer loop and job processor for the ANTOJ judge worker."""

from datetime import datetime, timezone
import json
import logging
import signal
import socket
import time

from redis import Redis
from redis.exceptions import RedisError
from sqlalchemy.orm import Session, sessionmaker

from worker.config import WorkerSettings, get_worker_settings
from worker.db import (
    claim_submission_for_judging,
    create_session_factory,
    create_worker_engine,
    load_submission_context,
    mark_submission_failed,
    save_judge_outcome,
)
from worker.sandbox import SUPPORTED_LANGUAGES, DockerSandboxRunner

WORKER_HEARTBEAT_KEY = "antoj:worker:heartbeat"
WORKER_HEARTBEAT_TTL_S = 30


def publish_worker_heartbeat(redis_client: Redis, settings: WorkerSettings) -> None:
    """Publish a short-lived worker heartbeat key to Redis for /api/system/status."""
    payload = {
        "hostname": socket.gethostname(),
        "sandbox_image": settings.sandbox_image,
        "supported_languages": list(SUPPORTED_LANGUAGES),
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    try:
        redis_client.set(WORKER_HEARTBEAT_KEY, json.dumps(payload), ex=WORKER_HEARTBEAT_TTL_S)
    except RedisError as exc:
        logger.debug("Worker heartbeat publish skipped: %s", exc)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("antoj.judge_worker")


def build_redis_client(settings: WorkerSettings) -> Redis:
    """Create a Redis client from worker settings."""
    if settings.redis_url:
        return Redis.from_url(settings.redis_url, decode_responses=True)
    return Redis(
        host=settings.redis_host,
        port=settings.redis_port,
        db=settings.redis_db,
        password=settings.redis_password,
        decode_responses=True,
    )


def parse_job_submission_id(raw_payload: str) -> int:
    """Extract submission_id from JSON job payload (or plain integer string)."""
    stripped = raw_payload.strip()
    if stripped.isdigit():
        submission_id = int(stripped)
        if submission_id > 0:
            return submission_id
        raise ValueError("submission_id must be positive")

    data = json.loads(stripped)
    if not isinstance(data, dict) or "submission_id" not in data:
        raise ValueError("Job payload missing 'submission_id'")

    submission_id = int(data["submission_id"])
    if submission_id <= 0:
        raise ValueError("submission_id must be positive")
    return submission_id


def submission_events_channel(submission_id: int) -> str:
    """Return the Redis Pub/Sub channel name for real-time submission updates."""
    return f"antoj:submission:{submission_id}:events"


def _publish_submission_event(
    redis_client: Redis | None,
    submission_id: int,
    *,
    status: str,
    verdict: str | None = None,
    execution_time_ms: int | None = None,
    memory_kb: int | None = None,
    score: float | None = None,
    max_score: int | None = None,
) -> None:
    """Publish a real-time judging update to Redis Pub/Sub without failing the worker."""
    if redis_client is None:
        return
    payload: dict[str, object] = {
        "submission_id": submission_id,
        "status": status,
        "verdict": verdict,
        "execution_time_ms": execution_time_ms,
        "memory_kb": memory_kb,
    }
    if score is not None:
        payload["score"] = score
    if max_score is not None:
        payload["max_score"] = max_score
    try:
        redis_client.publish(submission_events_channel(submission_id), json.dumps(payload))
    except RedisError as exc:
        logger.debug("Redis publish skipped for submission_id=%s: %s", submission_id, exc)


def process_job(
    raw_payload: str,
    session_factory: sessionmaker[Session],
    runner: DockerSandboxRunner,
    settings: WorkerSettings,
    redis_client: Redis | None = None,
) -> str | None:
    """Claim, judge inside Docker sandbox, and persist the outcome for one job."""
    submission_id = parse_job_submission_id(raw_payload)

    with session_factory() as session:
        claim_state = claim_submission_for_judging(session, submission_id)
        if claim_state == "not_found":
            logger.warning("Submission %s not found in SQL Server; skipping.", submission_id)
            return None
        if claim_state == "already_completed":
            logger.info("Submission %s already Completed; skipping idempotently.", submission_id)
            return "SKIPPED"

        _publish_submission_event(redis_client, submission_id, status="Judging")

        ctx = load_submission_context(session, submission_id, settings.testdata_dir)
        if ctx is None:
            mark_submission_failed(session, submission_id)
            _publish_submission_event(redis_client, submission_id, status="Failed")
            logger.error("Problem or submission context missing for submission_id=%s.", submission_id)
            return "FAILED"

    logger.info(
        "Judging submission_id=%s (problem=%s, lang=%s, cases=%s)",
        ctx.submission_id,
        ctx.problem_code,
        ctx.language,
        len(ctx.test_cases),
    )

    try:
        outcome = runner.judge(ctx)
    except Exception:
        logger.exception("Infrastructure error while judging submission_id=%s", submission_id)
        with session_factory() as session:
            mark_submission_failed(session, submission_id)
        _publish_submission_event(redis_client, submission_id, status="Failed")
        return "FAILED"

    with session_factory() as session:
        save_judge_outcome(
            session=session,
            submission_id=ctx.submission_id,
            status=outcome.status,
            verdict=outcome.verdict,
            execution_time_ms=outcome.execution_time_ms,
            memory_kb=outcome.memory_kb,
            case_results=outcome.case_results,
            compile_error=outcome.detail,
            score=outcome.score,
            max_score=outcome.max_score,
        )

    _publish_submission_event(
        redis_client,
        ctx.submission_id,
        status=outcome.status,
        verdict=outcome.verdict,
        execution_time_ms=outcome.execution_time_ms,
        memory_kb=outcome.memory_kb,
        score=outcome.score,
        max_score=outcome.max_score,
    )

    logger.info(
        "Finished submission_id=%s -> status=%s verdict=%s score=%s/%s time=%sms mem=%sKB",
        ctx.submission_id,
        outcome.status,
        outcome.verdict,
        outcome.score,
        outcome.max_score,
        outcome.execution_time_ms,
        outcome.memory_kb,
    )
    return outcome.verdict


def run_worker(settings: WorkerSettings | None = None) -> None:
    """Listen on Redis queue with BLPOP and judge incoming submissions until stopped."""
    cfg = settings or get_worker_settings()
    engine = create_worker_engine(cfg)
    session_factory = create_session_factory(engine)
    redis_client = build_redis_client(cfg)
    runner = DockerSandboxRunner(cfg)

    running = True

    def _handle_stop(signum: int, _frame: object) -> None:
        nonlocal running
        logger.info("Received signal %s; shutting down judge worker gracefully.", signum)
        running = False

    signal.signal(signal.SIGINT, _handle_stop)
    signal.signal(signal.SIGTERM, _handle_stop)

    logger.info(
        "ANTOJ judge worker started. Listening on Redis list '%s' (image=%s)",
        cfg.judge_queue_key,
        cfg.sandbox_image,
    )

    while running:
        publish_worker_heartbeat(redis_client, cfg)
        try:
            item = redis_client.blpop(cfg.judge_queue_key, timeout=cfg.redis_blpop_timeout_s)
        except RedisError as exc:
            logger.error("Redis BLPOP failed (%s); retrying in 2s...", exc)
            time.sleep(2)
            continue

        if item is None:
            continue

        _, raw_payload = item
        try:
            process_job(raw_payload, session_factory, runner, cfg, redis_client=redis_client)
        except Exception:
            logger.exception("Failed to process raw queue payload: %s", raw_payload[:200])


if __name__ == "__main__":
    run_worker()
