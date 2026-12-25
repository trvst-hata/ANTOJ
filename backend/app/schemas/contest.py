"""Pydantic schemas for contests, registrations, and ICPC standings (ANTOJ-70)."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

ContestStatus = Literal["UPCOMING", "RUNNING", "ENDED"]
ContestFilterStatus = Literal["ALL", "UPCOMING", "RUNNING", "ENDED"]


class ContestCreateRequest(BaseModel):
    """Payload to create a new contest (Admin/Setter)."""

    title: str = Field(..., min_length=1, max_length=200)
    description: str | None = None
    start_time: datetime
    end_time: datetime
    is_rated: bool = True
    password: str | None = Field(default=None, max_length=100)


class ContestUpdateRequest(BaseModel):
    """Payload to update an existing contest (Admin/Setter)."""

    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None
    start_time: datetime | None = None
    end_time: datetime | None = None
    is_rated: bool | None = None
    password: str | None = Field(default=None, max_length=100)
    clear_password: bool = False


class ContestRegisterRequest(BaseModel):
    """Optional password payload when registering for a password-protected contest."""

    password: str | None = Field(default=None, max_length=100)


class ContestProblemAttachRequest(BaseModel):
    """Payload to attach a problem to a contest."""

    problem_id: int | None = Field(default=None, gt=0)
    problem_code: str | None = Field(default=None, min_length=1, max_length=30)
    label: str = Field(..., min_length=1, max_length=10)
    points: int = Field(default=100, gt=0)
    order_index: int = Field(default=1, ge=1)


class ContestProblemItem(BaseModel):
    """Contest problem entry with contest-specific label and solve stats."""

    id: int
    problem_id: int
    problem_code: str
    title: str
    label: str
    points: int
    order_index: int
    solved_count: int = 0
    my_status: Literal["AC", "WA"] | None = None


class ContestSummaryResponse(BaseModel):
    """Summary returned in contest listing endpoints."""

    id: int
    title: str
    description: str | None = None
    start_time: datetime
    end_time: datetime
    duration_minutes: int
    status: ContestStatus
    participant_count: int = 0
    problem_count: int = 0
    is_registered: bool = False
    org_id: int | None = None
    org_name: str | None = None
    org_code: str | None = None
    can_manage: bool = False
    is_rated: bool = True
    rating_calculated_at: datetime | None = None
    has_password: bool = False
    created_by: int | None = None
    created_at: datetime


class ContestListResponse(BaseModel):
    """List wrapper for contests."""

    items: list[ContestSummaryResponse]
    total: int


class ContestDetailResponse(ContestSummaryResponse):
    """Detailed contest view including assigned problems."""

    problems: list[ContestProblemItem] = Field(default_factory=list)


class ContestRegistrationResponse(BaseModel):
    """Registration confirmation payload."""

    contest_id: int
    user_id: int
    registered_at: datetime
    message: str


class StandingProblemCell(BaseModel):
    """Per-problem status cell in an ICPC leaderboard row."""

    status: Literal["AC", "WA", "NONE"]
    wrong_attempts: int = 0
    time_minutes: int | None = None


class StandingRowResponse(BaseModel):
    """Single contestant row in a contest leaderboard."""

    rank: int
    user_id: int
    username: str
    total_score: int
    solved_count: int
    penalty_minutes: int
    problems: dict[str, StandingProblemCell]


class ContestStandingsResponse(BaseModel):
    """Full leaderboard response for a contest."""

    contest_id: int
    title: str
    status: ContestStatus
    problem_labels: list[str]
    standings: list[StandingRowResponse]
