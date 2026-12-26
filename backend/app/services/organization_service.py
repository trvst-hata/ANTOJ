"""Business logic for Organizations (Groups/Classes), Courses, Lessons, and Quizzes."""

import json
from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.security import is_admin_role
from app.models.contest import Contest, ContestProblem, ContestRegistration
from app.models.organization import (
    Course,
    CourseLesson,
    Organization,
    OrganizationMember,
    OrgSetterRequest,
    Quiz,
    QuizAttempt,
    QuizQuestion,
)
from app.models.problem import Problem
from app.models.submission import Submission
from app.models.test_case import TestCase
from app.models.user import User
from app.schemas.contest import ContestSummaryResponse
from app.schemas.organization import (
    CourseCreateRequest,
    CourseDetailItem,
    CourseLessonItem,
    CourseListResponse,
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
    OrganizationMemberItem,
    OrganizationMembershipResponse,
    OrganizationSummaryResponse,
    QuizAttemptHistoryItem,
    QuizAttemptResultResponse,
    QuizAttemptSubmitRequest,
    QuizCreateRequest,
    QuizDetailResponse,
    QuizListResponse,
    QuizQuestionPublicItem,
    QuizQuestionReviewItem,
    QuizSummaryItem,
)

MANAGER_ROLES = frozenset({"OWNER", "INSTRUCTOR"})


def _get_org_or_404(db: Session, org_id: int) -> Organization:
    org = db.get(Organization, org_id)
    if org is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy nhóm / lớp học.",
        )
    return org


def _get_membership(db: Session, org_id: int, user_id: int) -> OrganizationMember | None:
    return db.execute(
        select(OrganizationMember).where(
            OrganizationMember.org_id == org_id,
            OrganizationMember.user_id == user_id,
        )
    ).scalar_one_or_none()


def _can_manage_org(db: Session, org: Organization, current_user: User | None) -> bool:
    if current_user is None:
        return False
    if is_admin_role(current_user.role) or org.created_by == current_user.id:
        return True
    member = _get_membership(db, org.id, current_user.id)
    return bool(member and member.role in MANAGER_ROLES)


def is_org_member(db: Session, org_id: int, current_user: User | None) -> bool:
    """Return True if current_user is a member/owner of org_id or a global admin."""
    if current_user is None:
        return False
    if is_admin_role(current_user.role):
        return True
    org = db.get(Organization, org_id)
    if org is None:
        return False
    if org.created_by == current_user.id:
        return True
    return _get_membership(db, org_id, current_user.id) is not None


def can_manage_org_by_id(db: Session, org_id: int, current_user: User | None) -> bool:
    """Return True if current_user can manage org_id (OWNER/INSTRUCTOR/creator/global admin)."""
    if current_user is None:
        return False
    if is_admin_role(current_user.role):
        return True
    org = db.get(Organization, org_id)
    if org is None:
        return False
    return _can_manage_org(db, org, current_user)


def _ensure_org_manager(db: Session, org: Organization, current_user: User) -> None:
    if not _can_manage_org(db, org, current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn không có quyền quản lý nhóm này.",
        )


def list_orgs(
    db: Session,
    *,
    search: str | None = None,
    only_mine: bool = False,
    current_user: User | None = None,
) -> OrganizationListResponse:
    stmt = select(Organization).order_by(Organization.id.asc())
    if search and search.strip():
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Organization.name.ilike(pattern),
                Organization.code.ilike(pattern),
                Organization.description.ilike(pattern),
            )
        )

    orgs = db.execute(stmt).scalars().all()
    if not orgs:
        return OrganizationListResponse(items=[], total=0)

    org_ids = [o.id for o in orgs]

    member_counts = dict(
        db.execute(
            select(OrganizationMember.org_id, func.count(OrganizationMember.id))
            .where(OrganizationMember.org_id.in_(org_ids))
            .group_by(OrganizationMember.org_id)
        ).all()
    )
    course_counts = dict(
        db.execute(
            select(Course.org_id, func.count(Course.id))
            .where(Course.org_id.in_(org_ids))
            .group_by(Course.org_id)
        ).all()
    )
    quiz_counts = dict(
        db.execute(
            select(Quiz.org_id, func.count(Quiz.id))
            .where(Quiz.org_id.in_(org_ids))
            .group_by(Quiz.org_id)
        ).all()
    )
    problem_counts = dict(
        db.execute(
            select(Problem.org_id, func.count(Problem.id))
            .where(Problem.org_id.in_(org_ids))
            .group_by(Problem.org_id)
        ).all()
    )
    contest_counts = dict(
        db.execute(
            select(Contest.org_id, func.count(Contest.id))
            .where(Contest.org_id.in_(org_ids))
            .group_by(Contest.org_id)
        ).all()
    )

    creator_ids = {o.created_by for o in orgs if o.created_by is not None}
    creators = {}
    if creator_ids:
        creators = dict(
            db.execute(
                select(User.id, User.username).where(User.id.in_(creator_ids))
            ).all()
        )

    my_roles: dict[int, str] = {}
    if current_user is not None:
        rows = db.execute(
            select(OrganizationMember.org_id, OrganizationMember.role).where(
                OrganizationMember.org_id.in_(org_ids),
                OrganizationMember.user_id == current_user.id,
            )
        ).all()
        my_roles = dict(rows)

    items: list[OrganizationSummaryResponse] = []
    for org in orgs:
        role = my_roles.get(org.id)
        is_member = role is not None
        if only_mine and not is_member:
            continue
        items.append(
            OrganizationSummaryResponse(
                id=org.id,
                code=org.code,
                name=org.name,
                description=org.description,
                is_public=bool(org.is_public),
                created_by=org.created_by,
                created_by_username=creators.get(org.created_by) if org.created_by else None,
                created_at=org.created_at,
                member_count=int(member_counts.get(org.id, 0)),
                course_count=int(course_counts.get(org.id, 0)),
                quiz_count=int(quiz_counts.get(org.id, 0)),
                problem_count=int(problem_counts.get(org.id, 0)),
                contest_count=int(contest_counts.get(org.id, 0)),
                is_member=is_member,
                my_role=role,  # type: ignore[arg-type]
            )
        )

    return OrganizationListResponse(items=items, total=len(items))


def create_org(
    db: Session,
    *,
    payload: OrganizationCreateRequest,
    current_user: User,
) -> OrganizationSummaryResponse:
    existing = db.execute(
        select(Organization.id).where(func.upper(Organization.code) == payload.code.upper())
    ).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Mã nhóm '{payload.code}' đã tồn tại.",
        )

    org = Organization(
        code=payload.code,
        name=payload.name,
        description=payload.description.strip() if payload.description else None,
        is_public=payload.is_public,
        created_by=current_user.id,
    )
    db.add(org)
    db.flush()

    owner_membership = OrganizationMember(
        org_id=org.id,
        user_id=current_user.id,
        role="OWNER",
    )
    db.add(owner_membership)
    db.commit()
    db.refresh(org)

    return OrganizationSummaryResponse(
        id=org.id,
        code=org.code,
        name=org.name,
        description=org.description,
        is_public=bool(org.is_public),
        created_by=org.created_by,
        created_by_username=current_user.username,
        created_at=org.created_at,
        member_count=1,
        course_count=0,
        quiz_count=0,
        is_member=True,
        my_role="OWNER",
    )


