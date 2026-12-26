"""Integration tests for LQDOJ upgrades: partial scoring, contest password, community APIs, profile & 3-mode leaderboard."""

from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import get_settings
from app.core.security import create_access_token, hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import create_app
from app.models.contest import Contest, ContestProblem
from app.models.problem import Problem
from app.models.submission import Submission
from app.models.user import User


@pytest.fixture()
def env():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    app = create_app()
    app.dependency_overrides[get_db] = lambda: db
    with TestClient(app) as client:
        yield client, db, get_settings()

    app.dependency_overrides.clear()
    db.close()
    Base.metadata.drop_all(bind=engine)


def _headers(user: User, settings) -> dict[str, str]:
    return {"Authorization": f"Bearer {create_access_token(user=user, settings=settings)}"}


def test_problem_max_score_partial_scoring_and_contest_password(env) -> None:
    client, db, settings = env
    now = datetime.now(timezone.utc)

    admin = User(username="lq_admin", email="lq_admin@antoj.local", password_hash=hash_password("Pass@123"), role="ADMIN")
    student = User(username="lq_stu", email="lq_stu@antoj.local", password_hash=hash_password("Pass@123"), role="USER")
    db.add_all([admin, student])
    db.commit()
    db.refresh(admin)
    db.refresh(student)

    # 1. Create problem with custom max_score=250
    pr = client.post(
        "/api/problems",
        headers=_headers(admin, settings),
        json={
            "code": "PART250",
            "title": "Partial Scoring Problem",
            "description": "Test partial scoring",
            "difficulty": "MEDIUM",
            "time_limit_ms": 1000,
            "memory_limit_mb": 256,
            "max_score": 250,
            "is_public": True,
        },
    )
    assert pr.status_code == 201
    prob_id = pr.json()["id"]
    assert pr.json()["max_score"] == 250

    # 2. Password-protected contest rejects missing/wrong password, accepts right one
    c_res = client.post(
        "/api/contests",
        headers=_headers(admin, settings),
        json={
            "title": "Secret Contest",
            "start_time": (now - timedelta(minutes=10)).isoformat(),
            "end_time": (now + timedelta(hours=2)).isoformat(),
            "is_rated": False,
            "password": "secret-room",
        },
    )
    assert c_res.status_code == 201
    cid = c_res.json()["id"]
    assert c_res.json()["has_password"] is True

    # Attach problem (points=200)
    assert client.post(
        f"/api/contests/{cid}/problems",
        headers=_headers(admin, settings),
        json={"problem_code": "PART250", "label": "A", "points": 200, "order_index": 1},
    ).status_code == 201

    assert client.post(f"/api/contests/{cid}/register", headers=_headers(student, settings)).status_code == 403
    assert client.post(
        f"/api/contests/{cid}/register",
        headers=_headers(student, settings),
        json={"password": "wrong"},
    ).status_code == 403
    assert client.post(
        f"/api/contests/{cid}/register",
        headers=_headers(student, settings),
        json={"password": "secret-room"},
    ).status_code == 201

    # 3. Partial submission (125 / 250 = 50%) awards 100 / 200 points in contest standings
    sub = Submission(
        user_id=student.id,
        problem_id=prob_id,
        contest_id=cid,
        language="cpp",
        source_code="int main(){}",
        status="Completed",
        verdict="PA",
        score=125.0,
        max_score=250,
        created_at=now.replace(tzinfo=None),
    )
    db.add(sub)
    db.commit()

    standings = client.get(f"/api/contests/{cid}/standings").json()
    row = next(r for r in standings["standings"] if r["username"] == "lq_stu")
    assert row["total_score"] == 100
    assert row["solved_count"] == 0

    # Submission detail exposes score/max_score
    sd = client.get(f"/api/submissions/{sub.id}", headers=_headers(student, settings)).json()
    assert sd["verdict"] == "PA"
    assert sd["score"] == 125.0
    assert sd["max_score"] == 250

    # 4. Update contest title, is_rated, and clear password
    upd_res = client.put(
        f"/api/contests/{cid}",
        headers=_headers(admin, settings),
        json={"title": "Public Rated Contest", "is_rated": True, "clear_password": True},
    )
    assert upd_res.status_code == 200
    assert upd_res.json()["title"] == "Public Rated Contest"
    assert upd_res.json()["is_rated"] is True
    assert upd_res.json()["has_password"] is False

    student2 = User(
        username="lq_stu2",
        email="lq_stu2@antoj.local",
        password_hash=hash_password("Pass@123"),
        role="USER",
    )
    db.add(student2)
    db.commit()
    db.refresh(student2)
    assert client.post(
        f"/api/contests/{cid}/register",
        headers=_headers(student2, settings),
    ).status_code == 201


