"""Contest CRUD, problem assignment, registration, and leaderboard endpoints."""

from fastapi import APIRouter, Depends, Path, status
from sqlalchemy.orm import Session

from app.api.deps import require_admin_or_setter
from app.core.security import get_optional_bearer_user, require_bearer_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.contest import (
    ContestCreateRequest,
    ContestDetailResponse,
    ContestLeaderboardResponse,
    ContestProblemAssignRequest,
    ContestProblemResponse,
    ContestRegistrationResponse,
    ContestSummaryResponse,
    ContestUpdateRequest,
)
from app.services.contest_service import (
    assign_problem_to_contest,
    compute_contest_leaderboard,
    create_contest,
    delete_contest,
    get_contest_detail,
    list_contests,
    register_for_contest,
    remove_problem_from_contest,
    update_contest,
)

router = APIRouter(prefix="/api/contests", tags=["contests"])


@router.get(
    "",
    response_model=list[ContestSummaryResponse],
    status_code=status.HTTP_200_OK,
    summary="List contests",
)
def read_contests(
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_bearer_user),
) -> list[ContestSummaryResponse]:
    return list_contests(db, current_user=current_user)


@router.get(
    "/{contest_id}",
    response_model=ContestDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Get contest detail and assigned problems",
)
def read_contest_detail(
    contest_id: int = Path(..., ge=1),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_bearer_user),
) -> ContestDetailResponse:
    return get_contest_detail(db, contest_id=contest_id, current_user=current_user)


@router.post(
    "",
    response_model=ContestDetailResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a contest (Admin/Setter)",
)
def create_contest_endpoint(
    payload: ContestCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin_or_setter),
) -> ContestDetailResponse:
    return create_contest(db, payload=payload, creator_id=current_user.id)


@router.put(
    "/{contest_id}",
    response_model=ContestDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Update a contest (Admin/Setter)",
)
def update_contest_endpoint(
    payload: ContestUpdateRequest,
    contest_id: int = Path(..., ge=1),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin_or_setter),
) -> ContestDetailResponse:
    return update_contest(db, contest_id=contest_id, payload=payload)


@router.delete(
    "/{contest_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete a contest (Admin/Setter)",
)
def delete_contest_endpoint(
    contest_id: int = Path(..., ge=1),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin_or_setter),
) -> dict[str, str]:
    delete_contest(db, contest_id=contest_id)
    return {"message": f"Đã xóa kỳ thi id={contest_id}."}


@router.post(
    "/{contest_id}/problems",
    response_model=ContestProblemResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Assign or update a problem in a contest (Admin/Setter)",
)
def assign_contest_problem_endpoint(
    payload: ContestProblemAssignRequest,
    contest_id: int = Path(..., ge=1),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin_or_setter),
) -> ContestProblemResponse:
    return assign_problem_to_contest(db, contest_id=contest_id, payload=payload)


@router.delete(
    "/{contest_id}/problems/{problem_id}",
    status_code=status.HTTP_200_OK,
    summary="Remove a problem from a contest (Admin/Setter)",
)
def remove_contest_problem_endpoint(
    contest_id: int = Path(..., ge=1),
    problem_id: int = Path(..., ge=1),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin_or_setter),
) -> dict[str, str]:
    remove_problem_from_contest(db, contest_id=contest_id, problem_id=problem_id)
    return {"message": f"Đã gỡ bài tập id={problem_id} khỏi kỳ thi id={contest_id}."}


@router.post(
    "/{contest_id}/register",
    response_model=ContestRegistrationResponse,
    status_code=status.HTTP_200_OK,
    summary="Register current user for a contest",
)
def register_contest_endpoint(
    contest_id: int = Path(..., ge=1),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> ContestRegistrationResponse:
    return register_for_contest(db, contest_id=contest_id, user=current_user)


@router.get(
    "/{contest_id}/leaderboard",
    response_model=ContestLeaderboardResponse,
    status_code=status.HTTP_200_OK,
    summary="Compute contest leaderboard (ICPC / IOI)",
)
def read_contest_leaderboard(
    contest_id: int = Path(..., ge=1),
    db: Session = Depends(get_db),
) -> ContestLeaderboardResponse:
    return compute_contest_leaderboard(db, contest_id=contest_id)