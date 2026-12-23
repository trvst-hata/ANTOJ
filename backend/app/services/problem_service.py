"""Business logic for listing, filtering, and inspecting problems."""

import math

from fastapi import HTTPException, status
from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session

from app.core.security import is_admin_role
from app.models.problem import Problem
from app.models.submission import Submission
from app.models.test_case import TestCase
from app.models.user import User
from app.schemas.problem import (
    ProblemDetailResponse,
    ProblemListResponse,
    ProblemSummaryResponse,
    SampleTestCaseResponse,
    UserProblemStatus,
)

DIFFICULTY_RANK = {"EASY": 1, "MEDIUM": 2, "HARD": 3}


def _compute_problem_stats(
    db: Session,
    problem_ids: list[int],
    current_user: User | None = None,
) -> tuple[dict[int, tuple[int, int, float]], dict[int, UserProblemStatus]]:
    """Compute (accepted_user_count, submission_count, acceptance_rate) and per-user status."""
    stats_map: dict[int, tuple[int, int, float]] = {}
    user_status_map: dict[int, UserProblemStatus] = {}
    if not problem_ids:
        return stats_map, user_status_map

    rows = db.execute(
        select(
            Submission.problem_id,
            func.count(Submission.id),
            func.coalesce(
                func.sum(case((Submission.verdict == "AC", 1), else_=0)), 0
            ),
            func.count(
                func.distinct(case((Submission.verdict == "AC", Submission.user_id), else_=None))
            ),
        )
        .where(Submission.problem_id.in_(problem_ids))
        .group_by(Submission.problem_id)
    ).all()

    for pid, total_subs, ac_subs, ac_users in rows:
        sub_count = int(total_subs or 0)
        ac_count = int(ac_subs or 0)
        rate = round((ac_count * 100.0) / sub_count, 1) if sub_count > 0 else 0.0
        stats_map[int(pid)] = (int(ac_users or 0), sub_count, rate)

    if current_user is not None:
        user_rows = db.execute(
            select(
                Submission.problem_id,
                func.coalesce(
                    func.sum(case((Submission.verdict == "AC", 1), else_=0)), 0
                ),
            )
            .where(
                Submission.user_id == current_user.id,
                Submission.problem_id.in_(problem_ids),
            )
            .group_by(Submission.problem_id)
        ).all()
        user_ac_map = {int(pid): int(ac_cnt or 0) for pid, ac_cnt in user_rows}
        for pid in problem_ids:
            if pid in user_ac_map:
                user_status_map[pid] = "AC" if user_ac_map[pid] > 0 else "ATTEMPTED"
            else:
                user_status_map[pid] = "UNTRIED"

    return stats_map, user_status_map


