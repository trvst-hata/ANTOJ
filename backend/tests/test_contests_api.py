"""Unit and API tests for contests, registration, contest submission lock, and ICPC standings (ANTOJ-70)."""

from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.routes.submissions import get_redis
from app.core.config import get_settings
from app.core.security import create_access_token
from app.db.base import Base
from app.db.session import get_db
from app.main import create_app
from app.models.contest import Contest, ContestProblem, ContestRegistration
from app.models.problem import Problem
from app.models.submission import Submission
from app.models.user import User


class DummyRedis:
    def __init__(self) -> None:
        self.items: list[tuple[str, str]] = []

    def rpush(self, key: str, value: str) -> int:
        self.items.append((key, value))
        return len(self.items)

    def publish(self, channel: str, message: str) -> int:
        self.items.append((channel, message))
        return 1

    def ping(self) -> bool:
        return True


def _utc_now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


@pytest.fixture()
def env():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    Base.metadata.create_all(bind=engine)
    db = TestingSession()
    fake_redis = DummyRedis()

    app = create_app()

    def override_get_db():
        try:
            yield db
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_redis] = lambda: fake_redis

    settings = get_settings()
    with TestClient(app) as client:
        yield client, db, settings, fake_redis

    app.dependency_overrides.clear()
    db.close()
    Base.metadata.drop_all(bind=engine)


def _headers(user: User, settings) -> dict[str, str]:
    token = create_access_token(user=user, settings=settings)
    return {"Authorization": f"Bearer {token}"}


def _seed_users_and_problems(db: Session):
    admin = User(username="admin_c", email="admin_c@antoj.local", password_hash="h", role="ADMIN")
    u1 = User(username="alice", email="alice@antoj.local", password_hash="h", role="USER")
    u2 = User(username="bob", email="bob@antoj.local", password_hash="h", role="USER")
    p1 = Problem(code="PA", title="Bài A", description="Mô tả A", difficulty="EASY", is_public=True)
    p2 = Problem(code="PB", title="Bài B", description="Mô tả B", difficulty="MEDIUM", is_public=True)
    db.add_all([admin, u1, u2, p1, p2])
    db.commit()
    for obj in (admin, u1, u2, p1, p2):
        db.refresh(obj)
    return admin, u1, u2, p1, p2


def test_contest_crud_rbac_registration_and_submission_lock(env) -> None:
    client, db, settings, _redis = env
    admin, u1, _u2, p1, p2 = _seed_users_and_problems(db)
    now = _utc_now()

    # Normal user cannot create contest
    denied = client.post(
        "/api/contests",
        json={
            "title": "Nope",
            "start_time": (now - timedelta(minutes=10)).isoformat(),
            "end_time": (now + timedelta(minutes=60)).isoformat(),
        },
        headers=_headers(u1, settings),
    )
    assert denied.status_code == 403

    # Admin creates RUNNING, UPCOMING, and ENDED contests
    run_res = client.post(
        "/api/contests",
        json={
            "title": "Running Contest",
            "description": "Đang diễn ra",
            "start_time": (now - timedelta(minutes=30)).isoformat() + "Z",
            "end_time": (now + timedelta(minutes=90)).isoformat() + "Z",
        },
        headers=_headers(admin, settings),
    )
    assert run_res.status_code == 201
    running_id = run_res.json()["id"]
    assert run_res.json()["status"] == "RUNNING"

    up_res = client.post(
        "/api/contests",
        json={
            "title": "Upcoming Contest",
            "start_time": (now + timedelta(hours=2)).isoformat(),
            "end_time": (now + timedelta(hours=4)).isoformat(),
        },
        headers=_headers(admin, settings),
    )
    assert up_res.status_code == 201
    upcoming_id = up_res.json()["id"]
    assert up_res.json()["status"] == "UPCOMING"

    end_res = client.post(
        "/api/contests",
        json={
            "title": "Ended Contest",
            "start_time": (now - timedelta(hours=5)).isoformat(),
            "end_time": (now - timedelta(hours=2)).isoformat(),
        },
        headers=_headers(admin, settings),
    )
    assert end_res.status_code == 201
    ended_id = end_res.json()["id"]
    assert end_res.json()["status"] == "ENDED"

    # Invalid window rejected
    bad_window = client.post(
        "/api/contests",
        json={
            "title": "Bad Window",
            "start_time": (now + timedelta(hours=2)).isoformat(),
            "end_time": (now + timedelta(hours=1)).isoformat(),
        },
        headers=_headers(admin, settings),
    )
    assert bad_window.status_code == 400

    # Filter contests by status
    assert [c["id"] for c in client.get("/api/contests", params={"status": "RUNNING"}).json()["items"]] == [running_id]
    assert [c["id"] for c in client.get("/api/contests", params={"status": "UPCOMING"}).json()["items"]] == [upcoming_id]
    assert [c["id"] for c in client.get("/api/contests", params={"status": "ENDED"}).json()["items"]] == [ended_id]

    # Attach problem to running, upcoming, ended contests
    for cid in (running_id, upcoming_id, ended_id):
        attach = client.post(
            f"/api/contests/{cid}/problems",
            json={"problem_code": p1.code, "label": "A", "points": 100, "order_index": 1},
            headers=_headers(admin, settings),
        )
        assert attach.status_code == 201

    # Duplicate label rejected
    dup_attach = client.post(
        f"/api/contests/{running_id}/problems",
        json={"problem_code": p2.code, "label": "A", "points": 200, "order_index": 2},
        headers=_headers(admin, settings),
    )
    assert dup_attach.status_code == 409

    # Registration rules
    assert client.post(f"/api/contests/{ended_id}/register", headers=_headers(u1, settings)).status_code == 400
    assert client.post(f"/api/contests/{running_id}/register", headers=_headers(u1, settings)).status_code == 201
    assert client.post(f"/api/contests/{running_id}/register", headers=_headers(u1, settings)).status_code == 409
    assert client.post(f"/api/contests/{upcoming_id}/register", headers=_headers(u1, settings)).status_code == 201

    # Submission lock rules
    # 1. Problem not in contest -> 400
    assert client.post(
        "/api/submissions",
        json={"problem_id": p2.id, "contest_id": running_id, "language": "python", "source_code": "print(1)"},
        headers=_headers(u1, settings),
    ).status_code == 400

    # 2. Upcoming contest -> 403
    assert client.post(
        "/api/submissions",
        json={"problem_id": p1.id, "contest_id": upcoming_id, "language": "python", "source_code": "print(1)"},
        headers=_headers(u1, settings),
    ).status_code == 403

    # 3. Running contest + registered -> 201
    ok_sub = client.post(
        "/api/submissions",
        json={"problem_id": p1.id, "contest_id": running_id, "language": "python", "source_code": "print(1)"},
        headers=_headers(u1, settings),
    )
    assert ok_sub.status_code == 201
    assert ok_sub.json()["contest_id"] == running_id

    # 4. Unregistered user submitting to running contest -> 403
    assert client.post(
        "/api/submissions",
        json={"problem_id": p1.id, "contest_id": running_id, "language": "python", "source_code": "print(1)"},
        headers=_headers(admin, settings),
    ).status_code == 403

    # Remove problem and verify detail reflects it
    del_prob = client.delete(
        f"/api/contests/{running_id}/problems/{p1.id}",
        headers=_headers(admin, settings),
    )
    assert del_prob.status_code == 200
    assert client.get(f"/api/contests/{running_id}").json()["problem_count"] == 0


