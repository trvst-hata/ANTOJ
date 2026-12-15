"""Administrator user management and RBAC business logic."""

from fastapi import HTTPException, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models.user import User
from app.schemas.admin import AdminUserListResponse, AdminUserResponse


def list_users(
    db: Session,
    *,
    search: str | None = None,
    role: str | None = None,
) -> AdminUserListResponse:
    """List users with optional search by username/email and role filter."""
    filters = []

    if search:
        cleaned = search.strip().lower()
        if cleaned:
            pattern = f"%{cleaned}%"
            filters.append(
                or_(
                    func.lower(User.username).like(pattern),
                    func.lower(User.email).like(pattern),
                )
            )

    if role:
        normalized_role = role.strip().upper()
        if normalized_role == "STUDENT":
            filters.append(func.upper(User.role).in_(["STUDENT", "USER"]))
        elif normalized_role:
            filters.append(func.upper(User.role) == normalized_role)

    users = db.scalars(
        select(User).where(*filters).order_by(User.id.asc())
    ).all()

    return AdminUserListResponse(
        items=[AdminUserResponse.model_validate(u) for u in users],
        total=len(users),
    )


def update_user_role(
    db: Session,
    *,
    admin_user: User,
    target_user_id: int,
    new_role: str,
) -> AdminUserResponse:
    """Update a target user's role while enforcing SUPER_ADMIN > ADMIN > SETTER > STUDENT hierarchy."""
    target_user = db.get(User, target_user_id)
    if target_user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found.",
        )

    actor_role = admin_user.role.strip().upper()
    target_role = target_user.role.strip().upper()
    normalized_new_role = new_role.strip().upper()

    if target_user.id == admin_user.id and normalized_new_role != actor_role:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Administrators cannot downgrade their own role.",
        )

    if target_role == "SUPER_ADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot modify a super administrator account.",
        )

    if target_role == "ADMIN" and actor_role != "SUPER_ADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only super administrators can modify another administrator's role.",
        )

    target_user.role = normalized_new_role
    db.commit()
    db.refresh(target_user)
    return AdminUserResponse.model_validate(target_user)
