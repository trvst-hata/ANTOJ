"""Password hashing (bcrypt), JWT issuance/verification, and auth dependencies."""

from datetime import datetime, timedelta, timezone
from typing import Any

import bcrypt
from fastapi import Depends, Header, HTTPException, Query, status
import jwt
from jwt import InvalidTokenError
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.db.session import get_db
from app.models.user import User

MAX_BCRYPT_PASSWORD_BYTES = 72
BCRYPT_ROUNDS = 12
ADMIN_ROLES = frozenset({"ADMIN", "SUPER_ADMIN"})


def is_admin_role(role: str | None) -> bool:
    """Return True if the role has administrative privileges (ADMIN or SUPER_ADMIN)."""
    return bool(role and role.strip().upper() in ADMIN_ROLES)


def hash_password(plain_password: str) -> str:
    """Hash a plaintext password using bcrypt with a random per-password salt."""
    password_bytes = plain_password.encode("utf-8")
    if len(password_bytes) > MAX_BCRYPT_PASSWORD_BYTES:
        raise ValueError("Password exceeds maximum bcrypt length of 72 bytes.")
    salt = bcrypt.gensalt(rounds=BCRYPT_ROUNDS)
    return bcrypt.hashpw(password_bytes, salt).decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plaintext password against a stored bcrypt hash safely."""
    if not plain_password or not password_hash:
        return False
    password_bytes = plain_password.encode("utf-8")
    if len(password_bytes) > MAX_BCRYPT_PASSWORD_BYTES:
        return False
    try:
        return bcrypt.checkpw(password_bytes, password_hash.encode("utf-8"))
    except ValueError:
        return False


def create_access_token(
    user: User | None = None,
    *,
    user_id: int | None = None,
    secret_key: str | None = None,
    settings: Settings | None = None,
    expires_delta: timedelta | None = None,
    expires_in_seconds: int | None = None,
    extra_claims: dict[str, Any] | None = None,
) -> str:
    """Create a signed JWT access token for a User ORM instance or explicit user_id."""
    resolved_settings = settings or get_settings()
    resolved_secret = secret_key or resolved_settings.jwt_secret_key

    now = datetime.now(timezone.utc)
    if expires_delta is not None:
        ttl = expires_delta
    elif expires_in_seconds is not None:
        ttl = timedelta(seconds=expires_in_seconds)
    else:
        ttl = timedelta(minutes=resolved_settings.jwt_access_token_expire_minutes)
    exp = now + ttl

    if user is not None:
        resolved_user_id = user.id
        payload: dict[str, Any] = {
            "sub": str(user.id),
            "user_id": user.id,
            "username": user.username,
            "email": user.email,
            "role": user.role,
            "iat": int(now.timestamp()),
            "exp": int(exp.timestamp()),
        }
    elif user_id is not None:
        resolved_user_id = user_id
        payload = {
            "sub": str(resolved_user_id),
            "user_id": resolved_user_id,
            "iat": int(now.timestamp()),
            "exp": int(exp.timestamp()),
        }
    else:
        raise ValueError("Either user or user_id must be provided to create_access_token.")

    if extra_claims:
        payload.update(extra_claims)

    return jwt.encode(
        payload,
        resolved_secret,
        algorithm=resolved_settings.jwt_algorithm,
    )


def decode_hs256_jwt(token: str, secret_key: str) -> dict[str, Any]:
    """Verify and decode an HS256 JWT, raising ValueError on invalid/expired tokens."""
    try:
        payload = jwt.decode(
            token,
            secret_key,
            algorithms=["HS256"],
            leeway=5,
            options={"require": ["sub", "exp"]},
        )
    except InvalidTokenError as exc:
        raise ValueError(str(exc)) from exc
    if not isinstance(payload, dict):
        raise ValueError("Invalid JWT payload")
    return payload


def decode_access_token(token: str, settings: Settings) -> dict[str, Any]:
    """Decode and validate a JWT access token, raising HTTP 401 on any failure."""
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm],
            leeway=5,
            options={"require": ["sub", "exp"]},
        )
    except InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired access token.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    if not isinstance(payload, dict):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid access token payload.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return payload


def _extract_user_id(claims: dict[str, Any]) -> int:
    raw_user_id = claims.get("user_id", claims.get("sub"))
    if raw_user_id is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token missing user identifier.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        user_id = int(raw_user_id)
    except (TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid user identifier in token.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    if user_id <= 0:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid user identifier in token.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user_id


def _resolve_user_from_authorization(
    authorization: str,
    db: Session,
    settings: Settings,
) -> User:
    scheme, _, token = authorization.strip().partition(" ")
    if scheme.lower() != "bearer" or not token.strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Authorization header format. Expected 'Bearer <token>'.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    claims = decode_access_token(token.strip(), settings)
    user_id = _extract_user_id(claims)
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authenticated user not found.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


def require_bearer_user(
    authorization: str | None = Header(default=None, alias="Authorization"),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> User:
    """Strictly require a valid Bearer JWT header without dev fallback."""
    if authorization is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return _resolve_user_from_authorization(authorization, db, settings)


def get_optional_bearer_user(
    authorization: str | None = Header(default=None, alias="Authorization"),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> User | None:
    """Resolve the Bearer JWT user if an Authorization header is present, else None."""
    if authorization is None:
        return None
    return _resolve_user_from_authorization(authorization, db, settings)


def require_admin_user(
    current_user: User = Depends(require_bearer_user),
) -> User:
    """Require an authenticated user with the ADMIN or SUPER_ADMIN role."""
    if not is_admin_role(current_user.role):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin privileges required.",
        )
    return current_user


def get_current_user(
    authorization: str | None = Header(default=None, alias="Authorization"),
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> User:
    """Resolve the authenticated user via Bearer JWT, or explicit standalone dev fallback."""
    if authorization is not None:
        return _resolve_user_from_authorization(authorization, db, settings)

    if not settings.auth_dev_fallback_enabled:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if x_user_id is not None:
        try:
            fallback_user_id = int(x_user_id)
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="X-User-Id header must be a positive integer.",
            ) from exc
        if fallback_user_id <= 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="X-User-Id header must be a positive integer.",
            )
    else:
        fallback_user_id = settings.auth_dev_default_user_id

    user = db.get(User, fallback_user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Fallback user id={fallback_user_id} not found.",
        )
    return user


def get_current_user_or_query_token(
    authorization: str | None = Header(default=None, alias="Authorization"),
    x_user_id: str | None = Header(default=None, alias="X-User-Id"),
    token: str | None = Query(default=None),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> User:
    """Resolve user via Authorization header or ?token= query param (for EventSource SSE)."""
    if authorization is not None:
        return _resolve_user_from_authorization(authorization, db, settings)
    if token is not None and token.strip():
        return _resolve_user_from_authorization(f"Bearer {token.strip()}", db, settings)
    return get_current_user(
        authorization=None,
        x_user_id=x_user_id,
        db=db,
        settings=settings,
    )
