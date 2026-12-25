"""Business logic for contests, registrations, and ICPC standings (ANTOJ-70)."""

from collections import defaultdict
from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import hash_password, verify_password
from app.models.contest import Contest, ContestProblem, ContestRegistration
from app.models.problem import Problem
from app.models.submission import Submission
from app.models.user import User
from app.schemas.contest import (
    ContestCreateRequest,
    ContestDetailResponse,
    ContestListResponse,
    ContestProblemAttachRequest,
    ContestProblemItem,
    ContestRegistrationResponse,
    ContestStandingsResponse,
    ContestStatus,
    ContestSummaryResponse,
    ContestUpdateRequest,
    StandingProblemCell,
    StandingRowResponse,
)

PENALTY_PER_WRONG_MINUTES = 20
IGNORED_VERDICTS_FOR_PENALTY = {"CE", None}


def as_utc_naive(dt: datetime) -> datetime:
    """Normalize naive or timezone-aware datetime to UTC naive for safe comparisons."""
    if dt.tzinfo is not None:
        return dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def as_utc_aware(dt: datetime) -> datetime:
    """Attach UTC tzinfo to naive datetimes so JSON serialization always includes +00:00."""
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def utc_now_naive() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def compute_contest_status(
    start_time: datetime, end_time: datetime, now: datetime | None = None
) -> ContestStatus:
    current = as_utc_naive(now) if now is not None else utc_now_naive()
    start = as_utc_naive(start_time)
    end = as_utc_naive(end_time)
    if current < start:
        return "UPCOMING"
    if current >= end:
        return "ENDED"
    return "RUNNING"


def _duration_minutes(start_time: datetime, end_time: datetime) -> int:
    delta = (as_utc_naive(end_time) - as_utc_naive(start_time)).total_seconds()
    return max(0, int(round(delta / 60)))


def _get_contest_or_404(db: Session, contest_id: int) -> Contest:
    contest = db.get(Contest, contest_id)
    if contest is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy kỳ thi với id={contest_id}.",
        )
    return contest


def _commit_or_409(db: Session, detail: str) -> None:
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=detail) from exc


def ensure_contest_manager(db: Session, contest_id: int, current_user: User) -> Contest:
    """Allow global Admin/Setter on any contest, or Org OWNER/INSTRUCTOR on their org's contest."""
    from app.services.organization_service import can_manage_org_by_id
    from app.services.problem_service import can_manage_problems

    contest = _get_contest_or_404(db, contest_id)
    if can_manage_problems(current_user):
        return contest
    if contest.org_id is not None and can_manage_org_by_id(db, contest.org_id, current_user):
        return contest
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Bạn không có quyền quản lý kỳ thi này.",
    )


def _ensure_org_contest_access(db: Session, contest: Contest, current_user: User | None) -> None:
    if contest.org_id is None:
        return
    from app.services.organization_service import is_org_member

    if not is_org_member(db, contest.org_id, current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Kỳ thi nội bộ chỉ dành cho thành viên nhóm.",
        )


def _build_contest_summary(
    db: Session,
    contest: Contest,
    *,
    participant_count: int,
    problem_count: int,
    is_registered: bool,
    now: datetime,
    can_manage: bool = False,
    org_name: str | None = None,
    org_code: str | None = None,
) -> ContestSummaryResponse:
    return ContestSummaryResponse(
        id=contest.id,
        title=contest.title,
        description=contest.description,
        start_time=as_utc_aware(contest.start_time),
        end_time=as_utc_aware(contest.end_time),
        duration_minutes=_duration_minutes(contest.start_time, contest.end_time),
        status=compute_contest_status(contest.start_time, contest.end_time, now),
        participant_count=participant_count,
        problem_count=problem_count,
        is_registered=is_registered,
        org_id=contest.org_id,
        org_name=org_name,
        org_code=org_code,
        can_manage=can_manage,
        is_rated=bool(contest.is_rated),
        rating_calculated_at=(
            as_utc_aware(contest.rating_calculated_at)
            if contest.rating_calculated_at is not None
            else None
        ),
        has_password=bool(contest.password_hash),
        created_by=contest.created_by,
        created_at=as_utc_aware(contest.created_at),
    )


