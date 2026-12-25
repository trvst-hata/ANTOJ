"""Unit and integration tests for ANTOJ-40 Users & JWT Authentication API."""

from collections.abc import Generator
from dataclasses import replace
from datetime import timedelta

from fastapi.testclient import TestClient
import jwt
import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import Settings, get_settings
from app.core.security import create_access_token, hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import create_app
from app.models.user import User

TEST_JWT_SECRET = "test-only-jwt-secret-key-at-least-32-bytes"


def get_test_settings() -> Settings:
    return replace(
        get_settings(),
        app_name="ANTOJ Test API",
        app_env="testing",
        database_url="sqlite://",
        jwt_secret_key=TEST_JWT_SECRET,
        jwt_algorithm="HS256",
        jwt_access_token_expire_minutes=60,
        cors_origins=("http://localhost:5173",),
        auth_dev_fallback_enabled=False,
    )


@pytest.fixture()
def db_session() -> Generator[Session, None, None]:
    """Provide a fresh isolated in-memory SQLite database session per test."""
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
        future=True,
    )
    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(
        bind=engine, autocommit=False, autoflush=False, expire_on_commit=False
    )
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


@pytest.fixture()
def client(db_session: Session) -> Generator[TestClient, None, None]:
    """Create a FastAPI TestClient wired to the isolated test DB and settings."""
    app = create_app()
    test_settings = get_test_settings()

    def override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_settings] = lambda: test_settings

    with TestClient(app) as test_client:
        yield test_client

    app.dependency_overrides.clear()


def _register_sample_user(
    client: TestClient,
    username: str = "coder_01",
    email: str = "coder01@example.com",
    password: str = "StrongPassword@123",
):
    return client.post(
        "/api/auth/register",
        json={"username": username, "email": email, "password": password},
    )


def test_register_success_hashes_password_and_defaults_role_user(
    client: TestClient, db_session: Session
) -> None:
    response = _register_sample_user(client)
    assert response.status_code == 201
    body = response.json()

    assert body["id"] >= 1
    assert body["username"] == "coder_01"
    assert body["email"] == "coder01@example.com"
    assert body["role"] == "USER"
    assert "created_at" in body
    assert "password" not in body
    assert "password_hash" not in body

    user = db_session.scalar(select(User).where(User.username == "coder_01"))
    assert user is not None
    assert user.password_hash != "StrongPassword@123"
    assert user.password_hash.startswith("$2")


def test_register_same_password_uses_distinct_bcrypt_salts(
    client: TestClient, db_session: Session
) -> None:
    res1 = _register_sample_user(client, "user_one", "one@example.com", "SamePass@2026")
    res2 = _register_sample_user(client, "user_two", "two@example.com", "SamePass@2026")
    assert res1.status_code == 201
    assert res2.status_code == 201

    user1 = db_session.scalar(select(User).where(User.username == "user_one"))
    user2 = db_session.scalar(select(User).where(User.username == "user_two"))
    assert user1 is not None and user2 is not None
    assert user1.password_hash != user2.password_hash


def test_register_ignores_client_supplied_admin_role(
    client: TestClient, db_session: Session
) -> None:
    response = client.post(
        "/api/auth/register",
        json={
            "username": "attacker_user",
            "email": "attacker@example.com",
            "password": "StrongPassword@123",
            "role": "ADMIN",
        },
    )
    assert response.status_code == 201
    assert response.json()["role"] == "USER"

    user = db_session.scalar(select(User).where(User.username == "attacker_user"))
    assert user is not None
    assert user.role == "USER"


def test_register_duplicate_username_returns_409(client: TestClient) -> None:
    assert _register_sample_user(client).status_code == 201

    dup_exact = _register_sample_user(client, "coder_01", "other@example.com")
    assert dup_exact.status_code == 409


def test_register_duplicate_email_returns_409(client: TestClient) -> None:
    assert _register_sample_user(client).status_code == 201

    dup_email = _register_sample_user(client, "coder_02", "CODER01@example.com")
    assert dup_email.status_code == 409


