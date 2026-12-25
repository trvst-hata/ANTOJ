"""Pydantic v2 schemas for Announcements, Community Proposals, and Reports."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

ProposalType = Literal["PROBLEM", "CONTEST", "IDEA"]
ProposalStatus = Literal["PENDING", "APPROVED", "REJECTED"]
ReportType = Literal["BUG", "CHEATING", "OTHER"]
ReportStatus = Literal["OPEN", "IN_PROGRESS", "RESOLVED", "DISMISSED"]


class AnnouncementCreateRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=250)
    content_md: str = Field(..., min_length=1, max_length=50000)
    tag: str = Field(default="Thông báo", min_length=1, max_length=50)
    is_pinned: bool = False


class AnnouncementUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=250)
    content_md: str | None = Field(default=None, min_length=1, max_length=50000)
    tag: str | None = Field(default=None, min_length=1, max_length=50)
    is_pinned: bool | None = None


class AnnouncementCommentCreateRequest(BaseModel):
    content: str = Field(..., min_length=1, max_length=4000)


class AnnouncementCommentItem(BaseModel):
    id: int
    announcement_id: int
    user_id: int
    username: str
    avatar_url: str | None = None
    content: str
    created_at: datetime


class AnnouncementItem(BaseModel):
    id: int
    title: str
    content_md: str
    tag: str
    is_pinned: bool
    author_id: int | None = None
    author_username: str | None = None
    author_avatar_url: str | None = None
    likes_count: int = 0
    comments_count: int = 0
    liked_by_me: bool = False
    created_at: datetime
    updated_at: datetime


class AnnouncementListResponse(BaseModel):
    items: list[AnnouncementItem]
    total: int
    can_manage: bool = False


class AnnouncementLikeToggleResponse(BaseModel):
    announcement_id: int
    likes_count: int
    liked_by_me: bool


class ProposalCreateRequest(BaseModel):
    proposal_type: ProposalType = "PROBLEM"
    title: str = Field(..., min_length=3, max_length=250)
    content_md: str = Field(..., min_length=10, max_length=30000)
    difficulty: str | None = Field(default=None, max_length=20)
    sample_input: str | None = Field(default=None, max_length=10000)
    sample_output: str | None = Field(default=None, max_length=10000)


class ProposalReviewRequest(BaseModel):
    action: Literal["APPROVE", "REJECT"]
    review_note: str | None = Field(default=None, max_length=500)


class ProposalItem(BaseModel):
    id: int
    proposal_type: ProposalType
    title: str
    content_md: str
    difficulty: str | None = None
    sample_input: str | None = None
    sample_output: str | None = None
    status: ProposalStatus
    review_note: str | None = None
    user_id: int
    username: str
    reviewed_by: int | None = None
    reviewer_username: str | None = None
    created_at: datetime
    reviewed_at: datetime | None = None


class ProposalListResponse(BaseModel):
    items: list[ProposalItem]
    total: int
    can_review: bool = False


class ReportCreateRequest(BaseModel):
    report_type: ReportType = "BUG"
    title: str = Field(..., min_length=3, max_length=250)
    description: str = Field(..., min_length=10, max_length=20000)
    target_url: str | None = Field(default=None, max_length=500)


class ReportUpdateRequest(BaseModel):
    status: ReportStatus
    admin_note: str | None = Field(default=None, max_length=500)


class ReportItem(BaseModel):
    id: int
    report_type: ReportType
    title: str
    description: str
    target_url: str | None = None
    status: ReportStatus
    admin_note: str | None = None
    user_id: int
    username: str
    handled_by: int | None = None
    handler_username: str | None = None
    created_at: datetime
    resolved_at: datetime | None = None


class ReportListResponse(BaseModel):
    items: list[ReportItem]
    total: int
    can_manage: bool = False
