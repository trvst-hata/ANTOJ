"""Pydantic schemas for problem listing, filtering, and problem detail responses."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.tag import TagResponse

ProblemDifficulty = Literal["EASY", "MEDIUM", "HARD"]
ProblemVisibilityFilter = Literal["ALL", "PUBLIC", "HIDDEN"]
UserProblemStatus = Literal["AC", "ATTEMPTED", "UNTRIED"]
ProblemStatusFilter = Literal["ALL", "SOLVED", "ATTEMPTED", "UNSOLVED"]
ProblemSortBy = Literal["id", "code", "title", "difficulty", "ac_rate", "accepted_count"]
SortOrder = Literal["asc", "desc"]


class ProblemSummaryResponse(BaseModel):
    """Public problem summary returned in problem listing responses."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    title: str
    difficulty: str
    time_limit_ms: int
    memory_limit_mb: int
    max_score: int = 100
    is_public: bool
    contest_id: int | None = None
    org_id: int | None = None
    created_at: datetime
    accepted_count: int = 0
    submission_count: int = 0
    acceptance_rate: float = 0.0
    user_status: UserProblemStatus | None = None
    tags: list[TagResponse] = Field(default_factory=list)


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


class ProblemCreateRequest(BaseModel):
    code: str = Field(..., min_length=1, max_length=30)
    title: str = Field(..., min_length=1, max_length=200)
    description: str = Field(..., min_length=1)
    input_format: str | None = None
    output_format: str | None = None
    constraints: str | None = None
    difficulty: ProblemDifficulty = "EASY"
    time_limit_ms: int = Field(1000, gt=0)
    memory_limit_mb: int = Field(256, gt=0)
    max_score: int = Field(100, ge=1, le=10000)
    is_public: bool = True
    contest_id: int | None = None
    tag_ids: list[int] = Field(default_factory=list)


class ProblemUpdateRequest(BaseModel):
    code: str | None = Field(None, min_length=1, max_length=30)
    title: str | None = Field(None, min_length=1, max_length=200)
    description: str | None = Field(None, min_length=1)
    input_format: str | None = None
    output_format: str | None = None
    constraints: str | None = None
    difficulty: ProblemDifficulty | None = None
    time_limit_ms: int | None = Field(None, gt=0)
    memory_limit_mb: int | None = Field(None, gt=0)
    max_score: int | None = Field(None, ge=1, le=10000)
    is_public: bool | None = None
    contest_id: int | None = None
    tag_ids: list[int] | None = None

    @model_validator(mode="before")
    @classmethod
    def reject_null_fields(cls, data):
        if isinstance(data, dict):
            non_nullable = {
                "code",
                "title",
                "description",
                "difficulty",
                "time_limit_ms",
                "memory_limit_mb",
                "max_score",
                "is_public",
            }
            null_keys = sorted(k for k in non_nullable if k in data and data[k] is None)
            if null_keys:
                raise ValueError(
                    f"Các trường không được là null: {', '.join(null_keys)}"
                )
        return data


class ProblemManageResponse(ProblemSummaryResponse):
    description: str
    input_format: str | None = None
    output_format: str | None = None
    constraints: str | None = None
    created_by: int | None = None


class ProblemManageSummaryResponse(ProblemSummaryResponse):
    """Problem summary returned for Admin/Setter management table."""

    created_by: int | None = None
    test_case_count: int = 0
    sample_count: int = 0


class ProblemManageListResponse(BaseModel):
    """Paginated list of all problems (including hidden drafts) for management."""

    items: list[ProblemManageSummaryResponse]
    total: int
    page: int
    page_size: int
    total_pages: int


class TestCaseManageResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    problem_id: int
    input_data: str
    expected_output: str
    is_sample: bool
    order_index: int


class TestCaseUploadResponse(BaseModel):
    uploaded_count: int
    test_cases: list[TestCaseManageResponse]