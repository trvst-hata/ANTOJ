"""Business logic for listing, filtering, and inspecting problems."""

import math

from fastapi import HTTPException, status
from sqlalchemy import case, func, literal, or_, select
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
)

AC_VERDICTS = ("AC", "ACCEPTED")
DIFFICULTY_RANK = case(
    (func.upper(Problem.difficulty) == "EASY", 1),
    (func.upper(Problem.difficulty) == "MEDIUM", 2),
    (func.upper(Problem.difficulty) == "HARD", 3),
    else_=99,
)


def list_public_problems(
    db: Session,
    *,
    search: str | None = None,
    difficulty: str | None = None,
    my_status: str | None = None,
    sort_by: str = "code",
    sort_dir: str = "asc",
    page: int = 1,
    page_size: int = 20,
    current_user: User | None = None,
) -> ProblemListResponse:
    """Return paginated public problems with GROUP BY stats, personal status, filter, and sort."""
    verdict_upper = func.upper(func.coalesce(Submission.verdict, ""))
    is_ac_case = verdict_upper.in_(AC_VERDICTS)

    # 1) Thống kê toàn hệ thống (1 query GROUP BY theo problem_id)
    stats_subq = (
        select(
            Submission.problem_id.label("problem_id"),
            func.count(Submission.id).label("submission_count"),
            func.sum(case((is_ac_case, 1), else_=0)).label("ac_submissions"),
            func.count(func.distinct(case((is_ac_case, Submission.user_id)))).label(
                "solved_count"
            ),
        )
        .group_by(Submission.problem_id)
        .subquery()
    )

    submission_count_expr = func.coalesce(stats_subq.c.submission_count, 0)
    solved_count_expr = func.coalesce(stats_subq.c.solved_count, 0)
    ac_submissions_expr = func.coalesce(stats_subq.c.ac_submissions, 0)
    ac_rate_expr = case(
        (
            submission_count_expr > 0,
            (ac_submissions_expr * 100.0) / submission_count_expr,
        ),
        else_=0.0,
    )

    # 2) Trạng thái cá nhân (chỉ khi đã đăng nhập)
    if current_user is not None:
        user_subq = (
            select(
                Submission.problem_id.label("problem_id"),
                case(
                    (func.max(case((is_ac_case, 1), else_=0)) == 1, literal("AC")),
                    else_=literal("ATTEMPTED"),
                ).label("my_status"),
            )
            .where(Submission.user_id == current_user.id)
            .group_by(Submission.problem_id)
            .subquery()
        )
        my_status_expr = func.coalesce(user_subq.c.my_status, literal("NONE"))
    else:
        user_subq = None
        my_status_expr = literal("NONE")

    base_query = select(
        Problem,
        submission_count_expr.label("submission_count"),
        solved_count_expr.label("solved_count"),
        ac_rate_expr.label("ac_rate"),
        my_status_expr.label("my_status"),
    ).outerjoin(stats_subq, stats_subq.c.problem_id == Problem.id)
    if user_subq is not None:
        base_query = base_query.outerjoin(
            user_subq, user_subq.c.problem_id == Problem.id
        )

    conditions = [Problem.is_public == True]  # noqa: E712

    if search:
        cleaned = search.strip().lower()
        if cleaned:
            pattern = f"%{cleaned}%"
            conditions.append(
                or_(
                    func.lower(Problem.code).like(pattern),
                    func.lower(Problem.title).like(pattern),
                )
            )

    if difficulty:
        normalized_diff = difficulty.strip().upper()
        if normalized_diff:
            conditions.append(func.upper(Problem.difficulty) == normalized_diff)

    # Khách chưa đăng nhập: bỏ qua lọc theo trạng thái cá nhân
    if current_user is not None and my_status:
        normalized_status = my_status.strip().upper()
        if normalized_status in {"AC", "ATTEMPTED", "NONE"}:
            conditions.append(my_status_expr == normalized_status)

    filtered_query = base_query.where(*conditions)

    count_subq = filtered_query.subquery()
    total = int(db.scalar(select(func.count()).select_from(count_subq)) or 0)
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1

    sort_map = {
        "code": func.lower(Problem.code),
        "difficulty": DIFFICULTY_RANK,
        "solved_count": solved_count_expr,
        "ac_rate": ac_rate_expr,
    }
    sort_col = sort_map.get(sort_by, func.lower(Problem.code))
    order_expr = sort_col.desc() if sort_dir.lower() == "desc" else sort_col.asc()

    rows = db.execute(
        filtered_query.order_by(order_expr, Problem.id.asc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()

    items: list[ProblemSummaryResponse] = []
    for problem, sub_cnt, solved_cnt, rate, status_val in rows:
        item = ProblemSummaryResponse.model_validate(problem)
        item.submission_count = int(sub_cnt or 0)
        item.solved_count = int(solved_cnt or 0)
        item.ac_rate = round(float(rate or 0.0), 1)
        item.my_status = (
            status_val if status_val in ("AC", "ATTEMPTED", "NONE") else "NONE"
        )  # type: ignore[assignment]
        items.append(item)

    return ProblemListResponse(
        items=items,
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
        .where(TestCase.problem_id == problem.id, TestCase.is_sample == True)  # noqa: E712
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