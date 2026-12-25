"""Tests for sliding JWT refresh, clock-skew leeway, and Google OAuth proxy/status hardening."""

from datetime import timedelta
from urllib.parse import parse_qs, urlparse

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import Settings, get_settings
from app.core.security import create_access_token, decode_access_token
from app.db.base import Base
from app.db.session import get_db
from app.main import create_app
from app.models.user import User


def _make_settings(
    *,
    google_client_id: str | None = None,
    google_client_secret: str | None = None,
    google_redirect_uri: str | None = None,
    frontend_url: str | None = None,
    expire_minutes: int = 10080,
) -> Settings:
    return Settings(
        app_name="ANTOJ Test",
        app_env="testing",
        database_url="sqlite://",
        db_server="localhost",
        db_port=1433,
        db_name="ANTOJ",
        db_user="sa",
        db_password="",
        db_driver="ODBC Driver 18 for SQL Server",
        db_trust_server_certificate=True,
        redis_url=None,
        redis_host="localhost",
        redis_port=6379,
        redis_db=0,
        redis_password=None,
        judge_queue_key="antoj:test:queue",
        jwt_secret_key="test-secret-key-with-at-least-32-bytes-length!!",
        jwt_algorithm="HS256",
        jwt_access_token_expire_minutes=expire_minutes,
        cors_origins=("http://localhost:5173",),
        auth_dev_fallback_enabled=False,
        auth_dev_default_user_id=1,
        max_source_code_bytes=65536,
        google_client_id=google_client_id,
        google_client_secret=google_client_secret,
        google_redirect_uri=google_redirect_uri,
        frontend_url=frontend_url,
    )


@pytest.fixture()
def auth_test_db():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)
    Base.metadata.create_all(bind=engine)
    db = TestingSession()
    yield db
    db.close()
    Base.metadata.drop_all(bind=engine)


def test_jwt_refresh_endpoint_and_disabled_user(auth_test_db) -> None:
    db = auth_test_db
    settings = _make_settings()
    active_user = User(username="active_u", email="active@antoj.local", password_hash="h", role="USER", is_active=True)
    disabled_user = User(username="disabled_u", email="disabled@antoj.local", password_hash="h", role="USER", is_active=False)
    db.add_all([active_user, disabled_user])
    db.commit()

    app = create_app()
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_settings] = lambda: settings

    with TestClient(app) as client:
        # Missing token -> 401
        assert client.post("/api/auth/refresh").status_code == 401

        # Expired token -> 401
        expired = create_access_token(
            user=active_user,
            settings=settings,
            expires_delta=timedelta(seconds=-120),
        )
        assert (
            client.post(
                "/api/auth/refresh",
                headers={"Authorization": f"Bearer {expired}"},
            ).status_code
            == 401
        )

        # Disabled user -> 403
        disabled_tok = create_access_token(user=disabled_user, settings=settings)
        assert (
            client.post(
                "/api/auth/refresh",
                headers={"Authorization": f"Bearer {disabled_tok}"},
            ).status_code
            == 403
        )

        # Valid token -> 200 with fresh token extending expiration
        short_tok = create_access_token(
            user=active_user,
            settings=settings,
            expires_delta=timedelta(minutes=5),
        )
        res = client.post(
            "/api/auth/refresh",
            headers={"Authorization": f"Bearer {short_tok}"},
        )
        assert res.status_code == 200
        body = res.json()
        assert body["token_type"] == "bearer"
        assert body["user"]["username"] == "active_u"

        old_exp = decode_access_token(short_tok, settings)["exp"]
        new_exp = decode_access_token(body["access_token"], settings)["exp"]
        assert new_exp > old_exp + 3600


def test_decode_access_token_leeway() -> None:
    settings = _make_settings()
    # Slightly past expiry (2s) is tolerated by 5s clock-skew leeway
    slightly_expired = create_access_token(
        user_id=1,
        settings=settings,
        expires_delta=timedelta(seconds=-2),
    )
    claims = decode_access_token(slightly_expired, settings)
    assert claims["user_id"] == 1

    # Expired by 120s raises HTTP 401
    really_expired = create_access_token(
        user_id=1,
        settings=settings,
        expires_delta=timedelta(seconds=-120),
    )
    with pytest.raises(Exception) as exc_info:
        decode_access_token(really_expired, settings)
    assert getattr(exc_info.value, "status_code", None) == 401


