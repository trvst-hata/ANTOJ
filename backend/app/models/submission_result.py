"""ORM model for the SubmissionResults table."""

from sqlalchemy import ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class SubmissionResult(Base):
    """Per-test-case execution outcome linked to a submission."""

    __tablename__ = "SubmissionResults"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    submission_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("Submissions.id", ondelete="CASCADE"), nullable=False
    )
    test_case_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("TestCases.id"), nullable=False
    )
    status: Mapped[str] = mapped_column(String(20), nullable=False)
    execution_time_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    memory_kb: Mapped[int | None] = mapped_column(Integer, nullable=True)
    actual_output: Mapped[str | None] = mapped_column(Text, nullable=True)
