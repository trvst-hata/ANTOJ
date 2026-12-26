"""Unit and API tests for Organizations, Courses, Lessons, and Quizzes (/api/orgs)."""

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
def org_env():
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


def test_org_courses_quiz_full_lifecycle(org_env) -> None:
    client, db, settings = org_env
    owner = User(username="owner_u", email="owner@antoj.local", password_hash="h", role="USER")
    member = User(username="member_u", email="member@antoj.local", password_hash="h", role="USER")
    prob = Problem(code="APLUSB", title="A plus B", description="d", difficulty="EASY", is_public=True)
    db.add_all([owner, member, prob])
    db.commit()
    for obj in (owner, member, prob):
        db.refresh(obj)

    # 1. Create org (code normalized to uppercase, creator becomes OWNER)
    res_create = client.post(
        "/api/orgs",
        json={
            "code": "nmlt-test",
            "name": "Nhập môn test",
            "description": "Nhóm học thử",
            "is_public": True,
        },
        headers=_headers(owner, settings),
    )
    assert res_create.status_code == 201
    org_data = res_create.json()
    org_id = org_data["id"]
    assert org_data["code"] == "NMLT-TEST"
    assert org_data["is_member"] is True
    assert org_data["my_role"] == "OWNER"
    assert org_data["member_count"] == 1

    # Duplicate code -> 409
    res_dup = client.post(
        "/api/orgs",
        json={"code": "NMLT-TEST", "name": "Trùng mã"},
        headers=_headers(owner, settings),
    )
    assert res_dup.status_code == 409

    # 2. Search & only_mine filters
    assert client.get("/api/orgs?search=nmlt").json()["total"] == 1
    assert client.get("/api/orgs?search=khongtontai").json()["total"] == 0
    assert (
        client.get("/api/orgs?only_mine=true", headers=_headers(owner, settings)).json()["total"]
        == 1
    )
    assert (
        client.get("/api/orgs?only_mine=true", headers=_headers(member, settings)).json()["total"]
        == 0
    )

    # 3. Sole OWNER cannot leave -> 400
    res_owner_leave = client.post(f"/api/orgs/{org_id}/leave", headers=_headers(owner, settings))
    assert res_owner_leave.status_code == 400

    # 4. Member joins -> MEMBER, then check only_mine, then non-manager permissions -> 403
    res_join = client.post(f"/api/orgs/{org_id}/join", headers=_headers(member, settings))
    assert res_join.status_code == 200
    assert res_join.json()["role"] == "MEMBER"
    assert res_join.json()["member_count"] == 2
    assert (
        client.get("/api/orgs?only_mine=true", headers=_headers(member, settings)).json()["total"]
        == 1
    )

    # Non-manager cannot create course / quiz
    assert (
        client.post(
            f"/api/orgs/{org_id}/courses",
            json={"title": "Khóa học trái phép"},
            headers=_headers(member, settings),
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/orgs/{org_id}/quizzes",
            json={
                "title": "Quiz trái phép",
                "questions": [
                    {
                        "question_text": "1+1?",
                        "option_a": "1",
                        "option_b": "2",
                        "option_c": "3",
                        "option_d": "4",
                        "correct_option": "B",
                    }
                ],
            },
            headers=_headers(member, settings),
        ).status_code
        == 403
    )

    # 5. Owner creates course + lesson linked to APLUSB
    res_course = client.post(
        f"/api/orgs/{org_id}/courses",
        json={"title": "Tuần 1", "description": "Cơ bản", "order_index": 1},
        headers=_headers(owner, settings),
    )
    assert res_course.status_code == 201
    course_id = res_course.json()["id"]

    # Non-manager cannot create lesson
    assert (
        client.post(
            f"/api/orgs/{org_id}/courses/{course_id}/lessons",
            json={"title": "Bài học trái phép"},
            headers=_headers(member, settings),
        ).status_code
        == 403
    )

    res_lesson = client.post(
        f"/api/orgs/{org_id}/courses/{course_id}/lessons",
        json={
            "title": "Bài 1: A + B",
            "content_md": "## Xin chào\nGiải bài **APLUSB**.",
            "problem_code": "aplusb",
            "order_index": 1,
        },
        headers=_headers(owner, settings),
    )
    assert res_lesson.status_code == 201
    assert res_lesson.json()["problem_code"] == "APLUSB"
    assert res_lesson.json()["solved"] is False

    # 6. Member gets AC submission -> detail marks solved=True and completed_problems=1
    db.add(
        Submission(
            user_id=member.id,
            problem_id=prob.id,
            language="python",
            source_code="print(sum(map(int, input().split())))",
            status="Completed",
            verdict="AC",
            execution_time_ms=10,
            memory_kb=4096,
        )
    )
    db.commit()

    detail_member = client.get(f"/api/orgs/{org_id}", headers=_headers(member, settings)).json()
    assert detail_member["can_manage"] is False
    course_item = detail_member["courses"][0]
    assert course_item["total_problems"] == 1
    assert course_item["completed_problems"] == 1
    assert course_item["lessons"][0]["solved"] is True

    # Owner has not solved APLUSB yet -> solved=False, can_manage=True
    detail_owner = client.get(f"/api/orgs/{org_id}", headers=_headers(owner, settings)).json()
    assert detail_owner["can_manage"] is True
    assert detail_owner["courses"][0]["completed_problems"] == 0
    assert detail_owner["courses"][0]["lessons"][0]["solved"] is False

    # 7. Owner creates a quiz linked to the course with 2 questions
    res_quiz = client.post(
        f"/api/orgs/{org_id}/quizzes",
        json={
            "title": "Quiz Tuần 1",
            "description": "Kiểm tra nhanh",
            "course_id": course_id,
            "time_limit_minutes": 10,
            "questions": [
                {
                    "question_text": "2 + 3 = ?",
                    "option_a": "4",
                    "option_b": "5",
                    "option_c": "6",
                    "option_d": "7",
                    "correct_option": "B",
                    "explanation": "2 cộng 3 bằng 5.",
                },
                {
                    "question_text": "Verdict đúng hết test?",
                    "option_a": "WA",
                    "option_b": "TLE",
                    "option_c": "AC",
                    "option_d": "RE",
                    "correct_option": "C",
                    "explanation": "AC là Accepted.",
                },
            ],
        },
        headers=_headers(owner, settings),
    )
    assert res_quiz.status_code == 201
    quiz_id = res_quiz.json()["id"]
    assert res_quiz.json()["question_count"] == 2

    # GET quiz MUST omit correct_option & explanation
    res_quiz_detail = client.get(f"/api/orgs/{org_id}/quizzes/{quiz_id}")
    assert res_quiz_detail.status_code == 200
    quiz_body = res_quiz_detail.json()
    assert len(quiz_body["questions"]) == 2
    for q in quiz_body["questions"]:
        assert "correct_option" not in q
        assert "explanation" not in q

    q1_id = str(quiz_body["questions"][0]["id"])
    q2_id = str(quiz_body["questions"][1]["id"])

    # 8. Member submits quiz (1 right, 1 wrong) -> graded server-side
    res_attempt = client.post(
        f"/api/orgs/{org_id}/quizzes/{quiz_id}/attempts",
        json={"answers": {q1_id: "B", q2_id: "A"}},
        headers=_headers(member, settings),
    )
    assert res_attempt.status_code == 201
    attempt = res_attempt.json()
    assert attempt["score"] == 1
    assert attempt["total_questions"] == 2
    assert attempt["percentage"] == 50.0
    assert attempt["review"][0]["is_correct"] is True
    assert attempt["review"][0]["correct_option"] == "B"
    assert attempt["review"][0]["explanation"] == "2 cộng 3 bằng 5."
    assert attempt["review"][1]["is_correct"] is False
    assert attempt["review"][1]["correct_option"] == "C"

    # Attempt history reflects submission
    res_history = client.get(
        f"/api/orgs/{org_id}/quizzes/{quiz_id}/attempts",
        headers=_headers(member, settings),
    )
    assert res_history.status_code == 200
    assert len(res_history.json()) == 1
    assert res_history.json()[0]["score"] == 1

    # Org detail reflects my_best_score and my_attempt_count
    detail_after = client.get(f"/api/orgs/{org_id}", headers=_headers(member, settings)).json()
    assert detail_after["quizzes"][0]["my_best_score"] == 1
    assert detail_after["quizzes"][0]["my_attempt_count"] == 1

    # 9. Deleting course with linked quiz succeeds and detaches quiz (course_id=None)
    res_del = client.delete(
        f"/api/orgs/{org_id}/courses/{course_id}",
        headers=_headers(owner, settings),
    )
    assert res_del.status_code == 200
    detail_final = client.get(f"/api/orgs/{org_id}", headers=_headers(owner, settings)).json()
    assert detail_final["courses"] == []
    assert len(detail_final["quizzes"]) == 1
    assert detail_final["quizzes"][0]["course_id"] is None

    # 10. Member leaves org
    res_leave = client.post(f"/api/orgs/{org_id}/leave", headers=_headers(member, settings))
    assert res_leave.status_code == 200
    assert res_leave.json()["is_member"] is False
    assert res_leave.json()["member_count"] == 1