def list_contests(
    db: Session,
    *,
    status_filter: str | None = None,
    hide_org: bool = False,
    current_user: User | None = None,
) -> ContestListResponse:
    from sqlalchemy import or_
    from app.models.organization import Organization, OrganizationMember

    now = utc_now_naive()
    stmt = select(Contest)
    if current_user is not None and not hide_org:
        member_org_ids = set(
            db.scalars(
                select(OrganizationMember.org_id).where(
                    OrganizationMember.user_id == current_user.id
                )
            ).all()
        )
        owned_org_ids = set(
            db.scalars(
                select(Organization.id).where(
                    Organization.created_by == current_user.id
                )
            ).all()
        )
        joined_org_ids = member_org_ids | owned_org_ids
        if joined_org_ids:
            stmt = stmt.where(
                or_(Contest.org_id.is_(None), Contest.org_id.in_(joined_org_ids))
            )
        else:
            stmt = stmt.where(Contest.org_id.is_(None))
    else:
        stmt = stmt.where(Contest.org_id.is_(None))

    contests = db.scalars(stmt.order_by(Contest.start_time.desc(), Contest.id.desc())).all()
    if not contests:
        return ContestListResponse(items=[], total=0)

    org_ids = {c.org_id for c in contests if c.org_id is not None}
    org_meta: dict[int, tuple[str, str]] = {}
    if org_ids:
        for oid, oname, ocode in db.execute(
            select(Organization.id, Organization.name, Organization.code).where(
                Organization.id.in_(org_ids)
            )
        ).all():
            org_meta[oid] = (oname, ocode)

    contest_ids = [c.id for c in contests]

    reg_counts = dict(
        db.execute(
            select(ContestRegistration.contest_id, func.count(ContestRegistration.id))
            .where(ContestRegistration.contest_id.in_(contest_ids))
            .group_by(ContestRegistration.contest_id)
        ).all()
    )
    prob_counts = dict(
        db.execute(
            select(ContestProblem.contest_id, func.count(ContestProblem.id))
            .where(ContestProblem.contest_id.in_(contest_ids))
            .group_by(ContestProblem.contest_id)
        ).all()
    )
    registered_ids: set[int] = set()
    if current_user is not None:
        registered_ids = set(
            db.scalars(
                select(ContestRegistration.contest_id).where(
                    ContestRegistration.user_id == current_user.id,
                    ContestRegistration.contest_id.in_(contest_ids),
                )
            ).all()
        )

    normalized_filter = (status_filter or "ALL").strip().upper()
    items: list[ContestSummaryResponse] = []
    for contest in contests:
        oname, ocode = org_meta.get(contest.org_id, (None, None)) if contest.org_id else (None, None)
        summary = _build_contest_summary(
            db,
            contest,
            participant_count=int(reg_counts.get(contest.id, 0)),
            problem_count=int(prob_counts.get(contest.id, 0)),
            is_registered=contest.id in registered_ids,
            now=now,
            org_name=oname,
            org_code=ocode,
        )
        if normalized_filter != "ALL" and summary.status != normalized_filter:
            continue
        items.append(summary)

    return ContestListResponse(items=items, total=len(items))


def get_contest_detail(
    db: Session,
    *,
    contest_id: int,
    current_user: User | None = None,
) -> ContestDetailResponse:
    from app.services.organization_service import can_manage_org_by_id
    from app.services.problem_service import can_manage_problems

    contest = _get_contest_or_404(db, contest_id)
    _ensure_org_contest_access(db, contest, current_user)
    now = utc_now_naive()

    participant_count = int(
        db.scalar(
            select(func.count(ContestRegistration.id)).where(
                ContestRegistration.contest_id == contest.id
            )
        )
        or 0
    )
    is_registered = False
    if current_user is not None:
        is_registered = (
            db.scalar(
                select(ContestRegistration.id).where(
                    ContestRegistration.contest_id == contest.id,
                    ContestRegistration.user_id == current_user.id,
                )
            )
            is not None
        )

    cp_rows = db.execute(
        select(ContestProblem, Problem)
        .join(Problem, Problem.id == ContestProblem.problem_id)
        .where(ContestProblem.contest_id == contest.id)
        .order_by(ContestProblem.order_index.asc(), ContestProblem.label.asc(), ContestProblem.id.asc())
    ).all()

    start_naive = as_utc_naive(contest.start_time)
    end_naive = as_utc_naive(contest.end_time)
    subs = db.scalars(
        select(Submission).where(Submission.contest_id == contest.id)
    ).all()

    solved_users_by_pid: dict[int, set[int]] = defaultdict(set)
    my_status_by_pid: dict[int, str] = {}
    for sub in subs:
        sub_time = as_utc_naive(sub.created_at)
        if sub_time < start_naive or sub_time > end_naive:
            continue
        if sub.verdict == "AC":
            solved_users_by_pid[sub.problem_id].add(sub.user_id)
            if current_user is not None and sub.user_id == current_user.id:
                my_status_by_pid[sub.problem_id] = "AC"
        elif (
            current_user is not None
            and sub.user_id == current_user.id
            and sub.verdict not in IGNORED_VERDICTS_FOR_PENALTY
            and my_status_by_pid.get(sub.problem_id) != "AC"
        ):
            my_status_by_pid[sub.problem_id] = "WA"

    problem_items = [
        ContestProblemItem(
            id=cp.id,
            problem_id=problem.id,
            problem_code=problem.code,
            title=problem.title,
            label=cp.label,
            points=cp.points,
            order_index=cp.order_index,
            solved_count=len(solved_users_by_pid.get(problem.id, set())),
            my_status=my_status_by_pid.get(problem.id),  # type: ignore[arg-type]
        )
        for cp, problem in cp_rows
    ]

    org_name: str | None = None
    org_code: str | None = None
    if contest.org_id is not None:
        from app.models.organization import Organization

        org_row = db.execute(
            select(Organization.name, Organization.code).where(Organization.id == contest.org_id)
        ).first()
        if org_row is not None:
            org_name, org_code = org_row[0], org_row[1]

    can_manage = can_manage_problems(current_user) or (
        contest.org_id is not None and can_manage_org_by_id(db, contest.org_id, current_user)
    )
    summary = _build_contest_summary(
        db,
        contest,
        participant_count=participant_count,
        problem_count=len(problem_items),
        is_registered=is_registered,
        now=now,
        can_manage=can_manage,
        org_name=org_name,
        org_code=org_code,
    )
    return ContestDetailResponse(**summary.model_dump(), problems=problem_items)


