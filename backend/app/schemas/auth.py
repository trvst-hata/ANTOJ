"""Pydantic schemas for user registration, login, and profile responses."""

from datetime import datetime
import re
from typing import Any

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

from app.core.security import MAX_BCRYPT_PASSWORD_BYTES

USERNAME_PATTERN = re.compile(r"^[a-z0-9._]{3,50}$")
MAX_EMAIL_LENGTH = 100
MIN_PASSWORD_LENGTH = 8


class RegisterRequest(BaseModel):
    """Payload for registering a new standard user account."""

    model_config = ConfigDict(extra="ignore")

    username: str = Field(..., min_length=3, max_length=50)
    email: EmailStr
    password: str = Field(..., min_length=MIN_PASSWORD_LENGTH)

    @field_validator("username", mode="before")
    @classmethod
    def validate_username(cls, value: Any) -> str:
        if not isinstance(value, str):
            raise ValueError("Username must be a string.")
        cleaned = value.strip()
        if not USERNAME_PATTERN.fullmatch(cleaned):
            raise ValueError(
                "Username must be 3-50 characters and contain only lowercase letters, numbers, '.', or '_'."
            )
        return cleaned

    @field_validator("email", mode="after")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        normalized = str(value).strip().lower()
        if len(normalized) > MAX_EMAIL_LENGTH:
            raise ValueError(f"Email must not exceed {MAX_EMAIL_LENGTH} characters.")
        return normalized

    @field_validator("password", mode="after")
    @classmethod
    def validate_password(cls, value: str) -> str:
        # Do not strip leading/trailing spaces: spaces are significant in passwords.
        if not value or not value.strip():
            raise ValueError("Password must not be empty or whitespace only.")
        if (
            len(value) < MIN_PASSWORD_LENGTH
            or not re.search(r"[A-Z]", value)
            or not re.search(r"[a-z]", value)
            or not re.search(r"[0-9]", value)
            or not re.search(r"[^A-Za-z0-9]", value)
        ):
            raise ValueError(
                "Password must be at least 8 characters long and include uppercase, lowercase, digit, and special character."
            )
        if len(value.encode("utf-8")) > MAX_BCRYPT_PASSWORD_BYTES:
            raise ValueError(
                f"Password must not exceed {MAX_BCRYPT_PASSWORD_BYTES} bytes in UTF-8."
            )
        return value


class LoginRequest(BaseModel):
    """Payload for authenticating with username (or email) and password."""

    model_config = ConfigDict(extra="ignore")

    username: str = Field(..., min_length=1, max_length=MAX_EMAIL_LENGTH)
    password: str = Field(..., min_length=1)

    @model_validator(mode="before")
    @classmethod
    def accept_email_alias(cls, data: Any) -> Any:
        if isinstance(data, dict) and "username" not in data and "email" in data:
            return {**data, "username": data["email"]}
        return data

    @field_validator("username", mode="before")
    @classmethod
    def validate_identifier(cls, value: Any) -> str:
        if not isinstance(value, str):
            raise ValueError("Username or email must be a string.")
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Username or email must not be empty.")
        return cleaned

    @field_validator("password", mode="after")
    @classmethod
    def validate_password(cls, value: str) -> str:
        # Preserve whitespace for exact verification against the stored hash.
        if not value or not value.strip():
            raise ValueError("Password must not be empty.")
        return value


class UserResponse(BaseModel):
    """Public user representation (never includes password_hash)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    email: str
    role: str
    rating: int = 0
    max_rating: int = 0
    contests_rated: int = 0
    avatar_url: str | None = None
    display_name: str | None = None
    school: str | None = None
    bio: str | None = None
    created_at: datetime


class TokenResponse(BaseModel):
    """JWT login response containing access_token and basic user profile."""

    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(..., min_length=1, description="Token đặt lại mật khẩu từ email")
    new_password: str = Field(..., min_length=8, max_length=128)


class MessageResponse(BaseModel):
    message: str