def test_community_announcements_proposals_reports_profile_and_leaderboard(env) -> None:
    client, db, settings = env

    admin = User(username="cm_admin", email="cm_admin@antoj.local", password_hash="h", role="ADMIN")
    alice = User(username="cm_alice", email="cm_alice@antoj.local", password_hash="h", role="USER")
    db.add_all([admin, alice])
    db.commit()
    db.refresh(admin)
    db.refresh(alice)

    # 1. Announcement CRUD + like + comment
    ann = client.post(
        "/api/announcements",
        headers=_headers(admin, settings),
        json={
            "title": "Hello LQDOJ Feed",
            "tag": "Thông báo",
            "content_md": "<p>Chào mừng <strong>ANTOJ</strong>!</p>",
            "is_pinned": True,
        },
    )
    assert ann.status_code == 201
    ann_id = ann.json()["id"]

    like = client.post(f"/api/announcements/{ann_id}/like", headers=_headers(alice, settings))
    assert like.status_code == 200
    assert like.json()["likes_count"] == 1
    assert like.json()["liked_by_me"] is True

    cmt = client.post(
        f"/api/announcements/{ann_id}/comments",
        headers=_headers(alice, settings),
        json={"content": "Tuyệt vời!"},
    )
    assert cmt.status_code == 201

    # 2. Proposal create + admin approve
    prop = client.post(
        "/api/proposals",
        headers=_headers(alice, settings),
        json={
            "proposal_type": "PROBLEM",
            "title": "Bài toán đồ thị mới",
            "content_md": "Cho đồ thị vô hướng N đỉnh, hãy tìm đường đi ngắn nhất.",
            "difficulty": "HARD",
        },
    )
    assert prop.status_code == 201
    pid = prop.json()["id"]
    rev = client.post(
        f"/api/proposals/{pid}/review",
        headers=_headers(admin, settings),
        json={"action": "APPROVE", "review_note": "Ý tưởng rất hay"},
    )
    assert rev.status_code == 200
    assert rev.json()["status"] == "APPROVED"

    # 3. Report create + admin resolve
    rep = client.post(
        "/api/reports",
        headers=_headers(alice, settings),
        json={
            "report_type": "BUG",
            "title": "Lỗi hiển thị công thức",
            "description": "Một số bài viết chưa hiển thị đúng ký hiệu LaTeX trên mobile.",
        },
    )
    assert rep.status_code == 201
    rid = rep.json()["id"]
    assert client.patch(
        f"/api/reports/{rid}",
        headers=_headers(admin, settings),
        json={"status": "RESOLVED"},
    ).status_code == 200

    # 4. Update user profile (avatar, display_name, school, bio)
    upd = client.put(
        "/api/users/me/profile",
        headers=_headers(alice, settings),
        json={
            "display_name": "Nguyễn Alice",
            "school": "ĐH Sư phạm, ĐH Huế",
            "bio": "Thích thuật toán quy hoạch động",
            "avatar_url": "https://example.com/avatar.png",
        },
    )
    assert upd.status_code == 200
    assert upd.json()["avatar_url"] == "https://example.com/avatar.png"

    prof = client.get("/api/users/cm_alice/profile").json()
    assert prof["display_name"] == "Nguyễn Alice"
    assert prof["school"] == "ĐH Sư phạm, ĐH Huế"
    assert prof["contribution"] == 16  # 10 (approved proposal) + 1 (ann comment) + 5 (resolved report)

    # 5. Leaderboard sort modes: rating, score, contribution
    lb_c = client.get("/api/ratings/leaderboard?sort_by=contribution").json()
    assert lb_c["sort_by"] == "contribution"
    assert lb_c["items"][0]["username"] == "cm_alice"
    assert lb_c["items"][0]["contribution"] == 16
    assert lb_c["items"][1]["contribution"] == 12  # 10 (announcement) + 2 (like received)

    # Add a partial score submission for alice -> ranks #1 by score too
    prob = Problem(code="SC1", title="Score Test", description="d", difficulty="EASY", max_score=150, is_public=True)
    db.add(prob)
    db.commit()
    db.refresh(prob)
    db.add(Submission(
        user_id=alice.id,
        problem_id=prob.id,
        language="python",
        source_code="print(1)",
        status="Completed",
        verdict="PA",
        score=90.0,
        max_score=150,
    ))
    db.commit()

    lb_s = client.get("/api/ratings/leaderboard?sort_by=score").json()
    assert lb_s["sort_by"] == "score"
    assert lb_s["items"][0]["username"] == "cm_alice"
    assert lb_s["items"][0]["total_score"] == 90.0
