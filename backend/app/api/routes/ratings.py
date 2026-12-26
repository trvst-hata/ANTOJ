"""Rating leaderboard, home dashboard summary, contest rating calculation, and user profile endpoints."""

from fastapi import APIRouter, Depends, Path, Query, status
from sqlalchemy.orm import Session

from app.api.deps import require_admin_or_setter
from app.core.security import get_optional_bearer_user, require_bearer_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.auth import UserResponse
from app.schemas.rating import (
    ContestRatingCalculateResponse,
    HomeSummaryResponse,
    LeaderboardResponse,
    LeaderboardSortBy,
    UserProfileResponse,
    UserProfileUpdateRequest,
)
from app.services.rating_service import (
    calculate_contest_ratings,
    get_home_summary,
    get_leaderboard,
    get_user_profile,
    update_my_profile,
)

router = APIRouter(tags=["ratings"])


@router.get(
    "/api/ratings/leaderboard",
    response_model=LeaderboardResponse,
    status_code=status.HTTP_200_OK,
    summary="Get global user rating leaderboard",
)
def read_rating_leaderboard(
    limit: int = Query(default=50, ge=1, le=200),
    search: str | None = Query(default=None, max_length=100),
    tier: str | None = Query(default=None, max_length=40),
    sort_by: LeaderboardSortBy = Query(default="rating"),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_bearer_user),
) -> LeaderboardResponse:
    return get_leaderboard(
        db,
        limit=limit,
        search=search,
        tier=tier,
        sort_by=sort_by,
        current_user=current_user,
    )


@router.get(
    "/api/ratings/home-summary",
    response_model=HomeSummaryResponse,
    status_code=status.HTTP_200_OK,
    summary="Get real platform stats, top rated users, current user's rating, and recent contests",
)
def read_home_summary(
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_bearer_user),
) -> HomeSummaryResponse:
    return get_home_summary(db, current_user=current_user)


@router.post(
    "/api/ratings/contests/{contest_id}/calculate",
    response_model=ContestRatingCalculateResponse,
    status_code=status.HTTP_200_OK,
    summary="Calculate or recalculate Elo ratings for an ended contest (Admin/Setter)",
)
def calculate_contest_ratings_endpoint(
    contest_id: int = Path(..., gt=0),
    recalculate: bool = Query(default=False),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin_or_setter),
) -> ContestRatingCalculateResponse:
    return calculate_contest_ratings(
        db,
        contest_id=contest_id,
        recalculate=recalculate,
    )


@router.put(
    "/api/users/me/profile",
    response_model=UserResponse,
    status_code=status.HTTP_200_OK,
    summary="Update current user's avatar, display name, school, and bio",
)
def update_my_profile_endpoint(
    payload: UserProfileUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> UserResponse:
    return update_my_profile(db, current_user=current_user, payload=payload)


@router.get(
    "/api/users/{username}/profile",
    response_model=UserProfileResponse,
    status_code=status.HTTP_200_OK,
    summary="Get real user profile with rating history and recent AC problems",
)
def read_user_profile(
    username: str = Path(..., min_length=1, max_length=60),
    db: Session = Depends(get_db),
) -> UserProfileResponse:
    return get_user_profile(db, username=username)
