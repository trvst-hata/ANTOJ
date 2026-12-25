"""Additional edge-case tests for contest standings and submission window validation."""

from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.routes.submissions import get_redis
from app.core.config import get_settings
from app.core.security import create_access_token
from app.db.base import Base
from app.db.session import get_db
from app.main import create_app
from app.models.problem import Problem
from app.models.user import User


class _DummyRedis:
    def rpush(self, key: str, value: str) -> int:
        return 1

    def publish(self, channel: str, message: str) -> int:
        return 1

    def ping(self) -> bool:
        return True


def _utc_now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


@pytest.fixture()
def contest_env():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    Base.metadata.create_all(bind=engine)
    db = TestingSession()

    app = create_app()
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_redis] = lambda: _DummyRedis()

    with TestClient(app) as client:
        yield client, db, get_settings()

    app.dependency_overrides.clear()
    db.close()
    Base.metadata.drop_all(bind=engine)


def _auth_header(user: User, settings) -> dict[str, str]:
    token = create_access_token(user=user, settings=settings)
    return {"Authorization": f"Bearer {token}"}


def test_empty_contest_standings_and_nonexistent_contest_404(contest_env) -> None:
    client, db, settings = contest_env
    admin = User(username="admin_ec", email="admin_ec@antoj.local", password_hash="h", role="ADMIN")
    db.add(admin)
    db.commit()
    db.refresh(admin)

    now = _utc_now()
    create_res = client.post(
        "/api/contests",
        json={
            "title": "Edge Case Empty Contest",
            "description": "No submissions yet",
            "start_time": (now - timedelta(minutes=10)).isoformat(),
            "end_time": (now + timedelta(hours=1)).isoformat(),
        },
        headers=_auth_header(admin, settings),
    )
    assert create_res.status_code == 201
    contest_id = create_res.json()["id"]

    standings_res = client.get(f"/api/contests/{contest_id}/standings")
    assert standings_res.status_code == 200
    body = standings_res.json()
    assert body["standings"] == []
    assert body["problem_labels"] == []

    missing_res = client.get("/api/contests/999999/standings")
    assert missing_res.status_code == 404


def test_upcoming_contest_rejects_early_submission(contest_env) -> None:
    client, db, settings = contest_env
    admin = User(username="admin_w", email="admin_w@antoj.local", password_hash="h", role="ADMIN")
    student = User(username="student_w", email="student_w@antoj.local", password_hash="h", role="USER")
    prob = Problem(code="WIN1", title="Window Test", description="Desc", difficulty="EASY", is_public=True)
    db.add_all([admin, student, prob])
    db.commit()
    for obj in (admin, student, prob):
        db.refresh(obj)

    now = _utc_now()
    create_res = client.post(
        "/api/contests",
        json={
            "title": "Future Contest",
            "start_time": (now + timedelta(hours=2)).isoformat(),
            "end_time": (now + timedelta(hours=4)).isoformat(),
        },
        headers=_auth_header(admin, settings),
    )
    assert create_res.status_code == 201
    contest_id = create_res.json()["id"]

    attach_res = client.post(
        f"/api/contests/{contest_id}/problems",
        json={"problem_id": prob.id, "label": "A", "points": 100, "order_index": 1},
        headers=_auth_header(admin, settings),
    )
    assert attach_res.status_code == 201

    reg_res = client.post(
        f"/api/contests/{contest_id}/register",
        headers=_auth_header(student, settings),
    )
    assert reg_res.status_code == 201

    submit_res = client.post(
        "/api/submissions",
        json={
            "problem_id": prob.id,
            "contest_id": contest_id,
            "language": "python",
            "source_code": "print(1)",
        },
        headers=_auth_header(student, settings),
    )
    assert submit_res.status_code == 403