def test_org_owner_manages_internal_problems_and_contests_without_admin(org_env) -> None:
    from datetime import datetime, timedelta, timezone
    from app.models.contest import Contest

    client, db, settings = org_env
    # Plain USER accounts — NONE are ADMIN or SETTER
    owner = User(username="org_owner", email="org_owner@antoj.local", password_hash="h", role="USER")
    member = User(username="org_member", email="org_member@antoj.local", password_hash="h", role="USER")
    outsider = User(username="outsider_u", email="outsider@antoj.local", password_hash="h", role="USER")
    pub_prob = Problem(code="PUB1", title="Public 1", description="d", difficulty="EASY", is_public=True)
    global_contest = Contest(
        title="Global Contest",
        description="Global",
        start_time=datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(hours=1),
        end_time=datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(hours=2),
    )
    db.add_all([owner, member, outsider, pub_prob, global_contest])
    db.commit()
    for obj in (owner, member, outsider, pub_prob, global_contest):
        db.refresh(obj)

    # Create org & join member
    org = client.post(
        "/api/orgs",
        json={"code": "CLB-IT", "name": "CLB Tin Học", "is_public": True},
        headers=_headers(owner, settings),
    ).json()
    org_id = org["id"]
    assert (
        client.post(f"/api/orgs/{org_id}/join", headers=_headers(member, settings)).status_code
        == 200
    )

    # 1. Org owner (role=USER) creates internal problem with inline sample + hidden test
    res_prob = client.post(
        f"/api/orgs/{org_id}/problems",
        json={
            "code": "clb_sum",
            "title": "Tính tổng nội bộ",
            "description": "Cho $a, b$, tính $a + b$.",
            "difficulty": "EASY",
            "time_limit_ms": 1000,
            "memory_limit_mb": 256,
            "test_cases": [
                {"input_data": "1 2\n", "expected_output": "3\n", "is_sample": True},
                {"input_data": "100 200\n", "expected_output": "300\n", "is_sample": False},
            ],
        },
        headers=_headers(owner, settings),
    )
    assert res_prob.status_code == 201
    prob_data = res_prob.json()
    prob_id = prob_data["id"]
    assert prob_data["code"] == "CLB_SUM"
    assert prob_data["is_public"] is False
    assert prob_data["org_id"] == org_id
    assert prob_data["test_case_count"] == 2
    assert prob_data["sample_count"] == 1

    # Non-manager member cannot create problem or add test case
    assert (
        client.post(
            f"/api/orgs/{org_id}/problems",
            json={"code": "BAD_P", "title": "Bad", "description": "d"},
            headers=_headers(member, settings),
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/orgs/{org_id}/problems/{prob_id}/testcases",
            json={"input_data": "5 5\n", "expected_output": "10\n", "is_sample": False},
            headers=_headers(member, settings),
        ).status_code
        == 403
    )

    # Internal problem does NOT appear in global GET /api/problems
    global_codes = [p["code"] for p in client.get("/api/problems").json()["items"]]
    assert "CLB_SUM" not in global_codes
    assert "PUB1" in global_codes

    # Outsider gets 404 on detail & top-submissions, 403 on submit
    assert client.get("/api/problems/CLB_SUM", headers=_headers(outsider, settings)).status_code == 404
    assert client.get("/api/problems/CLB_SUM/top-submissions", headers=_headers(outsider, settings)).status_code == 404
    assert (
        client.post(
            "/api/submissions",
            json={"problem_id": prob_id, "language": "python", "source_code": "print(1)"},
            headers=_headers(outsider, settings),
        ).status_code
        == 403
    )

    # Member sees problem detail (sample only, not hidden) and top-submissions
    res_mem_prob = client.get("/api/problems/CLB_SUM", headers=_headers(member, settings))
    assert res_mem_prob.status_code == 200
    assert len(res_mem_prob.json()["sample_test_cases"]) == 1
    assert res_mem_prob.json()["sample_test_cases"][0]["input_data"] == "1 2\n"
    assert client.get("/api/problems/CLB_SUM/top-submissions", headers=_headers(member, settings)).status_code == 200

    # Org owner adds another test case
    res_add_tc = client.post(
        f"/api/orgs/{org_id}/problems/{prob_id}/testcases",
        json={"input_data": "7 8\n", "expected_output": "15\n", "is_sample": False},
        headers=_headers(owner, settings),
    )
    assert res_add_tc.status_code == 201
    assert res_add_tc.json()["test_case_count"] == 3

    # 2. Org owner (role=USER) creates internal contest attaching internal problem
    now = datetime.now(timezone.utc)
    res_contest = client.post(
        f"/api/orgs/{org_id}/contests",
        json={
            "title": "Kiểm tra giữa kỳ CLB",
            "description": "Thi nội bộ",
            "start_time": (now - timedelta(minutes=10)).isoformat(),
            "end_time": (now + timedelta(hours=2)).isoformat(),
            "problem_codes": ["CLB_SUM"],
        },
        headers=_headers(owner, settings),
    )
    assert res_contest.status_code == 201
    contest_data = res_contest.json()
    contest_id = contest_data["id"]
    assert contest_data["org_id"] == org_id
    assert contest_data["can_manage"] is True
    assert contest_data["problem_count"] == 1

    # Global GET /api/contests:
    # - Anonymous / outsider does NOT see internal org contest
    anon_cids = [c["id"] for c in client.get("/api/contests").json()["items"]]
    assert contest_id not in anon_cids
    assert global_contest.id in anon_cids
    outsider_cids = [c["id"] for c in client.get("/api/contests", headers=_headers(outsider, settings)).json()["items"]]
    assert contest_id not in outsider_cids

    # - Joined member DOES see internal org contest with org_name/org_code
    mem_items = client.get("/api/contests", headers=_headers(member, settings)).json()["items"]
    mem_match = [c for c in mem_items if c["id"] == contest_id]
    assert len(mem_match) == 1
    assert mem_match[0]["org_name"] == "CLB Tin Học"
    assert mem_match[0]["org_code"] == "CLB-IT"

    # - hide_org=true hides it even for joined member
    mem_hidden_cids = [
        c["id"]
        for c in client.get("/api/contests?hide_org=true", headers=_headers(member, settings)).json()["items"]
    ]
    assert contest_id not in mem_hidden_cids

    # Outsider gets 403 on detail, standings, register
    assert client.get(f"/api/contests/{contest_id}", headers=_headers(outsider, settings)).status_code == 403
    assert client.get(f"/api/contests/{contest_id}/standings", headers=_headers(outsider, settings)).status_code == 403
    assert client.post(f"/api/contests/{contest_id}/register", headers=_headers(outsider, settings)).status_code == 403

    # Member sees detail (can_manage=False) and can register
    mem_contest = client.get(f"/api/contests/{contest_id}", headers=_headers(member, settings))
    assert mem_contest.status_code == 200
    assert mem_contest.json()["can_manage"] is False
    assert (
        client.post(f"/api/contests/{contest_id}/register", headers=_headers(member, settings)).status_code
        == 201
    )

    # Org owner (role=USER) can attach & remove problem on internal contest
    res_attach = client.post(
        f"/api/contests/{contest_id}/problems",
        json={"problem_code": "PUB1", "label": "B", "points": 200, "order_index": 2},
        headers=_headers(owner, settings),
    )
    assert res_attach.status_code == 201
    assert (
        client.delete(
            f"/api/contests/{contest_id}/problems/{pub_prob.id}",
            headers=_headers(owner, settings),
        ).status_code
        == 200
    )

    # Org owner (role=USER) still gets 403 on global contest management!
    assert (
        client.post(
            f"/api/contests/{global_contest.id}/problems",
            json={"problem_code": "PUB1", "label": "A", "points": 100, "order_index": 1},
            headers=_headers(owner, settings),
        ).status_code
        == 403
    )

    # Org list counts & detail include internal problems and contests
    org_summary = client.get("/api/orgs?search=CLB-IT").json()["items"][0]
    assert org_summary["problem_count"] == 1
    assert org_summary["contest_count"] == 1

    org_detail = client.get(f"/api/orgs/{org_id}", headers=_headers(owner, settings)).json()
    assert len(org_detail["problems"]) == 1
    assert len(org_detail["contests"]) == 1

    # Delete internal contest and internal problem cleanly
    assert (
        client.delete(
            f"/api/orgs/{org_id}/contests/{contest_id}",
            headers=_headers(owner, settings),
        ).status_code
        == 200
    )
    assert (
        client.delete(
            f"/api/orgs/{org_id}/problems/{prob_id}",
            headers=_headers(owner, settings),
        ).status_code
        == 200
    )


