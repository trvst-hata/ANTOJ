"""Unit and integration tests for ANTOJ-24 Admin user management & RBAC APIs."""

from collections.abc import Generator
from dataclasses import replace

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine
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
        app_name="ANTOJ Admin Test API",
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
    app = create_app()
    test_settings = get_test_settings()

    def override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_settings] = lambda: test_settings

    with TestClient(app) as test_client:
        yield test_client

    app.dependency_overrides.clear()


def _seed_users(db_session: Session) -> dict[str, User]:
    admin = User(
        username="admin",
        email="admin@antoj.local",
        password_hash=hash_password("AdminPass@123"),
        role="ADMIN",
    )
    setter = User(
        username="setter01",
        email="setter01@antoj.local",
        password_hash=hash_password("SetterPass@123"),
        role="SETTER",
    )
    student = User(
        username="student01",
        email="student01@antoj.local",
        password_hash=hash_password("StudentPass@123"),
        role="STUDENT",
    )
    legacy_user = User(
        username="legacy_user",
        email="legacy@antoj.local",
        password_hash=hash_password("LegacyPass@123"),
        role="USER",
    )
    db_session.add_all([admin, setter, student, legacy_user])
    db_session.commit()
    return {
        "admin": admin,
        "setter": setter,
        "student": student,
        "legacy": legacy_user,
    }


def test_admin_endpoints_reject_unauthenticated_and_non_admin_users(
    client: TestClient, db_session: Session
) -> None:
    users = _seed_users(db_session)
    test_settings = get_test_settings()

    # Unauthenticated -> 401
    assert client.get("/api/admin/users").status_code == 401
    assert (
        client.patch(
            f"/api/admin/users/{users['student'].id}/role",
            json={"role": "SETTER"},
        ).status_code
        == 401
    )

    # Non-admin (STUDENT & SETTER) -> 403
    for non_admin_key in ("student", "setter"):
        token = create_access_token(user=users[non_admin_key], settings=test_settings)
        headers = {"Authorization": f"Bearer {token}"}
        assert client.get("/api/admin/users", headers=headers).status_code == 403
        assert (
            client.patch(
                f"/api/admin/users/{users['legacy'].id}/role",
                json={"role": "ADMIN"},
                headers=headers,
            ).status_code
            == 403
        )


def test_admin_list_search_filter_and_update_roles_with_safeguards(
    client: TestClient, db_session: Session
) -> None:
    users = _seed_users(db_session)
    test_settings = get_test_settings()
    admin_token = create_access_token(user=users["admin"], settings=test_settings)
    admin_headers = {"Authorization": f"Bearer {admin_token}"}

    # List all users without exposing password_hash
    list_res = client.get("/api/admin/users", headers=admin_headers)
    assert list_res.status_code == 200
    body = list_res.json()
    assert body["total"] == 4
    for item in body["items"]:
        assert "password_hash" not in item

    # Filter STUDENT returns both STUDENT and legacy USER
    student_filter = client.get(
        "/api/admin/users", params={"role": "STUDENT"}, headers=admin_headers
    )
    assert student_filter.status_code == 200
    assert {u["username"] for u in student_filter.json()["items"]} == {
        "student01",
        "legacy_user",
    }

    # Search by keyword
    search_res = client.get(
        "/api/admin/users", params={"search": "setter01"}, headers=admin_headers
    )
    assert search_res.status_code == 200
    assert search_res.json()["total"] == 1
    assert search_res.json()["items"][0]["username"] == "setter01"

    # Admin cannot downgrade themselves
    self_downgrade = client.patch(
        f"/api/admin/users/{users['admin'].id}/role",
        json={"role": "STUDENT"},
        headers=admin_headers,
    )
    assert self_downgrade.status_code == 400

    # Promote student01 to ADMIN -> takes effect immediately
    promote_res = client.patch(
        f"/api/admin/users/{users['student'].id}/role",
        json={"role": "ADMIN"},
        headers=admin_headers,
    )
    assert promote_res.status_code == 200
    assert promote_res.json()["role"] == "ADMIN"

    # Newly promoted admin can access /api/admin/users immediately
    promoted_token = create_access_token(user=users["student"], settings=test_settings)
    assert (
        client.get(
            "/api/admin/users",
            headers={"Authorization": f"Bearer {promoted_token}"},
        ).status_code
        == 200
    )

    # Demote first admin using second admin -> succeeds while >= 2 admins exist
    demote_first = client.patch(
        f"/api/admin/users/{users['admin'].id}/role",
        json={"role": "SETTER"},
        headers={"Authorization": f"Bearer {promoted_token}"},
    )
    assert demote_first.status_code == 200
    assert demote_first.json()["role"] == "SETTER"

    # Former admin immediately loses access (403)
    assert client.get("/api/admin/users", headers=admin_headers).status_code == 403
