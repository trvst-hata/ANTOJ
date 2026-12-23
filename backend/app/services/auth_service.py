"""Authentication, Google OAuth 2.0, and user account business logic."""

from datetime import datetime, timedelta, timezone
import re
import secrets
from typing import Any

from fastapi import HTTPException, status
import httpx
import jwt
from jwt import InvalidTokenError
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.security import hash_password, verify_password
from app.models.user import User
from app.schemas.auth import LoginRequest, RegisterRequest

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo"
GOOGLE_STATE_PURPOSE = "google_oauth_state"
GOOGLE_STATE_TTL_MINUTES = 5


def register_user(db: Session, payload: RegisterRequest) -> User:
    """Create a new user account with a bcrypt-hashed password and default USER role."""
    existing_username = db.scalar(
        select(User.id).where(func.lower(User.username) == payload.username.lower())
    )
    if existing_username is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Username already exists.",
        )

    existing_email = db.scalar(
        select(User.id).where(func.lower(User.email) == payload.email.lower())
    )
    if existing_email is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email already exists.",
        )

    user = User(
        username=payload.username,
        email=payload.email,
        password_hash=hash_password(payload.password),
        role="USER",
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Username or email already exists.",
        ) from exc

    db.refresh(user)
    return user


def authenticate_user(db: Session, payload: LoginRequest) -> User:
    """Validate credentials by username or email and return the matching User."""
    identifier = payload.username.lower()
    user = db.scalar(
        select(User).where(
            or_(
                func.lower(User.username) == identifier,
                func.lower(User.email) == identifier,
            )
        )
    )
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username/email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


def create_google_oauth_state(
    settings: Settings,
    *,
    redirect_uri: str,
    frontend_origin: str,
) -> str:
    """Create a short-lived HS256-signed OAuth state token to prevent CSRF."""
    now = datetime.now(timezone.utc)
    exp = now + timedelta(minutes=GOOGLE_STATE_TTL_MINUTES)
    payload: dict[str, Any] = {
        "purpose": GOOGLE_STATE_PURPOSE,
        "nonce": secrets.token_urlsafe(16),
        "redirect_uri": redirect_uri,
        "frontend_origin": frontend_origin,
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
    }
    return jwt.encode(
        payload,
        settings.jwt_secret_key,
        algorithm=settings.jwt_algorithm,
    )


def verify_google_oauth_state(state: str, settings: Settings) -> dict[str, Any]:
    """Verify and decode a signed Google OAuth state token."""
    try:
        payload = jwt.decode(
            state,
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm],
            options={"require": ["exp"]},
        )
    except InvalidTokenError as exc:
        raise ValueError("Invalid or expired OAuth state.") from exc

    if not isinstance(payload, dict) or payload.get("purpose") != GOOGLE_STATE_PURPOSE:
        raise ValueError("Invalid OAuth state purpose.")
    return payload


def exchange_google_code_for_userinfo(
    *,
    code: str,
    redirect_uri: str,
    settings: Settings,
) -> dict[str, Any]:
    """Exchange a Google OAuth authorization code for verified userinfo claims."""
    if not settings.google_client_id or not settings.google_client_secret:
        raise RuntimeError("Google OAuth is not configured.")

    with httpx.Client(timeout=10.0) as client:
        token_resp = client.post(
            GOOGLE_TOKEN_URL,
            data={
                "code": code,
                "client_id": settings.google_client_id,
                "client_secret": settings.google_client_secret,
                "redirect_uri": redirect_uri,
                "grant_type": "authorization_code",
            },
            headers={"Accept": "application/json"},
        )
        token_resp.raise_for_status()
        token_data = token_resp.json()
        access_token = token_data.get("access_token")
        if not isinstance(access_token, str) or not access_token:
            raise ValueError("Google token response missing access_token.")

        userinfo_resp = client.get(
            GOOGLE_USERINFO_URL,
            headers={
                "Authorization": f"Bearer {access_token}",
                "Accept": "application/json",
            },
        )
        userinfo_resp.raise_for_status()
        userinfo = userinfo_resp.json()

    email = userinfo.get("email")
    email_verified = userinfo.get("email_verified")
    if not isinstance(email, str) or not email.strip() or email_verified is not True:
        raise ValueError("Google account email is missing or not verified.")

    return userinfo


def _generate_unique_username(db: Session, email: str) -> str:
    """Derive a valid unique lowercase username ([a-z0-9._]{3,50}) from an email."""
    local_part = email.split("@", 1)[0].lower()
    cleaned = re.sub(r"[^a-z0-9._]", "_", local_part).strip("._")
    cleaned = re.sub(r"_+", "_", cleaned)
    if len(cleaned) < 3:
        cleaned = f"user_{cleaned}" if cleaned else "google_user"
    base = cleaned[:45]

    candidate = base
    while (
        db.scalar(select(User.id).where(func.lower(User.username) == candidate.lower()))
        is not None
    ):
        suffix = f"{secrets.randbelow(9000) + 1000}"
        candidate = f"{base[:45]}_{suffix}"
    return candidate


def authenticate_or_create_google_user(db: Session, email: str) -> User:
    """Find an existing user by verified Google email (preserving role) or create a new USER."""
    normalized_email = email.strip().lower()
    existing = db.scalar(
        select(User).where(func.lower(User.email) == normalized_email)
    )
    if existing is not None:
        if not existing.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Account is disabled.",
            )
        return existing

    user = User(
        username=_generate_unique_username(db, normalized_email),
        email=normalized_email,
        password_hash=hash_password(secrets.token_urlsafe(32)),
        role="USER",
        is_active=True,
    )
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        user = db.scalar(
            select(User).where(func.lower(User.email) == normalized_email)
        )
        if user is None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Unable to create account from Google login.",
            )
        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Account is disabled.",
            )
        return user

    db.refresh(user)
    return user
