"""ORM model for the Submissions table (ANTOJ-47)."""

from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text, UnicodeText, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Submission(Base):
    """Code submission record persisted in SQL Server and processed by the judge worker."""

    __tablename__ = "Submissions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("Users.id"), nullable=False)
    problem_id: Mapped[int] = mapped_column(Integer, ForeignKey("Problems.id"), nullable=False)
    contest_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("Contests.id"), nullable=True)
    language: Mapped[str] = mapped_column(String(20), nullable=False)
    source_code: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="Pending")
    verdict: Mapped[str | None] = mapped_column(String(10), nullable=True)
    execution_time_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    memory_kb: Mapped[int | None] = mapped_column(Integer, nullable=True)
    compile_error: Mapped[str | None] = mapped_column(UnicodeText, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.current_timestamp()
    )
