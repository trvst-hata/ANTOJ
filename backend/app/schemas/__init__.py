"""Pydantic schemas for authentication, submissions, and queue jobs."""

from app.schemas.auth import LoginRequest, RegisterRequest, TokenResponse, UserResponse
from app.schemas.submission import (
    JudgeJobPayload,
    SubmissionCreateRequest,
    SubmissionCreateResponse,
    SubmissionDetailResponse,
    SubmissionStatus,
    SubmissionVerdict,
    SupportedLanguage,
)

__all__ = [
    "LoginRequest",
    "RegisterRequest",
    "TokenResponse",
    "UserResponse",
    "SupportedLanguage",
    "SubmissionStatus",
    "SubmissionVerdict",
    "SubmissionCreateRequest",
    "SubmissionCreateResponse",
    "SubmissionDetailResponse",
    "JudgeJobPayload",
]
