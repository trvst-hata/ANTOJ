"""CRUD endpoints for algorithm category tags."""

import re
import unicodedata

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import require_admin_or_setter
from app.db.session import get_db
from app.models.tag import Tag
from app.models.user import User
from app.schemas.tag import TagCreate, TagResponse, TagUpdate

router = APIRouter(prefix="/api/tags", tags=["tags"])


def _slugify(text: str) -> str:
    """Chuyển tên tiếng Việt có dấu thành slug không dấu (ví dụ: 'Quy hoạch động' -> 'quy-hoach-dong')."""
    normalized = unicodedata.normalize("NFKD", text.strip().lower())
    no_accent = "".join(ch for ch in normalized if not unicodedata.combining(ch))
    no_accent = no_accent.replace("đ", "d")
    slug = re.sub(r"[^a-z0-9]+", "-", no_accent).strip("-")
    return slug


@router.get(
    "",
    response_model=list[TagResponse],
    status_code=status.HTTP_200_OK,
    summary="List all algorithm tags",
)
def list_tags(db: Session = Depends(get_db)) -> list[Tag]:
    return db.query(Tag).order_by(Tag.name.asc(), Tag.id.asc()).all()


@router.post(
    "",
    response_model=TagResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new tag (Admin/Setter)",
)
def create_tag(
    payload: TagCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin_or_setter),
) -> Tag:
    clean_name = payload.name.strip()
    if not clean_name:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tên Tag không được chỉ chứa khoảng trắng.",
        )

    clean_slug = _slugify(payload.slug) if payload.slug and payload.slug.strip() else _slugify(clean_name)
    if not clean_slug:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Không thể tạo slug hợp lệ từ tên Tag.",
        )

    tag = Tag(name=clean_name, slug=clean_slug)
    db.add(tag)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Tag '{clean_name}' hoặc slug '{clean_slug}' đã tồn tại.",
        )
    db.refresh(tag)
    return tag


@router.put(
    "/{tag_id}",
    response_model=TagResponse,
    status_code=status.HTTP_200_OK,
    summary="Update a tag (Admin/Setter)",
)
def update_tag(
    tag_id: int,
    payload: TagUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin_or_setter),
) -> Tag:
    tag = db.query(Tag).filter(Tag.id == tag_id).first()
    if not tag:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy Tag với id={tag_id}.",
        )

    if payload.name is not None:
        clean_name = payload.name.strip()
        if not clean_name:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Tên Tag không được chỉ chứa khoảng trắng.",
            )
        tag.name = clean_name

    if payload.slug is not None:
        clean_slug = _slugify(payload.slug)
        if not clean_slug:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Slug không hợp lệ.",
            )
        tag.slug = clean_slug

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Tên hoặc slug Tag đã tồn tại ở Tag khác.",
        )
    db.refresh(tag)
    return tag


@router.delete(
    "/{tag_id}",
    status_code=status.HTTP_200_OK,
    summary="Delete a tag (Admin/Setter)",
)
def delete_tag(
    tag_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin_or_setter),
) -> dict[str, str]:
    tag = db.query(Tag).filter(Tag.id == tag_id).first()
    if not tag:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Không tìm thấy Tag với id={tag_id}.",
        )

    db.delete(tag)
    db.commit()
    return {"message": f"Đã xóa Tag id={tag_id}."}