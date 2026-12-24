"""Business logic for contests, registrations, problem assignment, and leaderboards."""

from collections import defaultdict
from datetime import datetime, timezone

from fastapi import HTTPException, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.contest import Contest, ContestProblem, ContestRegistration
from app.models.problem import Problem
from app.models.submission import Submission
from app.models.user import User
from app.schemas.contest import (
    ContestCreateRequest,
    ContestDetailResponse,
    ContestLeaderboardEntry,
    ContestLeaderboardResponse,
    ContestProblemAssignRequest,
    ContestProblemResponse,
    ContestProblemStanding,
    ContestRegistrationResponse,
    ContestSummaryResponse,
    ContestUpdateRequest,
    ScoringMode,
)

AC_VERDICTS = {"AC", "ACCEPTED"}


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _commit_or_409(db: Session, detail: str) -> None:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=detail,
        )


def _ensure_aware(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def get_contest_or_404(db: Session, contest_id: int) -> Contest:
    contest = db.query(Contest).filter(Contest.id == contest_id).first()
    if not contest:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy kỳ thi với id={contest_id}.",
        )
    return contest


def _build_contest_summary(
    db: Session,
    contest: Contest,
    current_user: User | None = None,
) -> ContestSummaryResponse:
    registered_count = (
        db.query(func.count(ContestRegistration.id))
        .filter(ContestRegistration.contest_id == contest.id)
        .scalar()
        or 0
    )
    problem_count = (
        db.query(func.count(ContestProblem.id))
        .filter(ContestProblem.contest_id == contest.id)
        .scalar()
        or 0
    )
    is_registered = False
    if current_user is not None:
        is_registered = (
            db.query(ContestRegistration.id)
            .filter(
                ContestRegistration.contest_id == contest.id,
                ContestRegistration.user_id == current_user.id,
            )
            .first()
            is not None
        )

    return ContestSummaryResponse(
        id=contest.id,
        title=contest.title,
        description=contest.description,
        start_time=contest.start_time,
        end_time=contest.end_time,
        scoring_mode=contest.scoring_mode,  # type: ignore[arg-type]
        is_public=contest.is_public,
        created_by=contest.created_by,
        created_at=contest.created_at,
        registered_count=registered_count,
        is_registered=is_registered,
        problem_count=problem_count,
    )


def list_contests(
    db: Session,
    current_user: User | None = None,
) -> list[ContestSummaryResponse]:
    contests = db.query(Contest).order_by(Contest.start_time.desc(), Contest.id.desc()).all()
    return [_build_contest_summary(db, c, current_user=current_user) for c in contests]


def get_contest_detail(
    db: Session,
    contest_id: int,
    current_user: User | None = None,
) -> ContestDetailResponse:
    contest = get_contest_or_404(db, contest_id)
    summary = _build_contest_summary(db, contest, current_user=current_user)

    rows = (
        db.query(ContestProblem, Problem)
        .join(Problem, Problem.id == ContestProblem.problem_id)
        .filter(ContestProblem.contest_id == contest.id)
        .order_by(ContestProblem.order_index.asc(), ContestProblem.label.asc())
        .all()
    )

    problems = [
        ContestProblemResponse(
            id=cp.id,
            contest_id=cp.contest_id,
            problem_id=cp.problem_id,
            label=cp.label,
            points=cp.points,
            order_index=cp.order_index,
            problem_code=prob.code,
            problem_title=prob.title,
        )
        for cp, prob in rows
    ]

    return ContestDetailResponse(**summary.model_dump(), problems=problems)


def create_contest(
    db: Session,
    payload: ContestCreateRequest,
    creator_id: int,
) -> ContestDetailResponse:
    contest = Contest(
        title=payload.title,
        description=payload.description,
        start_time=payload.start_time,
        end_time=payload.end_time,
        scoring_mode=payload.scoring_mode,
        is_public=payload.is_public,
        created_by=creator_id,
    )
    db.add(contest)
    _commit_or_409(db, "Không thể tạo kỳ thi do xung đột dữ liệu.")
    db.refresh(contest)
    return get_contest_detail(db, contest.id)


def update_contest(
    db: Session,
    contest_id: int,
    payload: ContestUpdateRequest,
) -> ContestDetailResponse:
    contest = get_contest_or_404(db, contest_id)
    updates = payload.model_dump(exclude_unset=True)

    next_start = updates.get("start_time", contest.start_time)
    next_end = updates.get("end_time", contest.end_time)
    if _ensure_aware(next_end) <= _ensure_aware(next_start):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="end_time phải lớn hơn start_time.",
        )

    for key, val in updates.items():
        setattr(contest, key, val)

    _commit_or_409(db, "Không thể cập nhật kỳ thi do xung đột dữ liệu.")
    db.refresh(contest)
    return get_contest_detail(db, contest.id)


