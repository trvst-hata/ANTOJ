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


class LeaderboardUserItem(BaseModel):
    rank: int
    user_id: int
    username: str
    role: str
    rating: int
    max_rating: int
    tier: RatingTierName
    contests_rated: int
    solved_count: int


class LeaderboardResponse(BaseModel):
    items: list[LeaderboardUserItem]
    total: int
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


class UserProfileResponse(BaseModel):
    user_id: int
    username: str
    role: str
    created_at: datetime
    rating: int
    max_rating: int
    tier: RatingTierName
    rank: int
    contests_rated: int
    solved_count: int
    submissions_count: int
    ac_rate: float
    rating_history: list[RatingHistoryItem] = Field(default_factory=list)
    recent_accepted: list[RecentAcceptedItem] = Field(default_factory=list)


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
