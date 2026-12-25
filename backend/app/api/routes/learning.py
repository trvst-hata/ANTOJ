"""Standalone Courses & Quizzes endpoints (/api/courses, /api/quizzes)."""

from fastapi import APIRouter, Depends, Path, Query, status
from sqlalchemy.orm import Session

from app.api.deps import require_admin_or_setter
from app.core.security import get_optional_bearer_user, require_bearer_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.organization import (
    CourseCreateRequest,
    CourseDetailItem,
    CourseLessonItem,
    CourseListResponse,
    LessonCreateRequest,
    QuizAttemptHistoryItem,
    QuizAttemptResultResponse,
    QuizAttemptSubmitRequest,
    QuizCreateRequest,
    QuizDetailResponse,
    QuizListResponse,
    QuizSummaryItem,
)
from app.services.organization_service import (
    create_standalone_course,
    create_standalone_lesson,
    create_standalone_quiz,
    delete_standalone_course,
    get_standalone_quiz_detail,
    list_all_courses,
    list_all_quizzes,
    list_standalone_quiz_attempts,
    submit_standalone_quiz_attempt,
)

router = APIRouter(tags=["courses-quizzes"])


@router.get(
    "/api/courses",
    response_model=CourseListResponse,
    status_code=status.HTTP_200_OK,
    summary="List all standalone courses and lessons",
)
def read_all_courses(
    hide_org: bool = Query(default=False),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_bearer_user),
) -> CourseListResponse:
    return list_all_courses(db, hide_org=hide_org, current_user=current_user)


@router.post(
    "/api/courses",
    response_model=CourseDetailItem,
    status_code=status.HTTP_201_CREATED,
    summary="Create a standalone course (Admin/Setter)",
)
def create_course_endpoint(
    payload: CourseCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin_or_setter),
) -> CourseDetailItem:
    return create_standalone_course(db, payload=payload, current_user=current_user)


@router.delete(
    "/api/courses/{course_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete a course (Admin/Setter)",
)
def delete_course_endpoint(
    course_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin_or_setter),
) -> dict[str, str]:
    return delete_standalone_course(db, course_id=course_id)


@router.post(
    "/api/courses/{course_id}/lessons",
    response_model=CourseLessonItem,
    status_code=status.HTTP_201_CREATED,
    summary="Add a lesson to a course (Admin/Setter)",
)
def create_lesson_endpoint(
    payload: LessonCreateRequest,
    course_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin_or_setter),
) -> CourseLessonItem:
    return create_standalone_lesson(
        db,
        course_id=course_id,
        payload=payload,
        current_user=current_user,
    )


@router.get(
    "/api/quizzes",
    response_model=QuizListResponse,
    status_code=status.HTTP_200_OK,
    summary="List all standalone quizzes",
)
def read_all_quizzes(
    hide_org: bool = Query(default=False),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_bearer_user),
) -> QuizListResponse:
    return list_all_quizzes(db, hide_org=hide_org, current_user=current_user)


@router.post(
    "/api/quizzes",
    response_model=QuizSummaryItem,
    status_code=status.HTTP_201_CREATED,
    summary="Create a standalone quiz (Admin/Setter)",
)
def create_quiz_endpoint(
    payload: QuizCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin_or_setter),
) -> QuizSummaryItem:
    return create_standalone_quiz(db, payload=payload, current_user=current_user)


@router.get(
    "/api/quizzes/{quiz_id}",
    response_model=QuizDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Get quiz detail (without answers/explanations)",
)
def read_quiz_detail(
    quiz_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
) -> QuizDetailResponse:
    return get_standalone_quiz_detail(db, quiz_id=quiz_id)


@router.post(
    "/api/quizzes/{quiz_id}/attempts",
    response_model=QuizAttemptResultResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Submit a standalone quiz attempt and get auto-graded score + review",
)
def submit_quiz_attempt_endpoint(
    payload: QuizAttemptSubmitRequest,
    quiz_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> QuizAttemptResultResponse:
    return submit_standalone_quiz_attempt(
        db,
        quiz_id=quiz_id,
        payload=payload,
        current_user=current_user,
    )


@router.get(
    "/api/quizzes/{quiz_id}/attempts",
    response_model=list[QuizAttemptHistoryItem],
    status_code=status.HTTP_200_OK,
    summary="List current user's quiz attempts",
)
def read_quiz_attempts(
    quiz_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> list[QuizAttemptHistoryItem]:
    return list_standalone_quiz_attempts(db, quiz_id=quiz_id, current_user=current_user)