def delete_contest(db: Session, contest_id: int) -> None:
    contest = get_contest_or_404(db, contest_id)
    db.delete(contest)
    _commit_or_409(db, f"Không thể xóa kỳ thi id={contest_id} do đang có dữ liệu tham chiếu.")


def assign_problem_to_contest(
    db: Session,
    contest_id: int,
    payload: ContestProblemAssignRequest,
) -> ContestProblemResponse:
    contest = get_contest_or_404(db, contest_id)
    problem = db.query(Problem).filter(Problem.id == payload.problem_id).first()
    if not problem:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy bài tập với id={payload.problem_id}.",
        )

    existing = (
        db.query(ContestProblem)
        .filter(
            ContestProblem.contest_id == contest.id,
            ContestProblem.problem_id == problem.id,
        )
        .first()
    )
    if existing:
        existing.label = payload.label
        existing.points = payload.points
        existing.order_index = payload.order_index
        cp = existing
    else:
        cp = ContestProblem(
            contest_id=contest.id,
            problem_id=problem.id,
            label=payload.label,
            points=payload.points,
            order_index=payload.order_index,
        )
        db.add(cp)

    _commit_or_409(
        db,
        f"Nhãn '{payload.label}' hoặc bài tập id={payload.problem_id} đã tồn tại trong kỳ thi.",
    )
    db.refresh(cp)
    return ContestProblemResponse(
        id=cp.id,
        contest_id=cp.contest_id,
        problem_id=cp.problem_id,
        label=cp.label,
        points=cp.points,
        order_index=cp.order_index,
        problem_code=problem.code,
        problem_title=problem.title,
    )


def remove_problem_from_contest(db: Session, contest_id: int, problem_id: int) -> None:
    get_contest_or_404(db, contest_id)
    cp = (
        db.query(ContestProblem)
        .filter(
            ContestProblem.contest_id == contest_id,
            ContestProblem.problem_id == problem_id,
        )
        .first()
    )
    if not cp:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Bài tập không nằm trong kỳ thi này.",
        )
    db.delete(cp)
    _commit_or_409(db, "Không thể gỡ bài tập khỏi kỳ thi do xung đột dữ liệu.")


def register_for_contest(
    db: Session,
    contest_id: int,
    user: User,
) -> ContestRegistrationResponse:
    contest = get_contest_or_404(db, contest_id)
    now = _utcnow()
    if now > _ensure_aware(contest.end_time):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Kỳ thi đã kết thúc, không thể đăng ký.",
        )

    existing = (
        db.query(ContestRegistration)
        .filter(
            ContestRegistration.contest_id == contest.id,
            ContestRegistration.user_id == user.id,
        )
        .first()
    )
    if existing:
        count = (
            db.query(func.count(ContestRegistration.id))
            .filter(ContestRegistration.contest_id == contest.id)
            .scalar()
            or 0
        )
        return ContestRegistrationResponse(
            id=existing.id,
            contest_id=existing.contest_id,
            user_id=existing.user_id,
            registered_at=existing.registered_at,
            registered_count=count,
            is_registered=True,
        )

    reg = ContestRegistration(contest_id=contest.id, user_id=user.id)
    db.add(reg)
    _commit_or_409(db, "Bạn đã đăng ký tham gia kỳ thi này.")
    db.refresh(reg)

    count = (
        db.query(func.count(ContestRegistration.id))
        .filter(ContestRegistration.contest_id == contest.id)
        .scalar()
        or 0
    )
    return ContestRegistrationResponse(
        id=reg.id,
        contest_id=reg.contest_id,
        user_id=reg.user_id,
        registered_at=reg.registered_at,
        registered_count=count,
        is_registered=True,
    )


def enforce_contest_submission_window(
    db: Session,
    problem_id: int,
    user_id: int,
) -> None:
    """Block submissions outside [start_time, end_time] if problem belongs to a contest."""
    links = (
        db.query(ContestProblem, Contest)
        .join(Contest, Contest.id == ContestProblem.contest_id)
        .filter(ContestProblem.problem_id == problem_id)
        .all()
    )
    if not links:
        return

    now = _utcnow()
    has_active_contest = False
    for _, contest in links:
        start_utc = _ensure_aware(contest.start_time)
        end_utc = _ensure_aware(contest.end_time)
        if start_utc <= now <= end_utc:
            registered = (
                db.query(ContestRegistration.id)
                .filter(
                    ContestRegistration.contest_id == contest.id,
                    ContestRegistration.user_id == user_id,
                )
                .first()
            )
            if not registered:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail=f"Bạn cần đăng ký kỳ thi '{contest.title}' trước khi nộp bài.",
                )
            has_active_contest = True

    if not has_active_contest:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bài tập thuộc kỳ thi chưa mở hoặc đã kết thúc thời gian nộp bài.",
        )


