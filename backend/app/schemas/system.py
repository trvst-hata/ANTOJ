"""Pydantic schemas for public judge worker and system status endpoints (ANTOJ-112 / US-20)."""

from pydantic import BaseModel, Field


class CompilerInfo(BaseModel):
    """Supported programming language and compiler/runtime metadata."""

    id: str
    label: str
    compiler: str
    file_extension: str


class SystemStatusResponse(BaseModel):
    """Overall system health, queue metrics, worker heartbeat, and compiler catalog."""

    status: str
    database: str
    redis: str
    worker_online: bool
    worker_last_seen: str | None = None
    worker_hostname: str | None = None
    sandbox_image: str
    queue_length: int = 0
    submissions_24h: int = 0
    supported_languages: list[CompilerInfo] = Field(default_factory=list)
