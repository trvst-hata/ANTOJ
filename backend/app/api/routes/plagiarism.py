"""Admin/Setter API routes for plagiarism scanning and comparison (ANTOJ-132)."""

from __future__ import annotations

from difflib import SequenceMatcher
from itertools import combinations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require_admin_or_setter
from app.db.session import get_db
from app.models.contest import Contest
from app.models.submission import Submission
from app.models.user import User
from app.schemas.plagiarism import (
    MatchedBlock,
    PlagiarismCompareOut,
    PlagiarismScanOut,
    SuspiciousPairOut,
)
from app.services.plagiarism_service import compare_two_codes, tokenize_with_lines

router = APIRouter(prefix="/api/admin/plagiarism", tags=["plagiarism"])


@router.get("/pairs", response_model=PlagiarismScanOut)
def scan_suspicious_pairs(
    contest_id: int = Query(..., gt=0),
    problem_id: int = Query(..., gt=0),
    threshold: float = Query(70.0, ge=0.0, le=100.0),
    db: Session = Depends(get_db),
    _current_user: User = Depends(require_admin_or_setter),
) -> PlagiarismScanOut:
    """List pairs of different users' submissions meeting the similarity threshold."""
    contest = db.get(Contest, contest_id)
    if contest is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy kỳ thi.",
        )

    stmt = (
        select(Submission, User.username)
        .join(User, User.id == Submission.user_id)
        .where(
            Submission.contest_id == contest_id,
            Submission.problem_id == problem_id,
        )
        .order_by(Submission.created_at.desc(), Submission.id.desc())
    )
    rows = db.execute(stmt).all()

    selected_by_user: dict[int, tuple[Submission, str]] = {}
    for sub, username in rows:
        if not (sub.source_code or "").strip():
            continue
        existing = selected_by_user.get(sub.user_id)
        if existing is None:
            selected_by_user[sub.user_id] = (sub, username)
        else:
            old_sub, _ = existing
            old_is_ac = (old_sub.verdict or "").upper() == "AC"
            new_is_ac = (sub.verdict or "").upper() == "AC"
            if not old_is_ac and new_is_ac:
                selected_by_user[sub.user_id] = (sub, username)

    prepared: list[tuple[Submission, str, list[str]]] = [
        (sub, username, [tok for tok, _ in tokenize_with_lines(sub.source_code, sub.language)])
        for sub, username in selected_by_user.values()
    ]

    pairs: list[SuspiciousPairOut] = []
    for (sub_a, name_a, tokens_a), (sub_b, name_b, tokens_b) in combinations(prepared, 2):
        if not tokens_a or not tokens_b:
            continue
        ratio = SequenceMatcher(None, tokens_a, tokens_b, autojunk=False).ratio()
        similarity = round(ratio * 100, 1)
        if similarity >= threshold:
            pairs.append(
                SuspiciousPairOut(
                    submission_a_id=sub_a.id,
                    submission_b_id=sub_b.id,
                    user_a_id=sub_a.user_id,
                    user_b_id=sub_b.user_id,
                    user_a_name=name_a,
                    user_b_name=name_b,
                    language_a=sub_a.language,
                    language_b=sub_b.language,
                    verdict_a=sub_a.verdict,
                    verdict_b=sub_b.verdict,
                    created_at_a=sub_a.created_at,
                    created_at_b=sub_b.created_at,
                    similarity_percent=similarity,
                )
            )

    pairs.sort(key=lambda item: item.similarity_percent, reverse=True)
    total_pairs = len(prepared) * (len(prepared) - 1) // 2

    return PlagiarismScanOut(
        contest_id=contest_id,
        problem_id=problem_id,
        threshold=threshold,
        total_submissions=len(prepared),
        total_pairs_checked=total_pairs,
        pairs=pairs,
    )


@router.get("/compare", response_model=PlagiarismCompareOut)
def compare_submission_pair(
    submission_a_id: int = Query(..., gt=0),
    submission_b_id: int = Query(..., gt=0),
    db: Session = Depends(get_db),
    _current_user: User = Depends(require_admin_or_setter),
) -> PlagiarismCompareOut:
    """Return full source codes and highlighted matched blocks for side-by-side review."""
    if submission_a_id == submission_b_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Vui lòng chọn hai bài nộp khác nhau để so sánh.",
        )

    stmt = (
        select(Submission, User.username)
        .join(User, User.id == Submission.user_id)
        .where(Submission.id.in_([submission_a_id, submission_b_id]))
    )
    rows_by_id = {sub.id: (sub, username) for sub, username in db.execute(stmt).all()}

    if submission_a_id not in rows_by_id or submission_b_id not in rows_by_id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Không tìm thấy một trong hai bài nộp.",
        )

    sub_a, name_a = rows_by_id[submission_a_id]
    sub_b, name_b = rows_by_id[submission_b_id]
    result = compare_two_codes(
        sub_a.source_code,
        sub_a.language,
        sub_b.source_code,
        sub_b.language,
    )

    return PlagiarismCompareOut(
        submission_a_id=sub_a.id,
        submission_b_id=sub_b.id,
        user_a_id=sub_a.user_id,
        user_b_id=sub_b.user_id,
        user_a_name=name_a,
        user_b_name=name_b,
        language_a=sub_a.language,
        language_b=sub_b.language,
        verdict_a=sub_a.verdict,
        verdict_b=sub_b.verdict,
        created_at_a=sub_a.created_at,
        created_at_b=sub_b.created_at,
        similarity_percent=result["similarity_percent"],
        code_a=sub_a.source_code,
        code_b=sub_b.source_code,
        matched_blocks=[MatchedBlock(**block) for block in result["matched_blocks"]],
    )
