"""ORM model for ProblemComments (ANTOJ-120)."""

from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, UnicodeText, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class ProblemComment(Base):
    """Discussion comment or 1-level reply attached to a programming problem."""

    __tablename__ = "ProblemComments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    problem_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("Problems.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("Users.id"), nullable=False
    )
    parent_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("ProblemComments.id"), nullable=True
    )
    content: Mapped[str] = mapped_column(UnicodeText, nullable=False)
    is_pinned: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("0")
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.current_timestamp()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.current_timestamp()
    )
