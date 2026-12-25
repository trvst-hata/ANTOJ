"""Codeforces-style Elo Rating calculation, leaderboard, home summary, and user profile service."""

import math

from fastapi import HTTPException, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models.contest import Contest, ContestProblem, ContestRegistration
from app.models.problem import Problem
from app.models.rating import RatingHistory
from app.models.submission import Submission
from app.models.user import User
from app.schemas.contest import ContestSummaryResponse
from app.schemas.rating import (
    ContestRatingCalculateResponse,
    ContestRatingChangeItem,
    HomePlatformStats,
    HomeSummaryResponse,
    LeaderboardResponse,
    LeaderboardUserItem,
    RatingHistoryItem,
    RatingTierName,
    RecentAcceptedItem,
    UserProfileResponse,
)
from app.services.contest_service import (
    as_utc_aware,
    as_utc_naive,
    compute_contest_status,
    get_contest_standings,
    utc_now_naive,
)

DEFAULT_RATING = 0
INITIAL_ELO_SEED = 1200
MIN_RATING = 100
MAX_DELTA = 250


def rating_to_tier(rating: int) -> RatingTierName:
    if rating <= 0:
        return "Unrated"
    if rating < 1200:
        return "Newbie"
    if rating < 1400:
        return "Pupil"
    if rating < 1600:
        return "Specialist"
    if rating < 1900:
        return "Expert"
    if rating < 2100:
        return "Candidate Master"
    if rating < 2400:
        return "Master"
    return "Grandmaster"


def _build_ranked_users(db: Session) -> list[LeaderboardUserItem]:
    users = db.scalars(select(User).where(User.is_active == True)).all()
    if not users:
        return []

    solved_rows = db.execute(
        select(Submission.user_id, func.count(func.distinct(Submission.problem_id)))
        .where(Submission.verdict == "AC")
        .group_by(Submission.user_id)
    ).all()
    solved_map = {int(uid): int(cnt or 0) for uid, cnt in solved_rows}

    ranked = [
        {
            "user_id": u.id,
            "username": u.username,
            "role": u.role,
            "rating": int(u.rating if u.rating is not None else DEFAULT_RATING),
            "max_rating": int(u.max_rating if u.max_rating is not None else DEFAULT_RATING),
            "contests_rated": int(u.contests_rated or 0),
            "solved_count": solved_map.get(u.id, 0),
        }
        for u in users
    ]
    ranked.sort(key=lambda x: (-x["rating"], -x["solved_count"], x["user_id"]))

    return [
        LeaderboardUserItem(
            rank=idx,
            user_id=row["user_id"],
            username=row["username"],
            role=row["role"],
            rating=row["rating"],
            max_rating=row["max_rating"],
            tier=rating_to_tier(row["rating"]),
            contests_rated=row["contests_rated"],
            solved_count=row["solved_count"],
        )
        for idx, row in enumerate(ranked, start=1)
    ]


def get_leaderboard(
    db: Session,
    *,
    limit: int = 50,
    search: str | None = None,
    tier: str | None = None,
    current_user: User | None = None,
) -> LeaderboardResponse:
    all_ranked = _build_ranked_users(db)
    my_rank = (
        next((item for item in all_ranked if item.user_id == current_user.id), None)
        if current_user is not None
        else None
    )

    filtered = all_ranked
    if search and search.strip():
        kw = search.strip().lower()
        filtered = [item for item in filtered if kw in item.username.lower()]

    if tier and tier.strip():
        tier_norm = tier.strip().lower()
        filtered = [item for item in filtered if item.tier.lower() == tier_norm]

    return LeaderboardResponse(
        items=filtered[: max(1, min(limit, 200))],
        total=len(filtered),
        my_rank=my_rank,
    )


def _fetch_user_rating_history(
    db: Session, user_id: int, *, limit: int | None = None, newest_first: bool = False
) -> list[RatingHistoryItem]:
    order_col = RatingHistory.recorded_at.desc() if newest_first else RatingHistory.recorded_at.asc()
    id_col = RatingHistory.id.desc() if newest_first else RatingHistory.id.asc()
    stmt = (
        select(RatingHistory, Contest.title)
        .join(Contest, Contest.id == RatingHistory.contest_id)
        .where(RatingHistory.user_id == user_id)
        .order_by(order_col, id_col)
    )
    if limit is not None:
        stmt = stmt.limit(limit)

    rows = db.execute(stmt).all()
    return [
        RatingHistoryItem(
            contest_id=rh.contest_id,
            contest_title=ctitle,
            rank=rh.rank,
            old_rating=rh.old_rating,
            new_rating=rh.new_rating,
            delta=rh.delta,
            recorded_at=as_utc_aware(rh.recorded_at),
        )
        for rh, ctitle in rows
    ]