def get_org_detail(
    db: Session,
    *,
    org_id: int,
    current_user: User | None = None,
) -> OrganizationDetailResponse:
    org = _get_org_or_404(db, org_id)

    creator_username: str | None = None
    if org.created_by is not None:
        creator = db.get(User, org.created_by)
        creator_username = creator.username if creator else None

    member_rows = db.execute(
        select(OrganizationMember, User.username)
        .join(User, User.id == OrganizationMember.user_id)
        .where(OrganizationMember.org_id == org.id)
        .order_by(OrganizationMember.joined_at.asc(), OrganizationMember.id.asc())
    ).all()

    members: list[OrganizationMemberItem] = []
    my_role: str | None = None
    for mem, username in member_rows:
        members.append(
            OrganizationMemberItem(
                user_id=mem.user_id,
                username=username,
                role=mem.role,  # type: ignore[arg-type]
                joined_at=mem.joined_at,
            )
        )
        if current_user is not None and mem.user_id == current_user.id:
            my_role = mem.role

    can_manage = bool(
        current_user is not None
        and (
            is_admin_role(current_user.role)
            or org.created_by == current_user.id
            or my_role in MANAGER_ROLES
        )
    )
    is_owner = bool(
        current_user is not None
        and (
            is_admin_role(current_user.role)
            or org.created_by == current_user.id
            or my_role == "OWNER"
        )
    )

    my_setter_request: OrgSetterRequestItem | None = None
    if current_user is not None:
        my_req = db.execute(
            select(OrgSetterRequest)
            .where(
                OrgSetterRequest.org_id == org.id,
                OrgSetterRequest.user_id == current_user.id,
            )
            .order_by(OrgSetterRequest.created_at.desc(), OrgSetterRequest.id.desc())
        ).scalars().first()
        if my_req is not None:
            my_setter_request = OrgSetterRequestItem(
                id=my_req.id,
                org_id=my_req.org_id,
                user_id=my_req.user_id,
                username=current_user.username,
                reason=my_req.reason,
                status=my_req.status,  # type: ignore[arg-type]
                review_note=my_req.review_note,
                reviewed_by=my_req.reviewed_by,
                created_at=my_req.created_at,
                reviewed_at=my_req.reviewed_at,
            )

    setter_requests: list[OrgSetterRequestItem] = []
    if is_owner:
        req_rows = db.execute(
            select(OrgSetterRequest, User.username)
            .join(User, User.id == OrgSetterRequest.user_id)
            .where(OrgSetterRequest.org_id == org.id)
            .order_by(OrgSetterRequest.created_at.desc(), OrgSetterRequest.id.desc())
        ).all()
        for req, uname in req_rows:
            setter_requests.append(
                OrgSetterRequestItem(
                    id=req.id,
                    org_id=req.org_id,
                    user_id=req.user_id,
                    username=uname,
                    reason=req.reason,
                    status=req.status,  # type: ignore[arg-type]
                    review_note=req.review_note,
                    reviewed_by=req.reviewed_by,
                    created_at=req.created_at,
                    reviewed_at=req.reviewed_at,
                )
            )

    courses = db.execute(
        select(Course)
        .where(Course.org_id == org.id)
        .order_by(Course.order_index.asc(), Course.id.asc())
    ).scalars().all()
    course_ids = [c.id for c in courses]

    lessons_by_course: dict[int, list[CourseLesson]] = {cid: [] for cid in course_ids}
    problem_ids: set[int] = set()
    if course_ids:
        lesson_rows = db.execute(
            select(CourseLesson)
            .where(CourseLesson.course_id.in_(course_ids))
            .order_by(CourseLesson.order_index.asc(), CourseLesson.id.asc())
        ).scalars().all()
        for lesson in lesson_rows:
            lessons_by_course.setdefault(lesson.course_id, []).append(lesson)
            if lesson.problem_id is not None:
                problem_ids.add(lesson.problem_id)

    problems_map: dict[int, Problem] = {}
    solved_problem_ids: set[int] = set()
    if problem_ids:
        probs = db.execute(
            select(Problem).where(Problem.id.in_(problem_ids))
        ).scalars().all()
        problems_map = {p.id: p for p in probs}

        if current_user is not None:
            solved_rows = db.execute(
                select(Submission.problem_id)
                .where(
                    Submission.user_id == current_user.id,
                    Submission.problem_id.in_(problem_ids),
                    Submission.verdict == "AC",
                )
                .distinct()
            ).scalars().all()
            solved_problem_ids = set(solved_rows)

    course_items: list[CourseDetailItem] = []
    for course in courses:
        lesson_items: list[CourseLessonItem] = []
        unique_problems: set[int] = set()
        completed_problems: set[int] = set()
        for lesson in lessons_by_course.get(course.id, []):
            prob = problems_map.get(lesson.problem_id) if lesson.problem_id else None
            is_solved = bool(prob and prob.id in solved_problem_ids)
            if prob:
                unique_problems.add(prob.id)
                if is_solved:
                    completed_problems.add(prob.id)
            lesson_items.append(
                CourseLessonItem(
                    id=lesson.id,
                    course_id=lesson.course_id,
                    title=lesson.title,
                    content_md=lesson.content_md,
                    problem_id=lesson.problem_id,
                    problem_code=prob.code if prob else None,
                    problem_title=prob.title if prob else None,
                    problem_difficulty=prob.difficulty if prob else None,
                    solved=is_solved,
                    order_index=lesson.order_index,
                    created_at=lesson.created_at,
                )
            )
        course_items.append(
            CourseDetailItem(
                id=course.id,
                org_id=course.org_id,
                org_name=org.name,
                org_code=org.code,
                title=course.title,
                description=course.description,
                order_index=course.order_index,
                created_at=course.created_at,
                completed_problems=len(completed_problems),
                total_problems=len(unique_problems),
                lessons=lesson_items,
            )
        )

    quizzes = db.execute(
        select(Quiz)
        .where(Quiz.org_id == org.id)
        .order_by(Quiz.id.asc())
    ).scalars().all()
    quiz_ids = [q.id for q in quizzes]

    question_counts: dict[int, int] = {}
    my_best_scores: dict[int, int] = {}
    my_attempt_counts: dict[int, int] = {}
    if quiz_ids:
        question_counts = dict(
            db.execute(
                select(QuizQuestion.quiz_id, func.count(QuizQuestion.id))
                .where(QuizQuestion.quiz_id.in_(quiz_ids))
                .group_by(QuizQuestion.quiz_id)
            ).all()
        )
        if current_user is not None:
            stats = db.execute(
                select(
                    QuizAttempt.quiz_id,
                    func.max(QuizAttempt.score),
                    func.count(QuizAttempt.id),
                )
                .where(
                    QuizAttempt.quiz_id.in_(quiz_ids),
                    QuizAttempt.user_id == current_user.id,
                )
                .group_by(QuizAttempt.quiz_id)
            ).all()
            for qid, best, cnt in stats:
                my_best_scores[qid] = int(best) if best is not None else 0
                my_attempt_counts[qid] = int(cnt)

    quiz_items = [
        QuizSummaryItem(
            id=q.id,
            org_id=q.org_id,
            org_name=org.name,
            org_code=org.code,
            course_id=q.course_id,
            title=q.title,
            description=q.description,
            time_limit_minutes=q.time_limit_minutes,
            question_count=int(question_counts.get(q.id, 0)),
            my_best_score=my_best_scores.get(q.id),
            my_attempt_count=int(my_attempt_counts.get(q.id, 0)),
            created_at=q.created_at,
        )
        for q in quizzes
    ]

    # Internal problems belonging to this org
    org_problems_rows = db.execute(
        select(Problem)
        .where(Problem.org_id == org.id)
        .order_by(Problem.id.desc())
    ).scalars().all()
    org_problem_items: list[OrgProblemItem] = []
    if org_problems_rows:
        op_ids = [p.id for p in org_problems_rows]
        tc_rows = db.execute(
            select(TestCase.problem_id, TestCase.is_sample)
            .where(TestCase.problem_id.in_(op_ids))
        ).all()
        tc_total_map: dict[int, int] = {}
        tc_sample_map: dict[int, int] = {}
        for pid, is_samp in tc_rows:
            tc_total_map[pid] = tc_total_map.get(pid, 0) + 1
            if is_samp:
                tc_sample_map[pid] = tc_sample_map.get(pid, 0) + 1

        op_solved_ids: set[int] = set()
        if current_user is not None:
            op_solved_ids = set(
                db.execute(
                    select(Submission.problem_id)
                    .where(
                        Submission.user_id == current_user.id,
                        Submission.problem_id.in_(op_ids),
                        Submission.verdict == "AC",
                    )
                    .distinct()
                ).scalars().all()
            )
        for p in org_problems_rows:
            org_problem_items.append(
                OrgProblemItem(
                    id=p.id,
                    org_id=org.id,
                    code=p.code,
                    title=p.title,
                    difficulty=p.difficulty,
                    time_limit_ms=p.time_limit_ms,
                    memory_limit_mb=p.memory_limit_mb,
                    max_score=int(p.max_score or 100),
                    is_public=bool(p.is_public),
                    test_case_count=tc_total_map.get(p.id, 0),
                    sample_count=tc_sample_map.get(p.id, 0),
                    solved=p.id in op_solved_ids,
                    created_at=p.created_at,
                )
            )

    # Internal contests belonging to this org
    from app.services.contest_service import (
        as_utc_aware,
        as_utc_naive,
        compute_contest_status,
        utc_now_naive,
    )
    from app.services.problem_service import can_manage_problems

    org_contests_rows = db.execute(
        select(Contest)
        .where(Contest.org_id == org.id)
        .order_by(Contest.start_time.desc(), Contest.id.desc())
    ).scalars().all()
    org_contest_items: list[ContestSummaryResponse] = []
    if org_contests_rows:
        oc_ids = [c.id for c in org_contests_rows]
        oc_reg_counts = dict(
            db.execute(
                select(ContestRegistration.contest_id, func.count(ContestRegistration.id))
                .where(ContestRegistration.contest_id.in_(oc_ids))
                .group_by(ContestRegistration.contest_id)
            ).all()
        )
        oc_prob_counts = dict(
            db.execute(
                select(ContestProblem.contest_id, func.count(ContestProblem.id))
                .where(ContestProblem.contest_id.in_(oc_ids))
                .group_by(ContestProblem.contest_id)
            ).all()
        )
        oc_registered_ids: set[int] = set()
        if current_user is not None:
            oc_registered_ids = set(
                db.execute(
                    select(ContestRegistration.contest_id).where(
                        ContestRegistration.user_id == current_user.id,
                        ContestRegistration.contest_id.in_(oc_ids),
                    )
                ).scalars().all()
            )
        now = utc_now_naive()
        can_manage_contest = can_manage or can_manage_problems(current_user)
        for c in org_contests_rows:
            delta_s = (as_utc_naive(c.end_time) - as_utc_naive(c.start_time)).total_seconds()
            org_contest_items.append(
                ContestSummaryResponse(
                    id=c.id,
                    title=c.title,
                    description=c.description,
                    start_time=as_utc_aware(c.start_time),
                    end_time=as_utc_aware(c.end_time),
                    duration_minutes=max(0, int(round(delta_s / 60))),
                    status=compute_contest_status(c.start_time, c.end_time, now),
                    participant_count=int(oc_reg_counts.get(c.id, 0)),
                    problem_count=int(oc_prob_counts.get(c.id, 0)),
                    is_registered=c.id in oc_registered_ids,
                    org_id=c.org_id,
                    org_name=org.name,
                    org_code=org.code,
                    can_manage=can_manage_contest,
                    is_rated=bool(c.is_rated),
                    rating_calculated_at=(
                        as_utc_aware(c.rating_calculated_at)
                        if c.rating_calculated_at is not None
                        else None
                    ),
                    has_password=bool(c.password_hash),
                    created_by=c.created_by,
                    created_at=as_utc_aware(c.created_at),
                )
            )

    return OrganizationDetailResponse(
        id=org.id,
        code=org.code,
        name=org.name,
        description=org.description,
        is_public=bool(org.is_public),
        created_by=org.created_by,
        created_by_username=creator_username,
        created_at=org.created_at,
        member_count=len(members),
        is_member=my_role is not None,
        my_role=my_role,  # type: ignore[arg-type]
        can_manage=can_manage,
        is_owner=is_owner,
        setter_requests=setter_requests,
        my_setter_request=my_setter_request,
        courses=course_items,
        quizzes=quiz_items,
        problems=org_problem_items,
        contests=org_contest_items,
        members=members,
    )


