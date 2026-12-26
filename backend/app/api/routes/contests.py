"""Contest management, registration, and ICPC leaderboard endpoints (ANTOJ-70)."""

from fastapi import APIRouter, Body, Depends, Path, Query, status
from sqlalchemy.orm import Session

from app.api.deps import require_admin_or_setter
from app.core.security import get_optional_bearer_user, require_bearer_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.contest import (
    ContestCreateRequest,
    ContestDetailResponse,
    ContestFilterStatus,
    ContestListResponse,
    ContestProblemAttachRequest,
    ContestProblemItem,
    ContestRegisterRequest,
    ContestRegistrationResponse,
    ContestStandingsResponse,
    ContestSummaryResponse,
    ContestUpdateRequest,
)
from app.services.contest_service import (
    attach_problem_to_contest,
    create_contest,
    delete_contest,
    ensure_contest_manager,
    get_contest_detail,
    get_contest_standings,
    list_contests,
    register_contest,
    remove_problem_from_contest,
    update_contest,
)

router = APIRouter(prefix="/api/contests", tags=["contests"])


@router.get(
    "",
    response_model=ContestListResponse,
    status_code=status.HTTP_200_OK,
    summary="List contests filtered by status",
)
def read_contests(
    status_filter: ContestFilterStatus = Query(default="ALL", alias="status"),
    hide_org: bool = Query(default=False),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_bearer_user),
) -> ContestListResponse:
    return list_contests(
        db,
        status_filter=status_filter,
        hide_org=hide_org,
        current_user=current_user,
    )


@router.post(
    "",
    response_model=ContestSummaryResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new contest (Admin/Setter)",
)
def create_contest_endpoint(
    payload: ContestCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin_or_setter),
) -> ContestSummaryResponse:
    return create_contest(db, payload=payload, current_user=current_user)


@router.get(
    "/{contest_id}",
    response_model=ContestDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Get contest detail and assigned problems",
)
def read_contest_detail(
    contest_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_bearer_user),
) -> ContestDetailResponse:
    return get_contest_detail(db, contest_id=contest_id, current_user=current_user)


@router.put(
    "/{contest_id}",
    response_model=ContestSummaryResponse,
    status_code=status.HTTP_200_OK,
    summary="Update a contest (Admin/Setter or Org manager for internal contest)",
)
def update_contest_endpoint(
    payload: ContestUpdateRequest,
    contest_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> ContestSummaryResponse:
    ensure_contest_manager(db, contest_id=contest_id, current_user=current_user)
    return update_contest(db, contest_id=contest_id, payload=payload)


@router.delete(
    "/{contest_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete a contest (Admin/Setter or Org manager for internal contest)",
)
def delete_contest_endpoint(
    contest_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> dict[str, str]:
    ensure_contest_manager(db, contest_id=contest_id, current_user=current_user)
    return delete_contest(db, contest_id=contest_id)


@router.post(
    "/{contest_id}/problems",
    response_model=ContestProblemItem,
    status_code=status.HTTP_201_CREATED,
    summary="Attach a problem to a contest (Admin/Setter or Org manager for internal contest)",
)
def attach_problem_endpoint(
    payload: ContestProblemAttachRequest,
    contest_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> ContestProblemItem:
    ensure_contest_manager(db, contest_id=contest_id, current_user=current_user)
    return attach_problem_to_contest(db, contest_id=contest_id, payload=payload)


@router.delete(
    "/{contest_id}/problems/{problem_id}",
    status_code=status.HTTP_200_OK,
    summary="Remove a problem from a contest (Admin/Setter or Org manager for internal contest)",
)
def remove_problem_endpoint(
    contest_id: int = Path(..., gt=0),
    problem_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> dict[str, str]:
    ensure_contest_manager(db, contest_id=contest_id, current_user=current_user)
    return remove_problem_from_contest(db, contest_id=contest_id, problem_id=problem_id)


@router.post(
    "/{contest_id}/register",
    response_model=ContestRegistrationResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register current user for a contest",
)
def register_contest_endpoint(
    contest_id: int = Path(..., gt=0),
    payload: ContestRegisterRequest | None = Body(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> ContestRegistrationResponse:
    return register_contest(
        db,
        contest_id=contest_id,
        current_user=current_user,
        password=payload.password if payload is not None else None,
    )


@router.get(
    "/{contest_id}/standings",
    response_model=ContestStandingsResponse,
    status_code=status.HTTP_200_OK,
    summary="Get contest ICPC leaderboard standings",
)
def read_contest_standings(
    contest_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_bearer_user),
) -> ContestStandingsResponse:
    return get_contest_standings(db, contest_id=contest_id, current_user=current_user)