def get_home_summary(
    db: Session,
    *,
    current_user: User | None = None,
) -> HomeSummaryResponse:
    total_problems = int(
        db.scalar(select(func.count(Problem.id)).where(Problem.is_public == True)) or 0
    )
    total_users = int(
        db.scalar(select(func.count(User.id)).where(User.is_active == True)) or 0
    )
    total_submissions = int(db.scalar(select(func.count(Submission.id))) or 0)
    total_contests = int(
        db.scalar(select(func.count(Contest.id)).where(Contest.org_id.is_(None))) or 0
    )

    all_ranked = _build_ranked_users(db)
    top_rated = all_ranked[:10]
    my_rating: LeaderboardUserItem | None = None
    my_recent_history: list[RatingHistoryItem] = []
    if current_user is not None:
        my_rating = next(
            (item for item in all_ranked if item.user_id == current_user.id), None
        )
        my_recent_history = _fetch_user_rating_history(
            db, current_user.id, limit=5, newest_first=True
        )

    now = utc_now_naive()
    recent_contest_rows = db.scalars(
        select(Contest)
        .where(Contest.org_id.is_(None))
        .order_by(Contest.start_time.desc(), Contest.id.desc())
        .limit(4)
    ).all()
    recent_contests: list[ContestSummaryResponse] = []
    if recent_contest_rows:
        cids = [c.id for c in recent_contest_rows]
        reg_counts = dict(
            db.execute(
                select(ContestRegistration.contest_id, func.count(ContestRegistration.id))
                .where(ContestRegistration.contest_id.in_(cids))
                .group_by(ContestRegistration.contest_id)
            ).all()
        )
        prob_counts = dict(
            db.execute(
                select(ContestProblem.contest_id, func.count(ContestProblem.id))
                .where(ContestProblem.contest_id.in_(cids))
                .group_by(ContestProblem.contest_id)
            ).all()
        )
        registered_ids: set[int] = set()
        if current_user is not None:
            registered_ids = set(
                db.scalars(
                    select(ContestRegistration.contest_id).where(
                        ContestRegistration.user_id == current_user.id,
                        ContestRegistration.contest_id.in_(cids),
                    )
                ).all()
            )
        for c in recent_contest_rows:
            delta_s = (as_utc_naive(c.end_time) - as_utc_naive(c.start_time)).total_seconds()
            recent_contests.append(
                ContestSummaryResponse(
                    id=c.id,
                    title=c.title,
                    description=c.description,
                    start_time=as_utc_aware(c.start_time),
                    end_time=as_utc_aware(c.end_time),
                    duration_minutes=max(0, int(round(delta_s / 60))),
                    status=compute_contest_status(c.start_time, c.end_time, now),
                    participant_count=int(reg_counts.get(c.id, 0)),
                    problem_count=int(prob_counts.get(c.id, 0)),
                    is_registered=c.id in registered_ids,
                    org_id=c.org_id,
                    is_rated=bool(c.is_rated),
                    rating_calculated_at=(
                        as_utc_aware(c.rating_calculated_at)
                        if c.rating_calculated_at is not None
                        else None
                    ),
                    created_by=c.created_by,
                    created_at=as_utc_aware(c.created_at),
                )
            )

    return HomeSummaryResponse(
        stats=HomePlatformStats(
            total_problems=total_problems,
            total_users=total_users,
            total_submissions=total_submissions,
            total_contests=total_contests,
        ),
        top_rated=top_rated,
        my_rating=my_rating,
        my_recent_history=my_recent_history,
        recent_contests=recent_contests,
    )


