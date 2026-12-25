"""Submission API endpoints for creating and inspecting judge submissions."""

from collections.abc import Callable

from fastapi import APIRouter, Depends, Path, Query, status
from fastapi.responses import StreamingResponse
from redis import Redis
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import Settings, get_settings
from app.core.redis_client import get_redis_client
from app.core.security import (
    get_current_user,
    get_current_user_or_query_token,
    require_bearer_user,
)
from app.db.session import get_db, get_session_factory
from app.models.user import User
from app.schemas.submission import (
    RunCodeRequest,
    RunCodeResponse,
    SubmissionCreateRequest,
    SubmissionCreateResponse,
    SubmissionDetailResponse,
    SubmissionListResponse,
)
from app.services.run_code_service import (
    enforce_run_code_rate_limit,
    execute_code_in_sandbox,
)
from app.services.submission_service import (
    create_submission,
    get_submission_detail,
    list_my_submissions,
    stream_submission_events,
)

router = APIRouter(prefix="/api/submissions", tags=["submissions"])


def get_redis(settings: Settings = Depends(get_settings)) -> Redis:
    """Provide the Redis client dependency for request handlers."""
    return get_redis_client(settings)


def get_code_runner() -> Callable[[RunCodeRequest, Settings], RunCodeResponse]:
    """Provide the sandbox run-code callable (easily overridden in tests)."""
    return execute_code_in_sandbox


@router.get(
    "",
    response_model=SubmissionListResponse,
    status_code=status.HTTP_200_OK,
    summary="List current user's submission history",
)
def read_my_submissions(
    problem_id: int | None = Query(default=None, gt=0),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> SubmissionListResponse:
    """Return paginated submissions belonging strictly to the authenticated user."""
    return list_my_submissions(
        db=db,
        current_user=current_user,
        problem_id=problem_id,
        page=page,
        page_size=page_size,
    )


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


@router.post(
    "/run",
    response_model=RunCodeResponse,
    status_code=status.HTTP_200_OK,
    summary="Run code against custom input in sandbox without saving history",
)
def run_custom_code(
    payload: RunCodeRequest,
    redis_client: Redis = Depends(get_redis),
    settings: Settings = Depends(get_settings),
    current_user: User = Depends(require_bearer_user),
    runner: Callable[[RunCodeRequest, Settings], RunCodeResponse] = Depends(get_code_runner),
) -> RunCodeResponse:
    """Execute user code in an isolated sandbox with per-user rate limiting."""
    enforce_run_code_rate_limit(redis_client, current_user.id)
    return runner(payload, settings)


@router.get(
    "/{submission_id}",
    response_model=SubmissionDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Get submission status, source code, and per-test-case details",
)
def read_submission(
    submission_id: int = Path(..., gt=0, description="Submission ID"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> SubmissionDetailResponse:
    """Retrieve a submission owned by the current user (or any submission for admins)."""
    return get_submission_detail(
        db=db,
        submission_id=submission_id,
        current_user=current_user,
    )


@router.get(
    "/{submission_id}/stream",
    status_code=status.HTTP_200_OK,
    summary="Stream real-time submission judging status via SSE",
)
def stream_submission(
    submission_id: int = Path(..., gt=0, description="Submission ID"),
    session_factory: sessionmaker[Session] = Depends(get_session_factory),
    redis_client: Redis = Depends(get_redis),
    current_user: User = Depends(get_current_user_or_query_token),
) -> StreamingResponse:
    """Stream Server-Sent Events (SSE) for Pending -> Judging -> Completed/Failed updates."""
    with session_factory() as db:
        initial_detail = get_submission_detail(
            db=db,
            submission_id=submission_id,
            current_user=current_user,
        )

    return StreamingResponse(
        stream_submission_events(
            submission_id=submission_id,
            initial_detail=initial_detail,
            session_factory=session_factory,
            redis_client=redis_client,
        ),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
