"""Business logic for Announcements, Community Proposals, and Reports."""

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.security import is_admin_role
from app.models.community import (
    Announcement,
    AnnouncementComment,
    AnnouncementLike,
    CommunityProposal,
    CommunityReport,
)
from app.models.user import User
from app.schemas.community import (
    AnnouncementCommentCreateRequest,
    AnnouncementCommentItem,
    AnnouncementCreateRequest,
    AnnouncementItem,
    AnnouncementLikeToggleResponse,
    AnnouncementListResponse,
    AnnouncementUpdateRequest,
    ProposalCreateRequest,
    ProposalItem,
    ProposalListResponse,
    ProposalReviewRequest,
    ReportCreateRequest,
    ReportItem,
    ReportListResponse,
    ReportUpdateRequest,
)
from app.services.contest_service import as_utc_aware, utc_now_naive
from app.services.problem_service import can_manage_problems


def _user_lookup(db: Session, user_ids: set[int | None]) -> dict[int, tuple[str, str | None]]:
    clean_ids = {uid for uid in user_ids if uid is not None}
    if not clean_ids:
        return {}
    rows = db.execute(
        select(User.id, User.username, User.avatar_url).where(User.id.in_(clean_ids))
    ).all()
    return {int(uid): (uname, av) for uid, uname, av in rows}


def _build_announcement_item(
    ann: Announcement,
    user_map: dict[int, tuple[str, str | None]],
    likes_map: dict[int, int],
    comments_map: dict[int, int],
    liked_ids: set[int],
) -> AnnouncementItem:
    author_username, author_avatar = (
        user_map.get(ann.author_id, (None, None)) if ann.author_id is not None else (None, None)
    )
    return AnnouncementItem(
        id=ann.id,
        title=ann.title,
        content_md=ann.content_md,
        tag=ann.tag,
        is_pinned=bool(ann.is_pinned),
        author_id=ann.author_id,
        author_username=author_username,
        author_avatar_url=author_avatar,
        likes_count=int(likes_map.get(ann.id, 0)),
        comments_count=int(comments_map.get(ann.id, 0)),
        liked_by_me=ann.id in liked_ids,
        created_at=as_utc_aware(ann.created_at),
        updated_at=as_utc_aware(ann.updated_at),
    )


def list_announcements(
    db: Session, *, current_user: User | None = None
) -> AnnouncementListResponse:
    rows = db.scalars(
        select(Announcement).order_by(Announcement.is_pinned.desc(), Announcement.created_at.desc(), Announcement.id.desc())
    ).all()
    if not rows:
        return AnnouncementListResponse(
            items=[],
            total=0,
            can_manage=can_manage_problems(current_user),
        )

    ann_ids = [r.id for r in rows]
    user_map = _user_lookup(db, {r.author_id for r in rows})
    likes_map = dict(
        db.execute(
            select(AnnouncementLike.announcement_id, func.count(AnnouncementLike.id))
            .where(AnnouncementLike.announcement_id.in_(ann_ids))
            .group_by(AnnouncementLike.announcement_id)
        ).all()
    )
    comments_map = dict(
        db.execute(
            select(AnnouncementComment.announcement_id, func.count(AnnouncementComment.id))
            .where(AnnouncementComment.announcement_id.in_(ann_ids))
            .group_by(AnnouncementComment.announcement_id)
        ).all()
    )
    liked_ids: set[int] = set()
    if current_user is not None:
        liked_ids = set(
            db.scalars(
                select(AnnouncementLike.announcement_id).where(
                    AnnouncementLike.user_id == current_user.id,
                    AnnouncementLike.announcement_id.in_(ann_ids),
                )
            ).all()
        )

    items = [
        _build_announcement_item(r, user_map, likes_map, comments_map, liked_ids)
        for r in rows
    ]
    return AnnouncementListResponse(
        items=items,
        total=len(items),
        can_manage=can_manage_problems(current_user),
    )


def create_announcement(
    db: Session, *, payload: AnnouncementCreateRequest, current_user: User
) -> AnnouncementItem:
    now = utc_now_naive()
    ann = Announcement(
        title=payload.title.strip(),
        content_md=payload.content_md,
        tag=payload.tag.strip() or "Thông báo",
        is_pinned=payload.is_pinned,
        author_id=current_user.id,
        created_at=now,
        updated_at=now,
    )
    db.add(ann)
    db.commit()
    db.refresh(ann)
    return _build_announcement_item(
        ann,
        {current_user.id: (current_user.username, current_user.avatar_url)},
        {},
        {},
        set(),
    )


