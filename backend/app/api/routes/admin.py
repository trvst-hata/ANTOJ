"""Administrator endpoints for listing users and assigning RBAC roles."""

from fastapi import APIRouter, Depends, Path, Query, status
from sqlalchemy.orm import Session

from app.core.security import require_admin_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.admin import (
    AdminUserListResponse,
    AdminUserResponse,
    UpdateUserRoleRequest,
)
from app.services.admin_service import list_users, update_user_role

router = APIRouter(prefix="/api/admin/users", tags=["admin"])


@router.get(
    "",
    response_model=AdminUserListResponse,
    status_code=status.HTTP_200_OK,
    summary="List user accounts for administrators",
)
def admin_list_users(
    search: str | None = Query(default=None, max_length=100),
    role: str | None = Query(default=None, max_length=20),
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin_user),
) -> AdminUserListResponse:
    """Return users filtered by username/email keyword and role (Admin only)."""
    return list_users(db, search=search, role=role)


@router.patch(
    "/{user_id}/role",
    response_model=AdminUserResponse,
    status_code=status.HTTP_200_OK,
    summary="Update a user's role",
)
def admin_update_user_role(
    payload: UpdateUserRoleRequest,
    user_id: int = Path(..., gt=0),
    db: Session = Depends(get_db),
    admin_user: User = Depends(require_admin_user),
) -> AdminUserResponse:
    """Assign ADMIN, SETTER, or STUDENT role to a user (Admin only)."""
    return update_user_role(
        db,
        admin_user=admin_user,
        target_user_id=user_id,
        new_role=payload.role,
    )
