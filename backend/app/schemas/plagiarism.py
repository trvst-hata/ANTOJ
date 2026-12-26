"""Pydantic schemas for admin/setter plagiarism scanning and code comparison."""

from datetime import datetime

from pydantic import BaseModel


class MatchedBlock(BaseModel):
    """Contiguous matched token region between two submissions."""

    start_line_a: int
    end_line_a: int
    start_line_b: int
    end_line_b: int
    token_count: int


class SuspiciousPairOut(BaseModel):
    """Summary of two submissions exceeding the similarity threshold."""

    submission_a_id: int
    submission_b_id: int
    user_a_id: int
    user_b_id: int
    user_a_name: str
    user_b_name: str
    language_a: str
    language_b: str
    verdict_a: str | None = None
    verdict_b: str | None = None
    created_at_a: datetime
    created_at_b: datetime
    similarity_percent: float


class PlagiarismScanOut(BaseModel):
    """Result payload for GET /api/admin/plagiarism/pairs."""

    contest_id: int
    problem_id: int
    threshold: float
    total_submissions: int
    total_pairs_checked: int
    pairs: list[SuspiciousPairOut]


class PlagiarismCompareOut(SuspiciousPairOut):
    """Full side-by-side comparison payload for GET /api/admin/plagiarism/compare."""

    code_a: str
    code_b: str
    matched_blocks: list[MatchedBlock]
