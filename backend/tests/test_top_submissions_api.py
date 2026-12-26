"""Unit and API tests for GET /api/problems/{ref}/top-submissions (US-19)."""

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import get_settings
from app.core.security import create_access_token
from app.db.base import Base
from app.db.session import get_db
from app.main import create_app
from app.models.problem import Problem
from app.models.submission import Submission
from app.models.user import User


@pytest.fixture()
def top_env():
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

    with TestClient(app) as client:
        yield client, db, get_settings()

    app.dependency_overrides.clear()
    db.close()
    Base.metadata.drop_all(bind=engine)


def _headers(user: User, settings) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(user=user, settings=settings)}"}


def test_top_submissions_ordering_filtering_and_privacy(top_env) -> None:
    client, db, settings = top_env
    admin = User(username="admin_t", email="admin_t@antoj.local", password_hash="h", role="ADMIN")
    u1 = User(username="fast_user", email="fast@antoj.local", password_hash="h", role="USER")
    u2 = User(username="slow_user", email="slow@antoj.local", password_hash="h", role="USER")
    prob = Problem(code="TOP1", title="Fastest AC", description="d", difficulty="EASY", is_public=True)
    db.add_all([admin, u1, u2, prob])
    db.commit()
    for obj in (admin, u1, u2, prob):
        db.refresh(obj)

    db.add_all(
        [
            Submission(
                user_id=u2.id,
                problem_id=prob.id,
                language="python",
                source_code="print(1)",
                status="Completed",
                verdict="AC",
                execution_time_ms=120,
                memory_kb=9000,
            ),
            Submission(
                user_id=u1.id,
                problem_id=prob.id,
                language="cpp",
                source_code="int main(){}",
                status="Completed",
                verdict="AC",
                execution_time_ms=15,
                memory_kb=2048,
            ),
            Submission(
                user_id=u1.id,
                problem_id=prob.id,
                language="cpp",
                source_code="int main(){return 1;}",
                status="Completed",
                verdict="WA",
                execution_time_ms=1,
                memory_kb=512,
            ),
        ]
    )
    db.commit()

    # Anonymous sees ordering (only AC) and can_view_code is False
    res_anon = client.get("/api/problems/TOP1/top-submissions")
    assert res_anon.status_code == 200
    items = res_anon.json()
    assert [i["username"] for i in items] == ["fast_user", "slow_user"]
    assert all(i["can_view_code"] is False for i in items)

    # u1 can only view own code
    res_u1 = client.get("/api/problems/TOP1/top-submissions", headers=_headers(u1, settings))
    assert res_u1.status_code == 200
    by_user = {i["username"]: i["can_view_code"] for i in res_u1.json()}
    assert by_user == {"fast_user": True, "slow_user": False}

    # Admin can view all
    res_admin = client.get("/api/problems/TOP1/top-submissions", headers=_headers(admin, settings))
    assert res_admin.status_code == 200
    assert all(i["can_view_code"] is True for i in res_admin.json())

    # Unknown problem -> 404
    assert client.get("/api/problems/DOESNOTEXIST/top-submissions").status_code == 404
