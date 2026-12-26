"""SQL Server models and idempotent persistence helpers for the judge worker."""

from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Literal

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UnicodeText,
    create_engine,
    delete,
    func,
    select,
    update,
)
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker

from worker.config import WorkerSettings

ClaimResult = Literal["claimed", "already_completed", "not_found"]


class Base(DeclarativeBase):
    """Declarative base for worker ORM models."""


class Problem(Base):
    __tablename__ = "Problems"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(30), unique=True, nullable=False)
    time_limit_ms: Mapped[int] = mapped_column(Integer, nullable=False, default=1000)
    memory_limit_mb: Mapped[int] = mapped_column(Integer, nullable=False, default=256)
    max_score: Mapped[int] = mapped_column(Integer, nullable=False, default=100)


class TestCase(Base):
    __tablename__ = "TestCases"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    problem_id: Mapped[int] = mapped_column(Integer, ForeignKey("Problems.id"), nullable=False)
    input_data: Mapped[str] = mapped_column(Text, nullable=False)
    expected_output: Mapped[str] = mapped_column(Text, nullable=False)
    is_sample: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    order_index: Mapped[int] = mapped_column(Integer, nullable=False, default=1)


class Submission(Base):
    __tablename__ = "Submissions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(Integer, nullable=False)
    problem_id: Mapped[int] = mapped_column(Integer, ForeignKey("Problems.id"), nullable=False)
    language: Mapped[str] = mapped_column(String(20), nullable=False)
    source_code: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="Pending")
    verdict: Mapped[str | None] = mapped_column(String(10), nullable=True)
    execution_time_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    memory_kb: Mapped[int | None] = mapped_column(Integer, nullable=True)
    score: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    max_score: Mapped[int] = mapped_column(Integer, nullable=False, default=100)
    compile_error: Mapped[str | None] = mapped_column(UnicodeText, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.current_timestamp()
    )


class SubmissionResult(Base):
    __tablename__ = "SubmissionResults"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    submission_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("Submissions.id", ondelete="CASCADE"), nullable=False
    )
    test_case_id: Mapped[int] = mapped_column(Integer, ForeignKey("TestCases.id"), nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False)
    execution_time_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    memory_kb: Mapped[int | None] = mapped_column(Integer, nullable=True)
    actual_output: Mapped[str | None] = mapped_column(Text, nullable=True)


@dataclass(frozen=True)
class TestCaseData:
    """Normalized test case input/output passed to the sandbox runner."""

    test_case_id: int | None
    order_index: int
    input_data: str
    expected_output: str


@dataclass(frozen=True)
class SubmissionJobContext:
    """Authoritative submission, problem limits, and test cases loaded from DB/disk."""

    submission_id: int
    problem_id: int
    problem_code: str
    language: str
    source_code: str
    time_limit_ms: int
    memory_limit_mb: int
    test_cases: list[TestCaseData]
    max_score: int = 100


@dataclass(frozen=True)
class CaseExecutionResult:
    """Single test case verdict and metrics produced by the sandbox."""

    test_case_id: int | None
    order_index: int
    status: str
    execution_time_ms: int
    memory_kb: int
    actual_output: str | None


def create_worker_engine(settings: WorkerSettings) -> Engine:
    uri = settings.sqlalchemy_database_uri
    connect_args: dict[str, object] = {}
    if uri.startswith("sqlite"):
        connect_args["check_same_thread"] = False
    return create_engine(uri, pool_pre_ping=True, future=True, connect_args=connect_args)


def create_session_factory(engine: Engine) -> sessionmaker[Session]:
    return sessionmaker(bind=engine, autocommit=False, autoflush=False, expire_on_commit=False)


