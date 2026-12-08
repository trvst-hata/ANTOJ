"""Problem listing, filtering, and detail endpoints."""

from fastapi import APIRouter, Depends, Path, Query, status
from sqlalchemy.orm import Session

from app.core.security import get_optional_bearer_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.problem import (
    ProblemDetailResponse,
    ProblemDifficulty,
    ProblemListResponse,
)
from app.services.problem_service import get_problem_detail, list_public_problems

router = APIRouter(prefix="/api/problems", tags=["problems"])


@router.get(
    "",
    response_model=ProblemListResponse,
    status_code=status.HTTP_200_OK,
    summary="List and filter public problems",
)
def read_problems(
    search: str | None = Query(default=None, max_length=100),
    difficulty: ProblemDifficulty | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
) -> ProblemListResponse:
    """Return paginated public problems filtered by keyword and difficulty."""
    return list_public_problems(
        db,
        search=search,
        difficulty=difficulty,
        page=page,
        page_size=page_size,
    )


@router.get(
    "/{problem_ref}",
    response_model=ProblemDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Get problem detail and sample test cases",
)
def read_problem_detail(
    problem_ref: str = Path(..., min_length=1, max_length=50),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_bearer_user),
) -> ProblemDetailResponse:
    """Return full problem specification and sample test cases without exposing hidden tests."""
    return get_problem_detail(
        db,
        problem_ref=problem_ref,
        current_user=current_user,
    )