def get_user_profile(db: Session, *, username: str) -> UserProfileResponse:
    cleaned = username.strip()
    user = db.scalar(select(User).where(func.lower(User.username) == cleaned.lower()))
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy người dùng '@{cleaned}'.",
        )

    all_ranked = _build_ranked_users(db)
    rank_entry = next((item for item in all_ranked if item.user_id == user.id), None)
    rank_val = rank_entry.rank if rank_entry is not None else len(all_ranked) + 1

    submissions_count = int(
        db.scalar(
            select(func.count(Submission.id)).where(Submission.user_id == user.id)
        )
        or 0
    )
    ac_submissions_count = int(
        db.scalar(
            select(func.count(Submission.id)).where(
                Submission.user_id == user.id,
                Submission.verdict == "AC",
            )
        )
        or 0
    )
    ac_rate = (
        round((ac_submissions_count * 100.0) / submissions_count, 1)
        if submissions_count > 0
        else 0.0
    )

    solved_count = int(
        db.scalar(
            select(func.count(func.distinct(Submission.problem_id))).where(
                Submission.user_id == user.id,
                Submission.verdict == "AC",
            )
        )
        or 0
    )

    # Latest 10 distinct accepted public problems
    ac_rows = db.execute(
        select(
            Problem.id,
            Problem.code,
            Problem.title,
            Problem.difficulty,
            func.max(Submission.created_at).label("accepted_at"),
        )
        .join(Submission, Submission.problem_id == Problem.id)
        .where(
            Submission.user_id == user.id,
            Submission.verdict == "AC",
            Problem.is_public == True,
        )
        .group_by(Problem.id, Problem.code, Problem.title, Problem.difficulty)
        .order_by(func.max(Submission.created_at).desc())
        .limit(10)
    ).all()

    recent_accepted = [
        RecentAcceptedItem(
            problem_id=int(pid),
            problem_code=pcode,
            problem_title=ptitle,
            difficulty=pdiff,
            accepted_at=as_utc_aware(acc_at),
        )
        for pid, pcode, ptitle, pdiff, acc_at in ac_rows
    ]

    rating_val = int(user.rating if user.rating is not None else DEFAULT_RATING)
    max_rating_val = int(user.max_rating if user.max_rating is not None else DEFAULT_RATING)

    return UserProfileResponse(
        user_id=user.id,
        username=user.username,
        role=user.role,
        created_at=as_utc_aware(user.created_at),
        rating=rating_val,
        max_rating=max_rating_val,
        tier=rating_to_tier(rating_val),
        rank=rank_val,
        contests_rated=int(user.contests_rated or 0),
        solved_count=solved_count,
        submissions_count=submissions_count,
        ac_rate=ac_rate,
        rating_history=_fetch_user_rating_history(db, user.id, newest_first=False),
        recent_accepted=recent_accepted,
    )


def _win_probability(ra: float, rb: float) -> float:
    return 1.0 / (1.0 + math.pow(10.0, (rb - ra) / 400.0))


def _compute_elo_deltas(standings_rows: list[tuple[int, int, int, int]]) -> list[tuple[int, int, int, int, int]]:
    """Compute Codeforces-style multi-player Elo rating changes.

    Input tuples: (user_id, old_rating, total_score, penalty_minutes).
    Output tuples: (user_id, actual_rank_int, old_rating, new_rating, delta).
    """
    n = len(standings_rows)
    if n == 0:
        return []

    if n == 1:
        uid, old_r, score, _pen = standings_rows[0]
        delta = 25 if score > 0 else 0
        new_r = max(MIN_RATING, old_r + delta)
        return [(uid, 1, old_r, new_r, new_r - old_r)]

    # Compute tie-averaged actual ranks based on (total_score DESC, penalty_minutes ASC)
    actual_ranks: list[float] = [0.0] * n
    display_ranks: list[int] = [1] * n
    i = 0
    while i < n:
        j = i
        while (
            j + 1 < n
            and standings_rows[j + 1][2] == standings_rows[i][2]
            and standings_rows[j + 1][3] == standings_rows[i][3]
        ):
            j += 1
        avg_rank = (i + 1 + j + 1) / 2.0
        for k in range(i, j + 1):
            actual_ranks[k] = avg_rank
            display_ranks[k] = i + 1
        i = j + 1

    ratings = [float(r[1]) for r in standings_rows]

    def expected_seed(target_rating: float, self_idx: int) -> float:
        seed = 1.0
        for idx, opp_rating in enumerate(ratings):
            if idx == self_idx:
                continue
            seed += _win_probability(opp_rating, target_rating)
        return seed

    raw_deltas: list[float] = []
    for idx in range(n):
        e_seed = expected_seed(ratings[idx], idx)
        m_seed = math.sqrt(e_seed * actual_ranks[idx])
        # Binary search performance rating whose expected seed matches m_seed
        lo, hi = 1.0, 4000.0
        for _ in range(40):
            mid = (lo + hi) / 2.0
            if expected_seed(mid, idx) < m_seed:
                hi = mid
            else:
                lo = mid
        perf = (lo + hi) / 2.0
        raw_deltas.append((perf - ratings[idx]) / 2.0)

    # Zero-sum adjustment so average delta hovers around 0
    avg_delta = sum(raw_deltas) / n
    adjusted = [
        max(-MAX_DELTA, min(MAX_DELTA, int(round(d - avg_delta))))
        for d in raw_deltas
    ]

    results: list[tuple[int, int, int, int, int]] = []
    for idx, (uid, old_r, _score, _pen) in enumerate(standings_rows):
        new_r = max(MIN_RATING, old_r + adjusted[idx])
        results.append((uid, display_ranks[idx], old_r, new_r, new_r - old_r))
    return results