def join_org(
    db: Session,
    *,
    org_id: int,
    current_user: User,
) -> OrganizationMembershipResponse:
    org = _get_org_or_404(db, org_id)
    existing = _get_membership(db, org.id, current_user.id)
    if existing is None:
        if not org.is_public and not is_admin_role(current_user.role):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Nhóm này đang ở chế độ riêng tư.",
            )
        existing = OrganizationMember(
            org_id=org.id,
            user_id=current_user.id,
            role="MEMBER",
        )
        db.add(existing)
        db.commit()
        db.refresh(existing)

    count = db.execute(
        select(func.count(OrganizationMember.id)).where(OrganizationMember.org_id == org.id)
    ).scalar_one()

    return OrganizationMembershipResponse(
        org_id=org.id,
        user_id=current_user.id,
        role=existing.role,  # type: ignore[arg-type]
        is_member=True,
        member_count=int(count),
    )


def leave_org(
    db: Session,
    *,
    org_id: int,
    current_user: User,
) -> OrganizationMembershipResponse:
    org = _get_org_or_404(db, org_id)
    membership = _get_membership(db, org.id, current_user.id)
    if membership is None:
        count = db.execute(
            select(func.count(OrganizationMember.id)).where(OrganizationMember.org_id == org.id)
        ).scalar_one()
        return OrganizationMembershipResponse(
            org_id=org.id,
            user_id=current_user.id,
            role=None,
            is_member=False,
            member_count=int(count),
        )

    if membership.role == "OWNER":
        owner_count = db.execute(
            select(func.count(OrganizationMember.id)).where(
                OrganizationMember.org_id == org.id,
                OrganizationMember.role == "OWNER",
            )
        ).scalar_one()
        if int(owner_count) <= 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Bạn là chủ nhóm duy nhất nên không thể rời nhóm.",
            )

    db.delete(membership)
    db.commit()

    count = db.execute(
        select(func.count(OrganizationMember.id)).where(OrganizationMember.org_id == org.id)
    ).scalar_one()
    return OrganizationMembershipResponse(
        org_id=org.id,
        user_id=current_user.id,
        role=None,
        is_member=False,
        member_count=int(count),
    )