def _load_filesystem_testcases(testdata_dir: str | None, problem_code: str) -> list[TestCaseData]:
    if not testdata_dir:
        return []
    problem_dir = Path(testdata_dir) / problem_code
    if not problem_dir.is_dir():
        return []

    cases: list[TestCaseData] = []
    for idx, in_file in enumerate(sorted(problem_dir.glob("*.in")), start=1):
        out_file = in_file.with_suffix(".out")
        if not out_file.is_file():
            continue
        cases.append(
            TestCaseData(
                test_case_id=None,
                order_index=idx,
                input_data=in_file.read_text(encoding="utf-8"),
                expected_output=out_file.read_text(encoding="utf-8"),
            )
        )
    return cases


def claim_submission_for_judging(session: Session, submission_id: int) -> ClaimResult:
    """Idempotently transition a non-Completed submission into 'Judging'."""
    submission = session.get(Submission, submission_id)
    if submission is None:
        return "not_found"
    if submission.status == "Completed" and submission.verdict is not None:
        return "already_completed"

    result = session.execute(
        update(Submission)
        .where(Submission.id == submission_id, Submission.status != "Completed")
        .values(status="Judging")
    )
    session.commit()
    if (result.rowcount or 0) == 0:
        return "already_completed"
    return "claimed"


def load_submission_context(
    session: Session,
    submission_id: int,
    testdata_dir: str | None = None,
) -> SubmissionJobContext | None:
    """Load submission code, problem limits, and test cases from SQL Server (or fallback dir)."""
    submission = session.get(Submission, submission_id)
    if submission is None:
        return None

    problem = session.get(Problem, submission.problem_id)
    if problem is None:
        return None

    rows = session.scalars(
        select(TestCase)
        .where(TestCase.problem_id == problem.id)
        .order_by(TestCase.order_index.asc(), TestCase.id.asc())
    ).all()

    test_cases = [
        TestCaseData(
            test_case_id=row.id,
            order_index=row.order_index,
            input_data=row.input_data,
            expected_output=row.expected_output,
        )
        for row in rows
    ]
    if not test_cases:
        test_cases = _load_filesystem_testcases(testdata_dir, problem.code)

    return SubmissionJobContext(
        submission_id=submission.id,
        problem_id=problem.id,
        problem_code=problem.code,
        language=submission.language,
        source_code=submission.source_code,
        time_limit_ms=problem.time_limit_ms,
        memory_limit_mb=problem.memory_limit_mb,
        test_cases=test_cases,
        max_score=int(problem.max_score or 100),
    )


def save_judge_outcome(
    session: Session,
    submission_id: int,
    status: str,
    verdict: str | None,
    execution_time_ms: int | None,
    memory_kb: int | None,
    case_results: list[CaseExecutionResult],
    compile_error: str | None = None,
    score: float = 0.0,
    max_score: int = 100,
) -> None:
    """Atomically store final submission verdict/metrics, score, CE/RE detail, and per-case results."""
    session.execute(delete(SubmissionResult).where(SubmissionResult.submission_id == submission_id))

    for item in case_results:
        if item.test_case_id is None:
            continue
        truncated_output = (
            item.actual_output[:4096] if item.actual_output is not None else None
        )
        session.add(
            SubmissionResult(
                submission_id=submission_id,
                test_case_id=item.test_case_id,
                status=item.status,
                execution_time_ms=item.execution_time_ms,
                memory_kb=item.memory_kb,
                actual_output=truncated_output,
            )
        )

    session.execute(
        update(Submission)
        .where(Submission.id == submission_id)
        .values(
            status=status,
            verdict=verdict,
            execution_time_ms=execution_time_ms,
            memory_kb=memory_kb,
            score=score,
            max_score=max_score,
            compile_error=compile_error[:4000] if compile_error else None,
        )
    )
    session.commit()


def mark_submission_failed(session: Session, submission_id: int) -> None:
    """Mark a submission as Failed after an unrecoverable worker/infrastructure error."""
    session.execute(
        update(Submission)
        .where(Submission.id == submission_id, Submission.status != "Completed")
        .values(status="Failed")
    )
    session.commit()
