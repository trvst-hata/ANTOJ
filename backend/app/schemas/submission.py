"""Pydantic schemas for code submissions and Redis judge queue payloads."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

SupportedLanguage = Literal["cpp", "python"]
SubmissionStatus = Literal["Pending", "Judging", "Completed", "Failed"]
SubmissionVerdict = Literal["AC", "WA", "TLE", "MLE", "RE", "CE"]


class SubmissionCreateRequest(BaseModel):
    """Payload accepted by POST /api/submissions."""

    problem_id: int = Field(..., gt=0, description="Target problem ID in SQL Server.")
    contest_id: int | None = Field(
        default=None, gt=0, description="Optional contest ID if submitting inside a contest."
    )
    language: SupportedLanguage = Field(
        ..., description="Submission language ('cpp' or 'python')."
    )
    source_code: str = Field(
        ..., min_length=1, description="Non-empty source code to compile and judge."
    )

    @field_validator("source_code")
    @classmethod
    def validate_source_code_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("source_code must not be empty or whitespace only.")
        return value


class SubmissionCreateResponse(BaseModel):
    """Response returned when a submission is accepted and queued."""

    submission_id: int
    user_id: int
    problem_id: int
    contest_id: int | None = None
    language: SupportedLanguage
    status: str
    verdict: SubmissionVerdict | None = None
    created_at: datetime
    queue_name: str


class SubmissionTestResultResponse(BaseModel):
    """Per-test-case execution result returned on submission detail."""

    id: int
    test_case_id: int
    order_index: int
    is_sample: bool
    status: str
    passed: bool
    execution_time_ms: int | None = None
    memory_kb: int | None = None
    input_data: str | None = None
    expected_output: str | None = None
    actual_output: str | None = None


class SubmissionSummaryResponse(BaseModel):
    """Submission history item returned by GET /api/submissions."""

    id: int
    submission_id: int
    problem_id: int
    problem_code: str
    problem_title: str
    language: SupportedLanguage
    status: str
    verdict: SubmissionVerdict | None = None
    execution_time_ms: int | None = None
    memory_kb: int | None = None
    passed_test_cases: int = 0
    total_test_cases: int = 0
    created_at: datetime


class SubmissionListResponse(BaseModel):
    """Paginated list of the current user's submissions."""

    items: list[SubmissionSummaryResponse]
    total: int
    page: int
    page_size: int
    total_pages: int


class SubmissionDetailResponse(BaseModel):
    """Detailed submission status and judge metrics returned by GET /api/submissions/{id}."""

    id: int
    submission_id: int
    user_id: int
    problem_id: int
    problem_code: str = ""
    problem_title: str = ""
    language: SupportedLanguage
    source_code: str
    status: str
    verdict: SubmissionVerdict | None = None
    execution_time_ms: int | None = None
    memory_kb: int | None = None
    compile_error: str | None = None
    passed_test_cases: int = 0
    total_test_cases: int = 0
    test_results: list[SubmissionTestResultResponse] = Field(default_factory=list)
    created_at: datetime


class JudgeJobPayload(BaseModel):
    """JSON job contract pushed to Redis List for the ANTOJ-48 judge worker."""

    submission_id: int
    problem_id: int
    user_id: int
    language: SupportedLanguage
    source_code: str
    time_limit_ms: int
    memory_limit_mb: int
    enqueued_at: datetime
