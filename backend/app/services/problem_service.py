"""Business logic for listing, filtering, and inspecting problems."""

import math

from fastapi import HTTPException, status
from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session

from app.core.security import is_admin_role
from app.models.problem import Problem
from app.models.test_case import TestCase
from app.models.user import User
from app.schemas.problem import (
    ProblemDetailResponse,
    ProblemListResponse,
    ProblemManageListResponse,
    ProblemManageSummaryResponse,
    ProblemSummaryResponse,
    SampleTestCaseResponse,
)


def can_manage_problems(user: User | None) -> bool:
    """Return True if the user has SETTER, ADMIN, or SUPER_ADMIN privileges."""
    if user is None:
        return False
    raw_role = getattr(user, "role", None)
    role_val = getattr(raw_role, "value", raw_role)
    role_str = str(role_val).strip().lower() if role_val is not None else ""
    return role_str in {"admin", "super_admin", "setter"} or is_admin_role(user.role)


def list_public_problems(
    db: Session,
    *,
    search: str | None = None,
    difficulty: str | None = None,
    page: int = 1,
    page_size: int = 20,
) -> ProblemListResponse:
    """Return paginated public problems filtered by keyword and difficulty."""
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

    total = int(
        db.scalar(select(func.count()).select_from(Problem).where(*filters)) or 0
    )
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1

    rows = db.scalars(
        select(Problem)
        .where(*filters)
        .order_by(Problem.id.asc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()

    return ProblemListResponse(
        items=[ProblemSummaryResponse.model_validate(item) for item in rows],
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

    is_manager = can_manage_problems(current_user)
    if not problem.is_public and not is_manager:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Problem not found.",
        )

    samples = db.scalars(
        select(TestCase)
        .where(TestCase.problem_id == problem.id, TestCase.is_sample == True) 
        .order_by(TestCase.order_index.asc(), TestCase.id.asc())
    ).all()

    summary = ProblemSummaryResponse.model_validate(problem)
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
