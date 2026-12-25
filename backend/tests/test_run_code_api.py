"""Unit and API tests for POST /api/submissions/run (ANTOJ-90 / US-15)."""

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, func, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.routes.submissions import get_code_runner, get_redis
from app.core.config import get_settings
from app.core.security import create_access_token
from app.db.base import Base
from app.db.session import get_db
from app.main import create_app
from app.models.submission import Submission
from app.models.user import User
from app.schemas.submission import RunCodeRequest, RunCodeResponse


class FakeRateLimitRedis:
    def __init__(self) -> None:
        self.counts: dict[str, int] = {}
        self.ttls: dict[str, int] = {}

    def incr(self, key: str) -> int:
        self.counts[key] = self.counts.get(key, 0) + 1
        return self.counts[key]

    def expire(self, key: str, seconds: int) -> bool:
        self.ttls[key] = seconds
        return True

    def ping(self) -> bool:
        return True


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
    fake_redis = FakeRateLimitRedis()

    def fake_runner(payload: RunCodeRequest, _settings) -> RunCodeResponse:
        if "syntax_err" in payload.source_code:
            return RunCodeResponse(status="CE", compile_error="error: syntax")
        if "while True" in payload.source_code:
            return RunCodeResponse(status="TLE", stderr="timeout", execution_time_ms=payload.time_limit_ms)
        if "1/0" in payload.source_code:
            return RunCodeResponse(status="RE", stderr="ZeroDivisionError")
        return RunCodeResponse(
            status="OK",
            stdout=f"echo:{payload.custom_input.strip()}\n",
            execution_time_ms=12,
            memory_kb=4096,
        )

    app = create_app()
    app.dependency_overrides[get_db] = lambda: db
    app.dependency_overrides[get_redis] = lambda: fake_redis
    app.dependency_overrides[get_code_runner] = lambda: fake_runner

    settings = get_settings()
    user = User(username="runner_u", email="runner_u@antoj.local", password_hash="h", role="USER")
    db.add(user)
    db.commit()
    db.refresh(user)
    token = create_access_token(user=user, settings=settings)

    with TestClient(app) as client:
        yield client, db, {"Authorization": f"Bearer {token}"}, fake_redis

    app.dependency_overrides.clear()
    db.close()
    Base.metadata.drop_all(bind=engine)


def test_run_code_requires_auth_and_does_not_persist(env) -> None:
    client, db, headers, _redis = env

    # Unauthenticated -> 401
    unauth = client.post(
        "/api/submissions/run",
        json={"language": "python", "source_code": "print(1)", "custom_input": ""},
    )
    assert unauth.status_code == 401

    # OK run
    ok = client.post(
        "/api/submissions/run",
        json={"language": "python", "source_code": "print(input())", "custom_input": "hello 123"},
        headers=headers,
    )
    assert ok.status_code == 200
    body = ok.json()
    assert body["status"] == "OK"
    assert body["stdout"] == "echo:hello 123\n"
    assert body["execution_time_ms"] == 12
    assert body["memory_kb"] == 4096

    # CE, TLE, RE
    assert client.post(
        "/api/submissions/run",
        json={"language": "cpp", "source_code": "syntax_err"},
        headers=headers,
    ).json()["status"] == "CE"
    assert client.post(
        "/api/submissions/run",
        json={"language": "python", "source_code": "while True: pass"},
        headers=headers,
    ).json()["status"] == "TLE"
    assert client.post(
        "/api/submissions/run",
        json={"language": "python", "source_code": "1/0"},
        headers=headers,
    ).json()["status"] == "RE"

    # Must NEVER persist any row in Submissions
    count = db.scalar(select(func.count()).select_from(Submission))
    assert count == 0


def test_run_code_rate_limit_blocks_sixth_request(env) -> None:
    client, _db, headers, redis_client = env
    for idx in range(5):
        res = client.post(
            "/api/submissions/run",
            json={"language": "python", "source_code": "print(1)", "custom_input": str(idx)},
            headers=headers,
        )
        assert res.status_code == 200

    blocked = client.post(
        "/api/submissions/run",
        json={"language": "python", "source_code": "print(1)", "custom_input": "6"},
        headers=headers,
    )
    assert blocked.status_code == 429
    assert "quá nhanh" in blocked.json()["detail"]
    assert any(ttl == 60 for ttl in redis_client.ttls.values())