def create_course(
    db: Session,
    *,
    org_id: int,
    payload: CourseCreateRequest,
    current_user: User,
) -> CourseDetailItem:
    org = _get_org_or_404(db, org_id)
    _ensure_org_manager(db, org, current_user)

    course = Course(
        org_id=org.id,
        title=payload.title,
        description=payload.description.strip() if payload.description else None,
        order_index=payload.order_index,
        created_by=current_user.id,
    )
    db.add(course)
    db.commit()
    db.refresh(course)

    return CourseDetailItem(
        id=course.id,
        org_id=course.org_id,
        title=course.title,
        description=course.description,
        order_index=course.order_index,
        created_at=course.created_at,
        completed_problems=0,
        total_problems=0,
        lessons=[],
    )


def delete_course(
    db: Session,
    *,
    org_id: int,
    course_id: int,
    current_user: User,
) -> dict[str, str]:
    org = _get_org_or_404(db, org_id)
    _ensure_org_manager(db, org, current_user)

    course = db.execute(
        select(Course).where(Course.id == course_id, Course.org_id == org.id)
    ).scalar_one_or_none()
    if course is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy khóa học.",
        )

    # Detach quizzes referencing this course to satisfy NO ACTION FK on SQL Server
    linked_quizzes = db.execute(
        select(Quiz).where(Quiz.course_id == course.id)
    ).scalars().all()
    for quiz in linked_quizzes:
        quiz.course_id = None

    db.delete(course)
    db.commit()
    return {"message": "Đã xóa khóa học."}


def create_lesson(
    db: Session,
    *,
    org_id: int,
    course_id: int,
    payload: LessonCreateRequest,
    current_user: User,
) -> CourseLessonItem:
    org = _get_org_or_404(db, org_id)
    _ensure_org_manager(db, org, current_user)

    course = db.execute(
        select(Course).where(Course.id == course_id, Course.org_id == org.id)
    ).scalar_one_or_none()
    if course is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy khóa học.",
        )

    problem: Problem | None = None
    if payload.problem_id is not None:
        problem = db.get(Problem, payload.problem_id)
        if problem is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Không tìm thấy bài tập theo problem_id.",
            )
    elif payload.problem_code and payload.problem_code.strip():
        code_norm = payload.problem_code.strip().upper()
        problem = db.execute(
            select(Problem).where(func.upper(Problem.code) == code_norm)
        ).scalar_one_or_none()
        if problem is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Không tìm thấy bài tập có mã '{code_norm}'.",
            )

    lesson = CourseLesson(
        course_id=course.id,
        title=payload.title,
        content_md=payload.content_md,
        problem_id=problem.id if problem else None,
        order_index=payload.order_index,
    )
    db.add(lesson)
    db.commit()
    db.refresh(lesson)

    solved = False
    if problem is not None:
        ac = db.execute(
            select(Submission.id).where(
                Submission.user_id == current_user.id,
                Submission.problem_id == problem.id,
                Submission.verdict == "AC",
            )
        ).first()
        solved = ac is not None

    return CourseLessonItem(
        id=lesson.id,
        course_id=lesson.course_id,
        title=lesson.title,
        content_md=lesson.content_md,
        problem_id=lesson.problem_id,
        problem_code=problem.code if problem else None,
        problem_title=problem.title if problem else None,
        problem_difficulty=problem.difficulty if problem else None,
        solved=solved,
        order_index=lesson.order_index,
        created_at=lesson.created_at,
    )


def create_quiz(
    db: Session,
    *,
    org_id: int,
    payload: QuizCreateRequest,
    current_user: User,
) -> QuizSummaryItem:
    org = _get_org_or_404(db, org_id)
    _ensure_org_manager(db, org, current_user)

    if payload.course_id is not None:
        course = db.execute(
            select(Course.id).where(Course.id == payload.course_id, Course.org_id == org.id)
        ).scalar_one_or_none()
        if course is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Khóa học không thuộc nhóm này.",
            )

    quiz = Quiz(
        org_id=org.id,
        course_id=payload.course_id,
        title=payload.title,
        description=payload.description.strip() if payload.description else None,
        time_limit_minutes=payload.time_limit_minutes,
        created_by=current_user.id,
    )
    db.add(quiz)
    db.flush()

    for idx, q in enumerate(payload.questions, start=1):
        db.add(
            QuizQuestion(
                quiz_id=quiz.id,
                question_text=q.question_text.strip(),
                option_a=q.option_a.strip(),
                option_b=q.option_b.strip(),
                option_c=q.option_c.strip(),
                option_d=q.option_d.strip(),
                correct_option=q.correct_option,
                explanation=q.explanation.strip() if q.explanation else None,
                order_index=q.order_index if q.order_index is not None else idx,
            )
        )

    db.commit()
    db.refresh(quiz)

    return QuizSummaryItem(
        id=quiz.id,
        org_id=quiz.org_id,
        course_id=quiz.course_id,
        title=quiz.title,
        description=quiz.description,
        time_limit_minutes=quiz.time_limit_minutes,
        question_count=len(payload.questions),
        my_best_score=None,
        my_attempt_count=0,
        created_at=quiz.created_at,
    )


def _get_quiz_or_404(db: Session, org_id: int, quiz_id: int) -> Quiz:
    _get_org_or_404(db, org_id)
    quiz = db.execute(
        select(Quiz).where(Quiz.id == quiz_id, Quiz.org_id == org_id)
    ).scalar_one_or_none()
    if quiz is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy bài quiz.",
        )
    return quiz


def get_quiz_detail(
    db: Session,
    *,
    org_id: int,
    quiz_id: int,
) -> QuizDetailResponse:
    quiz = _get_quiz_or_404(db, org_id, quiz_id)
    questions = db.execute(
        select(QuizQuestion)
        .where(QuizQuestion.quiz_id == quiz.id)
        .order_by(QuizQuestion.order_index.asc(), QuizQuestion.id.asc())
    ).scalars().all()

    return QuizDetailResponse(
        id=quiz.id,
        org_id=quiz.org_id,
        course_id=quiz.course_id,
        title=quiz.title,
        description=quiz.description,
        time_limit_minutes=quiz.time_limit_minutes,
        created_at=quiz.created_at,
        questions=[
            QuizQuestionPublicItem(
                id=q.id,
                question_text=q.question_text,
                option_a=q.option_a,
                option_b=q.option_b,
                option_c=q.option_c,
                option_d=q.option_d,
                order_index=q.order_index,
            )
            for q in questions
        ],
    )


def submit_quiz_attempt(
    db: Session,
    *,
    org_id: int,
    quiz_id: int,
    payload: QuizAttemptSubmitRequest,
    current_user: User,
) -> QuizAttemptResultResponse:
    quiz = _get_quiz_or_404(db, org_id, quiz_id)
    questions = db.execute(
        select(QuizQuestion)
        .where(QuizQuestion.quiz_id == quiz.id)
        .order_by(QuizQuestion.order_index.asc(), QuizQuestion.id.asc())
    ).scalars().all()

    normalized_answers: dict[str, str] = {
        str(k).strip(): v for k, v in payload.answers.items()
    }

    score = 0
    review: list[QuizQuestionReviewItem] = []
    for q in questions:
        selected = normalized_answers.get(str(q.id))
        is_correct = selected == q.correct_option
        if is_correct:
            score += 1
        review.append(
            QuizQuestionReviewItem(
                question_id=q.id,
                question_text=q.question_text,
                selected_option=selected,  # type: ignore[arg-type]
                correct_option=q.correct_option,  # type: ignore[arg-type]
                is_correct=is_correct,
                explanation=q.explanation,
            )
        )

    total = len(questions)
    attempt = QuizAttempt(
        quiz_id=quiz.id,
        user_id=current_user.id,
        score=score,
        total_questions=total,
        answers_json=json.dumps(normalized_answers, ensure_ascii=False),
    )
    db.add(attempt)
    db.commit()
    db.refresh(attempt)

    pct = round((score / total) * 100.0, 1) if total > 0 else 0.0
    return QuizAttemptResultResponse(
        id=attempt.id,
        quiz_id=quiz.id,
        score=score,
        total_questions=total,
        percentage=pct,
        submitted_at=attempt.submitted_at,
        review=review,
    )


