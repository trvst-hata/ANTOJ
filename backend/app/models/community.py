"""ORM models for Home announcements (likes/comments), community proposals, and reports."""

from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    Unicode,
    UnicodeText,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Announcement(Base):
    """Rich Markdown/HTML announcement post displayed on the Home feed."""

    __tablename__ = "Announcements"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(Unicode(250), nullable=False)
    content_md: Mapped[str] = mapped_column(UnicodeText, nullable=False)
    tag: Mapped[str] = mapped_column(
        Unicode(50), nullable=False, default="Thông báo", server_default="Thông báo"
    )
    is_pinned: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("0")
    )
    author_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("Users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.current_timestamp()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.current_timestamp()
    )


class AnnouncementLike(Base):
    """One like per user per announcement."""

    __tablename__ = "AnnouncementLikes"
    __table_args__ = (
        UniqueConstraint("announcement_id", "user_id", name="UQ_AnnouncementLikes_ann_user"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    announcement_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("Announcements.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("Users.id", ondelete="CASCADE"), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.current_timestamp()
    )


class AnnouncementComment(Base):
    """Comment on a Home announcement post."""

    __tablename__ = "AnnouncementComments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    announcement_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("Announcements.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("Users.id", ondelete="CASCADE"), nullable=False
    )
    content: Mapped[str] = mapped_column(UnicodeText, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.current_timestamp()
    )


class CommunityProposal(Base):
    """Community submission proposing a Problem, Contest, or Feature Idea."""

    __tablename__ = "CommunityProposals"
    __table_args__ = (
        CheckConstraint(
            "proposal_type IN ('PROBLEM', 'CONTEST', 'IDEA')",
            name="CK_CommunityProposals_type",
        ),
        CheckConstraint(
            "status IN ('PENDING', 'APPROVED', 'REJECTED')",
            name="CK_CommunityProposals_status",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    proposal_type: Mapped[str] = mapped_column(Unicode(20), nullable=False)
    title: Mapped[str] = mapped_column(Unicode(250), nullable=False)
    content_md: Mapped[str] = mapped_column(UnicodeText, nullable=False)
    difficulty: Mapped[str | None] = mapped_column(Unicode(20), nullable=True)
    sample_input: Mapped[str | None] = mapped_column(UnicodeText, nullable=True)
    sample_output: Mapped[str | None] = mapped_column(UnicodeText, nullable=True)
    status: Mapped[str] = mapped_column(
        Unicode(20), nullable=False, default="PENDING", server_default=text("'PENDING'")
    )
    review_note: Mapped[str | None] = mapped_column(Unicode(500), nullable=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("Users.id", ondelete="CASCADE"), nullable=False
    )
    reviewed_by: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("Users.id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.current_timestamp()
    )
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


class CommunityReport(Base):
    """User report for bugs, cheating, or other issues."""

    __tablename__ = "CommunityReports"
    __table_args__ = (
        CheckConstraint(
            "report_type IN ('BUG', 'CHEATING', 'OTHER')",
            name="CK_CommunityReports_type",
        ),
        CheckConstraint(
            "status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'DISMISSED')",
            name="CK_CommunityReports_status",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    report_type: Mapped[str] = mapped_column(Unicode(20), nullable=False)
    title: Mapped[str] = mapped_column(Unicode(250), nullable=False)
    description: Mapped[str] = mapped_column(UnicodeText, nullable=False)
    target_url: Mapped[str | None] = mapped_column(Unicode(500), nullable=True)
    status: Mapped[str] = mapped_column(
        Unicode(20), nullable=False, default="OPEN", server_default=text("'OPEN'")
    )
    admin_note: Mapped[str | None] = mapped_column(Unicode(500), nullable=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("Users.id", ondelete="CASCADE"), nullable=False
    )
    handled_by: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("Users.id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.current_timestamp()
    )
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