def create_contest(
    db: Session, *, payload: ContestCreateRequest, current_user: User
) -> ContestSummaryResponse:
    title = payload.title.strip()
    if not title:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tiêu đề kỳ thi không được để trống.",
        )
    start_utc = as_utc_naive(payload.start_time)
    end_utc = as_utc_naive(payload.end_time)
    if end_utc <= start_utc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Thời gian kết thúc phải sau thời gian bắt đầu.",
        )

    clean_password = payload.password.strip() if payload.password else ""
    contest = Contest(
        title=title,
        description=payload.description.strip() if payload.description else None,
        start_time=start_utc,
        end_time=end_utc,
        is_rated=payload.is_rated,
        password_hash=hash_password(clean_password) if clean_password else None,
        created_by=current_user.id,
    )
    db.add(contest)
    db.commit()
    db.refresh(contest)
    return _build_contest_summary(
        db,
        contest,
        participant_count=0,
        problem_count=0,
        is_registered=False,
        now=utc_now_naive(),
    )


def update_contest(
    db: Session, *, contest_id: int, payload: ContestUpdateRequest
) -> ContestSummaryResponse:
    contest = _get_contest_or_404(db, contest_id)
    updates = payload.model_dump(exclude_unset=True)

    if "title" in updates and updates["title"] is not None:
        cleaned = updates["title"].strip()
        if not cleaned:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Tiêu đề kỳ thi không được để trống.",
            )
        contest.title = cleaned

    if "description" in updates:
        contest.description = (
            updates["description"].strip() if updates["description"] else None
        )

    new_start = (
        as_utc_naive(updates["start_time"])
        if updates.get("start_time") is not None
        else as_utc_naive(contest.start_time)
    )
    new_end = (
        as_utc_naive(updates["end_time"])
        if updates.get("end_time") is not None
        else as_utc_naive(contest.end_time)
    )
    if new_end <= new_start:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Thời gian kết thúc phải sau thời gian bắt đầu.",
        )
    contest.start_time = new_start
    contest.end_time = new_end
    if "is_rated" in updates and updates["is_rated"] is not None:
        contest.is_rated = bool(updates["is_rated"])
    if updates.get("clear_password"):
        contest.password_hash = None
    elif "password" in updates and updates["password"] is not None:
        clean_pw = updates["password"].strip()
        if clean_pw:
            contest.password_hash = hash_password(clean_pw)

    db.commit()
    db.refresh(contest)

    participant_count = int(
        db.scalar(
            select(func.count(ContestRegistration.id)).where(
                ContestRegistration.contest_id == contest.id
            )
        )
        or 0
    )
    problem_count = int(
        db.scalar(
            select(func.count(ContestProblem.id)).where(
                ContestProblem.contest_id == contest.id
            )
        )
        or 0
    )
    return _build_contest_summary(
        db,
        contest,
        participant_count=participant_count,
        problem_count=problem_count,
        is_registered=False,
        now=utc_now_naive(),
    )