def test_org_internal_setter_request_workflow(org_env) -> None:
    from datetime import datetime, timedelta, timezone

    client, db, settings = org_env
    owner = User(username="set_owner", email="set_owner@antoj.local", password_hash="h", role="USER")
    applicant = User(username="set_app", email="set_app@antoj.local", password_hash="h", role="USER")
    rejected_u = User(username="set_rej", email="set_rej@antoj.local", password_hash="h", role="USER")
    db.add_all([owner, applicant, rejected_u])
    db.commit()
    for obj in (owner, applicant, rejected_u):
        db.refresh(obj)

    org_id = client.post(
        "/api/orgs",
        json={"code": "SETTER-ORG", "name": "Nhóm Setter", "is_public": True},
        headers=_headers(owner, settings),
    ).json()["id"]

    # Non-member cannot submit setter request -> 403
    assert (
        client.post(
            f"/api/orgs/{org_id}/setter-requests",
            json={"reason": "Mình muốn ra đề cho nhóm."},
            headers=_headers(applicant, settings),
        ).status_code
        == 403
    )

    # Both join as MEMBER
    assert client.post(f"/api/orgs/{org_id}/join", headers=_headers(applicant, settings)).status_code == 200
    assert client.post(f"/api/orgs/{org_id}/join", headers=_headers(rejected_u, settings)).status_code == 200

    # Applicant submits setter request -> PENDING
    res_req = client.post(
        f"/api/orgs/{org_id}/setter-requests",
        json={"reason": "Đã từng ra 10 bài thuật toán cho CLB."},
        headers=_headers(applicant, settings),
    )
    assert res_req.status_code == 201
    req_id = res_req.json()["id"]
    assert res_req.json()["status"] == "PENDING"

    # Duplicate PENDING request -> 409
    assert (
        client.post(
            f"/api/orgs/{org_id}/setter-requests",
            json={"reason": "Gửi lại lần 2."},
            headers=_headers(applicant, settings),
        ).status_code
        == 409
    )

    # Second member submits request (will be rejected)
    rej_req_id = client.post(
        f"/api/orgs/{org_id}/setter-requests",
        json={"reason": "Cho mình thử làm setter."},
        headers=_headers(rejected_u, settings),
    ).json()["id"]

    # Non-owner cannot review -> 403
    assert (
        client.post(
            f"/api/orgs/{org_id}/setter-requests/{req_id}/review",
            json={"action": "APPROVE"},
            headers=_headers(applicant, settings),
        ).status_code
        == 403
    )

    # Owner sees requests; applicant only sees own my_setter_request
    owner_detail = client.get(f"/api/orgs/{org_id}", headers=_headers(owner, settings)).json()
    assert owner_detail["is_owner"] is True
    assert len(owner_detail["setter_requests"]) == 2
    app_detail = client.get(f"/api/orgs/{org_id}", headers=_headers(applicant, settings)).json()
    assert app_detail["is_owner"] is False
    assert app_detail["setter_requests"] == []
    assert app_detail["my_setter_request"]["status"] == "PENDING"

    # Owner approves applicant -> upgrades to INSTRUCTOR (still global role USER)
    res_approve = client.post(
        f"/api/orgs/{org_id}/setter-requests/{req_id}/review",
        json={"action": "APPROVE", "review_note": "Chào mừng setter mới!"},
        headers=_headers(owner, settings),
    )
    assert res_approve.status_code == 200
    assert res_approve.json()["status"] == "APPROVED"

    # Newly approved internal setter can now create internal problem & contest!
    res_p = client.post(
        f"/api/orgs/{org_id}/problems",
        json={
            "code": "SET_P1",
            "title": "Bài của Setter nội bộ",
            "description": "Đề bài",
            "difficulty": "EASY",
        },
        headers=_headers(applicant, settings),
    )
    assert res_p.status_code == 201

    now = datetime.now(timezone.utc)
    res_c = client.post(
        f"/api/orgs/{org_id}/contests",
        json={
            "title": "Contest của Setter nội bộ",
            "start_time": (now - timedelta(minutes=5)).isoformat(),
            "end_time": (now + timedelta(hours=1)).isoformat(),
            "problem_codes": ["SET_P1"],
        },
        headers=_headers(applicant, settings),
    )
    assert res_c.status_code == 201

    # Owner rejects rejected_u -> remains MEMBER (can_manage=False)
    res_reject = client.post(
        f"/api/orgs/{org_id}/setter-requests/{rej_req_id}/review",
        json={"action": "REJECT", "review_note": "Cần thêm kinh nghiệm."},
        headers=_headers(owner, settings),
    )
    assert res_reject.status_code == 200
    assert res_reject.json()["status"] == "REJECTED"
    rej_detail = client.get(f"/api/orgs/{org_id}", headers=_headers(rejected_u, settings)).json()
    assert rej_detail["can_manage"] is False
    assert rej_detail["my_setter_request"]["review_note"] == "Cần thêm kinh nghiệm."


