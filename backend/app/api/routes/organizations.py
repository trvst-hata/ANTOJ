"""API endpoints for Organizations (Groups/Classes), Courses, Lessons, and Quizzes."""

from fastapi import APIRouter, Depends, Path, Query, status
from sqlalchemy.orm import Session

from app.core.security import get_optional_bearer_user, require_bearer_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.contest import ContestSummaryResponse
from app.schemas.organization import (
    CourseCreateRequest,
    CourseDetailItem,
    CourseLessonItem,
    LessonCreateRequest,
    OrgContestCreateRequest,
    OrgProblemCreateRequest,
    OrgProblemItem,
    OrgSetterRequestCreate,
    OrgSetterRequestItem,
    OrgSetterRequestReview,
    OrgTestCaseCreateRequest,
    OrganizationCreateRequest,
    OrganizationDetailResponse,
    OrganizationListResponse,
    OrganizationMembershipResponse,
    OrganizationSummaryResponse,
    QuizAttemptHistoryItem,
    QuizAttemptResultResponse,
    QuizAttemptSubmitRequest,
    QuizCreateRequest,
    QuizDetailResponse,
    QuizSummaryItem,
)
from app.services.organization_service import (
    add_org_problem_testcase,
    create_course,
    create_lesson,
    create_org,
    create_org_contest,
    create_org_problem,
    create_quiz,
    create_setter_request,
    delete_course,
    delete_org_contest,
    delete_org_problem,
    get_org_detail,
    get_quiz_detail,
    join_org,
    leave_org,
    list_orgs,
    list_quiz_attempts,
    review_setter_request,
    submit_quiz_attempt,
)

router = APIRouter(prefix="/api/orgs", tags=["organizations"])


@router.get(
    "",
    response_model=OrganizationListResponse,
    status_code=status.HTTP_200_OK,
    summary="List organizations (groups / classes)",
)
def read_orgs(
    search: str | None = Query(default=None),
    only_mine: bool = Query(default=False),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_bearer_user),
) -> OrganizationListResponse:
    return list_orgs(db, search=search, only_mine=only_mine, current_user=current_user)


@router.post(
    "",
    response_model=OrganizationSummaryResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new organization (group / class)",
)
def create_org_endpoint(
    payload: OrganizationCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> OrganizationSummaryResponse:
    return create_org(db, payload=payload, current_user=current_user)


@router.get(
    "/{org_id}",
    response_model=OrganizationDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Get organization detail including courses, lessons, quizzes, and members",
)
def read_org_detail(
    org_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_bearer_user),
) -> OrganizationDetailResponse:
    return get_org_detail(db, org_id=org_id, current_user=current_user)