def delete_contest(db: Session, *, contest_id: int) -> dict[str, str]:
    contest = _get_contest_or_404(db, contest_id)
    # Null out contest_id on submissions before deletion so submission history stays intact.
    linked_subs = db.scalars(
        select(Submission).where(Submission.contest_id == contest.id)
    ).all()
    for sub in linked_subs:
        sub.contest_id = None
    db.delete(contest)
    _commit_or_409(db, f"Không thể xóa kỳ thi id={contest_id} do đang có dữ liệu tham chiếu.")
    return {"message": f"Đã xóa kỳ thi id={contest_id}."}


def attach_problem_to_contest(
    db: Session, *, contest_id: int, payload: ContestProblemAttachRequest
) -> ContestProblemItem:
    contest = _get_contest_or_404(db, contest_id)
    label = payload.label.strip().upper()
    if not label:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Nhãn bài tập (A, B, C...) không được để trống.",
        )

    problem: Problem | None = None
    if payload.problem_id is not None:
        problem = db.get(Problem, payload.problem_id)
    elif payload.problem_code is not None:
        code_clean = payload.problem_code.strip().lower()
        problem = db.scalar(select(Problem).where(func.lower(Problem.code) == code_clean))
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Vui lòng cung cấp problem_id hoặc problem_code.",
        )

    if problem is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy bài tập để gán vào kỳ thi.",
        )

    if contest.org_id is not None:
        if not problem.is_public and problem.org_id != contest.org_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Bài tập nội bộ này không thuộc nhóm của kỳ thi.",
            )
    elif not problem.is_public and problem.org_id is not None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Không thể gắn bài tập nội bộ của nhóm vào kỳ thi chung.",
        )

    cp = ContestProblem(
        contest_id=contest.id,
        problem_id=problem.id,
        label=label,
        points=payload.points,
        order_index=payload.order_index,
    )
    db.add(cp)
    _commit_or_409(
        db,
        f"Bài tập '{problem.code}' hoặc nhãn '{label}' đã tồn tại trong kỳ thi này.",
    )
    db.refresh(cp)
    return ContestProblemItem(
        id=cp.id,
        problem_id=problem.id,
        problem_code=problem.code,
        title=problem.title,
        label=cp.label,
        points=cp.points,
        order_index=cp.order_index,
        solved_count=0,
        my_status=None,
    )


def remove_problem_from_contest(
    db: Session, *, contest_id: int, problem_id: int
) -> dict[str, str]:
    _get_contest_or_404(db, contest_id)
    cp = db.scalar(
        select(ContestProblem).where(
            ContestProblem.contest_id == contest_id,
            ContestProblem.problem_id == problem_id,
        )
    )
    if cp is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy bài tập này trong kỳ thi.",
        )
    db.delete(cp)
    db.commit()
    return {"message": f"Đã gỡ bài tập id={problem_id} khỏi kỳ thi id={contest_id}."}


def register_contest(
    db: Session,
    *,
    contest_id: int,
    current_user: User,
    password: str | None = None,
) -> ContestRegistrationResponse:
    from app.services.organization_service import can_manage_org_by_id
    from app.services.problem_service import can_manage_problems

    contest = _get_contest_or_404(db, contest_id)
    _ensure_org_contest_access(db, contest, current_user)
    c_status = compute_contest_status(contest.start_time, contest.end_time)
    if c_status == "ENDED":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Kỳ thi đã kết thúc, không thể đăng ký thêm.",
        )

    existing = db.scalar(
        select(ContestRegistration).where(
            ContestRegistration.contest_id == contest.id,
            ContestRegistration.user_id == current_user.id,
        )
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Bạn đã đăng ký tham gia kỳ thi này.",
        )

    if contest.password_hash:
        is_manager = can_manage_problems(current_user) or (
            contest.org_id is not None and can_manage_org_by_id(db, contest.org_id, current_user)
        )
        if not is_manager:
            supplied = (password or "").strip()
            if not supplied or not verify_password(supplied, contest.password_hash):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Mật khẩu kỳ thi không đúng hoặc chưa được nhập.",
                )

    reg = ContestRegistration(contest_id=contest.id, user_id=current_user.id)
    db.add(reg)
    _commit_or_409(db, "Bạn đã đăng ký tham gia kỳ thi này.")
    db.refresh(reg)
    return ContestRegistrationResponse(
        contest_id=contest.id,
        user_id=current_user.id,
        registered_at=as_utc_aware(reg.registered_at),
        message="Đăng ký tham gia kỳ thi thành công.",
    )