def list_quiz_attempts(
    db: Session,
    *,
    org_id: int,
    quiz_id: int,
    current_user: User,
) -> list[QuizAttemptHistoryItem]:
    quiz = _get_quiz_or_404(db, org_id, quiz_id)
    attempts = db.execute(
        select(QuizAttempt)
        .where(
            QuizAttempt.quiz_id == quiz.id,
            QuizAttempt.user_id == current_user.id,
        )
        .order_by(QuizAttempt.submitted_at.desc(), QuizAttempt.id.desc())
    ).scalars().all()

    return [
        QuizAttemptHistoryItem(
            id=a.id,
            quiz_id=a.quiz_id,
            score=a.score,
            total_questions=a.total_questions,
            percentage=round((a.score / a.total_questions) * 100.0, 1)
            if a.total_questions > 0
            else 0.0,
            submitted_at=a.submitted_at,
        )
        for a in attempts
    ]


def _build_org_problem_item(db: Session, org_id: int, problem: Problem, current_user: User) -> OrgProblemItem:
    tc_rows = db.execute(
        select(TestCase.is_sample).where(TestCase.problem_id == problem.id)
    ).scalars().all()
    tc_total = len(tc_rows)
    tc_sample = sum(1 for s in tc_rows if s)
    solved = (
        db.execute(
            select(Submission.id).where(
                Submission.user_id == current_user.id,
                Submission.problem_id == problem.id,
                Submission.verdict == "AC",
            )
        ).first()
        is not None
    )
    return OrgProblemItem(
        id=problem.id,
        org_id=org_id,
        code=problem.code,
        title=problem.title,
        difficulty=problem.difficulty,
        time_limit_ms=problem.time_limit_ms,
        memory_limit_mb=problem.memory_limit_mb,
        max_score=int(problem.max_score or 100),
        is_public=bool(problem.is_public),
        test_case_count=tc_total,
        sample_count=tc_sample,
        solved=solved,
        created_at=problem.created_at,
    )


def create_org_problem(
    db: Session,
    *,
    org_id: int,
    payload: OrgProblemCreateRequest,
    current_user: User,
) -> OrgProblemItem:
    org = _get_org_or_404(db, org_id)
    _ensure_org_manager(db, org, current_user)

    existing = db.execute(
        select(Problem.id).where(func.upper(Problem.code) == payload.code.upper())
    ).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Mã bài tập '{payload.code}' đã tồn tại.",
        )

    problem = Problem(
        code=payload.code,
        title=payload.title,
        description=payload.description,
        input_format=payload.input_format,
        output_format=payload.output_format,
        constraints=payload.constraints,
        difficulty=payload.difficulty,
        time_limit_ms=payload.time_limit_ms,
        memory_limit_mb=payload.memory_limit_mb,
        max_score=payload.max_score,
        is_public=False,
        org_id=org.id,
        created_by=current_user.id,
    )
    db.add(problem)
    db.flush()

    for idx, tc in enumerate(payload.test_cases, start=1):
        db.add(
            TestCase(
                problem_id=problem.id,
                input_data=tc.input_data.replace("\r\n", "\n"),
                expected_output=tc.expected_output.replace("\r\n", "\n"),
                is_sample=tc.is_sample,
                order_index=idx,
            )
        )

    db.commit()
    db.refresh(problem)
    return _build_org_problem_item(db, org.id, problem, current_user)


def add_org_problem_testcase(
    db: Session,
    *,
    org_id: int,
    problem_id: int,
    payload: OrgTestCaseCreateRequest,
    current_user: User,
) -> OrgProblemItem:
    org = _get_org_or_404(db, org_id)
    _ensure_org_manager(db, org, current_user)

    problem = db.execute(
        select(Problem).where(Problem.id == problem_id, Problem.org_id == org.id)
    ).scalar_one_or_none()
    if problem is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy bài tập nội bộ trong nhóm này.",
        )

    max_order = (
        db.execute(
            select(func.coalesce(func.max(TestCase.order_index), 0)).where(
                TestCase.problem_id == problem.id
            )
        ).scalar_one()
        or 0
    )
    db.add(
        TestCase(
            problem_id=problem.id,
            input_data=payload.input_data.replace("\r\n", "\n"),
            expected_output=payload.expected_output.replace("\r\n", "\n"),
            is_sample=payload.is_sample,
            order_index=int(max_order) + 1,
        )
    )
    db.commit()
    db.refresh(problem)
    return _build_org_problem_item(db, org.id, problem, current_user)


def delete_org_problem(
    db: Session,
    *,
    org_id: int,
    problem_id: int,
    current_user: User,
) -> dict[str, str]:
    org = _get_org_or_404(db, org_id)
    _ensure_org_manager(db, org, current_user)

    problem = db.execute(
        select(Problem).where(Problem.id == problem_id, Problem.org_id == org.id)
    ).scalar_one_or_none()
    if problem is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy bài tập nội bộ trong nhóm này.",
        )

    has_sub = db.execute(
        select(Submission.id).where(Submission.problem_id == problem.id)
    ).first()
    if has_sub is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Không thể xóa bài tập đã có bài nộp.",
        )

    linked_lessons = db.execute(
        select(CourseLesson).where(CourseLesson.problem_id == problem.id)
    ).scalars().all()
    for lesson in linked_lessons:
        lesson.problem_id = None

    linked_cp = db.execute(
        select(ContestProblem).where(ContestProblem.problem_id == problem.id)
    ).scalars().all()
    for cp in linked_cp:
        db.delete(cp)

    linked_tc = db.execute(
        select(TestCase).where(TestCase.problem_id == problem.id)
    ).scalars().all()
    for tc in linked_tc:
        db.delete(tc)

    db.delete(problem)
    db.commit()
    return {"message": f"Đã xóa bài tập nội bộ '{problem.code}'."}


