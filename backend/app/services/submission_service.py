"""Submission persistence, judge-queue orchestration, and real-time SSE streaming."""

import asyncio
from collections.abc import AsyncGenerator
from datetime import datetime, timezone
import math
import time
from typing import Any

from fastapi import HTTPException, status
from redis import Redis
from redis.exceptions import RedisError
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings
from app.core.security import is_admin_role
from app.models.contest import Contest, ContestProblem, ContestRegistration
from app.models.problem import Problem
from app.models.submission import Submission
from app.models.submission_result import SubmissionResult
from app.models.test_case import TestCase
from app.models.user import User
from app.schemas.submission import (
    JudgeJobPayload,
    SubmissionCreateRequest,
    SubmissionCreateResponse,
    SubmissionDetailResponse,
    SubmissionListResponse,
    SubmissionSummaryResponse,
    SubmissionTestResultResponse,
)
from app.services.contest_service import compute_contest_status
from app.services.organization_service import is_org_member
from app.services.problem_service import can_access_problem
from app.services.queue_service import (
    JudgeQueueProducer,
    publish_submission_event,
    submission_events_channel,
)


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

    if not can_access_problem(db, problem, current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn không có quyền nộp bài cho bài tập nội bộ này.",
        )

    contest_id = payload.contest_id
    if contest_id is not None:
        contest = db.get(Contest, contest_id)
        if contest is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Không tìm thấy kỳ thi id={contest_id}.",
            )
        if contest.org_id is not None and not is_org_member(db, contest.org_id, current_user):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Kỳ thi nội bộ chỉ dành cho thành viên nhóm.",
            )
        assigned = db.scalar(
            select(ContestProblem.id).where(
                ContestProblem.contest_id == contest_id,
                ContestProblem.problem_id == problem.id,
            )
        )
        if assigned is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Bài tập này không thuộc kỳ thi được chọn.",
            )
        registered = db.scalar(
            select(ContestRegistration.id).where(
                ContestRegistration.contest_id == contest_id,
                ContestRegistration.user_id == current_user.id,
            )
        )
        if registered is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Bạn cần đăng ký tham gia kỳ thi trước khi nộp bài.",
            )
        c_status = compute_contest_status(contest.start_time, contest.end_time)
        if c_status == "UPCOMING":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Kỳ thi chưa bắt đầu, chưa thể nộp bài.",
            )
        if c_status == "ENDED":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Kỳ thi đã kết thúc, đã khóa quyền nộp bài.",
            )

    submission = Submission(
        user_id=current_user.id,
        problem_id=problem.id,
        contest_id=contest_id,
        language=payload.language,
        source_code=payload.source_code,
        status="Pending",
        verdict=None,
        score=0.0,
        max_score=int(problem.max_score or 100),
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

    _publish_initial_pending(redis_client, submission)

    return SubmissionCreateResponse(
        submission_id=submission.id,
        user_id=submission.user_id,
        problem_id=submission.problem_id,
        contest_id=submission.contest_id,
        language=payload.language,
        status=submission.status,
        verdict=submission.verdict,  # type: ignore[arg-type]
        created_at=submission.created_at,
        queue_name=producer.queue_key,
    )


def _publish_initial_pending(redis_client: Redis, submission: Submission) -> None:
    publish_submission_event(
        redis_client,
        {
            "submission_id": submission.id,
            "status": submission.status,
            "verdict": submission.verdict,
        },
    )


def list_my_submissions(
    db: Session,
    *,
    current_user: User,
    problem_id: int | None = None,
    page: int = 1,
    page_size: int = 20,
) -> SubmissionListResponse:
    """Return paginated submission history belonging strictly to current_user."""
    filters = [Submission.user_id == current_user.id]
    if problem_id is not None:
        filters.append(Submission.problem_id == problem_id)

    total = int(
        db.scalar(select(func.count()).select_from(Submission).where(*filters)) or 0
    )
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1

    rows = db.execute(
        select(Submission, Problem.code, Problem.title, Problem.max_score)
        .join(Problem, Problem.id == Submission.problem_id)
        .where(*filters)
        .order_by(Submission.created_at.desc(), Submission.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()

    submission_ids = [row[0].id for row in rows]
    problem_ids = list({row[0].problem_id for row in rows})

    passed_map: dict[int, int] = {}
    if submission_ids:
        passed_rows = db.execute(
            select(
                SubmissionResult.submission_id,
                func.sum(
                    case(
                        (func.upper(SubmissionResult.status) == "AC", 1),
                        else_=0,
                    )
                ),
            )
            .where(SubmissionResult.submission_id.in_(submission_ids))
            .group_by(SubmissionResult.submission_id)
        ).all()
        passed_map = {sub_id: int(count or 0) for sub_id, count in passed_rows}

    total_cases_map: dict[int, int] = {}
    if problem_ids:
        case_rows = db.execute(
            select(TestCase.problem_id, func.count())
            .where(TestCase.problem_id.in_(problem_ids))
            .group_by(TestCase.problem_id)
        ).all()
        total_cases_map = {pid: int(count or 0) for pid, count in case_rows}

    items: list[SubmissionSummaryResponse] = []
    for submission, problem_code, problem_title, prob_max_score in rows:
        passed_cnt = passed_map.get(submission.id, 0)
        total_cnt = total_cases_map.get(submission.problem_id, 0)
        eff_max_score = int(submission.max_score or prob_max_score or 100)
        raw_score = float(submission.score or 0.0)
        if raw_score == 0.0 and total_cnt > 0 and passed_cnt > 0:
            raw_score = round((passed_cnt / total_cnt) * eff_max_score, 2)
        items.append(
            SubmissionSummaryResponse(
                id=submission.id,
                submission_id=submission.id,
                problem_id=submission.problem_id,
                problem_code=problem_code,
                problem_title=problem_title,
                language=submission.language,  # type: ignore[arg-type]
                status=submission.status,
                verdict=submission.verdict,  # type: ignore[arg-type]
                execution_time_ms=submission.execution_time_ms,
                memory_kb=submission.memory_kb,
                score=raw_score,
                max_score=eff_max_score,
                passed_test_cases=passed_cnt,
                total_test_cases=total_cnt,
                created_at=submission.created_at,
            )
        )

    return SubmissionListResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


def get_submission_detail(
    db: Session,
    submission_id: int,
    current_user: User | None = None,
) -> SubmissionDetailResponse:
    """Fetch a submission record and its per-test-case results with ownership enforcement."""
    submission = db.get(Submission, submission_id)
    if submission is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Submission {submission_id} not found.",
        )

    if (
        current_user is not None
        and submission.user_id != current_user.id
        and not is_admin_role(current_user.role)
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn không có quyền xem bài nộp này.",
        )

    problem = db.get(Problem, submission.problem_id)
    problem_code = problem.code if problem is not None else ""
    problem_title = problem.title if problem is not None else ""

    total_test_cases = int(
        db.scalar(
            select(func.count())
            .select_from(TestCase)
            .where(TestCase.problem_id == submission.problem_id)
        )
        or 0
    )

    result_rows = db.execute(
        select(SubmissionResult, TestCase)
        .join(TestCase, TestCase.id == SubmissionResult.test_case_id)
        .where(SubmissionResult.submission_id == submission.id)
        .order_by(TestCase.order_index.asc(), TestCase.id.asc())
    ).all()

    test_results: list[SubmissionTestResultResponse] = []
    passed_test_cases = 0
    for res, tc in result_rows:
        is_sample = bool(tc.is_sample)
        passed = res.status.strip().upper() == "AC"
        if passed:
            passed_test_cases += 1
        test_results.append(
            SubmissionTestResultResponse(
                id=res.id,
                test_case_id=res.test_case_id,
                order_index=tc.order_index,
                is_sample=is_sample,
                status=res.status,
                passed=passed,
                execution_time_ms=res.execution_time_ms,
                memory_kb=res.memory_kb,
                input_data=tc.input_data if is_sample else None,
                expected_output=tc.expected_output if is_sample else None,
                actual_output=res.actual_output if is_sample else None,
            )
        )

    eff_max_score = int(
        submission.max_score or (problem.max_score if problem is not None else 100) or 100
    )
    raw_score = float(submission.score or 0.0)
    if raw_score == 0.0 and total_test_cases > 0 and passed_test_cases > 0:
        raw_score = round((passed_test_cases / total_test_cases) * eff_max_score, 2)

    return SubmissionDetailResponse(
        id=submission.id,
        submission_id=submission.id,
        user_id=submission.user_id,
        problem_id=submission.problem_id,
        problem_code=problem_code,
        problem_title=problem_title,
        language=submission.language,  # type: ignore[arg-type]
        source_code=submission.source_code,
        status=submission.status,
        verdict=submission.verdict,  # type: ignore[arg-type]
        execution_time_ms=submission.execution_time_ms,
        memory_kb=submission.memory_kb,
        score=raw_score,
        max_score=eff_max_score,
        compile_error=submission.compile_error,
        passed_test_cases=passed_test_cases,
        total_test_cases=total_test_cases,
        test_results=test_results,
        created_at=submission.created_at,
    )


def is_terminal_submission_status(submission_status: str, verdict: str | None) -> bool:
    """Return True once judging has reached a final Completed/Failed state or produced a verdict."""
    if verdict is not None:
        return True
    return submission_status.strip().lower() in {"completed", "failed"}


def format_sse_event(event: str, data: str) -> str:
    """Serialize a Server-Sent Events frame."""
    return f"event: {event}\ndata: {data}\n\n"


def _submission_snapshot_key(
    detail: SubmissionDetailResponse,
) -> tuple[str, str | None, int | None, int | None]:
    return (
        detail.status,
        detail.verdict,
        detail.execution_time_ms,
        detail.memory_kb,
    )


async def stream_submission_events(
    *,
    submission_id: int,
    initial_detail: SubmissionDetailResponse,
    session_factory: sessionmaker[Session],
    redis_client: Redis,
    poll_interval_s: float = 0.5,
    max_wait_s: float = 90.0,
    heartbeat_interval_s: float = 10.0,
) -> AsyncGenerator[str, None]:
    """Stream real-time submission status updates over SSE backed by Redis Pub/Sub and DB sync."""
    last_detail = initial_detail
    last_key = _submission_snapshot_key(initial_detail)
    yield format_sse_event("status", initial_detail.model_dump_json())

    if is_terminal_submission_status(initial_detail.status, initial_detail.verdict):
        yield format_sse_event("done", initial_detail.model_dump_json())
        return

    pubsub: Any = None
    channel = submission_events_channel(submission_id)
    if hasattr(redis_client, "pubsub"):
        try:
            pubsub = redis_client.pubsub(ignore_subscribe_messages=True)
            await asyncio.to_thread(pubsub.subscribe, channel)
        except RedisError:
            pubsub = None

    deadline = time.monotonic() + max_wait_s
    last_heartbeat = time.monotonic()

    try:
        while time.monotonic() < deadline:
            if pubsub is not None:
                try:
                    await asyncio.to_thread(
                        pubsub.get_message,
                        True,
                        poll_interval_s,
                    )
                except RedisError:
                    pubsub = None
                    await asyncio.sleep(poll_interval_s)
            else:
                await asyncio.sleep(poll_interval_s)

            def _read_current() -> SubmissionDetailResponse | None:
                with session_factory() as db:
                    try:
                        return get_submission_detail(db=db, submission_id=submission_id)
                    except HTTPException:
                        return None

            current = await asyncio.to_thread(_read_current)
            if current is None:
                yield format_sse_event("error", '{"detail": "Submission not found."}')
                return

            current_key = _submission_snapshot_key(current)
            if current_key != last_key:
                last_detail = current
                last_key = current_key
                yield format_sse_event("status", current.model_dump_json())
                if is_terminal_submission_status(current.status, current.verdict):
                    yield format_sse_event("done", current.model_dump_json())
                    return
            elif time.monotonic() - last_heartbeat >= heartbeat_interval_s:
                last_heartbeat = time.monotonic()
                yield ": keepalive\n\n"

        yield format_sse_event("timeout", last_detail.model_dump_json())
    finally:
        if pubsub is not None:
            try:
                await asyncio.to_thread(pubsub.unsubscribe, channel)
            except Exception:
                pass
            try:
                await asyncio.to_thread(pubsub.close)
            except Exception:
                pass
