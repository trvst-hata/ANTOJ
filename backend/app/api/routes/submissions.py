"""Submission API endpoints for creating and inspecting judge submissions."""

from fastapi import APIRouter, Depends, Path, status
from redis import Redis
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.core.redis_client import get_redis_client
from app.core.security import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.submission import (
    SubmissionCreateRequest,
    SubmissionCreateResponse,
    SubmissionDetailResponse,
)
from app.services.submission_service import create_submission, get_submission_detail

router = APIRouter(prefix="/api/submissions", tags=["submissions"])


def get_redis(settings: Settings = Depends(get_settings)) -> Redis:
    """Provide the Redis client dependency for request handlers."""
    return get_redis_client(settings)


@router.post(
    "",
    response_model=SubmissionCreateResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Submit source code for judging",
)
def submit_solution(
    payload: SubmissionCreateRequest,
    db: Session = Depends(get_db),
    redis_client: Redis = Depends(get_redis),
    settings: Settings = Depends(get_settings),
    current_user: User = Depends(get_current_user),
) -> SubmissionCreateResponse:
    """Validate a submission, store it as Pending in SQL Server, and enqueue a Redis judge job."""
    return create_submission(
        db=db,
        redis_client=redis_client,
        settings=settings,
        current_user=current_user,
        payload=payload,
    )


@router.get(
    "/{submission_id}",
    response_model=SubmissionDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Get submission status and details",
)
def read_submission(
    submission_id: int = Path(..., gt=0, description="Submission ID"),
    db: Session = Depends(get_db),
) -> SubmissionDetailResponse:
    """Retrieve the current judging status, verdict, and metrics of a submission."""
    return get_submission_detail(db=db, submission_id=submission_id)