def create_org_contest(
    db: Session,
    *,
    org_id: int,
    payload: OrgContestCreateRequest,
    current_user: User,
) -> ContestSummaryResponse:
    from app.services.contest_service import (
        as_utc_aware,
        as_utc_naive,
        compute_contest_status,
        utc_now_naive,
    )

    org = _get_org_or_404(db, org_id)
    _ensure_org_manager(db, org, current_user)

    start_utc = as_utc_naive(payload.start_time)
    end_utc = as_utc_naive(payload.end_time)
    if end_utc <= start_utc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Thời gian kết thúc phải sau thời gian bắt đầu.",
        )

    # Validate & deduplicate problem codes before creating contest
    unique_codes: list[str] = []
    seen_codes: set[str] = set()
    for raw_code in payload.problem_codes:
        cleaned = raw_code.strip().upper()
        if cleaned and cleaned not in seen_codes:
            seen_codes.add(cleaned)
            unique_codes.append(cleaned)

    resolved_problems: list[Problem] = []
    for code in unique_codes:
        prob = db.execute(
            select(Problem).where(func.upper(Problem.code) == code)
        ).scalar_one_or_none()
        if prob is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Không tìm thấy bài tập có mã '{code}'.",
            )
        if not prob.is_public and prob.org_id != org.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Bài tập '{code}' không thuộc nhóm này và không công khai.",
            )
        resolved_problems.append(prob)

    from app.core.security import hash_password

    clean_password = payload.password.strip() if payload.password else ""
    contest = Contest(
        title=payload.title,
        description=payload.description.strip() if payload.description else None,
        start_time=start_utc,
        end_time=end_utc,
        is_rated=payload.is_rated,
        password_hash=hash_password(clean_password) if clean_password else None,
        org_id=org.id,
        created_by=current_user.id,
    )
    db.add(contest)
    db.flush()

    for idx, prob in enumerate(resolved_problems):
        label = chr(65 + idx) if idx < 26 else f"P{idx + 1}"
        db.add(
            ContestProblem(
                contest_id=contest.id,
                problem_id=prob.id,
                label=label,
                points=100,
                order_index=idx + 1,
            )
        )

    db.commit()
    db.refresh(contest)

    delta_s = (as_utc_naive(contest.end_time) - as_utc_naive(contest.start_time)).total_seconds()
    return ContestSummaryResponse(
        id=contest.id,
        title=contest.title,
        description=contest.description,
        start_time=as_utc_aware(contest.start_time),
        end_time=as_utc_aware(contest.end_time),
        duration_minutes=max(0, int(round(delta_s / 60))),
        status=compute_contest_status(contest.start_time, contest.end_time, utc_now_naive()),
        participant_count=0,
        problem_count=len(resolved_problems),
        is_registered=False,
        org_id=org.id,
        org_name=org.name,
        org_code=org.code,
        can_manage=True,
        is_rated=bool(contest.is_rated),
        has_password=bool(contest.password_hash),
        created_by=contest.created_by,
        created_at=as_utc_aware(contest.created_at),
    )


def delete_org_contest(
    db: Session,
    *,
    org_id: int,
    contest_id: int,
    current_user: User,
) -> dict[str, str]:
    from app.services.contest_service import delete_contest

    org = _get_org_or_404(db, org_id)
    _ensure_org_manager(db, org, current_user)

    contest = db.execute(
        select(Contest).where(Contest.id == contest_id, Contest.org_id == org.id)
    ).scalar_one_or_none()
    if contest is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy kỳ thi nội bộ trong nhóm này.",
        )
    return delete_contest(db, contest_id=contest.id)


# ---------------------------------------------------------------------------
# Internal Setter applications (OWNER reviews PENDING -> INSTRUCTOR)
# ---------------------------------------------------------------------------


def _is_org_owner(db: Session, org: Organization, current_user: User) -> bool:
    if is_admin_role(current_user.role) or org.created_by == current_user.id:
        return True
    member = _get_membership(db, org.id, current_user.id)
    return bool(member and member.role == "OWNER")


def create_setter_request(
    db: Session,
    *,
    org_id: int,
    payload: OrgSetterRequestCreate,
    current_user: User,
) -> OrgSetterRequestItem:
    org = _get_org_or_404(db, org_id)
    member = _get_membership(db, org.id, current_user.id)
    if member is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn cần tham gia nhóm trước khi đăng ký làm Setter nội bộ.",
        )
    if is_admin_role(current_user.role) or org.created_by == current_user.id or member.role in MANAGER_ROLES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Bạn đã có quyền quản lý / Setter nội bộ trong nhóm này.",
        )

    pending = db.execute(
        select(OrgSetterRequest.id).where(
            OrgSetterRequest.org_id == org.id,
            OrgSetterRequest.user_id == current_user.id,
            OrgSetterRequest.status == "PENDING",
        )
    ).first()
    if pending is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Bạn đã có đơn đăng ký đang chờ duyệt.",
        )

    req = OrgSetterRequest(
        org_id=org.id,
        user_id=current_user.id,
        reason=payload.reason,
        status="PENDING",
    )
    db.add(req)
    db.commit()
    db.refresh(req)

    return OrgSetterRequestItem(
        id=req.id,
        org_id=req.org_id,
        user_id=req.user_id,
        username=current_user.username,
        reason=req.reason,
        status=req.status,  # type: ignore[arg-type]
        review_note=req.review_note,
        reviewed_by=req.reviewed_by,
        created_at=req.created_at,
        reviewed_at=req.reviewed_at,
    )


def review_setter_request(
    db: Session,
    *,
    org_id: int,
    request_id: int,
    payload: OrgSetterRequestReview,
    current_user: User,
) -> OrgSetterRequestItem:
    org = _get_org_or_404(db, org_id)
    if not _is_org_owner(db, org, current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Chỉ chủ nhóm mới có quyền duyệt đơn đăng ký Setter nội bộ.",
        )

    req = db.execute(
        select(OrgSetterRequest).where(
            OrgSetterRequest.id == request_id,
            OrgSetterRequest.org_id == org.id,
        )
    ).scalar_one_or_none()
    if req is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy đơn đăng ký Setter nội bộ.",
        )
    if req.status != "PENDING":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Đơn đăng ký này đã được xử lý trước đó.",
        )

    req.status = "APPROVED" if payload.action == "APPROVE" else "REJECTED"
    req.review_note = payload.review_note.strip() if payload.review_note else None
    req.reviewed_by = current_user.id
    req.reviewed_at = datetime.now(timezone.utc).replace(tzinfo=None)

    if req.status == "APPROVED":
        member = _get_membership(db, org.id, req.user_id)
        if member is None:
            db.add(OrganizationMember(org_id=org.id, user_id=req.user_id, role="INSTRUCTOR"))
        elif member.role == "MEMBER":
            member.role = "INSTRUCTOR"

    db.commit()
    db.refresh(req)

    applicant = db.get(User, req.user_id)
    return OrgSetterRequestItem(
        id=req.id,
        org_id=req.org_id,
        user_id=req.user_id,
        username=applicant.username if applicant else str(req.user_id),
        reason=req.reason,
        status=req.status,  # type: ignore[arg-type]
        review_note=req.review_note,
        reviewed_by=req.reviewed_by,
        created_at=req.created_at,
        reviewed_at=req.reviewed_at,
    )


# ---------------------------------------------------------------------------
# Standalone Courses & Quizzes (/api/courses, /api/quizzes)
# ---------------------------------------------------------------------------


def _visible_learning_org_ids(
    db: Session,
    *,
    hide_org: bool,
    current_user: User | None,
) -> tuple[bool, set[int]]:
    """Return (show_all_orgs, visible_org_ids) for /api/courses and /api/quizzes."""
    if hide_org:
        return False, set()
    if current_user is not None and is_admin_role(current_user.role):
        return True, set()
    public_ids = set(
        db.scalars(select(Organization.id).where(Organization.is_public == True)).all()
    )
    if current_user is not None:
        member_ids = set(
            db.scalars(
                select(OrganizationMember.org_id).where(
                    OrganizationMember.user_id == current_user.id
                )
            ).all()
        )
        owned_ids = set(
            db.scalars(
                select(Organization.id).where(Organization.created_by == current_user.id)
            ).all()
        )
        return False, public_ids | member_ids | owned_ids
    return False, public_ids


