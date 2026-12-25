"""Pydantic v2 schemas for Organizations, Courses, Lessons, and Quizzes."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.contest import ContestSummaryResponse

OrgRole = Literal["OWNER", "INSTRUCTOR", "MEMBER"]
QuizOption = Literal["A", "B", "C", "D"]
ProblemDifficulty = Literal["EASY", "MEDIUM", "HARD"]
SetterRequestStatus = Literal["PENDING", "APPROVED", "REJECTED"]


class OrganizationCreateRequest(BaseModel):
    code: str = Field(..., min_length=2, max_length=32)
    name: str = Field(..., min_length=2, max_length=200)
    description: str | None = Field(default=None, max_length=4000)
    is_public: bool = True

    @field_validator("code")
    @classmethod
    def normalize_code(cls, value: str) -> str:
        normalized = value.strip().upper()
        if not normalized:
            raise ValueError("Mã nhóm không được để trống.")
        if not all(ch.isalnum() or ch in "-_" for ch in normalized):
            raise ValueError("Mã nhóm chỉ gồm chữ, số, dấu gạch ngang (-) hoặc gạch dưới (_).")
        return normalized

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Tên nhóm không được để trống.")
        return cleaned


class OrganizationSummaryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    name: str
    description: str | None = None
    is_public: bool
    created_by: int | None = None
    created_by_username: str | None = None
    created_at: datetime
    member_count: int = 0
    course_count: int = 0
    quiz_count: int = 0
    problem_count: int = 0
    contest_count: int = 0
    is_member: bool = False
    my_role: OrgRole | None = None


class OrganizationListResponse(BaseModel):
    items: list[OrganizationSummaryResponse]
    total: int


class OrganizationMembershipResponse(BaseModel):
    org_id: int
    user_id: int
    role: OrgRole | None = None
    is_member: bool
    member_count: int


class OrganizationMemberItem(BaseModel):
    user_id: int
    username: str
    role: OrgRole
    joined_at: datetime


class CourseCreateRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    description: str | None = Field(default=None, max_length=4000)
    order_index: int = Field(default=1, ge=1)

    @field_validator("title")
    @classmethod
    def strip_title(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Tên khóa học không được để trống.")
        return cleaned


class LessonCreateRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    content_md: str | None = Field(default=None, max_length=50000)
    problem_id: int | None = Field(default=None, gt=0)
    problem_code: str | None = Field(default=None, max_length=30)
    order_index: int = Field(default=1, ge=1)

    @field_validator("title")
    @classmethod
    def strip_title(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Tên bài học không được để trống.")
        return cleaned


class CourseLessonItem(BaseModel):
    id: int
    course_id: int
    title: str
    content_md: str | None = None
    problem_id: int | None = None
    problem_code: str | None = None
    problem_title: str | None = None
    problem_difficulty: str | None = None
    solved: bool = False
    order_index: int
    created_at: datetime


class CourseDetailItem(BaseModel):
    id: int
    org_id: int | None = None
    org_name: str | None = None
    org_code: str | None = None
    title: str
    description: str | None = None
    order_index: int
    created_at: datetime
    completed_problems: int = 0
    total_problems: int = 0
    lessons: list[CourseLessonItem] = Field(default_factory=list)


class QuizQuestionCreateItem(BaseModel):
    question_text: str = Field(..., min_length=2, max_length=4000)
    option_a: str = Field(..., min_length=1, max_length=500)
    option_b: str = Field(..., min_length=1, max_length=500)
    option_c: str = Field(..., min_length=1, max_length=500)
    option_d: str = Field(..., min_length=1, max_length=500)
    correct_option: QuizOption
    explanation: str | None = Field(default=None, max_length=4000)
    order_index: int | None = Field(default=None, ge=1)


class QuizCreateRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    description: str | None = Field(default=None, max_length=4000)
    course_id: int | None = Field(default=None, gt=0)
    time_limit_minutes: int = Field(default=15, ge=1, le=240)
    questions: list[QuizQuestionCreateItem] = Field(..., min_length=1)

    @field_validator("title")
    @classmethod
    def strip_title(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Tên bài quiz không được để trống.")
        return cleaned


class QuizSummaryItem(BaseModel):
    id: int
    org_id: int | None = None
    org_name: str | None = None
    org_code: str | None = None
    course_id: int | None = None
    title: str
    description: str | None = None
    time_limit_minutes: int
    question_count: int = 0
    my_best_score: int | None = None
    my_attempt_count: int = 0
    created_at: datetime


class QuizQuestionPublicItem(BaseModel):
    """Question returned when taking a quiz (intentionally omits correct_option & explanation)."""

    id: int
    question_text: str
    option_a: str
    option_b: str
    option_c: str
    option_d: str
    order_index: int


class QuizDetailResponse(BaseModel):
    id: int
    org_id: int | None = None
    course_id: int | None = None
    title: str
    description: str | None = None
    time_limit_minutes: int
    created_at: datetime
    questions: list[QuizQuestionPublicItem] = Field(default_factory=list)


class QuizAttemptSubmitRequest(BaseModel):
    # Key: question_id (string or int coerced by Pydantic), Value: "A" | "B" | "C" | "D"
    answers: dict[str, QuizOption] = Field(default_factory=dict)


class QuizQuestionReviewItem(BaseModel):
    question_id: int
    question_text: str
    selected_option: QuizOption | None = None
    correct_option: QuizOption
    is_correct: bool
    explanation: str | None = None


class QuizAttemptResultResponse(BaseModel):
    id: int
    quiz_id: int
    score: int
    total_questions: int
    percentage: float
    submitted_at: datetime
    review: list[QuizQuestionReviewItem] = Field(default_factory=list)


class QuizAttemptHistoryItem(BaseModel):
    id: int
    quiz_id: int
    score: int
    total_questions: int
    percentage: float
    submitted_at: datetime


class OrgTestCaseCreateRequest(BaseModel):
    input_data: str = Field(..., max_length=500000)
    expected_output: str = Field(..., max_length=500000)
    is_sample: bool = False


class OrgProblemCreateRequest(BaseModel):
    code: str = Field(..., min_length=2, max_length=30)
    title: str = Field(..., min_length=2, max_length=200)
    description: str = Field(..., min_length=1, max_length=50000)
    input_format: str | None = None
    output_format: str | None = None
    constraints: str | None = None
    difficulty: ProblemDifficulty = "EASY"
    time_limit_ms: int = Field(default=1000, gt=0)
    memory_limit_mb: int = Field(default=256, gt=0)
    max_score: int = Field(default=100, ge=1, le=10000)
    test_cases: list[OrgTestCaseCreateRequest] = Field(default_factory=list)

    @field_validator("code")
    @classmethod
    def normalize_problem_code(cls, value: str) -> str:
        normalized = value.strip().upper()
        if not normalized:
            raise ValueError("Mã bài tập không được để trống.")
        if not all(ch.isalnum() or ch in "-_" for ch in normalized):
            raise ValueError("Mã bài tập chỉ gồm chữ, số, dấu gạch ngang (-) hoặc gạch dưới (_).")
        return normalized

    @field_validator("title")
    @classmethod
    def strip_problem_title(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Tiêu đề bài tập không được để trống.")
        return cleaned


class OrgProblemItem(BaseModel):
    id: int
    org_id: int
    code: str
    title: str
    difficulty: str
    time_limit_ms: int
    memory_limit_mb: int
    max_score: int = 100
    is_public: bool
    test_case_count: int = 0
    sample_count: int = 0
    solved: bool = False
    created_at: datetime


class OrgContestCreateRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    description: str | None = Field(default=None, max_length=4000)
    start_time: datetime
    end_time: datetime
    is_rated: bool = False
    password: str | None = Field(default=None, max_length=100)
    problem_codes: list[str] = Field(default_factory=list)

    @field_validator("title")
    @classmethod
    def strip_contest_title(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Tiêu đề kỳ thi không được để trống.")
        return cleaned


class OrgSetterRequestCreate(BaseModel):
    reason: str = Field(..., min_length=5, max_length=2000)

    @field_validator("reason")
    @classmethod
    def strip_reason(cls, value: str) -> str:
        cleaned = value.strip()
        if len(cleaned) < 5:
            raise ValueError("Lý do đăng ký cần tối thiểu 5 ký tự.")
        return cleaned


class OrgSetterRequestReview(BaseModel):
    action: Literal["APPROVE", "REJECT"]
    review_note: str | None = Field(default=None, max_length=500)


class OrgSetterRequestItem(BaseModel):
    id: int
    org_id: int
    user_id: int
    username: str
    reason: str
    status: SetterRequestStatus
    review_note: str | None = None
    reviewed_by: int | None = None
    created_at: datetime
    reviewed_at: datetime | None = None


class CourseListResponse(BaseModel):
    items: list[CourseDetailItem]
    total: int
    can_manage: bool = False


class QuizListResponse(BaseModel):
    items: list[QuizSummaryItem]
    total: int
    can_manage: bool = False


class OrganizationDetailResponse(BaseModel):
    id: int
    code: str
    name: str
    description: str | None = None
    is_public: bool
    created_by: int | None = None
    created_by_username: str | None = None
    created_at: datetime
    member_count: int = 0
    is_member: bool = False
    my_role: OrgRole | None = None
    can_manage: bool = False
    is_owner: bool = False
    setter_requests: list[OrgSetterRequestItem] = Field(default_factory=list)
    my_setter_request: OrgSetterRequestItem | None = None
    courses: list[CourseDetailItem] = Field(default_factory=list)
    quizzes: list[QuizSummaryItem] = Field(default_factory=list)
    problems: list[OrgProblemItem] = Field(default_factory=list)
    contests: list[ContestSummaryResponse] = Field(default_factory=list)
    members: list[OrganizationMemberItem] = Field(default_factory=list)