def get_contest_standings(
    db: Session, *, contest_id: int, current_user: User | None = None
) -> ContestStandingsResponse:
    contest = _get_contest_or_404(db, contest_id)
    _ensure_org_contest_access(db, contest, current_user)
    c_status = compute_contest_status(contest.start_time, contest.end_time)

    cp_rows = db.scalars(
        select(ContestProblem)
        .where(ContestProblem.contest_id == contest.id)
        .order_by(ContestProblem.order_index.asc(), ContestProblem.label.asc(), ContestProblem.id.asc())
    ).all()
    problem_labels = [cp.label for cp in cp_rows]
    problem_meta = {cp.problem_id: (cp.label, cp.points) for cp in cp_rows}

    reg_users = db.scalars(
        select(User)
        .join(ContestRegistration, ContestRegistration.user_id == User.id)
        .where(ContestRegistration.contest_id == contest.id)
    ).all()
    user_map: dict[int, str] = {u.id: u.username for u in reg_users}

    start_naive = as_utc_naive(contest.start_time)
    end_naive = as_utc_naive(contest.end_time)

    subs = db.scalars(
        select(Submission)
        .where(Submission.contest_id == contest.id)
        .order_by(Submission.created_at.asc(), Submission.id.asc())
    ).all()

    missing_user_ids = {s.user_id for s in subs if s.user_id not in user_map}
    if missing_user_ids:
        for u in db.scalars(select(User).where(User.id.in_(missing_user_ids))).all():
            user_map[u.id] = u.username

    # Per (user_id, label) tracking state
    state: dict[int, dict[str, dict[str, int | str | None]]] = {
        uid: {
            label: {"status": "NONE", "wrong": 0, "time": None, "best_partial": 0}
            for label in problem_labels
        }
        for uid in user_map
    }

    for sub in subs:
        meta = problem_meta.get(sub.problem_id)
        if meta is None:
            continue
        sub_time = as_utc_naive(sub.created_at)
        if sub_time < start_naive or sub_time > end_naive:
            continue
        if sub.verdict in IGNORED_VERDICTS_FOR_PENALTY:
            continue

        label, points = meta
        cell = state[sub.user_id][label]
        if cell["status"] == "AC":
            # Already accepted; ignore subsequent submissions for this problem
            continue

        if sub.verdict == "AC":
            minutes = max(0, int((sub_time - start_naive).total_seconds() // 60))
            cell["status"] = "AC"
            cell["time"] = minutes
            cell["best_partial"] = points
        else:
            if float(sub.score or 0.0) > 0:
                partial_pts = int(round((float(sub.score) / max(1, int(sub.max_score or 100))) * points))
                cell["best_partial"] = max(int(cell["best_partial"] or 0), min(points, partial_pts))
            cell["status"] = "WA"
            cell["wrong"] = int(cell["wrong"] or 0) + 1

    points_by_label = {cp.label: cp.points for cp in cp_rows}
    rows: list[StandingRowResponse] = []
    for uid, username in user_map.items():
        total_score = 0
        solved_count = 0
        penalty_minutes = 0
        cells: dict[str, StandingProblemCell] = {}

        for label in problem_labels:
            raw = state[uid][label]
            cell_status = str(raw["status"])
            wrong_attempts = int(raw["wrong"] or 0)
            time_minutes = int(raw["time"]) if raw["time"] is not None else None
            if cell_status == "AC" and time_minutes is not None:
                total_score += points_by_label[label]
                solved_count += 1
                penalty_minutes += time_minutes + wrong_attempts * PENALTY_PER_WRONG_MINUTES
            else:
                total_score += int(raw["best_partial"] or 0)

            cells[label] = StandingProblemCell(
                status=cell_status,  # type: ignore[arg-type]
                wrong_attempts=wrong_attempts,
                time_minutes=time_minutes,
            )

        rows.append(
            StandingRowResponse(
                rank=0,
                user_id=uid,
                username=username,
                total_score=total_score,
                solved_count=solved_count,
                penalty_minutes=penalty_minutes,
                problems=cells,
            )
        )

    rows.sort(key=lambda r: (-r.total_score, r.penalty_minutes, r.username.lower()))
    for idx, row in enumerate(rows, start=1):
        row.rank = idx

    return ContestStandingsResponse(
        contest_id=contest.id,
        title=contest.title,
        status=c_status,
        problem_labels=problem_labels,
        standings=rows,
    )
