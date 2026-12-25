"""Integration tests for forgot-password and reset-password API endpoints (ANTOJ-116)."""

from datetime import datetime, timedelta, timezone
import hashlib

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.rate_limit import reset_rate_limits
from app.core.security import hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models.password_reset_token import PasswordResetToken
from app.models.user import User
from app.services.password_reset_service import NEUTRAL_FORGOT_MESSAGE


@pytest.fixture()
def test_db():
    """Create an isolated in-memory SQLite database for each test."""
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
        execution_options={"schema_translate_map": {"dbo": None}},
    )
    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    db: Session = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


@pytest.fixture()
def client(test_db: Session):
    """Return a TestClient wired to the isolated test DB and fresh rate limits."""
    reset_rate_limits()

    def override_get_db():
        try:
            yield test_db
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    reset_rate_limits()


def _create_user(db: Session, email: str = "student@example.com", password: str = "OldPass@123") -> User:
    user = User(
        username="student_01",
        email=email,
        password_hash=hash_password(password),
        role="USER",
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def test_forgot_password_existing_and_non_existing_return_same_neutral_message(
    client: TestClient, test_db: Session, monkeypatch: pytest.MonkeyPatch
):
    sent_emails: list[tuple[str, str]] = []

    def fake_send_email(to_email: str, raw_token: str) -> str:
        sent_emails.append((to_email, raw_token))
        return f"http://localhost:5173/reset-password?token={raw_token}"

    monkeypatch.setattr(
        "app.services.password_reset_service.send_password_reset_email",
        fake_send_email,
    )

    user = _create_user(test_db, email="exists@example.com")

    res_exists = client.post(
        "/api/auth/forgot-password",
        json={"email": "exists@example.com"},
    )
    assert res_exists.status_code == 200
    assert res_exists.json()["message"] == NEUTRAL_FORGOT_MESSAGE
    assert len(sent_emails) == 1
    assert sent_emails[0][0] == "exists@example.com"

    # Kiểm tra token trong DB là hash SHA-256 chứ không phải raw token
    raw_token = sent_emails[0][1]
    token_hash = hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
    record = test_db.scalar(
        select(PasswordResetToken).where(PasswordResetToken.token_hash == token_hash)
    )
    assert record is not None
    assert record.user_id == user.id
    assert record.used_at is None

    res_missing = client.post(
        "/api/auth/forgot-password",
        json={"email": "missing@example.com"},
    )
    assert res_missing.status_code == 200
    assert res_missing.json()["message"] == NEUTRAL_FORGOT_MESSAGE
    # Không gửi email cho tài khoản không tồn tại
    assert len(sent_emails) == 1


def test_reset_password_valid_token_and_reject_reuse(
    client: TestClient, test_db: Session, monkeypatch: pytest.MonkeyPatch
):
    captured: dict[str, str] = {}

    def fake_send_email(to_email: str, raw_token: str) -> str:
        captured["token"] = raw_token
        return f"http://localhost:5173/reset-password?token={raw_token}"

    monkeypatch.setattr(
        "app.services.password_reset_service.send_password_reset_email",
        fake_send_email,
    )

    _create_user(test_db, email="reset@example.com", password="OldPass@123")

    client.post("/api/auth/forgot-password", json={"email": "reset@example.com"})
    raw_token = captured["token"]

    # Lần 1: hợp lệ -> đổi mật khẩu thành công
    res_ok = client.post(
        "/api/auth/reset-password",
        json={"token": raw_token, "new_password": "NewPass@456"},
    )
    assert res_ok.status_code == 200

    # Đăng nhập bằng mật khẩu mới phải thành công
    login_new = client.post(
        "/api/auth/login",
        json={"username": "reset@example.com", "password": "NewPass@456"},
    )
    assert login_new.status_code == 200

    # Lần 2: dùng lại token đã sử dụng -> bị từ chối 400
    res_reuse = client.post(
        "/api/auth/reset-password",
        json={"token": raw_token, "new_password": "AnotherPass@789"},
    )
    assert res_reuse.status_code == 400
    assert "sử dụng" in res_reuse.json()["detail"].lower()


def test_reset_password_rejects_expired_and_invalid_token(
    client: TestClient, test_db: Session
):
    user = _create_user(test_db, email="expired@example.com")
    raw_expired = "expired-demo-token"
    expired_hash = hashlib.sha256(raw_expired.encode("utf-8")).hexdigest()

    record = PasswordResetToken(
        user_id=user.id,
        token_hash=expired_hash,
        expires_at=datetime.now(timezone.utc) - timedelta(minutes=5),
        used_at=None,
    )
    test_db.add(record)
    test_db.commit()

    # Token hết hạn -> 400
    res_expired = client.post(
        "/api/auth/reset-password",
        json={"token": raw_expired, "new_password": "NewPass@456"},
    )
    assert res_expired.status_code == 400
    assert "hết hạn" in res_expired.json()["detail"].lower()

    # Token sai -> 400
    res_invalid = client.post(
        "/api/auth/reset-password",
        json={"token": "totally-invalid-token", "new_password": "NewPass@456"},
    )
    assert res_invalid.status_code == 400
    assert "không hợp lệ" in res_invalid.json()["detail"].lower()


def test_forgot_password_rate_limit(client: TestClient, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(
        "app.services.password_reset_service.send_password_reset_email",
        lambda to_email, raw_token: "",
    )

    for _ in range(3):
        res = client.post(
            "/api/auth/forgot-password",
            json={"email": "spam@example.com"},
        )
        assert res.status_code == 200

    # Lần thứ 4 cùng email -> vượt ngưỡng 3 req / 15 phút -> 429
    res_limited = client.post(
        "/api/auth/forgot-password",
        json={"email": "spam@example.com"},
    )
    assert res_limited.status_code == 429