def _fetch_org_meta_map(db: Session, org_ids: set[int]) -> dict[int, tuple[str, str]]:
    if not org_ids:
        return {}
    return {
        oid: (oname, ocode)
        for oid, oname, ocode in db.execute(
            select(Organization.id, Organization.name, Organization.code).where(
                Organization.id.in_(org_ids)
            )
        ).all()
    }


def list_all_courses(
    db: Session,
    *,
    hide_org: bool = False,
    current_user: User | None = None,
) -> CourseListResponse:
    from app.services.problem_service import can_manage_problems

    stmt = select(Course)
    if hide_org:
        stmt = stmt.where(Course.org_id.is_(None))
    else:
        show_all, vis_ids = _visible_learning_org_ids(
            db, hide_org=hide_org, current_user=current_user
        )
        if not show_all:
            if vis_ids:
                stmt = stmt.where(or_(Course.org_id.is_(None), Course.org_id.in_(vis_ids)))
            else:
                stmt = stmt.where(Course.org_id.is_(None))

    courses = db.execute(
        stmt.order_by(Course.order_index.asc(), Course.id.asc())
    ).scalars().all()
    org_meta = _fetch_org_meta_map(db, {c.org_id for c in courses if c.org_id is not None})
    course_ids = [c.id for c in courses]

    lessons_by_course: dict[int, list[CourseLesson]] = {cid: [] for cid in course_ids}
    problem_ids: set[int] = set()
    if course_ids:
        lesson_rows = db.execute(
            select(CourseLesson)
            .where(CourseLesson.course_id.in_(course_ids))
            .order_by(CourseLesson.order_index.asc(), CourseLesson.id.asc())
        ).scalars().all()
        for lesson in lesson_rows:
            lessons_by_course.setdefault(lesson.course_id, []).append(lesson)
            if lesson.problem_id is not None:
                problem_ids.add(lesson.problem_id)

    problems_map: dict[int, Problem] = {}
    solved_problem_ids: set[int] = set()
    if problem_ids:
        probs = db.execute(
            select(Problem).where(Problem.id.in_(problem_ids))
        ).scalars().all()
        problems_map = {p.id: p for p in probs}
        if current_user is not None:
            solved_problem_ids = set(
                db.execute(
                    select(Submission.problem_id)
                    .where(
                        Submission.user_id == current_user.id,
                        Submission.problem_id.in_(problem_ids),
                        Submission.verdict == "AC",
                    )
                    .distinct()
                ).scalars().all()
            )

    items: list[CourseDetailItem] = []
    for course in courses:
        lesson_items: list[CourseLessonItem] = []
        unique_problems: set[int] = set()
        completed_problems: set[int] = set()
        for lesson in lessons_by_course.get(course.id, []):
            prob = problems_map.get(lesson.problem_id) if lesson.problem_id else None
            is_solved = bool(prob and prob.id in solved_problem_ids)
            if prob:
                unique_problems.add(prob.id)
                if is_solved:
                    completed_problems.add(prob.id)
            lesson_items.append(
                CourseLessonItem(
                    id=lesson.id,
                    course_id=lesson.course_id,
                    title=lesson.title,
                    content_md=lesson.content_md,
                    problem_id=lesson.problem_id,
                    problem_code=prob.code if prob else None,
                    problem_title=prob.title if prob else None,
                    problem_difficulty=prob.difficulty if prob else None,
                    solved=is_solved,
                    order_index=lesson.order_index,
                    created_at=lesson.created_at,
                )
            )
        oname, ocode = org_meta.get(course.org_id, (None, None)) if course.org_id else (None, None)
        items.append(
            CourseDetailItem(
                id=course.id,
                org_id=course.org_id,
                org_name=oname,
                org_code=ocode,
                title=course.title,
                description=course.description,
                order_index=course.order_index,
                created_at=course.created_at,
                completed_problems=len(completed_problems),
                total_problems=len(unique_problems),
                lessons=lesson_items,
            )
        )

    return CourseListResponse(
        items=items,
        total=len(items),
        can_manage=can_manage_problems(current_user),
    )


def create_standalone_course(
    db: Session,
    *,
    payload: CourseCreateRequest,
    current_user: User,
) -> CourseDetailItem:
    course = Course(
        org_id=None,
        title=payload.title,
        description=payload.description.strip() if payload.description else None,
        order_index=payload.order_index,
        created_by=current_user.id,
    )
    db.add(course)
    db.commit()
    db.refresh(course)
    return CourseDetailItem(
        id=course.id,
        org_id=None,
        title=course.title,
        description=course.description,
        order_index=course.order_index,
        created_at=course.created_at,
        completed_problems=0,
        total_problems=0,
        lessons=[],
    )


def delete_standalone_course(db: Session, *, course_id: int) -> dict[str, str]:
    course = db.get(Course, course_id)
    if course is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy khóa học.",
        )
    linked_quizzes = db.execute(
        select(Quiz).where(Quiz.course_id == course.id)
    ).scalars().all()
    for quiz in linked_quizzes:
        quiz.course_id = None
    db.delete(course)
    db.commit()
    return {"message": "Đã xóa khóa học."}


def create_standalone_lesson(
    db: Session,
    *,
    course_id: int,
    payload: LessonCreateRequest,
    current_user: User,
) -> CourseLessonItem:
    course = db.get(Course, course_id)
    if course is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy khóa học.",
        )

    problem: Problem | None = None
    if payload.problem_id is not None:
        problem = db.get(Problem, payload.problem_id)
        if problem is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Không tìm thấy bài tập theo problem_id.",
            )
    elif payload.problem_code and payload.problem_code.strip():
        code_norm = payload.problem_code.strip().upper()
        problem = db.execute(
            select(Problem).where(func.upper(Problem.code) == code_norm)
        ).scalar_one_or_none()
        if problem is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Không tìm thấy bài tập có mã '{code_norm}'.",
            )

    lesson = CourseLesson(
        course_id=course.id,
        title=payload.title,
        content_md=payload.content_md,
        problem_id=problem.id if problem else None,
        order_index=payload.order_index,
    )
    db.add(lesson)
    db.commit()
    db.refresh(lesson)

    solved = False
    if problem is not None:
        solved = (
            db.execute(
                select(Submission.id).where(
                    Submission.user_id == current_user.id,
                    Submission.problem_id == problem.id,
                    Submission.verdict == "AC",
                )
            ).first()
            is not None
        )

    return CourseLessonItem(
        id=lesson.id,
        course_id=lesson.course_id,
        title=lesson.title,
        content_md=lesson.content_md,
        problem_id=lesson.problem_id,
        problem_code=problem.code if problem else None,
        problem_title=problem.title if problem else None,
        problem_difficulty=problem.difficulty if problem else None,
        solved=solved,
        order_index=lesson.order_index,
        created_at=lesson.created_at,
    )


