"""Pydantic schemas for Admin user management and role assignment."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, field_validator

AssignableRole = Literal["ADMIN", "SETTER", "STUDENT"]
ALLOWED_ASSIGNABLE_ROLES = {"ADMIN", "SETTER", "STUDENT"}


class AdminUserResponse(BaseModel):
    """Public user record exposed to administrators (excludes password_hash)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    email: str
    role: str
    is_active: bool
    created_at: datetime


class AdminUserListResponse(BaseModel):
    """Filtered list of user accounts for admin management."""

    items: list[AdminUserResponse]
    total: int


class UpdateUserRoleRequest(BaseModel):
    """Payload to update a user's RBAC role."""

    model_config = ConfigDict(extra="ignore")

    role: AssignableRole

    @field_validator("role", mode="before")
    @classmethod
    def normalize_role(cls, value: Any) -> str:
        if not isinstance(value, str):
            raise ValueError("Role must be a string.")
        normalized = value.strip().upper()
        if normalized not in ALLOWED_ASSIGNABLE_ROLES:
            raise ValueError("Role must be one of: ADMIN, SETTER, STUDENT.")
        return normalized
