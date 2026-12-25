"""Business logic for forgot-password and reset-password flows."""

from datetime import datetime, timedelta, timezone
import hashlib
import secrets

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import hash_password  # đổi thành tên hàm hash mật khẩu trong dự án của bạn nếu khác
from app.models.password_reset_token import PasswordResetToken
from app.models.user import User
from app.services.email_service import send_password_reset_email

NEUTRAL_FORGOT_MESSAGE = (
    "Nếu email tồn tại trong hệ thống, chúng tôi đã gửi liên kết đặt lại mật khẩu."
)


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def request_password_reset(db: Session, email: str) -> str:
    """Create a hashed reset token and send email if the user exists."""
    normalized_email = email.strip().lower()
    user = db.scalar(select(User).where(User.email == normalized_email))

    # Luôn trả thông báo trung tính để không lộ email có tồn tại hay không
    if not user or not user.is_active:
        return NEUTRAL_FORGOT_MESSAGE

    settings = get_settings()
    raw_token = secrets.token_urlsafe(32)
    token_hash = _hash_token(raw_token)
    expires_at = _utc_now() + timedelta(minutes=settings.password_reset_expire_minutes)

    reset_record = PasswordResetToken(
        user_id=user.id,
        token_hash=token_hash,
        expires_at=expires_at,
        used_at=None,
    )
    db.add(reset_record)
    db.commit()

    send_password_reset_email(user.email, raw_token)
    return NEUTRAL_FORGOT_MESSAGE


def reset_password(db: Session, raw_token: str, new_password: str) -> str:
    """Validate token (exists, unused, unexpired), update password, and mark token used."""
    token_hash = _hash_token(raw_token.strip())
    record = db.scalar(
        select(PasswordResetToken).where(PasswordResetToken.token_hash == token_hash)
    )

    if not record:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Liên kết đặt lại mật khẩu không hợp lệ.",
        )

    if record.used_at is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Liên kết đặt lại mật khẩu đã được sử dụng.",
        )

    now = _utc_now()
    expires_at = record.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if expires_at <= now:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Liên kết đặt lại mật khẩu đã hết hạn.",
        )

    user = db.get(User, record.user_id)
    if not user or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Tài khoản không tồn tại hoặc đã bị khóa.",
        )

    user.password_hash = hash_password(new_password)
    record.used_at = now
    db.commit()

    return "Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới."