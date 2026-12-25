"""Additional edge-case tests for problem difficulty/status filtering and ac_rate sorting."""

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
def prob_env():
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


def test_acceptance_rate_sorting_and_status_filters_edge_cases(prob_env) -> None:
    client, db, settings = prob_env
    user = User(username="sorter", email="sorter@antoj.local", password_hash="h", role="USER")
    p_easy = Problem(code="E01", title="Easy Zero", description="d", difficulty="EASY", is_public=True)
    p_med = Problem(code="M01", title="Medium Full", description="d", difficulty="MEDIUM", is_public=True)
    p_hard = Problem(code="H01", title="Hard Half", description="d", difficulty="HARD", is_public=True)
    p_priv = Problem(code="P01", title="Private", description="d", difficulty="EASY", is_public=False)
    db.add_all([user, p_easy, p_med, p_hard, p_priv])
    db.commit()
    for obj in (user, p_easy, p_med, p_hard, p_priv):
        db.refresh(obj)

    db.add_all(
        [
            Submission(user_id=user.id, problem_id=p_med.id, language="python", source_code="print(1)", status="Completed", verdict="AC"),
            Submission(user_id=user.id, problem_id=p_hard.id, language="python", source_code="print(1)", status="Completed", verdict="AC"),
            Submission(user_id=user.id, problem_id=p_hard.id, language="python", source_code="print(2)", status="Completed", verdict="WA"),
            Submission(user_id=user.id, problem_id=p_easy.id, language="python", source_code="print(3)", status="Completed", verdict="WA"),
        ]
    )
    db.commit()

    # Sort descending by ac_rate: M01 (100%) -> H01 (50%) -> E01 (0%); private hidden
    res_desc = client.get("/api/problems", params={"sort_by": "ac_rate", "sort_order": "desc"})
    assert res_desc.status_code == 200
    assert [i["code"] for i in res_desc.json()["items"]] == ["M01", "H01", "E01"]
    assert [i["acceptance_rate"] for i in res_desc.json()["items"]] == [100.0, 50.0, 0.0]

    # Filter by difficulty + status_filter for authenticated user
    headers = {"Authorization": f"Bearer {create_access_token(user=user, settings=settings)}"}
    res_solved = client.get("/api/problems", params={"status_filter": "SOLVED"}, headers=headers)
    assert res_solved.status_code == 200
    assert {i["code"] for i in res_solved.json()["items"]} == {"M01", "H01"}

    res_attempted = client.get("/api/problems", params={"status_filter": "ATTEMPTED"}, headers=headers)
    assert res_attempted.status_code == 200
    assert [i["code"] for i in res_attempted.json()["items"]] == ["E01"]

    res_hard_solved = client.get(
        "/api/problems",
        params={"difficulty": "HARD", "status_filter": "SOLVED"},
        headers=headers,
    )
    assert res_hard_solved.status_code == 200
    assert [i["code"] for i in res_hard_solved.json()["items"]] == ["H01"]