@pytest.mark.parametrize(
    "payload",
    [
        {"email": "a@example.com", "password": "StrongPassword@123"},
        {"username": "coder_03", "password": "StrongPassword@123"},
        {"username": "coder_03", "email": "a@example.com"},
        {"username": "   ", "email": "a@example.com", "password": "StrongPassword@123"},
        {"username": "ab", "email": "a@example.com", "password": "StrongPassword@123"},
        {"username": "u" * 51, "email": "a@example.com", "password": "StrongPassword@123"},
        {"username": "coder 01", "email": "a@example.com", "password": "StrongPassword@123"},
        {"username": "Coder_01", "email": "a@example.com", "password": "StrongPassword@123"},
        {"username": "coder-01", "email": "a@example.com", "password": "StrongPassword@123"},
        {"username": "người_dùng", "email": "a@example.com", "password": "StrongPassword@123"},
        {"username": "coder_03", "email": "not-an-email", "password": "StrongPassword@123"},
        {"username": "coder_03", "email": ("a" * 90) + "@example.com", "password": "StrongPassword@123"},
        {"username": "coder_03", "email": "a@example.com", "password": "123"},
        {"username": "coder_03", "email": "a@example.com", "password": "Aa1!abc"},
        {"username": "coder_03", "email": "a@example.com", "password": "password@123"},
        {"username": "coder_03", "email": "a@example.com", "password": "PASSWORD@123"},
        {"username": "coder_03", "email": "a@example.com", "password": "Password@abc"},
        {"username": "coder_03", "email": "a@example.com", "password": "Password123"},
        {"username": "coder_03", "email": "a@example.com", "password": "      "},
        {"username": "coder_03", "email": "a@example.com", "password": "A" * 73},
    ],
)
def test_register_invalid_payload_returns_422(client: TestClient, payload: dict[str, str]) -> None:
    response = client.post("/api/auth/register", json=payload)
    assert response.status_code == 422


def test_login_with_username_and_email_returns_jwt_and_user(client: TestClient) -> None:
    assert _register_sample_user(client).status_code == 201

    login_username = client.post(
        "/api/auth/login",
        json={"username": "coder_01", "password": "StrongPassword@123"},
    )
    assert login_username.status_code == 200
    data = login_username.json()

    assert data["token_type"] == "bearer"
    assert isinstance(data["access_token"], str) and len(data["access_token"].split(".")) == 3
    assert data["user"]["username"] == "coder_01"
    assert data["user"]["email"] == "coder01@example.com"
    assert data["user"]["role"] == "USER"
    assert "password_hash" not in data["user"]

    claims = jwt.decode(data["access_token"], TEST_JWT_SECRET, algorithms=["HS256"])
    assert claims["user_id"] == data["user"]["id"]
    assert claims["username"] == "coder_01"
    assert claims["role"] == "USER"

    login_email = client.post(
        "/api/auth/login",
        json={"username": "coder01@example.com", "password": "StrongPassword@123"},
    )
    assert login_email.status_code == 200
    assert login_email.json()["user"]["username"] == "coder_01"


def test_login_admin_user_preserves_admin_role(
    client: TestClient, db_session: Session
) -> None:
    admin = User(
        username="admin",
        email="admin@antoj.local",
        password_hash=hash_password("AdminSecret@123"),
        role="ADMIN",
    )
    db_session.add(admin)
    db_session.commit()

    response = client.post(
        "/api/auth/login",
        json={"username": "admin", "password": "AdminSecret@123"},
    )
    assert response.status_code == 200
    assert response.json()["user"]["role"] == "ADMIN"


def test_login_wrong_password_returns_401(client: TestClient) -> None:
    assert _register_sample_user(client).status_code == 201

    response = client.post(
        "/api/auth/login",
        json={"username": "coder_01", "password": "WrongPassword@999"},
    )
    assert response.status_code == 401
    assert "access_token" not in response.json()


def test_login_password_whitespace_is_not_stripped(client: TestClient) -> None:
    assert _register_sample_user(client).status_code == 201

    response = client.post(
        "/api/auth/login",
        json={"username": "coder_01", "password": " StrongPassword@123 "},
    )
    assert response.status_code == 401


def test_login_unknown_user_and_placeholder_hash_return_401(
    client: TestClient, db_session: Session
) -> None:
    missing_res = client.post(
        "/api/auth/login",
        json={"username": "nobody", "password": "AnyPassword@123"},
    )
    assert missing_res.status_code == 401

    seeded = User(
        username="seed_admin",
        email="seed@antoj.local",
        password_hash="$2b$12$placeholderhashforadminaccount",
        role="ADMIN",
    )
    db_session.add(seeded)
    db_session.commit()

    placeholder_res = client.post(
        "/api/auth/login",
        json={"username": "seed_admin", "password": "AnyPassword@123"},
    )
    assert placeholder_res.status_code == 401