def update_announcement(
    db: Session,
    *,
    announcement_id: int,
    payload: AnnouncementUpdateRequest,
) -> AnnouncementItem:
    ann = db.get(Announcement, announcement_id)
    if ann is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy bài viết.")

    updates = payload.model_dump(exclude_unset=True)
    if "title" in updates and updates["title"] is not None:
        ann.title = updates["title"].strip()
    if "content_md" in updates and updates["content_md"] is not None:
        ann.content_md = updates["content_md"]
    if "tag" in updates and updates["tag"] is not None:
        ann.tag = updates["tag"].strip() or "Thông báo"
    if "is_pinned" in updates and updates["is_pinned"] is not None:
        ann.is_pinned = bool(updates["is_pinned"])
    ann.updated_at = utc_now_naive()
    db.commit()
    db.refresh(ann)

    user_map = _user_lookup(db, {ann.author_id})
    likes_cnt = int(
        db.scalar(select(func.count(AnnouncementLike.id)).where(AnnouncementLike.announcement_id == ann.id)) or 0
    )
    comments_cnt = int(
        db.scalar(select(func.count(AnnouncementComment.id)).where(AnnouncementComment.announcement_id == ann.id)) or 0
    )
    return _build_announcement_item(ann, user_map, {ann.id: likes_cnt}, {ann.id: comments_cnt}, set())


def delete_announcement(db: Session, *, announcement_id: int) -> dict[str, str]:
    ann = db.get(Announcement, announcement_id)
    if ann is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy bài viết.")
    db.delete(ann)
    db.commit()
    return {"message": "Đã xoá bài viết thông báo."}


def toggle_announcement_like(
    db: Session, *, announcement_id: int, current_user: User
) -> AnnouncementLikeToggleResponse:
    ann = db.get(Announcement, announcement_id)
    if ann is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy bài viết.")

    existing = db.scalar(
        select(AnnouncementLike).where(
            AnnouncementLike.announcement_id == announcement_id,
            AnnouncementLike.user_id == current_user.id,
        )
    )
    if existing is not None:
        db.delete(existing)
        liked = False
    else:
        db.add(AnnouncementLike(announcement_id=announcement_id, user_id=current_user.id, created_at=utc_now_naive()))
        liked = True
    db.commit()

    count = int(
        db.scalar(
            select(func.count(AnnouncementLike.id)).where(
                AnnouncementLike.announcement_id == announcement_id
            )
        )
        or 0
    )
    return AnnouncementLikeToggleResponse(
        announcement_id=announcement_id,
        likes_count=count,
        liked_by_me=liked,
    )


def list_announcement_comments(
    db: Session, *, announcement_id: int
) -> list[AnnouncementCommentItem]:
    ann = db.get(Announcement, announcement_id)
    if ann is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy bài viết.")

    rows = db.scalars(
        select(AnnouncementComment)
        .where(AnnouncementComment.announcement_id == announcement_id)
        .order_by(AnnouncementComment.created_at.asc(), AnnouncementComment.id.asc())
    ).all()
    user_map = _user_lookup(db, {r.user_id for r in rows})
    return [
        AnnouncementCommentItem(
            id=r.id,
            announcement_id=r.announcement_id,
            user_id=r.user_id,
            username=user_map.get(r.user_id, ("unknown", None))[0],
            avatar_url=user_map.get(r.user_id, ("unknown", None))[1],
            content=r.content,
            created_at=as_utc_aware(r.created_at),
        )
        for r in rows
    ]


