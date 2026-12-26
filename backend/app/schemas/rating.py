"""Pydantic v2 schemas for Rating leaderboard, Home summary, User profile, and Elo calculation."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.contest import ContestSummaryResponse

RatingTierName = Literal[
    "Unrated",
    "Newbie",
    "Pupil",
    "Specialist",
    "Expert",
    "Candidate Master",
    "Master",
    "Grandmaster",
]


LeaderboardSortBy = Literal["rating", "score", "contribution"]


class LeaderboardUserItem(BaseModel):
    rank: int
    user_id: int
    username: str
    role: str
    avatar_url: str | None = None
    display_name: str | None = None
    rating: int
    max_rating: int
    tier: RatingTierName
    contests_rated: int
    solved_count: int
    total_score: float = 0.0
    contribution: int = 0
    rating_rank: int = 0
    score_rank: int = 0
    contribution_rank: int = 0


class LeaderboardResponse(BaseModel):
    items: list[LeaderboardUserItem]
    total: int
    sort_by: LeaderboardSortBy = "rating"
    my_rank: LeaderboardUserItem | None = None


class RatingHistoryItem(BaseModel):
    contest_id: int
    contest_title: str
    rank: int
    old_rating: int
    new_rating: int
    delta: int
    recorded_at: datetime


class RecentAcceptedItem(BaseModel):
    problem_id: int
    problem_code: str
    problem_title: str
    difficulty: str
    accepted_at: datetime


class UserRecentSubmissionItem(BaseModel):
    id: int
    problem_id: int
    problem_code: str
    problem_title: str
    language: str
    verdict: str | None = None
    score: float = 0.0
    max_score: int = 100
    execution_time_ms: int | None = None
    created_at: datetime


class UserProfileUpdateRequest(BaseModel):
    display_name: str | None = Field(default=None, max_length=120)
    school: str | None = Field(default=None, max_length=160)
    bio: str | None = Field(default=None, max_length=1000)
    avatar_url: str | None = Field(default=None, max_length=500000)


class UserProfileResponse(BaseModel):
    user_id: int
    username: str
    role: str
    avatar_url: str | None = None
    display_name: str | None = None
    school: str | None = None
    bio: str | None = None
    created_at: datetime
    rating: int
    max_rating: int
    min_rating: int = 0
    tier: RatingTierName
    rank: int
    contests_rated: int
    solved_count: int
    total_score: float = 0.0
    score_rank: int = 0
    contribution: int = 0
    contribution_rank: int = 0
    submissions_count: int
    ac_rate: float
    submissions_last_year: int = 0
    submission_heatmap: dict[str, int] = Field(default_factory=dict)
    rating_history: list[RatingHistoryItem] = Field(default_factory=list)
    recent_accepted: list[RecentAcceptedItem] = Field(default_factory=list)
    recent_submissions: list[UserRecentSubmissionItem] = Field(default_factory=list)


class HomePlatformStats(BaseModel):
    total_problems: int
    total_users: int
    total_submissions: int
    total_contests: int


class HomeSummaryResponse(BaseModel):
    stats: HomePlatformStats
    top_rated: list[LeaderboardUserItem] = Field(default_factory=list)
    my_rating: LeaderboardUserItem | None = None
    my_recent_history: list[RatingHistoryItem] = Field(default_factory=list)
    recent_contests: list[ContestSummaryResponse] = Field(default_factory=list)


class ContestRatingChangeItem(BaseModel):
    user_id: int
    username: str
    rank: int
    old_rating: int
    new_rating: int
    delta: int


class ContestRatingCalculateResponse(BaseModel):
    contest_id: int
    contest_title: str
    updated_count: int
    calculated_at: datetime
    changes: list[ContestRatingChangeItem] = Field(default_factory=list)
