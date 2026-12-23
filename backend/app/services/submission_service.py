"""Submission persistence and judge-queue orchestration."""

from datetime import datetime, timezone
import math

from fastapi import HTTPException, status
from redis import Redis
from redis.exceptions import RedisError
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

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

    contest_id = payload.contest_id
    if contest_id is not None:
        contest = db.get(Contest, contest_id)
        if contest is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Không tìm thấy kỳ thi id={contest_id}.",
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
        contest_id=submission.contest_id,
        language=payload.language,
        status=submission.status,
        verdict=submission.verdict,  # type: ignore[arg-type]
        created_at=submission.created_at,
        queue_name=producer.queue_key,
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
        select(Submission, Problem.code, Problem.title)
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

    items = [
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
            passed_test_cases=passed_map.get(submission.id, 0),
            total_test_cases=total_cases_map.get(submission.problem_id, 0),
            created_at=submission.created_at,
        )
        for submission, problem_code, problem_title in rows
    ]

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
    current_user: User,
) -> SubmissionDetailResponse:
    """Fetch a submission record and its per-test-case results with ownership enforcement."""
    submission = db.get(Submission, submission_id)
    if submission is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Submission {submission_id} not found.",
        )

    if submission.user_id != current_user.id and not is_admin_role(current_user.role):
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
                memory_kb=None,
                input_data=tc.input_data if is_sample else None,
                expected_output=tc.expected_output if is_sample else None,
                actual_output=res.actual_output if is_sample else None,
            )
        )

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
        passed_test_cases=passed_test_cases,
        total_test_cases=total_test_cases,
        test_results=test_results,
        created_at=submission.created_at,
    )