def test_login_empty_fields_return_422(client: TestClient) -> None:
    res = client.post("/api/auth/login", json={"username": "", "password": ""})
    assert res.status_code == 422


def test_me_with_valid_bearer_token_returns_user(client: TestClient) -> None:
    assert _register_sample_user(client).status_code == 201
    login_res = client.post(
        "/api/auth/login",
        json={"username": "coder_01", "password": "StrongPassword@123"},
    )
    token = login_res.json()["access_token"]

    me_res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me_res.status_code == 200
    body = me_res.json()
    assert body["username"] == "coder_01"
    assert body["email"] == "coder01@example.com"
    assert body["role"] == "USER"
    assert "password_hash" not in body


def test_me_missing_or_malformed_token_returns_401(client: TestClient) -> None:
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": "Basic abc"}).status_code == 401
    assert client.get("/api/auth/me", headers={"Authorization": "Bearer   "}).status_code == 401
    assert (
        client.get("/api/auth/me", headers={"Authorization": "Bearer not.a.jwt"}).status_code == 401
    )


def test_me_tampered_or_expired_token_returns_401(
    client: TestClient, db_session: Session
) -> None:
    assert _register_sample_user(client).status_code == 201
    user = db_session.scalar(select(User).where(User.username == "coder_01"))
    assert user is not None

    test_settings = get_test_settings()
    expired_token = create_access_token(
        user=user,
        settings=test_settings,
        expires_delta=timedelta(seconds=-10),
    )
    expired_res = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {expired_token}"},
    )
    assert expired_res.status_code == 401

    wrong_secret_settings = Settings(
        **{**test_settings.__dict__, "jwt_secret_key": "different-secret-key-for-tamper-test"}
    )
    tampered_token = create_access_token(user=user, settings=wrong_secret_settings)
    tampered_res = client.get(
        "/api/auth/me",
        headers={"Authorization": f"Bearer {tampered_token}"},
    )
    assert tampered_res.status_code == 401


def _make_google_client(
    db_session: Session,
    *,
    google_client_id: str | None = "test-google-client-id",
    google_client_secret: str | None = "test-google-client-secret",
    google_redirect_uri: str | None = None,
) -> tuple[TestClient, Settings]:
    app = create_app()
    google_settings = replace(
        get_test_settings(),
        google_client_id=google_client_id,
        google_client_secret=google_client_secret,
        google_redirect_uri=google_redirect_uri,
    )

    def override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_settings] = lambda: google_settings
    return TestClient(app), google_settings


def test_google_login_unconfigured_redirects_with_error(db_session: Session) -> None:
    test_client, _ = _make_google_client(
        db_session, google_client_id=None, google_client_secret=None
    )
    with test_client as c:
        res = c.get(
            "/api/auth/google/login",
            headers={"X-Forwarded-Proto": "https", "X-Forwarded-Host": "antoj.io.vn"},
            follow_redirects=False,
        )
    assert res.status_code == 302
    assert res.headers["location"] == "https://antoj.io.vn/login?google_error=not_configured"


def test_google_login_configured_redirects_to_google_with_signed_state(
    db_session: Session,
) -> None:
    from urllib.parse import parse_qs, urlparse
    from app.services.auth_service import verify_google_oauth_state

    test_client, google_settings = _make_google_client(db_session)
    with test_client as c:
        res = c.get(
            "/api/auth/google/login",
            headers={"X-Forwarded-Proto": "https", "X-Forwarded-Host": "antoj.io.vn"},
            follow_redirects=False,
        )
    assert res.status_code == 302
    parsed = urlparse(res.headers["location"])
    assert parsed.scheme == "https"
    assert parsed.netloc == "accounts.google.com"
    qs = parse_qs(parsed.query)
    assert qs["client_id"] == ["test-google-client-id"]
    assert qs["redirect_uri"] == ["https://antoj.io.vn/api/auth/google/callback"]
    assert qs["response_type"] == ["code"]
    assert qs["scope"] == ["openid email profile"]
    state_claims = verify_google_oauth_state(qs["state"][0], google_settings)
    assert state_claims["frontend_origin"] == "https://antoj.io.vn"
    assert state_claims["redirect_uri"] == "https://antoj.io.vn/api/auth/google/callback"


