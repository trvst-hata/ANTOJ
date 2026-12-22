"""Business logic for listing, filtering, and inspecting problems."""

import math

from fastapi import HTTPException, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.security import is_admin_role
from app.models.problem import Problem
from app.models.test_case import TestCase
from app.models.user import User
from app.schemas.problem import (
    ProblemDetailResponse,
    ProblemListResponse,
    ProblemSummaryResponse,
    SampleTestCaseResponse,
)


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
