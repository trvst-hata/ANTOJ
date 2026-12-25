"""CRUD endpoints for discussions and 1-level replies under problems."""

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import get_optional_bearer_user, require_bearer_user
from app.db.session import get_db
from app.models.comment import ProblemComment
from app.models.contest import Contest, ContestProblem
from app.models.problem import Problem
from app.models.user import User
from app.schemas.comment import (
    CommentAuthor,
    CommentCreate,
    CommentListResponse,
    CommentResponse,
    CommentUpdate,
)

router = APIRouter(prefix="/api/problems", tags=["comments"])

LOCK_MESSAGE = "Khu vực thảo luận tạm khóa vì bài tập đang nằm trong kỳ thi đang diễn ra."


def _get_role_str(user: User) -> str:
    raw = getattr(user.role, "value", user.role)
    return str(raw)


def _is_moderator(user: Optional[User]) -> bool:
    if user is None:
        return False
    return _get_role_str(user).lower() in {"admin", "setter", "super_admin"}


def _resolve_problem(
    db: Session, ref: str, current_user: Optional[User] = None
) -> Problem:
    """Tìm đề bài theo id hoặc code (không phân biệt hoa thường), chặn bài ẩn với non-mod."""
    cleaned = ref.strip()
    query = db.query(Problem)
    problem = None
    if cleaned.isdigit():
        problem = query.filter(Problem.id == int(cleaned)).first()
    if problem is None and hasattr(Problem, "code"):
        problem = query.filter(func.lower(Problem.code) == cleaned.lower()).first()
    if problem is None and hasattr(Problem, "slug"):
        problem = query.filter(func.lower(Problem.slug) == cleaned.lower()).first()
    if problem is None or (not problem.is_public and not _is_moderator(current_user)):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy đề bài '{ref}'.",
        )
    return problem


def _is_in_running_contest(db: Session, problem_id: int) -> bool:
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    return (
        db.query(ContestProblem.problem_id)
        .join(Contest, ContestProblem.contest_id == Contest.id)
        .filter(
            ContestProblem.problem_id == problem_id,
            Contest.start_time <= now,
            Contest.end_time >= now,
        )
        .first()
        is not None
    )


def _to_response(
    comment: ProblemComment,
    author: User,
    current_user: Optional[User],
) -> CommentResponse:
    is_owner = current_user is not None and comment.user_id == current_user.id
    is_mod = _is_moderator(current_user)
    return CommentResponse(
        id=comment.id,
        problem_id=comment.problem_id,
        parent_id=comment.parent_id,
        content=comment.content,
        is_pinned=bool(comment.is_pinned),
        created_at=comment.created_at,
        updated_at=comment.updated_at,
        author=CommentAuthor(
            id=author.id,
            username=author.username,
            role=_get_role_str(author),
        ),
        can_edit=is_owner,
        can_delete=is_owner or is_mod,
        can_pin=is_mod and comment.parent_id is None,
        replies=[],
    )


@router.get(
    "/{ref}/comments",
    response_model=CommentListResponse,
    status_code=status.HTTP_200_OK,
    summary="List comments and 1-level replies for a problem",
)
def list_comments(
    ref: str,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_bearer_user),
) -> CommentListResponse:
    problem = _resolve_problem(db, ref, current_user)

    if _is_in_running_contest(db, problem.id):
        return CommentListResponse(
            is_locked=True,
            lock_reason=LOCK_MESSAGE,
            comments=[],
        )

    rows = (
        db.query(ProblemComment, User)
        .join(User, ProblemComment.user_id == User.id)
        .filter(ProblemComment.problem_id == problem.id)
        .order_by(ProblemComment.created_at.asc(), ProblemComment.id.asc())
        .all()
    )

    roots: list[CommentResponse] = []
    replies_by_parent: dict[int, list[CommentResponse]] = {}

    for comment, author in rows:
        item = _to_response(comment, author, current_user)
        if comment.parent_id is None:
            roots.append(item)
        else:
            replies_by_parent.setdefault(comment.parent_id, []).append(item)

    for root in roots:
        root.replies = replies_by_parent.get(root.id, [])

    # Bình luận ghim lên đầu, trong mỗi nhóm sắp mới nhất lên trước
    roots.sort(
        key=lambda c: (1 if c.is_pinned else 0, c.created_at, c.id),
        reverse=True,
    )
    return CommentListResponse(is_locked=False, comments=roots)


