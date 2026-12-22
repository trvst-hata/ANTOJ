"""Pydantic schemas for authentication, problems, submissions, queue jobs, and admin."""

from app.schemas.admin import AdminUserListResponse, AdminUserResponse, UpdateUserRoleRequest
from app.schemas.auth import LoginRequest, RegisterRequest, TokenResponse, UserResponse
from app.schemas.problem import (
    ProblemDetailResponse,
    ProblemDifficulty,
    ProblemListResponse,
    ProblemSummaryResponse,
    SampleTestCaseResponse,
)
from app.schemas.submission import (
    JudgeJobPayload,
    SubmissionCreateRequest,
    SubmissionCreateResponse,
    SubmissionDetailResponse,
    SubmissionListResponse,
    SubmissionStatus,
    SubmissionSummaryResponse,
    SubmissionTestResultResponse,
    SubmissionVerdict,
    SupportedLanguage,
)

__all__ = [
    "AdminUserListResponse",
    "AdminUserResponse",
    "UpdateUserRoleRequest",
    "LoginRequest",
    "RegisterRequest",
    "TokenResponse",
    "UserResponse",
    "ProblemDifficulty",
    "ProblemSummaryResponse",
    "ProblemListResponse",
    "SampleTestCaseResponse",
    "ProblemDetailResponse",
    "SupportedLanguage",
    "SubmissionStatus",
    "SubmissionVerdict",
    "SubmissionCreateRequest",
    "SubmissionCreateResponse",
    "SubmissionTestResultResponse",
    "SubmissionSummaryResponse",
    "SubmissionListResponse",
    "SubmissionDetailResponse",
    "JudgeJobPayload",
]
