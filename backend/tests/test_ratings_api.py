"""Unit and API tests for Elo Rating calculation, leaderboard, home summary, and user profile."""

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
from app.models.contest import Contest, ContestProblem, ContestRegistration
from app.models.organization import Organization, OrganizationMember
from app.models.problem import Problem
from app.models.submission import Submission
from app.models.user import User


@pytest.fixture()
def rating_env():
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


def test_rating_elo_calculation_leaderboard_home_and_profile(rating_env) -> None:
    client, db, settings = rating_env
    now = datetime.now(timezone.utc).replace(tzinfo=None)

    admin = User(username="r_admin", email="r_admin@antoj.local", password_hash="h", role="ADMIN")
    alice = User(username="alice_r", email="alice_r@antoj.local", password_hash="h", role="USER")
    bob = User(username="bob_r", email="bob_r@antoj.local", password_hash="h", role="USER")
    p1 = Problem(code="RP1", title="Rating Prob 1", description="d", difficulty="EASY", is_public=True)
    p2 = Problem(code="RP2", title="Rating Prob 2", description="d", difficulty="MEDIUM", is_public=True)

    ended_contest = Contest(
        title="Ended Rated Contest",
        start_time=now - timedelta(hours=3),
        end_time=now - timedelta(hours=1),
        is_rated=True,
    )
    running_contest = Contest(
        title="Running Contest",
        start_time=now - timedelta(minutes=30),
        end_time=now + timedelta(minutes=30),
        is_rated=True,
    )
    db.add_all([admin, alice, bob, p1, p2, ended_contest, running_contest])
    db.commit()
    for obj in (admin, alice, bob, p1, p2, ended_contest, running_contest):
        db.refresh(obj)

    db.add_all([
        ContestProblem(contest_id=ended_contest.id, problem_id=p1.id, label="A", points=100, order_index=1),
        ContestProblem(contest_id=ended_contest.id, problem_id=p2.id, label="B", points=200, order_index=2),
        ContestRegistration(contest_id=ended_contest.id, user_id=alice.id),
        ContestRegistration(contest_id=ended_contest.id, user_id=bob.id),
        # Alice solves both, Bob solves 0
        Submission(
            user_id=alice.id,
            problem_id=p1.id,
            contest_id=ended_contest.id,
            language="cpp",
            source_code="int main(){}",
            status="Completed",
            verdict="AC",
            created_at=ended_contest.start_time + timedelta(minutes=10),
        ),
        Submission(
            user_id=alice.id,
            problem_id=p2.id,
            contest_id=ended_contest.id,
            language="cpp",
            source_code="int main(){}",
            status="Completed",
            verdict="AC",
            created_at=ended_contest.start_time + timedelta(minutes=25),
        ),
        Submission(
            user_id=bob.id,
            problem_id=p1.id,
            contest_id=ended_contest.id,
            language="python",
            source_code="print(0)",
            status="Completed",
            verdict="WA",
            created_at=ended_contest.start_time + timedelta(minutes=15),
        ),
    ])
    db.commit()

    # 0. Before any rated contest, all users default to rating 0 (Unrated)
    initial_lb = client.get("/api/ratings/leaderboard").json()
    assert all(item["rating"] == 0 and item["tier"] == "Unrated" for item in initial_lb["items"])

    # 1. Non-admin cannot calculate ratings (403)
    assert (
        client.post(
            f"/api/ratings/contests/{ended_contest.id}/calculate",
            headers=_headers(alice, settings),
        ).status_code
        == 403
    )

    # 2. Cannot calculate running contest (400)
    assert (
        client.post(
            f"/api/ratings/contests/{running_contest.id}/calculate",
            headers=_headers(admin, settings),
        ).status_code
        == 400
    )

    # 3. Calculate ended contest ratings
    calc_res = client.post(
        f"/api/ratings/contests/{ended_contest.id}/calculate",
        headers=_headers(admin, settings),
    )
    assert calc_res.status_code == 200
    calc_body = calc_res.json()
    assert calc_body["updated_count"] == 2
    by_user = {c["username"]: c for c in calc_body["changes"]}
    assert by_user["alice_r"]["old_rating"] == 0
    assert by_user["alice_r"]["new_rating"] > 1200
    assert by_user["alice_r"]["delta"] == by_user["alice_r"]["new_rating"]
    assert by_user["bob_r"]["old_rating"] == 0
    assert 0 < by_user["bob_r"]["new_rating"] < 1200
    assert by_user["alice_r"]["new_rating"] > by_user["bob_r"]["new_rating"]
    alice_new = by_user["alice_r"]["new_rating"]

    # 4. Duplicate calculate without recalculate=true -> 409
    assert (
        client.post(
            f"/api/ratings/contests/{ended_contest.id}/calculate",
            headers=_headers(admin, settings),
        ).status_code
        == 409
    )

    # 5. recalculate=true reverts prior deltas cleanly (no double-counting!)
    recalc = client.post(
        f"/api/ratings/contests/{ended_contest.id}/calculate?recalculate=true",
        headers=_headers(admin, settings),
    )
    assert recalc.status_code == 200
    recalc_alice = next(c for c in recalc.json()["changes"] if c["username"] == "alice_r")
    assert recalc_alice["old_rating"] == 0
    assert recalc_alice["new_rating"] == alice_new

    # 6. Leaderboard reflects real order, search, tier, and my_rank
    lb = client.get("/api/ratings/leaderboard", headers=_headers(bob, settings)).json()
    assert lb["total"] == 3
    assert lb["items"][0]["username"] == "alice_r"
    assert lb["items"][0]["rank"] == 1
    assert lb["items"][1]["username"] == "bob_r"
    assert lb["items"][1]["rank"] == 2
    assert lb["items"][-1]["username"] == "r_admin"
    assert lb["items"][-1]["rating"] == 0
    assert lb["items"][-1]["tier"] == "Unrated"
    assert lb["my_rank"]["username"] == "bob_r"
    assert lb["my_rank"]["rank"] == 2

    lb_search = client.get("/api/ratings/leaderboard?search=alice").json()
    assert lb_search["total"] == 1

    lb_newbie = client.get("/api/ratings/leaderboard?tier=Newbie").json()
    assert lb_newbie["total"] == 1
    assert lb_newbie["items"][0]["username"] == "bob_r"

    lb_unrated = client.get("/api/ratings/leaderboard?tier=Unrated").json()
    assert lb_unrated["total"] == 1
    assert lb_unrated["items"][0]["username"] == "r_admin"

    # 7. Home summary returns real stats + top_rated + my_rating + history
    hs = client.get("/api/ratings/home-summary", headers=_headers(alice, settings)).json()
    assert hs["stats"] == {
        "total_problems": 2,
        "total_users": 3,
        "total_submissions": 3,
        "total_contests": 2,
    }
    assert hs["top_rated"][0]["username"] == "alice_r"
    assert hs["my_rating"]["username"] == "alice_r"
    assert hs["my_rating"]["rating"] == alice_new
    assert len(hs["my_recent_history"]) == 1
    assert len(hs["recent_contests"]) == 2

    # 8. Real user profile endpoint
    prof = client.get("/api/users/ALICE_R/profile")
    assert prof.status_code == 200
    pb = prof.json()
    assert pb["username"] == "alice_r"
    assert pb["rating"] == alice_new
    assert pb["rank"] == 1
    assert pb["solved_count"] == 2
    assert pb["submissions_count"] == 2
    assert pb["ac_rate"] == 100.0
    assert len(pb["rating_history"]) == 1
    assert len(pb["recent_accepted"]) == 2

    assert client.get("/api/users/does_not_exist/profile").status_code == 404


