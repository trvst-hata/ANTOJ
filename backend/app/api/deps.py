"""Shared API dependencies for role-based authorization."""

from fastapi import Depends, HTTPException, status

from app.core.security import require_bearer_user
from app.models.user import User


def require_admin_or_setter(current_user: User = Depends(require_bearer_user)) -> User:
    """Allow only ADMIN or SETTER accounts to manage problems and test cases."""
    raw_role = getattr(current_user, "role", None)
    role_val = getattr(raw_role, "value", raw_role)
    role_value = str(role_val).lower() if role_val is not None else ""
    if role_value not in {"admin", "super_admin", "setter"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Chỉ tài khoản Admin, Super Admin hoặc Setter mới có quyền quản lý đề bài và Test Case.",
        )
    return current_user


def require_admin(current_user: User = Depends(require_bearer_user)) -> User:
    """Allow only ADMIN or SUPER_ADMIN accounts."""
    raw_role = getattr(current_user, "role", None)
    role_val = getattr(raw_role, "value", raw_role)
    role_value = str(role_val).lower() if role_val is not None else ""
    if role_value not in {"admin", "super_admin"}:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Chỉ tài khoản Admin hoặc Super Admin mới có quyền thực hiện thao tác này.",
        )
    return current_user