def calculate_contest_ratings(
    db: Session,
    *,
    contest_id: int,
    recalculate: bool = False,
) -> ContestRatingCalculateResponse:
    contest = db.get(Contest, contest_id)
    if contest is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy kỳ thi với id={contest_id}.",
        )

    if compute_contest_status(contest.start_time, contest.end_time) != "ENDED":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Chỉ có thể tính Rating sau khi kỳ thi đã kết thúc.",
        )

    if not contest.is_rated:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Kỳ thi này không được cấu hình tính Rating (Unrated).",
        )

    existing_history = db.scalars(
        select(RatingHistory).where(RatingHistory.contest_id == contest.id)
    ).all()
    if existing_history and not recalculate:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Kỳ thi này đã được tính Rating. Chọn tính lại nếu muốn cập nhật.",
        )

    # If recalculating, revert previous deltas from this contest first
    if existing_history and recalculate:
        affected_ids = {rh.user_id for rh in existing_history}
        delta_map = {rh.user_id: rh.delta for rh in existing_history}
        for rh in existing_history:
            db.delete(rh)
        db.flush()

        for uid in affected_ids:
            u = db.get(User, uid)
            if u is None:
                continue
            remaining_hist = db.scalars(
                select(RatingHistory).where(RatingHistory.user_id == uid)
            ).all()
            u.contests_rated = len(remaining_hist)
            if not remaining_hist:
                u.rating = DEFAULT_RATING
                u.max_rating = DEFAULT_RATING
            else:
                u.rating = max(MIN_RATING, int(u.rating) - delta_map[uid])
                u.max_rating = max(u.rating, *(h.new_rating for h in remaining_hist))
        db.flush()

    standings = get_contest_standings(db, contest_id=contest.id)
    if not standings.standings:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Kỳ thi chưa có thí sinh nào để tính Rating.",
        )

    user_ids = [row.user_id for row in standings.standings]
    users_map = {
        u.id: u
        for u in db.scalars(select(User).where(User.id.in_(user_ids))).all()
    }

    elo_input = [
        (
            row.user_id,
            (
                INITIAL_ELO_SEED
                if int(users_map[row.user_id].contests_rated or 0) == 0
                else int(users_map[row.user_id].rating or INITIAL_ELO_SEED)
            ),
            row.total_score,
            row.penalty_minutes,
        )
        for row in standings.standings
        if row.user_id in users_map
    ]

    elo_results = _compute_elo_deltas(elo_input)
    calc_time = utc_now_naive()
    changes: list[ContestRatingChangeItem] = []

    for uid, disp_rank, _seed_r, new_r, _elo_delta in elo_results:
        user = users_map[uid]
        actual_old_r = int(user.rating or DEFAULT_RATING)
        stored_delta = new_r - actual_old_r
        user.rating = new_r
        user.max_rating = max(int(user.max_rating or DEFAULT_RATING), new_r)
        user.contests_rated = int(user.contests_rated or 0) + 1

        db.add(
            RatingHistory(
                user_id=uid,
                contest_id=contest.id,
                rank=disp_rank,
                old_rating=actual_old_r,
                new_rating=new_r,
                delta=stored_delta,
                recorded_at=calc_time,
            )
        )
        changes.append(
            ContestRatingChangeItem(
                user_id=uid,
                username=user.username,
                rank=disp_rank,
                old_rating=actual_old_r,
                new_rating=new_r,
                delta=stored_delta,
            )
        )

    contest.rating_calculated_at = calc_time
    db.commit()

    return ContestRatingCalculateResponse(
        contest_id=contest.id,
        contest_title=contest.title,
        updated_count=len(changes),
        calculated_at=as_utc_aware(calc_time),
        changes=changes,
    )
