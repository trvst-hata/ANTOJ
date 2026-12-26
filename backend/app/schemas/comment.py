"""Pydantic schemas for problem comments and 1-level replies."""

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class CommentAuthor(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    role: str


class CommentCreate(BaseModel):
    content: str = Field(..., min_length=1, max_length=5000)
    parent_id: Optional[int] = None


class CommentUpdate(BaseModel):
    content: Optional[str] = Field(default=None, min_length=1, max_length=5000)
    is_pinned: Optional[bool] = None


class CommentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    problem_id: int
    parent_id: Optional[int] = None
    content: str
    is_pinned: bool
    created_at: datetime
    updated_at: datetime
    author: CommentAuthor
    can_edit: bool = False
    can_delete: bool = False
    can_pin: bool = False
    replies: list["CommentResponse"] = Field(default_factory=list)


class CommentListResponse(BaseModel):
    is_locked: bool = False
    lock_reason: Optional[str] = None
    comments: list[CommentResponse] = Field(default_factory=list)


CommentResponse.model_rebuild()