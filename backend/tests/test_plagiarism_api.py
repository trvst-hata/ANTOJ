"""Unit and API tests for plagiarism tokenization, comparison, and RBAC (ANTOJ-131)."""

from datetime import datetime, timedelta, timezone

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
from app.models.contest import Contest
from app.models.problem import Problem
from app.models.submission import Submission
from app.models.user import User
from app.services.plagiarism_service import compare_two_codes, tokenize_with_lines


@pytest.fixture()
def plag_env():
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


def test_tokenize_and_compare_detects_renamed_variables() -> None:
    code_a = """
    # read two ints
    def solve(x, y):
        total = x + y
        return total
    """
    code_b = """
    # different comment
    def solve(a, b):
        res = a + b
        return res
    """
    tokens_a = tokenize_with_lines(code_a, "python")
    assert len(tokens_a) > 0
    assert all(line_no >= 1 for _, line_no in tokens_a)

    result = compare_two_codes(code_a, "python", code_b, "python")
    assert result["similarity_percent"] == 100.0
    assert len(result["matched_blocks"]) >= 1


def test_plagiarism_routes_and_rbac(plag_env) -> None:
    client, db, settings = plag_env
    admin = User(username="admin_p", email="admin_p@antoj.local", password_hash="h", role="ADMIN")
    u1 = User(username="user_a", email="ua@antoj.local", password_hash="h", role="USER")
    u2 = User(username="user_b", email="ub@antoj.local", password_hash="h", role="USER")
    prob = Problem(code="PLG1", title="Sum", description="d", difficulty="EASY", is_public=True)
    now = datetime.now(timezone.utc).replace(tzinfo=None)
    contest = Contest(
        title="Plag Contest",
        start_time=now - timedelta(hours=1),
        end_time=now + timedelta(hours=1),
    )
    db.add_all([admin, u1, u2, prob, contest])
    db.commit()
    for obj in (admin, u1, u2, prob, contest):
        db.refresh(obj)

    s1 = Submission(
        user_id=u1.id,
        problem_id=prob.id,
        contest_id=contest.id,
        language="python",
        source_code="def f(x, y):\n    ans = x + y\n    return ans\n",
        status="Completed",
        verdict="AC",
    )
    s2 = Submission(
        user_id=u2.id,
        problem_id=prob.id,
        contest_id=contest.id,
        language="python",
        source_code="def f(a, b):\n    out = a + b\n    return out\n",
        status="Completed",
        verdict="AC",
    )
    db.add_all([s1, s2])
    db.commit()
    db.refresh(s1)
    db.refresh(s2)

    # Normal user forbidden
    forbidden = client.get(
        "/api/admin/plagiarism/pairs",
        params={"contest_id": contest.id, "problem_id": prob.id},
        headers=_headers(u1, settings),
    )
    assert forbidden.status_code == 403

    # Admin sees high-similarity pair
    scan = client.get(
        "/api/admin/plagiarism/pairs",
        params={"contest_id": contest.id, "problem_id": prob.id, "threshold": 70},
        headers=_headers(admin, settings),
    )
    assert scan.status_code == 200
    pairs = scan.json()["pairs"]
    assert len(pairs) == 1
    assert pairs[0]["similarity_percent"] == 100.0

    # Side-by-side compare
    cmp_res = client.get(
        "/api/admin/plagiarism/compare",
        params={"submission_a_id": s1.id, "submission_b_id": s2.id},
        headers=_headers(admin, settings),
    )
    assert cmp_res.status_code == 200
    cmp_body = cmp_res.json()
    assert cmp_body["similarity_percent"] == 100.0
    assert len(cmp_body["matched_blocks"]) >= 1