def test_google_status_endpoint() -> None:
    app_off = create_app()
    app_off.dependency_overrides[get_settings] = lambda: _make_settings()
    with TestClient(app_off) as client:
        res = client.get("/api/auth/google/status")
        assert res.status_code == 200
        assert res.json()["enabled"] is False
        assert res.json()["redirect_uri"].endswith("/api/auth/google/callback")

    app_on = create_app()
    app_on.dependency_overrides[get_settings] = lambda: _make_settings(
        google_client_id="cid-123",
        google_client_secret="secret-xyz",
        google_redirect_uri="https://antoj.io.vn/api/auth/google/callback",
    )
    with TestClient(app_on) as client:
        res = client.get("/api/auth/google/status")
        assert res.status_code == 200
        data = res.json()
        assert data["enabled"] is True
        assert data["redirect_uri"] == "https://antoj.io.vn/api/auth/google/callback"
        assert "secret-xyz" not in res.text


def test_google_oauth_proxy_origin_and_user_roles(auth_test_db, monkeypatch) -> None:
    db = auth_test_db
    admin = User(username="admin_g", email="admin@antoj.local", password_hash="h", role="ADMIN", is_active=True)
    disabled = User(username="ban_g", email="banned@antoj.local", password_hash="h", role="USER", is_active=False)
    db.add_all([admin, disabled])
    db.commit()

    settings = _make_settings(
        google_client_id="cid-123",
        google_client_secret="secret-xyz",
        google_redirect_uri="https://antoj.io.vn/api/auth/google/callback",
    )
    app = create_app()
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_settings] = lambda: settings

    with TestClient(app) as client:
        # Without x-forwarded-host, falls back to GOOGLE_REDIRECT_URI origin (not 127.0.0.1:8000!)
        login_res = client.get("/api/auth/google/login", follow_redirects=False)
        assert login_res.status_code == 302
        qs = parse_qs(urlparse(login_res.headers["location"]).query)
        state = qs["state"][0]
        assert qs["redirect_uri"][0] == "https://antoj.io.vn/api/auth/google/callback"

        # 1. New Google email -> creates USER and redirects to antoj.io.vn/auth/google/callback#token=...
        monkeypatch.setattr(
            "app.api.routes.auth.exchange_google_code_for_userinfo",
            lambda **kwargs: {"email": "newbie@gmail.com", "email_verified": True},
        )
        cb_new = client.get(
            f"/api/auth/google/callback?code=ok&state={state}",
            follow_redirects=False,
        )
        assert cb_new.status_code == 302
        loc = cb_new.headers["location"]
        assert loc.startswith("https://antoj.io.vn/auth/google/callback#token=")
        token = loc.split("#token=", 1)[1]
        claims = decode_access_token(token, settings)
        assert claims["email"] == "newbie@gmail.com"
        assert claims["role"] == "USER"

        # 2. Existing ADMIN email -> preserves ADMIN role
        monkeypatch.setattr(
            "app.api.routes.auth.exchange_google_code_for_userinfo",
            lambda **kwargs: {"email": "admin@antoj.local", "email_verified": True},
        )
        cb_admin = client.get(
            f"/api/auth/google/callback?code=ok&state={state}",
            follow_redirects=False,
        )
        admin_tok = cb_admin.headers["location"].split("#token=", 1)[1]
        assert decode_access_token(admin_tok, settings)["role"] == "ADMIN"

        # 3. Disabled user -> redirects with account_disabled
        monkeypatch.setattr(
            "app.api.routes.auth.exchange_google_code_for_userinfo",
            lambda **kwargs: {"email": "banned@antoj.local", "email_verified": True},
        )
        cb_ban = client.get(
            f"/api/auth/google/callback?code=ok&state={state}",
            follow_redirects=False,
        )
        assert cb_ban.headers["location"] == "https://antoj.io.vn/login?google_error=account_disabled"

        # 4. Forwarded headers respected when present
        login_xfwd = client.get(
            "/api/auth/google/login",
            headers={"x-forwarded-proto": "https", "x-forwarded-host": "antoj.io.vn"},
            follow_redirects=False,
        )
        assert login_xfwd.status_code == 302
        qs_xfwd = parse_qs(urlparse(login_xfwd.headers["location"]).query)
        assert qs_xfwd["redirect_uri"][0] == "https://antoj.io.vn/api/auth/google/callback"

        # 5. Invalid state -> redirects with invalid_state
        cb_bad = client.get(
            "/api/auth/google/callback?code=ok&state=not-a-valid-state",
            follow_redirects=False,
        )
        assert cb_bad.headers["location"] == "https://antoj.io.vn/login?google_error=invalid_state"