def test_google_callback_creates_new_user_and_issues_jwt(
    db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.services.auth_service import create_google_oauth_state
    import app.api.routes.auth as auth_routes

    monkeypatch.setattr(
        auth_routes,
        "exchange_google_code_for_userinfo",
        lambda **_: {"email": "New.Coder@gmail.com", "email_verified": True},
    )

    test_client, google_settings = _make_google_client(db_session)
    state = create_google_oauth_state(
        google_settings,
        redirect_uri="https://antoj.io.vn/api/auth/google/callback",
        frontend_origin="https://antoj.io.vn",
    )
    with test_client as c:
        res = c.get(
            "/api/auth/google/callback",
            params={"code": "fake-code", "state": state},
            follow_redirects=False,
        )
    assert res.status_code == 302
    location = res.headers["location"]
    assert location.startswith("https://antoj.io.vn/auth/google/callback#token=")
    token = location.split("#token=", 1)[1]
    claims = jwt.decode(token, TEST_JWT_SECRET, algorithms=["HS256"])
    assert claims["email"] == "new.coder@gmail.com"
    assert claims["role"] == "USER"

    created = db_session.scalar(select(User).where(User.email == "new.coder@gmail.com"))
    assert created is not None
    assert created.role == "USER"


def test_google_callback_existing_user_preserves_role(
    db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.services.auth_service import create_google_oauth_state
    import app.api.routes.auth as auth_routes

    admin = User(
        username="boss_admin",
        email="boss@antoj.io.vn",
        password_hash=hash_password("StrongPassword@123"),
        role="SUPER_ADMIN",
        is_active=True,
    )
    db_session.add(admin)
    db_session.commit()

    monkeypatch.setattr(
        auth_routes,
        "exchange_google_code_for_userinfo",
        lambda **_: {"email": "boss@antoj.io.vn", "email_verified": True},
    )

    test_client, google_settings = _make_google_client(db_session)
    state = create_google_oauth_state(
        google_settings,
        redirect_uri="https://antoj.io.vn/api/auth/google/callback",
        frontend_origin="https://antoj.io.vn",
    )
    with test_client as c:
        res = c.get(
            "/api/auth/google/callback",
            params={"code": "fake-code", "state": state},
            follow_redirects=False,
        )
    assert res.status_code == 302
    token = res.headers["location"].split("#token=", 1)[1]
    claims = jwt.decode(token, TEST_JWT_SECRET, algorithms=["HS256"])
    assert claims["role"] == "SUPER_ADMIN"


def test_google_callback_disabled_user_and_invalid_state(
    db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.services.auth_service import create_google_oauth_state
    import app.api.routes.auth as auth_routes

    disabled = User(
        username="locked_user",
        email="locked@antoj.io.vn",
        password_hash=hash_password("StrongPassword@123"),
        role="USER",
        is_active=False,
    )
    db_session.add(disabled)
    db_session.commit()

    monkeypatch.setattr(
        auth_routes,
        "exchange_google_code_for_userinfo",
        lambda **_: {"email": "locked@antoj.io.vn", "email_verified": True},
    )

    test_client, google_settings = _make_google_client(db_session)
    state = create_google_oauth_state(
        google_settings,
        redirect_uri="https://antoj.io.vn/api/auth/google/callback",
        frontend_origin="https://antoj.io.vn",
    )
    with test_client as c:
        res_disabled = c.get(
            "/api/auth/google/callback",
            params={"code": "fake-code", "state": state},
            follow_redirects=False,
        )
        res_bad_state = c.get(
            "/api/auth/google/callback",
            params={"code": "fake-code", "state": "invalid.state.token"},
            headers={"X-Forwarded-Proto": "https", "X-Forwarded-Host": "antoj.io.vn"},
            follow_redirects=False,
        )

    assert res_disabled.status_code == 302
    assert res_disabled.headers["location"] == "https://antoj.io.vn/login?google_error=account_disabled"
    assert res_bad_state.status_code == 302
    assert res_bad_state.headers["location"] == "https://antoj.io.vn/login?google_error=invalid_state"
