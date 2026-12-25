"""Business logic for listing, filtering, and inspecting problems."""

import math

from fastapi import HTTPException, status
from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.security import is_admin_role
from app.models.problem import Problem
from app.models.submission import Submission
from app.models.tag import Tag
from app.models.test_case import TestCase
from app.models.user import User
from app.schemas.problem import (
    ProblemDetailResponse,
    ProblemListResponse,
    ProblemManageListResponse,
    ProblemManageSummaryResponse,
    ProblemSummaryResponse,
    SampleTestCaseResponse,
    UserProblemStatus,
)
from app.schemas.tag import TagResponse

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


def can_manage_problems(user: User | None) -> bool:
    """Return True if the user has SETTER, ADMIN, or SUPER_ADMIN privileges."""
    if user is None:
        return False
    raw_role = getattr(user, "role", None)
    role_val = getattr(raw_role, "value", raw_role)
    role_str = str(role_val).strip().lower() if role_val is not None else ""
    return role_str in {"admin", "super_admin", "setter"} or is_admin_role(user.role)


def can_access_problem(db: Session, problem: Problem, current_user: User | None) -> bool:
    """Return True if user can view/submit problem (public, global manager, or org member)."""
    if problem.is_public or can_manage_problems(current_user):
        return True
    if problem.org_id is not None and current_user is not None:
        from app.services.organization_service import is_org_member

        return is_org_member(db, problem.org_id, current_user)
    return False


def list_public_problems(
    db: Session,
    *,
    search: str | None = None,
    difficulty: str | None = None,
    status_filter: str | None = None,
    tags: list[str] | None = None,
    sort_by: str = "id",
    sort_order: str = "asc",
    page: int = 1,
    page_size: int = 20,
    current_user: User | None = None,
) -> ProblemListResponse:
    """Return paginated public problems with stats, personal AC status, tags, and sorting."""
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

    stmt = select(Problem).options(selectinload(Problem.tags)).where(*filters)

    if tags:
        normalized_slugs = [slug.strip().lower() for slug in tags if slug.strip()]
        if normalized_slugs:
            stmt = (
                stmt.join(Problem.tags)
                .where(func.lower(Tag.slug).in_(normalized_slugs))
                .distinct()
            )

    rows = db.scalars(stmt.order_by(Problem.id.asc())).all()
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
                max_score=int(row.max_score or 100),
                is_public=row.is_public,
                contest_id=row.contest_id,
                org_id=row.org_id,
                created_at=row.created_at,
                accepted_count=accepted_count,
                submission_count=submission_count,
                acceptance_rate=acceptance_rate,
                user_status=u_status,
                tags=[TagResponse.model_validate(t) for t in row.tags],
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

    base_stmt = select(Problem).options(selectinload(Problem.tags))
    if cleaned_ref.isdigit():
        problem = db.scalar(base_stmt.where(Problem.id == int(cleaned_ref)))
    else:
        problem = db.scalar(
            base_stmt.where(func.lower(Problem.code) == cleaned_ref.lower())
        )

    if problem is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Problem not found.",
        )

    if not can_access_problem(db, problem, current_user):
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
        max_score=int(problem.max_score or 100),
        is_public=problem.is_public,
        contest_id=problem.contest_id,
        org_id=problem.org_id,
        created_at=problem.created_at,
        accepted_count=accepted_count,
        submission_count=submission_count,
        acceptance_rate=acceptance_rate,
        user_status=u_status,
        tags=[TagResponse.model_validate(t) for t in problem.tags],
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


def list_manageable_problems(
    db: Session,
    *,
    search: str | None = None,
    difficulty: str | None = None,
    visibility: str = "ALL",
    page: int = 1,
    page_size: int = 20,
) -> ProblemManageListResponse:
    """Return paginated list of all problems (public + hidden) with test case counts."""
    filters = []

    vis = (visibility or "ALL").strip().upper()
    if vis == "PUBLIC":
        filters.append(Problem.is_public == True)
    elif vis == "HIDDEN":
        filters.append(Problem.is_public == False)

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

    total = int(
        db.scalar(select(func.count()).select_from(Problem).where(*filters)) or 0
    )
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1

    rows = db.scalars(
        select(Problem)
        .options(selectinload(Problem.tags))
        .where(*filters)
        .order_by(Problem.id.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()

    counts_map: dict[int, tuple[int, int]] = {}
    if rows:
        problem_ids = [row.id for row in rows]
        tc_stats = db.execute(
            select(
                TestCase.problem_id,
                func.count(TestCase.id),
                func.coalesce(
                    func.sum(case((TestCase.is_sample == True, 1), else_=0)), 0
                ),
            )
            .where(TestCase.problem_id.in_(problem_ids))
            .group_by(TestCase.problem_id)
        ).all()
        for pid, tc_total, tc_sample in tc_stats:
            counts_map[int(pid)] = (int(tc_total or 0), int(tc_sample or 0))

    items: list[ProblemManageSummaryResponse] = []
    for row in rows:
        tc_total, tc_sample = counts_map.get(row.id, (0, 0))
        base = ProblemSummaryResponse.model_validate(row)
        items.append(
            ProblemManageSummaryResponse(
                **base.model_dump(),
                created_by=row.created_by,
                test_case_count=tc_total,
                sample_count=tc_sample,
            )
        )

    return ProblemManageListResponse(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )