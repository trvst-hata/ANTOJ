"""Submission persistence and judge-queue orchestration."""

from datetime import datetime, timezone

from fastapi import HTTPException, status
from redis import Redis
from redis.exceptions import RedisError
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.models.problem import Problem
from app.models.submission import Submission
from app.models.user import User
from app.schemas.submission import (
    JudgeJobPayload,
    SubmissionCreateRequest,
    SubmissionCreateResponse,
    SubmissionDetailResponse,
)
from app.services.queue_service import JudgeQueueProducer


def create_submission(
    db: Session,
    redis_client: Redis,
    settings: Settings,
    current_user: User,
    payload: SubmissionCreateRequest,
) -> SubmissionCreateResponse:
    """Validate, persist a Pending submission in SQL Server, and push a job to Redis."""
    encoded_size = len(payload.source_code.encode("utf-8"))
    if encoded_size > settings.max_source_code_bytes:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=(
                f"source_code exceeds maximum allowed size of "
                f"{settings.max_source_code_bytes} bytes."
            ),
        )

    problem = db.get(Problem, payload.problem_id)
    if problem is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Problem {payload.problem_id} not found.",
        )

    submission = Submission(
        user_id=current_user.id,
        problem_id=problem.id,
        language=payload.language,
        source_code=payload.source_code,
        status="Pending",
        verdict=None,
    )
    db.add(submission)
    db.commit()
    db.refresh(submission)

    job = JudgeJobPayload(
        submission_id=submission.id,
        problem_id=problem.id,
        user_id=current_user.id,
        language=payload.language,
        source_code=payload.source_code,
        time_limit_ms=problem.time_limit_ms,
        memory_limit_mb=problem.memory_limit_mb,
        enqueued_at=datetime.now(timezone.utc),
    )

    producer = JudgeQueueProducer(redis_client, settings.judge_queue_key)
    try:
        producer.enqueue_submission(job)
    except RedisError as exc:
        # Compensating cleanup so failed enqueue never leaves an orphaned Pending row.
        try:
            db.delete(submission)
            db.commit()
        except Exception:
            db.rollback()
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Failed to enqueue submission to judge queue.",
        ) from exc

    return SubmissionCreateResponse(
        submission_id=submission.id,
        user_id=submission.user_id,
        problem_id=submission.problem_id,
        language=payload.language,
        status=submission.status,
        verdict=submission.verdict,  # type: ignore[arg-type]
        created_at=submission.created_at,
        queue_name=producer.queue_key,
    )


def get_submission_detail(db: Session, submission_id: int) -> SubmissionDetailResponse:
    """Fetch a submission record by ID from SQL Server."""
    submission = db.get(Submission, submission_id)
    if submission is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Submission {submission_id} not found.",
        )

    return SubmissionDetailResponse(
        id=submission.id,
        submission_id=submission.id,
        user_id=submission.user_id,
        problem_id=submission.problem_id,
        language=submission.language,  # type: ignore[arg-type]
        source_code=submission.source_code,
        status=submission.status,
        verdict=submission.verdict,  # type: ignore[arg-type]
        execution_time_ms=submission.execution_time_ms,
        memory_kb=submission.memory_kb,
        created_at=submission.created_at,
    )
