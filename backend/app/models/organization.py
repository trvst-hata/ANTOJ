"""ORM models for Organizations (Groups/Classes), Courses, Lessons, and Quizzes."""

from datetime import datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Unicode,
    UnicodeText,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class Organization(Base):
    """Group or class organization containing courses, lessons, quizzes, and members."""

    __tablename__ = "Organizations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(Unicode(200), nullable=False)
    description: Mapped[str | None] = mapped_column(UnicodeText, nullable=True)
    is_public: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("1")
    )
    created_by: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("Users.id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.current_timestamp()
    )


class OrganizationMember(Base):
    """Membership record linking a user to an organization with a role."""

    __tablename__ = "OrganizationMembers"
    __table_args__ = (
        UniqueConstraint("org_id", "user_id", name="UQ_OrganizationMembers_org_user"),
        CheckConstraint(
            "role IN ('OWNER', 'INSTRUCTOR', 'MEMBER')",
            name="CK_OrganizationMembers_role",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    org_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("Organizations.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("Users.id", ondelete="CASCADE"), nullable=False
    )
    role: Mapped[str] = mapped_column(String(20), nullable=False, default="MEMBER")
    joined_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.current_timestamp()
    )


class Course(Base):
    """Learning track or course inside an organization."""

    __tablename__ = "Courses"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    org_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("Organizations.id", ondelete="CASCADE"), nullable=True
    )
    title: Mapped[str] = mapped_column(Unicode(200), nullable=False)
    description: Mapped[str | None] = mapped_column(UnicodeText, nullable=True)
    order_index: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_by: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("Users.id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.current_timestamp()
    )


class CourseLesson(Base):
    """Markdown lesson optionally linked to an ANTOJ problem."""

    __tablename__ = "CourseLessons"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    course_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("Courses.id", ondelete="CASCADE"), nullable=False
    )
    title: Mapped[str] = mapped_column(Unicode(200), nullable=False)
    content_md: Mapped[str | None] = mapped_column(UnicodeText, nullable=True)
    problem_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("Problems.id", ondelete="SET NULL"), nullable=True
    )
    order_index: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.current_timestamp()
    )


class Quiz(Base):
    """Multiple-choice auto-graded quiz belonging to an organization."""

    __tablename__ = "Quizzes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    org_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("Organizations.id", ondelete="CASCADE"), nullable=True
    )
    course_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("Courses.id", ondelete="NO ACTION"), nullable=True
    )
    title: Mapped[str] = mapped_column(Unicode(200), nullable=False)
    description: Mapped[str | None] = mapped_column(UnicodeText, nullable=True)
    time_limit_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=15)
    created_by: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("Users.id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.current_timestamp()
    )


class QuizQuestion(Base):
    """Single multiple-choice question belonging to a quiz."""

    __tablename__ = "QuizQuestions"
    __table_args__ = (
        CheckConstraint(
            "correct_option IN ('A', 'B', 'C', 'D')",
            name="CK_QuizQuestions_correct_option",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    quiz_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("Quizzes.id", ondelete="CASCADE"), nullable=False
    )
    question_text: Mapped[str] = mapped_column(UnicodeText, nullable=False)
    option_a: Mapped[str] = mapped_column(Unicode(500), nullable=False)
    option_b: Mapped[str] = mapped_column(Unicode(500), nullable=False)
    option_c: Mapped[str] = mapped_column(Unicode(500), nullable=False)
    option_d: Mapped[str] = mapped_column(Unicode(500), nullable=False)
    correct_option: Mapped[str] = mapped_column(String(1), nullable=False)
    explanation: Mapped[str | None] = mapped_column(UnicodeText, nullable=True)
    order_index: Mapped[int] = mapped_column(Integer, nullable=False, default=1)


class QuizAttempt(Base):
    """Submitted quiz attempt with score and serialized answers."""

    __tablename__ = "QuizAttempts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    quiz_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("Quizzes.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("Users.id", ondelete="CASCADE"), nullable=False
    )
    score: Mapped[int] = mapped_column(Integer, nullable=False)
    total_questions: Mapped[int] = mapped_column(Integer, nullable=False)
    answers_json: Mapped[str] = mapped_column(UnicodeText, nullable=False)
    submitted_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.current_timestamp()
    )


class OrgSetterRequest(Base):
    """Application submitted by a group member to become an internal Setter (INSTRUCTOR)."""

    __tablename__ = "OrgSetterRequests"
    __table_args__ = (
        CheckConstraint(
            "status IN ('PENDING', 'APPROVED', 'REJECTED')",
            name="CK_OrgSetterRequests_status",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    org_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("Organizations.id", ondelete="CASCADE"), nullable=False
    )
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("Users.id", ondelete="CASCADE"), nullable=False
    )
    reason: Mapped[str] = mapped_column(UnicodeText, nullable=False)
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="PENDING")
    review_note: Mapped[str | None] = mapped_column(Unicode(500), nullable=True)
    reviewed_by: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("Users.id"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.current_timestamp()
    )
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
