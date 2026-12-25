"""ORM models for Contests, ContestProblems, and ContestRegistrations (ANTOJ-70)."""

from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, Unicode, UnicodeText, UniqueConstraint, func, text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Contest(Base):
    """Programming contest with start/end window."""

    __tablename__ = "Contests"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(Unicode(200), nullable=False)
    description: Mapped[str | None] = mapped_column(UnicodeText, nullable=True)
    start_time: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    end_time: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    org_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("Organizations.id", ondelete="SET NULL"), nullable=True
    )
    is_rated: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("1")
    )
    rating_calculated_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    password_hash: Mapped[str | None] = mapped_column(Unicode(255), nullable=True)
    created_by: Mapped[int | None] = mapped_column(Integer, ForeignKey("Users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.current_timestamp()
    )


class ContestProblem(Base):
    """Problem assigned to a contest with display label and score points."""

    __tablename__ = "ContestProblems"
    __table_args__ = (
        UniqueConstraint("contest_id", "problem_id", name="UQ_ContestProblems_contest_problem"),
        UniqueConstraint("contest_id", "label", name="UQ_ContestProblems_contest_label"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    contest_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("Contests.id", ondelete="CASCADE"), nullable=False
    )
    problem_id: Mapped[int] = mapped_column(Integer, ForeignKey("Problems.id"), nullable=False)
    label: Mapped[str] = mapped_column(Unicode(10), nullable=False)
    points: Mapped[int] = mapped_column(Integer, nullable=False, default=100)
    order_index: Mapped[int] = mapped_column(Integer, nullable=False, default=1)


class ContestRegistration(Base):
    """User registration record for a contest."""

    __tablename__ = "ContestRegistrations"
    __table_args__ = (
        UniqueConstraint("contest_id", "user_id", name="UQ_ContestRegistrations_contest_user"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    contest_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("Contests.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("Users.id"), nullable=False)
    registered_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.current_timestamp()
    )
