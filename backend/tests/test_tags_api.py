"""Unit and integration tests for ANTOJ-104 Tags and multi-tag filtering APIs."""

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
from app.models.problem import Problem
from app.models.tag import Tag
from app.models.user import User

TEST_JWT_SECRET = "test-only-jwt-secret-key-at-least-32-bytes"


def get_test_settings() -> Settings:
    return replace(
        get_settings(),
        app_name="ANTOJ Tags Test API",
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
    db_session.add_all([admin, setter, student])
    db_session.commit()
    db_session.refresh(admin)
    db_session.refresh(setter)
    db_session.refresh(student)
    return {"admin": admin, "setter": setter, "student": student}


def _auth_headers(user: User) -> dict[str, str]:
    token = create_access_token(user=user, settings=get_test_settings())
    return {"Authorization": f"Bearer {token}"}


def test_tags_crud_rbac_and_vietnamese_slugify(
    client: TestClient, db_session: Session
) -> None:
    users = _seed_users(db_session)
    admin_headers = _auth_headers(users["admin"])
    setter_headers = _auth_headers(users["setter"])
    student_headers = _auth_headers(users["student"])

    # Anonymous and STUDENT cannot create/update/delete tags
    assert client.post("/api/tags", json={"name": "Mảng"}).status_code == 401
    assert (
        client.post("/api/tags", json={"name": "Mảng"}, headers=student_headers).status_code
        == 403
    )

    # Admin creates tag -> auto-generates Vietnamese slug without accents
    create_res = client.post(
        "/api/tags",
        json={"name": "Quy hoạch động"},
        headers=admin_headers,
    )
    assert create_res.status_code == 201
    tag1 = create_res.json()
    assert tag1["name"] == "Quy hoạch động"
    assert tag1["slug"] == "quy-hoach-dong"

    # Duplicate name or slug returns 409
    dup_res = client.post(
        "/api/tags",
        json={"name": "Quy hoạch động"},
        headers=setter_headers,
    )
    assert dup_res.status_code == 409

    # Public GET /api/tags works without auth
    list_res = client.get("/api/tags")
    assert list_res.status_code == 200
    assert len(list_res.json()) == 1
    assert list_res.json()[0]["slug"] == "quy-hoach-dong"

    # Setter updates tag
    upd_res = client.put(
        f"/api/tags/{tag1['id']}",
        json={"name": "Đồ thị", "slug": "do-thi"},
        headers=setter_headers,
    )
    assert upd_res.status_code == 200
    assert upd_res.json()["name"] == "Đồ thị"
    assert upd_res.json()["slug"] == "do-thi"

    # Student cannot delete tag
    assert (
        client.delete(f"/api/tags/{tag1['id']}", headers=student_headers).status_code
        == 403
    )

    # Admin deletes tag
    del_res = client.delete(f"/api/tags/{tag1['id']}", headers=admin_headers)
    assert del_res.status_code == 200
    assert client.get("/api/tags").json() == []


def test_attach_tags_to_problems_and_multi_tag_filter_no_duplicates(
    client: TestClient, db_session: Session
) -> None:
    users = _seed_users(db_session)
    admin_headers = _auth_headers(users["admin"])

    # Seed 3 tags
    t_dp = Tag(name="Quy hoạch động", slug="quy-hoach-dong")
    t_graph = Tag(name="Đồ thị", slug="do-thi")
    t_array = Tag(name="Mảng", slug="mang")
    db_session.add_all([t_dp, t_graph, t_array])
    db_session.commit()
    db_session.refresh(t_dp)
    db_session.refresh(t_graph)
    db_session.refresh(t_array)

    # Invalid tag_id returns 400
    bad_res = client.post(
        "/api/problems",
        json={
            "code": "BADTAG",
            "title": "Bài lỗi tag",
            "description": "Mô tả.",
            "tag_ids": [9999],
        },
        headers=admin_headers,
    )
    assert bad_res.status_code == 400

    # P1 has BOTH dp and graph tags (tests duplicate prevention)
    p1_res = client.post(
        "/api/problems",
        json={
            "code": "DPGRAPH",
            "title": "Đường đi quy hoạch động",
            "description": "Kết hợp DP và Đồ thị.",
            "difficulty": "HARD",
            "is_public": True,
            "tag_ids": [t_dp.id, t_graph.id],
        },
        headers=admin_headers,
    )
    assert p1_res.status_code == 201
    p1_id = p1_res.json()["id"]
    assert sorted(t["slug"] for t in p1_res.json()["tags"]) == [
        "do-thi",
        "quy-hoach-dong",
    ]

    # P2 has only array tag
    p2_res = client.post(
        "/api/problems",
        json={
            "code": "ARRSUM",
            "title": "Tổng mảng",
            "description": "Tính tổng mảng.",
            "difficulty": "EASY",
            "is_public": True,
            "tag_ids": [t_array.id],
        },
        headers=admin_headers,
    )
    assert p2_res.status_code == 201

    # Multi-tag filter matching P1 on BOTH tags must return P1 ONCE (no duplicates)
    filter_res = client.get("/api/problems", params={"tags": "quy-hoach-dong,do-thi"})
    assert filter_res.status_code == 200
    body = filter_res.json()
    assert body["total"] == 1
    assert [item["code"] for item in body["items"]] == ["DPGRAPH"]

    # Filter matching tags across different problems
    all_res = client.get("/api/problems", params={"tags": "do-thi,mang"})
    assert all_res.status_code == 200
    assert all_res.json()["total"] == 2
    assert {item["code"] for item in all_res.json()["items"]} == {"DPGRAPH", "ARRSUM"}

    # Updating problem tag_ids replaces existing tags
    upd_res = client.put(
        f"/api/problems/{p1_id}",
        json={"tag_ids": [t_array.id]},
        headers=admin_headers,
    )
    assert upd_res.status_code == 200
    assert [t["slug"] for t in upd_res.json()["tags"]] == ["mang"]

    # Old tag filter no longer returns P1
    after_upd = client.get("/api/problems", params={"tags": "quy-hoach-dong"})
    assert after_upd.status_code == 200
    assert after_upd.json()["total"] == 0