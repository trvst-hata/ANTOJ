"""Community endpoints: rich Announcements, Proposals (Problem/Contest/Idea), and Reports."""

from fastapi import APIRouter, Depends, Path, Query, status
from sqlalchemy.orm import Session

from app.api.deps import require_admin, require_admin_or_setter
from app.core.security import get_optional_bearer_user, require_bearer_user
from app.db.session import get_db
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
from app.services.community_service import (
    create_announcement,
    create_announcement_comment,
    create_proposal,
    create_report,
    delete_announcement,
    list_announcement_comments,
    list_announcements,
    list_proposals,
    list_reports,
    review_proposal,
    toggle_announcement_like,
    update_announcement,
    update_report,
)

router = APIRouter(tags=["community"])


# --- Announcements ---


@router.get("/api/announcements", response_model=AnnouncementListResponse)
def read_announcements(
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_bearer_user),
) -> AnnouncementListResponse:
    return list_announcements(db, current_user=current_user)


@router.post("/api/announcements", response_model=AnnouncementItem, status_code=status.HTTP_201_CREATED)
def create_announcement_endpoint(
    payload: AnnouncementCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin_or_setter),
) -> AnnouncementItem:
    return create_announcement(db, payload=payload, current_user=current_user)


@router.put("/api/announcements/{announcement_id}", response_model=AnnouncementItem)
def update_announcement_endpoint(
    payload: AnnouncementUpdateRequest,
    announcement_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin_or_setter),
) -> AnnouncementItem:
    return update_announcement(db, announcement_id=announcement_id, payload=payload)


@router.delete("/api/announcements/{announcement_id}")
def delete_announcement_endpoint(
    announcement_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin_or_setter),
) -> dict[str, str]:
    return delete_announcement(db, announcement_id=announcement_id)


@router.post("/api/announcements/{announcement_id}/like", response_model=AnnouncementLikeToggleResponse)
def toggle_like_endpoint(
    announcement_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> AnnouncementLikeToggleResponse:
    return toggle_announcement_like(db, announcement_id=announcement_id, current_user=current_user)


@router.get("/api/announcements/{announcement_id}/comments", response_model=list[AnnouncementCommentItem])
def read_announcement_comments_endpoint(
    announcement_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
) -> list[AnnouncementCommentItem]:
    return list_announcement_comments(db, announcement_id=announcement_id)


@router.post(
    "/api/announcements/{announcement_id}/comments",
    response_model=AnnouncementCommentItem,
    status_code=status.HTTP_201_CREATED,
)
def create_announcement_comment_endpoint(
    payload: AnnouncementCommentCreateRequest,
    announcement_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> AnnouncementCommentItem:
    return create_announcement_comment(
        db,
        announcement_id=announcement_id,
        payload=payload,
        current_user=current_user,
    )


# --- Community Proposals ---


@router.get("/api/proposals", response_model=ProposalListResponse)
def read_proposals_endpoint(
    proposal_type: str | None = Query(default=None, alias="type"),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_bearer_user),
) -> ProposalListResponse:
    return list_proposals(db, proposal_type=proposal_type, current_user=current_user)


@router.post("/api/proposals", response_model=ProposalItem, status_code=status.HTTP_201_CREATED)
def create_proposal_endpoint(
    payload: ProposalCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> ProposalItem:
    return create_proposal(db, payload=payload, current_user=current_user)


@router.post("/api/proposals/{proposal_id}/review", response_model=ProposalItem)
def review_proposal_endpoint(
    payload: ProposalReviewRequest,
    proposal_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin_or_setter),
) -> ProposalItem:
    return review_proposal(db, proposal_id=proposal_id, payload=payload, current_user=current_user)


# --- Community Reports ---


@router.get("/api/reports", response_model=ReportListResponse)
def read_reports_endpoint(
    report_type: str | None = Query(default=None, alias="type"),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> ReportListResponse:
    return list_reports(db, report_type=report_type, current_user=current_user)


@router.post("/api/reports", response_model=ReportItem, status_code=status.HTTP_201_CREATED)
def create_report_endpoint(
    payload: ReportCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> ReportItem:
    return create_report(db, payload=payload, current_user=current_user)


@router.patch("/api/reports/{report_id}", response_model=ReportItem)
def update_report_endpoint(
    payload: ReportUpdateRequest,
    report_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
) -> ReportItem:
    return update_report(db, report_id=report_id, payload=payload, current_user=current_user)
