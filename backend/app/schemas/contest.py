"""Pydantic schemas for contests, contest problems, registrations, and leaderboards."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

ScoringMode = Literal["ICPC", "IOI"]


class ContestBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: str | None = None
    start_time: datetime
    end_time: datetime
    scoring_mode: ScoringMode = "ICPC"
    is_public: bool = True

    @field_validator("title")
    @classmethod
    def strip_and_validate_title(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Tiêu đề kỳ thi không được chỉ chứa khoảng trắng.")
        return cleaned


class ContestCreateRequest(ContestBase):
    @model_validator(mode="after")
    def validate_time_range(self) -> "ContestCreateRequest":
        if self.end_time <= self.start_time:
            raise ValueError("end_time phải lớn hơn start_time.")
        return self


class ContestUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None
    start_time: datetime | None = None
    end_time: datetime | None = None
    scoring_mode: ScoringMode | None = None
    is_public: bool | None = None

    @field_validator("title")
    @classmethod
    def strip_and_validate_title(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Tiêu đề kỳ thi không được chỉ chứa khoảng trắng.")
        return cleaned

    @model_validator(mode="after")
    def validate_time_range_if_both_present(self) -> "ContestUpdateRequest":
        if (
            self.start_time is not None
            and self.end_time is not None
            and self.end_time <= self.start_time
        ):
            raise ValueError("end_time phải lớn hơn start_time.")
        return self


class ContestProblemAssignRequest(BaseModel):
    problem_id: int = Field(..., ge=1)
    label: str = Field(..., min_length=1, max_length=10)
    points: int = Field(default=100, ge=0, le=100000)
    order_index: int = Field(default=0, ge=0)

    @field_validator("label")
    @classmethod
    def normalize_label(cls, v: str) -> str:
        cleaned = v.strip().upper()
        if not cleaned:
            raise ValueError("Nhãn bài tập (A, B, C...) không được trống.")
        return cleaned


class ContestProblemResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    contest_id: int
    problem_id: int
    label: str
    points: int
    order_index: int
    problem_code: str | None = None
    problem_title: str | None = None


class ContestSummaryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    description: str | None
    start_time: datetime
    end_time: datetime
    scoring_mode: ScoringMode
    is_public: bool
    created_by: int | None
    created_at: datetime
    registered_count: int = 0
    is_registered: bool = False
    problem_count: int = 0


class ContestDetailResponse(ContestSummaryResponse):
    problems: list[ContestProblemResponse] = []


class ContestRegistrationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    contest_id: int
    user_id: int
    registered_at: datetime
    registered_count: int = 0
    is_registered: bool = True


class ContestProblemStanding(BaseModel):
    problem_id: int
    label: str
    attempts: int = 0
    wrong_attempts_before_ac: int = 0
    solved: bool = False
    solved_at_minutes: int | None = None
    score: int = 0
    penalty: int = 0


class ContestLeaderboardEntry(BaseModel):
    rank: int
    user_id: int
    username: str
    solved_count: int = 0
    total_score: int = 0
    total_penalty: int = 0
    problems: dict[str, ContestProblemStanding] = {}


class ContestLeaderboardResponse(BaseModel):
    contest_id: int
    scoring_mode: ScoringMode
    generated_at: datetime
    entries: list[ContestLeaderboardEntry]