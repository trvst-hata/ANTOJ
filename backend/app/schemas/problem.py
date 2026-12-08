"""Pydantic schemas for problem listing, filtering, and problem detail responses."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict

ProblemDifficulty = Literal["EASY", "MEDIUM", "HARD"]


class ProblemSummaryResponse(BaseModel):
    """Public problem summary returned in problem listing responses."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    title: str
    difficulty: str
    time_limit_ms: int
    memory_limit_mb: int
    is_public: bool
    contest_id: int | None = None
    created_at: datetime


class ProblemListResponse(BaseModel):
    """Paginated list of public programming problems."""

    items: list[ProblemSummaryResponse]
    total: int
    page: int
    page_size: int
    total_pages: int


class SampleTestCaseResponse(BaseModel):
    """Public sample test case exposed on the problem detail view."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    input_data: str
    expected_output: str
    order_index: int


class ProblemDetailResponse(ProblemSummaryResponse):
    """Full problem statement and sample test cases (never includes hidden tests)."""

    description: str
    input_format: str | None = None
    output_format: str | None = None
    constraints: str | None = None
    sample_test_cases: list[SampleTestCaseResponse]
