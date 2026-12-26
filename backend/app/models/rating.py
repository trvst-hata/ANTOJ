"""ORM model for RatingHistory (Codeforces-style Elo contest rating changes)."""

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class RatingHistory(Base):
    """Recorded rating change for a user after a rated contest."""

    __tablename__ = "RatingHistory"
    __table_args__ = (
        UniqueConstraint("contest_id", "user_id", name="UQ_RatingHistory_contest_user"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("Users.id", ondelete="CASCADE"), nullable=False
    )
    contest_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("Contests.id", ondelete="CASCADE"), nullable=False
    )
    rank: Mapped[int] = mapped_column(Integer, nullable=False)
    old_rating: Mapped[int] = mapped_column(Integer, nullable=False)
    new_rating: Mapped[int] = mapped_column(Integer, nullable=False)
    delta: Mapped[int] = mapped_column(Integer, nullable=False)
    recorded_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.current_timestamp()
    )
