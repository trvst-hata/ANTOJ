"""API tests for GET /api/system/status and expanded submission languages (ANTOJ-112 / US-20)."""

from datetime import datetime, timezone
import json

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
from app.models.submission import Submission
from app.models.user import User


class StatusFakeRedis:
    def __init__(self, heartbeat: dict | None = None, queue_items: list[str] | None = None) -> None:
        self.heartbeat = heartbeat
        self.queue_items = list(queue_items or [])

    def ping(self) -> bool:
        return True

    def llen(self, _key: str) -> int:
        return len(self.queue_items)

    def get(self, key: str) -> str | None:
        if key == "antoj:worker:heartbeat" and self.heartbeat is not None:
            return json.dumps(self.heartbeat)
        return None

    def rpush(self, _key: str, value: str) -> int:
        self.queue_items.append(value)
        return len(self.queue_items)

    def publish(self, channel: str, message: str) -> int:
        return 1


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
    fake_redis = StatusFakeRedis()

    app = create_app()
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_redis] = lambda: fake_redis

    settings = get_settings()
    user = User(username="lang_u", email="lang_u@antoj.local", password_hash="h", role="USER")
    prob = Problem(code="TESTL", title="Test Lang", description="D", difficulty="EASY", is_public=True)
    db.add_all([user, prob])
    db.commit()
    db.refresh(user)
    db.refresh(prob)
    token = create_access_token(user=user, settings=settings)

    with TestClient(app) as client:
        yield client, db, fake_redis, prob, {"Authorization": f"Bearer {token}"}

    app.dependency_overrides.clear()
    db.close()
    Base.metadata.drop_all(bind=engine)


def test_system_status_worker_offline_and_online(env) -> None:
    client, db, fake_redis, prob, _headers = env

    # Worker offline initially
    r_off = client.get("/api/system/status")
    assert r_off.status_code == 200
    body_off = r_off.json()
    assert body_off["status"] == "ok"
    assert body_off["worker_online"] is False
    assert body_off["queue_length"] == 0
    assert {lang["id"] for lang in body_off["supported_languages"]} == {
        "c", "cpp", "python", "java", "javascript"
    }

    # Add 2 submissions in last 24h, queue item, and worker heartbeat
    db.add_all([
        Submission(user_id=1, problem_id=prob.id, language="c", source_code="int main(){}", status="Pending", created_at=datetime.now(timezone.utc).replace(tzinfo=None)),
        Submission(user_id=1, problem_id=prob.id, language="java", source_code="class Main{}", status="Pending", created_at=datetime.now(timezone.utc).replace(tzinfo=None)),
    ])
    db.commit()
    fake_redis.queue_items.append('{"submission_id": 1}')
    fake_redis.heartbeat = {
        "hostname": "judge-01",
        "sandbox_image": "antoj-judge-sandbox:latest",
        "updated_at": "2026-12-24T01:00:00+00:00",
    }

    r_on = client.get("/api/system/status")
    assert r_on.status_code == 200
    body_on = r_on.json()
    assert body_on["worker_online"] is True
    assert body_on["worker_hostname"] == "judge-01"
    assert body_on["queue_length"] == 1
    assert body_on["submissions_24h"] == 2


def test_submit_accepts_c_java_and_javascript(env) -> None:
    client, _db, _fake_redis, prob, headers = env
    for lang, code in [
        ("c", "#include <stdio.h>\nint main(){return 0;}"),
        ("java", "public class Main { public static void main(String[] a){} }"),
        ("javascript", "console.log(1);"),
    ]:
        res = client.post(
            "/api/submissions",
            json={"problem_id": prob.id, "language": lang, "source_code": code},
            headers=headers,
        )
        assert res.status_code == 201, f"{lang} failed: {res.text}"
        assert res.json()["language"] == lang