def compute_contest_leaderboard(
    db: Session,
    contest_id: int,
) -> ContestLeaderboardResponse:
    contest = get_contest_or_404(db, contest_id)
    mode: ScoringMode = contest.scoring_mode if contest.scoring_mode in ("ICPC", "IOI") else "ICPC"  # type: ignore[assignment]

    contest_problems = (
        db.query(ContestProblem)
        .filter(ContestProblem.contest_id == contest.id)
        .order_by(ContestProblem.order_index.asc(), ContestProblem.label.asc())
        .all()
    )
    problem_map = {cp.problem_id: cp for cp in contest_problems}

    reg_rows = (
        db.query(ContestRegistration, User)
        .join(User, User.id == ContestRegistration.user_id)
        .filter(ContestRegistration.contest_id == contest.id)
        .all()
    )
    users_by_id: dict[int, str] = {user.id: user.username for _, user in reg_rows}

    if not problem_map or not users_by_id:
        return ContestLeaderboardResponse(
            contest_id=contest.id,
            scoring_mode=mode,
            generated_at=_utcnow(),
            entries=[],
        )

    start_utc = _ensure_aware(contest.start_time)
    end_utc = _ensure_aware(contest.end_time)

    submissions = (
        db.query(Submission)
        .filter(
            Submission.user_id.in_(list(users_by_id.keys())),
            Submission.problem_id.in_(list(problem_map.keys())),
        )
        .order_by(Submission.id.asc())
        .all()
    )

    per_user_prob_subs: dict[tuple[int, int], list[Submission]] = defaultdict(list)
    for sub in submissions:
        created_at = getattr(sub, "created_at", None) or getattr(sub, "submitted_at", None)
        if created_at is not None:
            sub_utc = _ensure_aware(created_at)
            if not (start_utc <= sub_utc <= end_utc):
                continue
        per_user_prob_subs[(sub.user_id, sub.problem_id)].append(sub)

    entries: list[ContestLeaderboardEntry] = []
    for user_id, username in users_by_id.items():
        solved_count = 0
        total_score = 0
        total_penalty = 0
        standings: dict[str, ContestProblemStanding] = {}

        for prob_id, cp in problem_map.items():
            subs = per_user_prob_subs.get((user_id, prob_id), [])
            attempts = len(subs)
            wrong_before_ac = 0
            solved = False
            solved_minutes: int | None = None
            prob_score = 0
            prob_penalty = 0

            if mode == "ICPC":
                for sub in subs:
                    verdict = str(getattr(sub, "verdict", "") or getattr(sub, "status", "")).upper()
                    if verdict in AC_VERDICTS:
                        solved = True
                        created_at = getattr(sub, "created_at", None) or getattr(sub, "submitted_at", None)
                        if created_at is not None:
                            elapsed_sec = max(0.0, (_ensure_aware(created_at) - start_utc).total_seconds())
                            solved_minutes = int(elapsed_sec // 60)
                        else:
                            solved_minutes = 0
                        prob_penalty = solved_minutes + 20 * wrong_before_ac
                        prob_score = cp.points
                        break
                    wrong_before_ac += 1

                if solved:
                    solved_count += 1
                    total_score += prob_score
                    total_penalty += prob_penalty
            else:
                best_score = 0
                for sub in subs:
                    verdict = str(getattr(sub, "verdict", "") or getattr(sub, "status", "")).upper()
                    raw_score = getattr(sub, "score", None)
                    if raw_score is not None:
                        sub_score = int(raw_score)
                    elif verdict in AC_VERDICTS:
                        sub_score = cp.points
                    else:
                        sub_score = 0
                    if sub_score > best_score:
                        best_score = sub_score
                solved = best_score >= cp.points and cp.points > 0
                if solved:
                    solved_count += 1
                prob_score = best_score
                total_score += best_score

            standings[cp.label] = ContestProblemStanding(
                problem_id=prob_id,
                label=cp.label,
                attempts=attempts,
                wrong_attempts_before_ac=wrong_before_ac,
                solved=solved,
                solved_at_minutes=solved_minutes,
                score=prob_score,
                penalty=prob_penalty,
            )

        entries.append(
            ContestLeaderboardEntry(
                rank=0,
                user_id=user_id,
                username=username,
                solved_count=solved_count,
                total_score=total_score,
                total_penalty=total_penalty,
                problems=standings,
            )
        )

    if mode == "ICPC":
        entries.sort(key=lambda e: (-e.solved_count, e.total_penalty, e.username.lower()))
    else:
        entries.sort(key=lambda e: (-e.total_score, -e.solved_count, e.username.lower()))

    for idx, entry in enumerate(entries, start=1):
        entry.rank = idx

    return ContestLeaderboardResponse(
        contest_id=contest.id,
        scoring_mode=mode,
        generated_at=_utcnow(),
        entries=entries,
    )