def list_all_quizzes(
    db: Session,
    *,
    hide_org: bool = False,
    current_user: User | None = None,
) -> QuizListResponse:
    from app.services.problem_service import can_manage_problems

    stmt = select(Quiz)
    if hide_org:
        stmt = stmt.where(Quiz.org_id.is_(None))
    else:
        show_all, vis_ids = _visible_learning_org_ids(
            db, hide_org=hide_org, current_user=current_user
        )
        if not show_all:
            if vis_ids:
                stmt = stmt.where(or_(Quiz.org_id.is_(None), Quiz.org_id.in_(vis_ids)))
            else:
                stmt = stmt.where(Quiz.org_id.is_(None))

    quizzes = db.execute(stmt.order_by(Quiz.id.asc())).scalars().all()
    org_meta = _fetch_org_meta_map(db, {q.org_id for q in quizzes if q.org_id is not None})
    quiz_ids = [q.id for q in quizzes]

    question_counts: dict[int, int] = {}
    my_best_scores: dict[int, int] = {}
    my_attempt_counts: dict[int, int] = {}
    if quiz_ids:
        question_counts = dict(
            db.execute(
                select(QuizQuestion.quiz_id, func.count(QuizQuestion.id))
                .where(QuizQuestion.quiz_id.in_(quiz_ids))
                .group_by(QuizQuestion.quiz_id)
            ).all()
        )
        if current_user is not None:
            stats = db.execute(
                select(
                    QuizAttempt.quiz_id,
                    func.max(QuizAttempt.score),
                    func.count(QuizAttempt.id),
                )
                .where(
                    QuizAttempt.quiz_id.in_(quiz_ids),
                    QuizAttempt.user_id == current_user.id,
                )
                .group_by(QuizAttempt.quiz_id)
            ).all()
            for qid, best, cnt in stats:
                my_best_scores[qid] = int(best) if best is not None else 0
                my_attempt_counts[qid] = int(cnt)

    items = [
        QuizSummaryItem(
            id=q.id,
            org_id=q.org_id,
            org_name=org_meta.get(q.org_id, (None, None))[0] if q.org_id else None,
            org_code=org_meta.get(q.org_id, (None, None))[1] if q.org_id else None,
            course_id=q.course_id,
            title=q.title,
            description=q.description,
            time_limit_minutes=q.time_limit_minutes,
            question_count=int(question_counts.get(q.id, 0)),
            my_best_score=my_best_scores.get(q.id),
            my_attempt_count=int(my_attempt_counts.get(q.id, 0)),
            created_at=q.created_at,
        )
        for q in quizzes
    ]
    return QuizListResponse(
        items=items,
        total=len(items),
        can_manage=can_manage_problems(current_user),
    )


def create_standalone_quiz(
    db: Session,
    *,
    payload: QuizCreateRequest,
    current_user: User,
) -> QuizSummaryItem:
    if payload.course_id is not None:
        if db.get(Course, payload.course_id) is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Không tìm thấy khóa học.",
            )

    quiz = Quiz(
        org_id=None,
        course_id=payload.course_id,
        title=payload.title,
        description=payload.description.strip() if payload.description else None,
        time_limit_minutes=payload.time_limit_minutes,
        created_by=current_user.id,
    )
    db.add(quiz)
    db.flush()

    for idx, q in enumerate(payload.questions, start=1):
        db.add(
            QuizQuestion(
                quiz_id=quiz.id,
                question_text=q.question_text.strip(),
                option_a=q.option_a.strip(),
                option_b=q.option_b.strip(),
                option_c=q.option_c.strip(),
                option_d=q.option_d.strip(),
                correct_option=q.correct_option,
                explanation=q.explanation.strip() if q.explanation else None,
                order_index=q.order_index if q.order_index is not None else idx,
            )
        )

    db.commit()
    db.refresh(quiz)
    return QuizSummaryItem(
        id=quiz.id,
        org_id=None,
        course_id=quiz.course_id,
        title=quiz.title,
        description=quiz.description,
        time_limit_minutes=quiz.time_limit_minutes,
        question_count=len(payload.questions),
        my_best_score=None,
        my_attempt_count=0,
        created_at=quiz.created_at,
    )


def get_standalone_quiz_detail(db: Session, *, quiz_id: int) -> QuizDetailResponse:
    quiz = db.get(Quiz, quiz_id)
    if quiz is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy bài quiz.",
        )
    questions = db.execute(
        select(QuizQuestion)
        .where(QuizQuestion.quiz_id == quiz.id)
        .order_by(QuizQuestion.order_index.asc(), QuizQuestion.id.asc())
    ).scalars().all()
    return QuizDetailResponse(
        id=quiz.id,
        org_id=quiz.org_id,
        course_id=quiz.course_id,
        title=quiz.title,
        description=quiz.description,
        time_limit_minutes=quiz.time_limit_minutes,
        created_at=quiz.created_at,
        questions=[
            QuizQuestionPublicItem(
                id=q.id,
                question_text=q.question_text,
                option_a=q.option_a,
                option_b=q.option_b,
                option_c=q.option_c,
                option_d=q.option_d,
                order_index=q.order_index,
            )
            for q in questions
        ],
    )


def submit_standalone_quiz_attempt(
    db: Session,
    *,
    quiz_id: int,
    payload: QuizAttemptSubmitRequest,
    current_user: User,
) -> QuizAttemptResultResponse:
    quiz = db.get(Quiz, quiz_id)
    if quiz is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy bài quiz.",
        )
    questions = db.execute(
        select(QuizQuestion)
        .where(QuizQuestion.quiz_id == quiz.id)
        .order_by(QuizQuestion.order_index.asc(), QuizQuestion.id.asc())
    ).scalars().all()
    normalized_answers: dict[str, str] = {
        str(k).strip(): v for k, v in payload.answers.items()
    }
    score = 0
    review: list[QuizQuestionReviewItem] = []
    for q in questions:
        selected = normalized_answers.get(str(q.id))
        is_correct = selected == q.correct_option
        if is_correct:
            score += 1
        review.append(
            QuizQuestionReviewItem(
                question_id=q.id,
                question_text=q.question_text,
                selected_option=selected,  # type: ignore[arg-type]
                correct_option=q.correct_option,  # type: ignore[arg-type]
                is_correct=is_correct,
                explanation=q.explanation,
            )
        )
    total = len(questions)
    attempt = QuizAttempt(
        quiz_id=quiz.id,
        user_id=current_user.id,
        score=score,
        total_questions=total,
        answers_json=json.dumps(normalized_answers, ensure_ascii=False),
    )
    db.add(attempt)
    db.commit()
    db.refresh(attempt)
    return QuizAttemptResultResponse(
        id=attempt.id,
        quiz_id=quiz.id,
        score=score,
        total_questions=total,
        percentage=round((score / total) * 100.0, 1) if total > 0 else 0.0,
        submitted_at=attempt.submitted_at,
        review=review,
    )


def list_standalone_quiz_attempts(
    db: Session,
    *,
    quiz_id: int,
    current_user: User,
) -> list[QuizAttemptHistoryItem]:
    quiz = db.get(Quiz, quiz_id)
    if quiz is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy bài quiz.",
        )
    attempts = db.execute(
        select(QuizAttempt)
        .where(
            QuizAttempt.quiz_id == quiz.id,
            QuizAttempt.user_id == current_user.id,
        )
        .order_by(QuizAttempt.submitted_at.desc(), QuizAttempt.id.desc())
    ).scalars().all()
    return [
        QuizAttemptHistoryItem(
            id=a.id,
            quiz_id=a.quiz_id,
            score=a.score,
            total_questions=a.total_questions,
            percentage=round((a.score / a.total_questions) * 100.0, 1)
            if a.total_questions > 0
            else 0.0,
            submitted_at=a.submitted_at,
        )
        for a in attempts
    ]