def test_standalone_courses_and_quizzes_api(org_env) -> None:
    client, db, settings = org_env
    admin = User(username="st_admin", email="st_admin@antoj.local", password_hash="h", role="ADMIN")
    student = User(username="st_user", email="st_user@antoj.local", password_hash="h", role="USER")
    prob = Problem(code="ST_PROB", title="Standalone Prob", description="d", difficulty="EASY", is_public=True)
    db.add_all([admin, student, prob])
    db.commit()
    for obj in (admin, student, prob):
        db.refresh(obj)

    # Regular user cannot create standalone course/quiz -> 403
    assert (
        client.post(
            "/api/courses",
            json={"title": "Course cấm"},
            headers=_headers(student, settings),
        ).status_code
        == 403
    )
    assert (
        client.post(
            "/api/quizzes",
            json={
                "title": "Quiz cấm",
                "questions": [
                    {
                        "question_text": "1+1?",
                        "option_a": "1",
                        "option_b": "2",
                        "option_c": "3",
                        "option_d": "4",
                        "correct_option": "B",
                    }
                ],
            },
            headers=_headers(student, settings),
        ).status_code
        == 403
    )

    # Admin creates standalone course (org_id=None) + lesson + quiz
    c_res = client.post(
        "/api/courses",
        json={"title": "Khóa học Python độc lập", "description": "Không thuộc org"},
        headers=_headers(admin, settings),
    )
    assert c_res.status_code == 201
    course_id = c_res.json()["id"]
    assert c_res.json()["org_id"] is None

    l_res = client.post(
        f"/api/courses/{course_id}/lessons",
        json={
            "title": "Bài 1: Hello",
            "content_md": "print('hi')",
            "problem_code": "ST_PROB",
        },
        headers=_headers(admin, settings),
    )
    assert l_res.status_code == 201

    q_res = client.post(
        "/api/quizzes",
        json={
            "title": "Quiz Python độc lập",
            "course_id": course_id,
            "time_limit_minutes": 10,
            "questions": [
                {
                    "question_text": "3 * 3 = ?",
                    "option_a": "6",
                    "option_b": "9",
                    "option_c": "12",
                    "option_d": "3",
                    "correct_option": "B",
                    "explanation": "3 nhân 3 bằng 9.",
                }
            ],
        },
        headers=_headers(admin, settings),
    )
    assert q_res.status_code == 201
    quiz_id = q_res.json()["id"]
    assert q_res.json()["org_id"] is None

    # List courses & quizzes
    courses_list = client.get("/api/courses", headers=_headers(student, settings)).json()
    assert courses_list["total"] == 1
    assert courses_list["can_manage"] is False
    assert courses_list["items"][0]["lessons"][0]["problem_code"] == "ST_PROB"

    quizzes_list = client.get("/api/quizzes", headers=_headers(admin, settings)).json()
    assert quizzes_list["total"] == 1
    assert quizzes_list["can_manage"] is True

    # GET quiz hides answers
    q_detail = client.get(f"/api/quizzes/{quiz_id}").json()
    assert "correct_option" not in q_detail["questions"][0]
    assert "explanation" not in q_detail["questions"][0]

    # Student submits attempt & views history
    qid = str(q_detail["questions"][0]["id"])
    att = client.post(
        f"/api/quizzes/{quiz_id}/attempts",
        json={"answers": {qid: "B"}},
        headers=_headers(student, settings),
    )
    assert att.status_code == 201
    assert att.json()["score"] == 1
    assert att.json()["percentage"] == 100.0
    assert att.json()["review"][0]["explanation"] == "3 nhân 3 bằng 9."

    hist = client.get(f"/api/quizzes/{quiz_id}/attempts", headers=_headers(student, settings)).json()
    assert len(hist) == 1

    # Private org course & quiz visibility on /api/courses and /api/quizzes
    outsider = User(username="priv_out", email="priv_out@antoj.local", password_hash="h", role="USER")
    db.add(outsider)
    db.commit()
    db.refresh(outsider)

    priv_org_id = client.post(
        "/api/orgs",
        json={"code": "PRIV-LQ", "name": "Nhóm Riêng Tư", "is_public": False},
        headers=_headers(student, settings),
    ).json()["id"]
    priv_course_id = client.post(
        f"/api/orgs/{priv_org_id}/courses",
        json={"title": "Khóa nội bộ riêng tư"},
        headers=_headers(student, settings),
    ).json()["id"]
    client.post(
        f"/api/orgs/{priv_org_id}/quizzes",
        json={
            "title": "Quiz nội bộ riêng tư",
            "course_id": priv_course_id,
            "questions": [
                {
                    "question_text": "2+2?",
                    "option_a": "3",
                    "option_b": "4",
                    "option_c": "5",
                    "option_d": "6",
                    "correct_option": "B",
                }
            ],
        },
        headers=_headers(student, settings),
    )

    # Member sees private org course & quiz with org_name
    st_courses = client.get("/api/courses", headers=_headers(student, settings)).json()["items"]
    assert any(c["title"] == "Khóa nội bộ riêng tư" and c["org_name"] == "Nhóm Riêng Tư" for c in st_courses)
    st_quizzes = client.get("/api/quizzes", headers=_headers(student, settings)).json()["items"]
    assert any(q["title"] == "Quiz nội bộ riêng tư" and q["org_name"] == "Nhóm Riêng Tư" for q in st_quizzes)

    # Outsider does NOT see private org course & quiz
    out_courses = client.get("/api/courses", headers=_headers(outsider, settings)).json()["items"]
    assert not any(c["title"] == "Khóa nội bộ riêng tư" for c in out_courses)
    out_quizzes = client.get("/api/quizzes", headers=_headers(outsider, settings)).json()["items"]
    assert not any(q["title"] == "Quiz nội bộ riêng tư" for q in out_quizzes)

    # hide_org=true hides org courses & quizzes even for member
    hide_courses = client.get("/api/courses?hide_org=true", headers=_headers(student, settings)).json()["items"]
    assert not any(c["org_id"] is not None for c in hide_courses)
    hide_quizzes = client.get("/api/quizzes?hide_org=true", headers=_headers(student, settings)).json()["items"]
    assert not any(q["org_id"] is not None for q in hide_quizzes)