def test_icpc_standings_penalty_and_ranking(env) -> None:
    client, db, _settings, _redis = env
    admin, alice, bob, p1, p2 = _seed_users_and_problems(db)

    start = _utc_now() - timedelta(minutes=60)
    end = _utc_now() + timedelta(minutes=60)
    contest = Contest(
        title="ICPC Test",
        start_time=start,
        end_time=end,
        created_by=admin.id,
    )
    db.add(contest)
    db.flush()

    db.add_all(
        [
            ContestProblem(contest_id=contest.id, problem_id=p1.id, label="A", points=100, order_index=1),
            ContestProblem(contest_id=contest.id, problem_id=p2.id, label="B", points=200, order_index=2),
            ContestRegistration(contest_id=contest.id, user_id=alice.id),
            ContestRegistration(contest_id=contest.id, user_id=bob.id),
        ]
    )
    # Alice: A -> CE (ignored!), WA (+20p), AC at +15m => penalty 15+20=35; B -> AC at +40m => total 300, penalty 75
    # Bob:   A -> AC at +10m; B -> AC at +20m => total 300, penalty 30 (ranks #1 ahead of Alice!)
    # Post-AC submission by Alice on A must be ignored.
    db.add_all(
        [
            Submission(user_id=alice.id, problem_id=p1.id, contest_id=contest.id, language="cpp", source_code="bad", status="Completed", verdict="CE", created_at=start + timedelta(minutes=5)),
            Submission(user_id=alice.id, problem_id=p1.id, contest_id=contest.id, language="cpp", source_code="wa", status="Completed", verdict="WA", created_at=start + timedelta(minutes=10)),
            Submission(user_id=alice.id, problem_id=p1.id, contest_id=contest.id, language="cpp", source_code="ac", status="Completed", verdict="AC", created_at=start + timedelta(minutes=15)),
            Submission(user_id=alice.id, problem_id=p1.id, contest_id=contest.id, language="cpp", source_code="wa2", status="Completed", verdict="WA", created_at=start + timedelta(minutes=18)),
            Submission(user_id=alice.id, problem_id=p2.id, contest_id=contest.id, language="cpp", source_code="ac", status="Completed", verdict="AC", created_at=start + timedelta(minutes=40)),
            Submission(user_id=bob.id, problem_id=p1.id, contest_id=contest.id, language="python", source_code="ac", status="Completed", verdict="AC", created_at=start + timedelta(minutes=10)),
            Submission(user_id=bob.id, problem_id=p2.id, contest_id=contest.id, language="python", source_code="ac", status="Completed", verdict="AC", created_at=start + timedelta(minutes=20)),
        ]
    )
    db.commit()

    res = client.get(f"/api/contests/{contest.id}/standings")
    assert res.status_code == 200
    data = res.json()
    assert data["problem_labels"] == ["A", "B"]
    assert len(data["standings"]) == 2

    first, second = data["standings"]
    assert first["rank"] == 1 and first["username"] == "bob"
    assert first["total_score"] == 300
    assert first["penalty_minutes"] == 30

    assert second["rank"] == 2 and second["username"] == "alice"
    assert second["total_score"] == 300
    assert second["penalty_minutes"] == 75
    assert second["problems"]["A"]["wrong_attempts"] == 1
    assert second["problems"]["A"]["time_minutes"] == 15