def list_public_problems(
    db: Session,
    *,
    search: str | None = None,
    difficulty: str | None = None,
    status_filter: str | None = None,
    sort_by: str = "id",
    sort_order: str = "asc",
    page: int = 1,
    page_size: int = 20,
    current_user: User | None = None,
) -> ProblemListResponse:
    """Return paginated public problems with stats, personal AC status, and sorting."""
    filters = [Problem.is_public == True]

    if search:
        cleaned = search.strip().lower()
        if cleaned:
            pattern = f"%{cleaned}%"
            filters.append(
                or_(
                    func.lower(Problem.code).like(pattern),
                    func.lower(Problem.title).like(pattern),
                )
            )

    if difficulty:
        normalized_diff = difficulty.strip().upper()
        if normalized_diff:
            filters.append(func.upper(Problem.difficulty) == normalized_diff)

    rows = db.scalars(select(Problem).where(*filters).order_by(Problem.id.asc())).all()
    problem_ids = [row.id for row in rows]
    stats_map, user_status_map = _compute_problem_stats(db, problem_ids, current_user)

    items: list[ProblemSummaryResponse] = []
    for row in rows:
        accepted_count, submission_count, acceptance_rate = stats_map.get(
            row.id, (0, 0, 0.0)
        )
        u_status = user_status_map.get(row.id) if current_user is not None else None
        items.append(
            ProblemSummaryResponse(
                id=row.id,
                code=row.code,
                title=row.title,
                difficulty=row.difficulty,
                time_limit_ms=row.time_limit_ms,
                memory_limit_mb=row.memory_limit_mb,
                is_public=row.is_public,
                contest_id=row.contest_id,
                created_at=row.created_at,
                accepted_count=accepted_count,
                submission_count=submission_count,
                acceptance_rate=acceptance_rate,
                user_status=u_status,
            )
        )

    # Apply personal status filter only when authenticated
    normalized_status = (status_filter or "ALL").strip().upper()
    if current_user is not None and normalized_status != "ALL":
        if normalized_status == "SOLVED":
            items = [item for item in items if item.user_status == "AC"]
        elif normalized_status == "ATTEMPTED":
            items = [item for item in items if item.user_status == "ATTEMPTED"]
        elif normalized_status == "UNSOLVED":
            items = [item for item in items if item.user_status != "AC"]

    # Sort deterministically with tie-breaker id ASC
    key_name = (sort_by or "id").strip().lower()
    reverse = (sort_order or "asc").strip().lower() == "desc"

    if key_name == "code":
        items.sort(key=lambda x: x.id)
        items.sort(key=lambda x: x.code.lower(), reverse=reverse)
    elif key_name == "title":
        items.sort(key=lambda x: x.id)
        items.sort(key=lambda x: x.title.lower(), reverse=reverse)
    elif key_name == "difficulty":
        items.sort(key=lambda x: x.id)
        items.sort(
            key=lambda x: DIFFICULTY_RANK.get(x.difficulty.upper(), 99),
            reverse=reverse,
        )
    elif key_name == "ac_rate":
        items.sort(key=lambda x: x.id)
        items.sort(key=lambda x: x.acceptance_rate, reverse=reverse)
    elif key_name == "accepted_count":
        items.sort(key=lambda x: x.id)
        items.sort(key=lambda x: x.accepted_count, reverse=reverse)
    else:
        items.sort(key=lambda x: x.id, reverse=reverse)

    total = len(items)
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1
    start = (page - 1) * page_size
    page_items = items[start : start + page_size]

    return ProblemListResponse(
        items=page_items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


def get_problem_detail(
    db: Session,
    *,
    problem_ref: str,
    current_user: User | None = None,
) -> ProblemDetailResponse:
    """Fetch full problem details and sample test cases (excluding hidden tests)."""
    cleaned_ref = problem_ref.strip()
    if not cleaned_ref:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Problem not found.",
        )

    if cleaned_ref.isdigit():
        problem = db.scalar(select(Problem).where(Problem.id == int(cleaned_ref)))
    else:
        problem = db.scalar(
            select(Problem).where(func.lower(Problem.code) == cleaned_ref.lower())
        )

    if problem is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Problem not found.",
        )

    is_admin = current_user is not None and is_admin_role(current_user.role)
    if not problem.is_public and not is_admin:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Problem not found.",
        )

    samples = db.scalars(
        select(TestCase)
        .where(TestCase.problem_id == problem.id, TestCase.is_sample == True) 
        .order_by(TestCase.order_index.asc(), TestCase.id.asc())
    ).all()

    stats_map, user_status_map = _compute_problem_stats(db, [problem.id], current_user)
    accepted_count, submission_count, acceptance_rate = stats_map.get(
        problem.id, (0, 0, 0.0)
    )
    u_status = user_status_map.get(problem.id) if current_user is not None else None
    summary = ProblemSummaryResponse(
        id=problem.id,
        code=problem.code,
        title=problem.title,
        difficulty=problem.difficulty,
        time_limit_ms=problem.time_limit_ms,
        memory_limit_mb=problem.memory_limit_mb,
        is_public=problem.is_public,
        contest_id=problem.contest_id,
        created_at=problem.created_at,
        accepted_count=accepted_count,
        submission_count=submission_count,
        acceptance_rate=acceptance_rate,
        user_status=u_status,
    )
    return ProblemDetailResponse(
        **summary.model_dump(),
        description=problem.description,
        input_format=problem.input_format,
        output_format=problem.output_format,
        constraints=problem.constraints,
        sample_test_cases=[
            SampleTestCaseResponse.model_validate(tc) for tc in samples
        ],
    )