@router.post(
    "/{ref}/comments",
    response_model=CommentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a comment or 1-level reply",
)
def create_comment(
    ref: str,
    payload: CommentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> CommentResponse:
    problem = _resolve_problem(db, ref, current_user)

    if _is_in_running_contest(db, problem.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=LOCK_MESSAGE,
        )

    clean_content = payload.content.strip()
    if not clean_content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Nội dung bình luận không được chỉ chứa khoảng trắng.",
        )

    if payload.parent_id is not None:
        parent = (
            db.query(ProblemComment)
            .filter(
                ProblemComment.id == payload.parent_id,
                ProblemComment.problem_id == problem.id,
            )
            .first()
        )
        if not parent:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Không tìm thấy bình luận gốc id={payload.parent_id}.",
            )
        if parent.parent_id is not None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Chỉ hỗ trợ phản hồi 1 cấp.",
            )

    comment = ProblemComment(
        problem_id=problem.id,
        user_id=current_user.id,
        parent_id=payload.parent_id,
        content=clean_content,
        is_pinned=False,
    )
    db.add(comment)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Không thể lưu bình luận do dữ liệu tham chiếu không hợp lệ.",
        )
    db.refresh(comment)
    return _to_response(comment, current_user, current_user)


@router.put(
    "/{ref}/comments/{comment_id}",
    response_model=CommentResponse,
    status_code=status.HTTP_200_OK,
    summary="Update own comment content or pin/unpin (Admin/Setter)",
)
def update_comment(
    ref: str,
    comment_id: int,
    payload: CommentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> CommentResponse:
    problem = _resolve_problem(db, ref, current_user)

    if _is_in_running_contest(db, problem.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=LOCK_MESSAGE,
        )

    comment = (
        db.query(ProblemComment)
        .filter(
            ProblemComment.id == comment_id,
            ProblemComment.problem_id == problem.id,
        )
        .first()
    )
    if not comment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy bình luận id={comment_id}.",
        )

    is_owner = comment.user_id == current_user.id
    is_mod = _is_moderator(current_user)
    fields = payload.model_dump(exclude_unset=True)
    updated = False

    if "content" in fields and fields["content"] is not None:
        if not is_owner:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Bạn chỉ được sửa bình luận của chính mình.",
            )
        clean_content = fields["content"].strip()
        if not clean_content:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Nội dung bình luận không được chỉ chứa khoảng trắng.",
            )
        comment.content = clean_content
        updated = True

    if "is_pinned" in fields and fields["is_pinned"] is not None:
        if not is_mod:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Chỉ Admin/Setter mới được ghim hoặc bỏ ghim bình luận.",
            )
        if comment.parent_id is not None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Chỉ có thể ghim bình luận gốc.",
            )
        comment.is_pinned = bool(fields["is_pinned"])
        updated = True

    if not updated:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Không có dữ liệu hợp lệ để cập nhật.",
        )

    comment.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)
    db.commit()
    db.refresh(comment)

    author = db.query(User).filter(User.id == comment.user_id).first()
    return _to_response(comment, author or current_user, current_user)


@router.delete(
    "/{ref}/comments/{comment_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete a comment (Owner or Admin/Setter)",
)
def delete_comment(
    ref: str,
    comment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_bearer_user),
) -> dict[str, str]:
    problem = _resolve_problem(db, ref, current_user)

    if _is_in_running_contest(db, problem.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=LOCK_MESSAGE,
        )

    comment = (
        db.query(ProblemComment)
        .filter(
            ProblemComment.id == comment_id,
            ProblemComment.problem_id == problem.id,
        )
        .first()
    )
    if not comment:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy bình luận id={comment_id}.",
        )

    is_owner = comment.user_id == current_user.id
    is_mod = _is_moderator(current_user)
    if not (is_owner or is_mod):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn không có quyền xóa bình luận này.",
        )

    # Xóa phản hồi con và flush trước để tránh lỗi khóa ngoại trên SQL Server
    if comment.parent_id is None:
        db.query(ProblemComment).filter(
            ProblemComment.parent_id == comment.id
        ).delete(synchronize_session=False)
        db.flush()

    db.delete(comment)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Không thể xóa bình luận do ràng buộc dữ liệu.",
        )
    return {"message": f"Đã xóa bình luận id={comment_id}."}