def create_announcement_comment(
    db: Session,
    *,
    announcement_id: int,
    payload: AnnouncementCommentCreateRequest,
    current_user: User,
) -> AnnouncementCommentItem:
    ann = db.get(Announcement, announcement_id)
    if ann is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy bài viết.")
    cleaned = payload.content.strip()
    if not cleaned:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Nội dung bình luận không được để trống.")

    row = AnnouncementComment(
        announcement_id=announcement_id,
        user_id=current_user.id,
        content=cleaned,
        created_at=utc_now_naive(),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return AnnouncementCommentItem(
        id=row.id,
        announcement_id=row.announcement_id,
        user_id=current_user.id,
        username=current_user.username,
        avatar_url=current_user.avatar_url,
        content=row.content,
        created_at=as_utc_aware(row.created_at),
    )


# ---------------------------------------------------------------------------
# Proposals
# ---------------------------------------------------------------------------


def _build_proposal_item(
    p: CommunityProposal, user_map: dict[int, tuple[str, str | None]]
) -> ProposalItem:
    return ProposalItem(
        id=p.id,
        proposal_type=p.proposal_type,  # type: ignore[arg-type]
        title=p.title,
        content_md=p.content_md,
        difficulty=p.difficulty,
        sample_input=p.sample_input,
        sample_output=p.sample_output,
        status=p.status,  # type: ignore[arg-type]
        review_note=p.review_note,
        user_id=p.user_id,
        username=user_map.get(p.user_id, ("unknown", None))[0],
        reviewed_by=p.reviewed_by,
        reviewer_username=(
            user_map.get(p.reviewed_by, (None, None))[0] if p.reviewed_by is not None else None
        ),
        created_at=as_utc_aware(p.created_at),
        reviewed_at=as_utc_aware(p.reviewed_at) if p.reviewed_at is not None else None,
    )


def list_proposals(
    db: Session,
    *,
    proposal_type: str | None = None,
    current_user: User | None = None,
) -> ProposalListResponse:
    stmt = select(CommunityProposal)
    if proposal_type and proposal_type.strip().upper() in {"PROBLEM", "CONTEST", "IDEA"}:
        stmt = stmt.where(CommunityProposal.proposal_type == proposal_type.strip().upper())
    rows = db.scalars(stmt.order_by(CommunityProposal.created_at.desc(), CommunityProposal.id.desc())).all()
    user_map = _user_lookup(db, {r.user_id for r in rows} | {r.reviewed_by for r in rows})
    return ProposalListResponse(
        items=[_build_proposal_item(r, user_map) for r in rows],
        total=len(rows),
        can_review=can_manage_problems(current_user),
    )


def create_proposal(
    db: Session, *, payload: ProposalCreateRequest, current_user: User
) -> ProposalItem:
    p = CommunityProposal(
        proposal_type=payload.proposal_type,
        title=payload.title.strip(),
        content_md=payload.content_md.strip(),
        difficulty=payload.difficulty.strip().upper() if payload.difficulty else None,
        sample_input=payload.sample_input,
        sample_output=payload.sample_output,
        status="PENDING",
        user_id=current_user.id,
        created_at=utc_now_naive(),
    )
    db.add(p)
    db.commit()
    db.refresh(p)
    return _build_proposal_item(p, {current_user.id: (current_user.username, current_user.avatar_url)})


def review_proposal(
    db: Session,
    *,
    proposal_id: int,
    payload: ProposalReviewRequest,
    current_user: User,
) -> ProposalItem:
    p = db.get(CommunityProposal, proposal_id)
    if p is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy đề xuất.")
    p.status = "APPROVED" if payload.action == "APPROVE" else "REJECTED"
    p.review_note = payload.review_note.strip() if payload.review_note else None
    p.reviewed_by = current_user.id
    p.reviewed_at = utc_now_naive()
    db.commit()
    db.refresh(p)
    user_map = _user_lookup(db, {p.user_id, p.reviewed_by})
    return _build_proposal_item(p, user_map)


# ---------------------------------------------------------------------------
# Reports
# ---------------------------------------------------------------------------


def _build_report_item(
    r: CommunityReport, user_map: dict[int, tuple[str, str | None]]
) -> ReportItem:
    return ReportItem(
        id=r.id,
        report_type=r.report_type,  # type: ignore[arg-type]
        title=r.title,
        description=r.description,
        target_url=r.target_url,
        status=r.status,  # type: ignore[arg-type]
        admin_note=r.admin_note,
        user_id=r.user_id,
        username=user_map.get(r.user_id, ("unknown", None))[0],
        handled_by=r.handled_by,
        handler_username=(
            user_map.get(r.handled_by, (None, None))[0] if r.handled_by is not None else None
        ),
        created_at=as_utc_aware(r.created_at),
        resolved_at=as_utc_aware(r.resolved_at) if r.resolved_at is not None else None,
    )


def list_reports(
    db: Session,
    *,
    report_type: str | None = None,
    current_user: User,
) -> ReportListResponse:
    admin = is_admin_role(current_user.role)
    stmt = select(CommunityReport)
    if not admin:
        stmt = stmt.where(CommunityReport.user_id == current_user.id)
    if report_type and report_type.strip().upper() in {"BUG", "CHEATING", "OTHER"}:
        stmt = stmt.where(CommunityReport.report_type == report_type.strip().upper())

    rows = db.scalars(stmt.order_by(CommunityReport.created_at.desc(), CommunityReport.id.desc())).all()
    user_map = _user_lookup(db, {r.user_id for r in rows} | {r.handled_by for r in rows})
    return ReportListResponse(
        items=[_build_report_item(r, user_map) for r in rows],
        total=len(rows),
        can_manage=admin,
    )


def create_report(
    db: Session, *, payload: ReportCreateRequest, current_user: User
) -> ReportItem:
    r = CommunityReport(
        report_type=payload.report_type,
        title=payload.title.strip(),
        description=payload.description.strip(),
        target_url=payload.target_url.strip() if payload.target_url else None,
        status="OPEN",
        user_id=current_user.id,
        created_at=utc_now_naive(),
    )
    db.add(r)
    db.commit()
    db.refresh(r)
    return _build_report_item(r, {current_user.id: (current_user.username, current_user.avatar_url)})


def update_report(
    db: Session,
    *,
    report_id: int,
    payload: ReportUpdateRequest,
    current_user: User,
) -> ReportItem:
    r = db.get(CommunityReport, report_id)
    if r is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy báo cáo.")
    r.status = payload.status
    if payload.admin_note is not None:
        r.admin_note = payload.admin_note.strip() or None
    r.handled_by = current_user.id
    r.resolved_at = utc_now_naive() if payload.status in {"RESOLVED", "DISMISSED"} else None
    db.commit()
    db.refresh(r)
    user_map = _user_lookup(db, {r.user_id, r.handled_by})
    return _build_report_item(r, user_map)
