"""Unit and API tests for problem comments and 1-level replies (ANTOJ-120)."""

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
from app.models.contest import Contest, ContestProblem
from app.models.problem import Problem
from app.models.user import User


@pytest.fixture()
def comments_env():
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


def test_comments_full_lifecycle_permissions_pin_and_lock(comments_env) -> None:
    client, db, settings = comments_env
    admin = User(username="adm_c", email="adm_c@antoj.local", password_hash="h", role="ADMIN")
    u1 = User(username="alice_c", email="alice_c@antoj.local", password_hash="h", role="USER")
    u2 = User(username="bob_c", email="bob_c@antoj.local", password_hash="h", role="USER")
    prob = Problem(code="CMT1", title="Comment Prob", description="d", difficulty="EASY", is_public=True)
    priv = Problem(code="PRIV1", title="Private Prob", description="d", difficulty="EASY", is_public=False)
    db.add_all([admin, u1, u2, prob, priv])
    db.commit()
    for obj in (admin, u1, u2, prob, priv):
        db.refresh(obj)

    # 1. Guest can read comments (case-insensitive code), cannot write (401)
    r_guest = client.get("/api/problems/cmt1/comments")
    assert r_guest.status_code == 200
    assert r_guest.json() == {"is_locked": False, "lock_reason": None, "comments": []}
    assert client.post("/api/problems/CMT1/comments", json={"content": "hi"}).status_code == 401

    # 2. Private problem hidden from guest / regular user (404), visible to admin (200)
    assert client.get("/api/problems/PRIV1/comments").status_code == 404
    assert client.get("/api/problems/PRIV1/comments", headers=_headers(u1, settings)).status_code == 404
    assert client.get("/api/problems/PRIV1/comments", headers=_headers(admin, settings)).status_code == 200

    # 3. Create root comment & 1-level reply; block level-2 reply (400)
    r_root = client.post(
        "/api/problems/cmt1/comments",
        json={"content": "Câu hỏi gốc #1"},
        headers=_headers(u1, settings),
    )
    assert r_root.status_code == 201
    root_id = r_root.json()["id"]

    r_reply = client.post(
        "/api/problems/CMT1/comments",
        json={"content": "Trả lời cấp 1", "parent_id": root_id},
        headers=_headers(u2, settings),
    )
    assert r_reply.status_code == 201
    reply_id = r_reply.json()["id"]

    assert (
        client.post(
            "/api/problems/CMT1/comments",
            json={"content": "Trả lời cấp 2", "parent_id": reply_id},
            headers=_headers(u1, settings),
        ).status_code
        == 400
    )

    # 4. Ownership enforcement on edit & delete
    assert (
        client.put(
            f"/api/problems/CMT1/comments/{root_id}",
            json={"content": "Sửa trộm"},
            headers=_headers(u2, settings),
        ).status_code
        == 403
    )
    assert (
        client.delete(
            f"/api/problems/CMT1/comments/{root_id}",
            headers=_headers(u2, settings),
        ).status_code
        == 403
    )
    r_edit = client.put(
        f"/api/problems/CMT1/comments/{root_id}",
        json={"content": "Câu hỏi đã sửa"},
        headers=_headers(u1, settings),
    )
    assert r_edit.status_code == 200
    assert r_edit.json()["content"] == "Câu hỏi đã sửa"

    # 5. Non-mod cannot pin (403); Admin can pin & pinned floats to top
    r_root2 = client.post(
        "/api/problems/CMT1/comments",
        json={"content": "Câu hỏi mới hơn #2"},
        headers=_headers(u2, settings),
    )
    assert r_root2.status_code == 201

    assert (
        client.put(
            f"/api/problems/CMT1/comments/{root_id}",
            json={"is_pinned": True},
            headers=_headers(u1, settings),
        ).status_code
        == 403
    )
    assert (
        client.put(
            f"/api/problems/CMT1/comments/{root_id}",
            json={"is_pinned": True},
            headers=_headers(admin, settings),
        ).status_code
        == 200
    )

    listed = client.get("/api/problems/CMT1/comments", headers=_headers(u1, settings)).json()["comments"]
    assert [c["id"] for c in listed] == [root_id, r_root2.json()["id"]]
    assert listed[0]["is_pinned"] is True
    assert len(listed[0]["replies"]) == 1

    # 6. Deleting parent deletes replies cleanly
    assert (
        client.delete(
            f"/api/problems/CMT1/comments/{root_id}",
            headers=_headers(admin, settings),
        ).status_code
        == 200
    )
    listed_after = client.get("/api/problems/CMT1/comments").json()["comments"]
    assert [c["id"] for c in listed_after] == [r_root2.json()["id"]]

    # 7. Running contest (UTC naive) locks comments
    now_utc = datetime.now(timezone.utc).replace(tzinfo=None)
    contest = Contest(
        title="Running UTC",
        start_time=now_utc - timedelta(minutes=15),
        end_time=now_utc + timedelta(minutes=45),
    )
    db.add(contest)
    db.flush()
    db.add(ContestProblem(contest_id=contest.id, problem_id=prob.id, label="A", points=100, order_index=1))
    db.commit()

    locked = client.get("/api/problems/CMT1/comments").json()
    assert locked["is_locked"] is True
    assert locked["comments"] == []
    assert (
        client.post(
            "/api/problems/CMT1/comments",
            json={"content": "Bình luận lúc thi"},
            headers=_headers(u1, settings),
        ).status_code
        == 403
    )
