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
    language: SupportedLanguage
    status: str
    verdict: SubmissionVerdict | None = None
    created_at: datetime
    queue_name: str


class SubmissionDetailResponse(BaseModel):
    """Detailed submission status and judge metrics returned by GET /api/submissions/{id}."""

    id: int
    submission_id: int
    user_id: int
    problem_id: int
    language: SupportedLanguage
    source_code: str
    status: str
    verdict: SubmissionVerdict | None = None
    execution_time_ms: int | None = None
    memory_kb: int | None = None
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