def test_contest_is_rated_creation_update_and_org_defaults(rating_env) -> None:
    client, db, settings = rating_env
    now = datetime.now(timezone.utc)

    admin = User(
        username="cr_admin",
        email="cr_admin@antoj.local",
        password_hash="h",
        role="ADMIN",
    )
    owner = User(
        username="cr_owner",
        email="cr_owner@antoj.local",
        password_hash="h",
        role="USER",
    )
    db.add_all([admin, owner])
    db.commit()
    db.refresh(admin)
    db.refresh(owner)

    # 1. Global contest created with is_rated=False stays unrated & blocks rating calc
    start_iso = (now - timedelta(hours=3)).isoformat()
    end_iso = (now - timedelta(hours=1)).isoformat()
    create_unrated = client.post(
        "/api/contests",
        headers=_headers(admin, settings),
        json={
            "title": "Global Unrated Practice",
            "description": "No rating changes",
            "start_time": start_iso,
            "end_time": end_iso,
            "is_rated": False,
        },
    )
    assert create_unrated.status_code == 201
    contest_id = create_unrated.json()["id"]
    assert create_unrated.json()["is_rated"] is False

    calc_unrated = client.post(
        f"/api/ratings/contests/{contest_id}/calculate",
        headers=_headers(admin, settings),
    )
    assert calc_unrated.status_code == 400

    # 2. Updating contest to is_rated=True flips the flag
    update_rated = client.put(
        f"/api/contests/{contest_id}",
        headers=_headers(admin, settings),
        json={"is_rated": True},
    )
    assert update_rated.status_code == 200
    assert update_rated.json()["is_rated"] is True

    # 3. Org internal contests default to is_rated=False and honor is_rated=True
    org = Organization(
        code="RATEORG",
        name="Rating Org",
        is_public=True,
        created_by=owner.id,
    )
    db.add(org)
    db.flush()
    db.add(OrganizationMember(org_id=org.id, user_id=owner.id, role="OWNER"))
    db.commit()
    db.refresh(org)

    org_default = client.post(
        f"/api/orgs/{org.id}/contests",
        headers=_headers(owner, settings),
        json={
            "title": "Internal Default Unrated",
            "start_time": start_iso,
            "end_time": end_iso,
        },
    )
    assert org_default.status_code == 201
    assert org_default.json()["is_rated"] is False

    org_rated = client.post(
        f"/api/orgs/{org.id}/contests",
        headers=_headers(owner, settings),
        json={
            "title": "Internal Rated",
            "start_time": start_iso,
            "end_time": end_iso,
            "is_rated": True,
        },
    )
    assert org_rated.status_code == 201
    assert org_rated.json()["is_rated"] is True

    # 4. Org detail includes is_rated on contests
    org_detail = client.get(f"/api/orgs/{org.id}", headers=_headers(owner, settings))
    assert org_detail.status_code == 200
    by_title = {c["title"]: c for c in org_detail.json()["contests"]}
    assert by_title["Internal Default Unrated"]["is_rated"] is False
    assert by_title["Internal Rated"]["is_rated"] is True