@router.post(
    "/{org_id}/join",
    response_model=OrganizationMembershipResponse,
    status_code=status.HTTP_200_OK,
    summary="Join an organization",
)
def join_org_endpoint(
    org_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> OrganizationMembershipResponse:
    return join_org(db, org_id=org_id, current_user=current_user)


@router.post(
    "/{org_id}/leave",
    response_model=OrganizationMembershipResponse,
    status_code=status.HTTP_200_OK,
    summary="Leave an organization",
)
def leave_org_endpoint(
    org_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> OrganizationMembershipResponse:
    return leave_org(db, org_id=org_id, current_user=current_user)


@router.post(
    "/{org_id}/courses",
    response_model=CourseDetailItem,
    status_code=status.HTTP_201_CREATED,
    summary="Create a course inside an organization (manager only)",
)
def create_course_endpoint(
    payload: CourseCreateRequest,
    org_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> CourseDetailItem:
    return create_course(db, org_id=org_id, payload=payload, current_user=current_user)


@router.delete(
    "/{org_id}/courses/{course_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete a course inside an organization (manager only)",
)
def delete_course_endpoint(
    org_id: int = Path(..., gt=0),
    course_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> dict[str, str]:
    return delete_course(db, org_id=org_id, course_id=course_id, current_user=current_user)


@router.post(
    "/{org_id}/courses/{course_id}/lessons",
    response_model=CourseLessonItem,
    status_code=status.HTTP_201_CREATED,
    summary="Create a lesson inside a course (manager only)",
)
def create_lesson_endpoint(
    payload: LessonCreateRequest,
    org_id: int = Path(..., gt=0),
    course_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> CourseLessonItem:
    return create_lesson(
        db,
        org_id=org_id,
        course_id=course_id,
        payload=payload,
        current_user=current_user,
    )


@router.post(
    "/{org_id}/quizzes",
    response_model=QuizSummaryItem,
    status_code=status.HTTP_201_CREATED,
    summary="Create a quiz with multiple-choice questions (manager only)",
)
def create_quiz_endpoint(
    payload: QuizCreateRequest,
    org_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> QuizSummaryItem:
    return create_quiz(db, org_id=org_id, payload=payload, current_user=current_user)


@router.get(
    "/{org_id}/quizzes/{quiz_id}",
    response_model=QuizDetailResponse,
    status_code=status.HTTP_200_OK,
    summary="Get quiz questions (without answers/explanations)",
)
def read_quiz_detail(
    org_id: int = Path(..., gt=0),
    quiz_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
) -> QuizDetailResponse:
    return get_quiz_detail(db, org_id=org_id, quiz_id=quiz_id)


@router.post(
    "/{org_id}/quizzes/{quiz_id}/attempts",
    response_model=QuizAttemptResultResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Submit a quiz attempt and get auto-graded score + explanations",
)
def submit_quiz_attempt_endpoint(
    payload: QuizAttemptSubmitRequest,
    org_id: int = Path(..., gt=0),
    quiz_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> QuizAttemptResultResponse:
    return submit_quiz_attempt(
        db,
        org_id=org_id,
        quiz_id=quiz_id,
        payload=payload,
        current_user=current_user,
    )


@router.get(
    "/{org_id}/quizzes/{quiz_id}/attempts",
    response_model=list[QuizAttemptHistoryItem],
    status_code=status.HTTP_200_OK,
    summary="List current user's quiz attempts",
)
def read_quiz_attempts(
    org_id: int = Path(..., gt=0),
    quiz_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> list[QuizAttemptHistoryItem]:
    return list_quiz_attempts(db, org_id=org_id, quiz_id=quiz_id, current_user=current_user)


@router.post(
    "/{org_id}/problems",
    response_model=OrgProblemItem,
    status_code=status.HTTP_201_CREATED,
    summary="Create an internal problem inside an organization (Org manager only)",
)
def create_org_problem_endpoint(
    payload: OrgProblemCreateRequest,
    org_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> OrgProblemItem:
    return create_org_problem(db, org_id=org_id, payload=payload, current_user=current_user)


@router.post(
    "/{org_id}/problems/{problem_id}/testcases",
    response_model=OrgProblemItem,
    status_code=status.HTTP_201_CREATED,
    summary="Add a test case to an internal problem (Org manager only)",
)
def add_org_problem_testcase_endpoint(
    payload: OrgTestCaseCreateRequest,
    org_id: int = Path(..., gt=0),
    problem_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> OrgProblemItem:
    return add_org_problem_testcase(
        db,
        org_id=org_id,
        problem_id=problem_id,
        payload=payload,
        current_user=current_user,
    )


@router.delete(
    "/{org_id}/problems/{problem_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete an internal problem inside an organization (Org manager only)",
)
def delete_org_problem_endpoint(
    org_id: int = Path(..., gt=0),
    problem_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> dict[str, str]:
    return delete_org_problem(
        db,
        org_id=org_id,
        problem_id=problem_id,
        current_user=current_user,
    )


@router.post(
    "/{org_id}/contests",
    response_model=ContestSummaryResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create an internal contest inside an organization (Org manager only)",
)
def create_org_contest_endpoint(
    payload: OrgContestCreateRequest,
    org_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> ContestSummaryResponse:
    return create_org_contest(db, org_id=org_id, payload=payload, current_user=current_user)


@router.delete(
    "/{org_id}/contests/{contest_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete an internal contest inside an organization (Org manager only)",
)
def delete_org_contest_endpoint(
    org_id: int = Path(..., gt=0),
    contest_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> dict[str, str]:
    return delete_org_contest(
        db,
        org_id=org_id,
        contest_id=contest_id,
        current_user=current_user,
    )


@router.post(
    "/{org_id}/setter-requests",
    response_model=OrgSetterRequestItem,
    status_code=status.HTTP_201_CREATED,
    summary="Apply to become an internal Setter (INSTRUCTOR) in an organization",
)
def create_setter_request_endpoint(
    payload: OrgSetterRequestCreate,
    org_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> OrgSetterRequestItem:
    return create_setter_request(
        db,
        org_id=org_id,
        payload=payload,
        current_user=current_user,
    )


@router.post(
    "/{org_id}/setter-requests/{request_id}/review",
    response_model=OrgSetterRequestItem,
    status_code=status.HTTP_200_OK,
    summary="Approve or reject an internal Setter request (Org OWNER only)",
)
def review_setter_request_endpoint(
    payload: OrgSetterRequestReview,
    org_id: int = Path(..., gt=0),
    request_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> OrgSetterRequestItem:
    return review_setter_request(
        db,
        org_id=org_id,
        request_id=request_id,
        payload=payload,
        current_user=current_user,
    )
