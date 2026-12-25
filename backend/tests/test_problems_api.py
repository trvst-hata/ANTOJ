"""Unit and integration tests for ANTOJ-43 and ANTOJ-45 problem APIs."""

from collections.abc import Generator
from dataclasses import replace

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import Settings, get_settings
from app.core.security import create_access_token, hash_password
from app.db.base import Base
from app.db.session import get_db
from app.main import create_app
from app.models.problem import Problem
from app.models.test_case import TestCase
from app.models.user import User

TEST_JWT_SECRET = "test-only-jwt-secret-key-at-least-32-bytes"


def get_test_settings() -> Settings:
    return replace(
        get_settings(),
        app_name="ANTOJ Problems Test API",
        app_env="testing",
        database_url="sqlite://",
        jwt_secret_key=TEST_JWT_SECRET,
        jwt_algorithm="HS256",
        jwt_access_token_expire_minutes=60,
        cors_origins=("http://localhost:5173",),
        auth_dev_fallback_enabled=False,
    )


@pytest.fixture()
def db_session() -> Generator[Session, None, None]:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
        future=True,
    )
    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(
        bind=engine, autocommit=False, autoflush=False, expire_on_commit=False
    )
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)
        engine.dispose()


@pytest.fixture()
def client(db_session: Session) -> Generator[TestClient, None, None]:
    app = create_app()
    test_settings = get_test_settings()

    def override_get_db() -> Generator[Session, None, None]:
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_settings] = lambda: test_settings

    with TestClient(app) as test_client:
        yield test_client

    app.dependency_overrides.clear()


def _seed_problems(db_session: Session) -> dict[str, int]:
    admin = User(
        username="admin",
        email="admin@antoj.local",
        password_hash=hash_password("AdminPass@123"),
        role="ADMIN",
    )
    student = User(
        username="student01",
        email="student01@antoj.local",
        password_hash=hash_password("StudentPass@123"),
        role="STUDENT",
    )
    db_session.add_all([admin, student])
    db_session.flush()

    p1 = Problem(
        code="APLUSB",
        title="Tính tổng A + B",
        description="Cho hai số nguyên A và B.",
        input_format="Một dòng gồm 2 số nguyên A và B.",
        output_format="Tổng A + B.",
        constraints="-10^9 <= A, B <= 10^9",
        difficulty="EASY",
        time_limit_ms=1000,
        memory_limit_mb=256,
        is_public=True,
        created_by=admin.id,
    )
    p2 = Problem(
        code="TWOSUM",
        title="Tìm cặp chỉ số có tổng K",
        description="Tìm hai phần tử trong mảng có tổng bằng K.",
        difficulty="MEDIUM",
        time_limit_ms=1500,
        memory_limit_mb=256,
        is_public=True,
        created_by=admin.id,
    )
    p3 = Problem(
        code="SHORTPATH",
        title="Đường đi ngắn nhất",
        description="Tìm đường đi ngắn nhất trên đồ thị có trọng số.",
        difficulty="HARD",
        time_limit_ms=2000,
        memory_limit_mb=512,
        is_public=True,
        created_by=admin.id,
    )
    p_hidden = Problem(
        code="DRAFT01",
        title="Bài thi nội bộ",
        description="Chưa công khai.",
        difficulty="HARD",
        time_limit_ms=1000,
        memory_limit_mb=256,
        is_public=False,
        created_by=admin.id,
    )
    db_session.add_all([p1, p2, p3, p_hidden])
    db_session.flush()

    db_session.add_all(
        [
            TestCase(
                problem_id=p1.id,
                input_data="1 2",
                expected_output="3",
                is_sample=True,
                order_index=1,
            ),
            TestCase(
                problem_id=p1.id,
                input_data="10 20",
                expected_output="30",
                is_sample=True,
                order_index=2,
            ),
            TestCase(
                problem_id=p1.id,
                input_data="999999999 1",
                expected_output="1000000000",
                is_sample=False,
                order_index=3,
            ),
        ]
    )
    db_session.commit()
    return {"admin_id": admin.id, "student_id": student.id, "p1_id": p1.id}


def test_list_problems_returns_only_public_and_supports_filters(
    client: TestClient, db_session: Session
) -> None:
    _seed_problems(db_session)

    res = client.get("/api/problems")
    assert res.status_code == 200
    body = res.json()
    assert body["total"] == 3
    codes = [item["code"] for item in body["items"]]
    assert codes == ["APLUSB", "TWOSUM", "SHORTPATH"]
    assert "DRAFT01" not in codes

    # Keyword search (matches code or title)
    search_res = client.get("/api/problems", params={"search": "twosum"})
    assert search_res.status_code == 200
    assert search_res.json()["total"] == 1
    assert search_res.json()["items"][0]["code"] == "TWOSUM"

    # Difficulty filter
    diff_res = client.get("/api/problems", params={"difficulty": "HARD"})
    assert diff_res.status_code == 200
    assert diff_res.json()["total"] == 1
    assert diff_res.json()["items"][0]["code"] == "SHORTPATH"

    # Pagination
    page_res = client.get("/api/problems", params={"page": 2, "page_size": 2})
    assert page_res.status_code == 200
    page_body = page_res.json()
    assert page_body["total"] == 3
    assert page_body["total_pages"] == 2
    assert len(page_body["items"]) == 1
    assert page_body["items"][0]["code"] == "SHORTPATH"


def test_problem_detail_returns_only_sample_tests_and_hides_private_problems(
    client: TestClient, db_session: Session
) -> None:
    ids = _seed_problems(db_session)
    test_settings = get_test_settings()
    student = db_session.get(User, ids["student_id"])
    admin = db_session.get(User, ids["admin_id"])
    assert student is not None and admin is not None

    # Fetch by code (case-insensitive)
    detail_res = client.get("/api/problems/aplusb")
    assert detail_res.status_code == 200
    detail = detail_res.json()
    assert detail["code"] == "APLUSB"
    assert detail["input_format"] is not None
    assert detail["output_format"] is not None
    assert detail["constraints"] == "-10^9 <= A, B <= 10^9"
    assert len(detail["sample_test_cases"]) == 2
    assert [tc["input_data"] for tc in detail["sample_test_cases"]] == ["1 2", "10 20"]

    # Fetch by numeric ID
    by_id_res = client.get(f"/api/problems/{ids['p1_id']}")
    assert by_id_res.status_code == 200
    assert by_id_res.json()["code"] == "APLUSB"

    # Non-existent problem returns 404
    assert client.get("/api/problems/NOTEXIST").status_code == 404

    # Private problem returns 404 for anonymous and normal student
    assert client.get("/api/problems/DRAFT01").status_code == 404
    student_token = create_access_token(user=student, settings=test_settings)
    assert (
        client.get(
            "/api/problems/DRAFT01",
            headers={"Authorization": f"Bearer {student_token}"},
        ).status_code
        == 404
    )

    # Admin can inspect unpublished problem
    admin_token = create_access_token(user=admin, settings=test_settings)
    admin_res = client.get(
        "/api/problems/DRAFT01",
        headers={"Authorization": f"Bearer {admin_token}"},
    )
    assert admin_res.status_code == 200
    assert admin_res.json()["code"] == "DRAFT01"


def test_manage_problems_and_testcases_rbac_and_lifecycle(
    client: TestClient, db_session: Session
) -> None:
    import io
    import zipfile

    ids = _seed_problems(db_session)
    test_settings = get_test_settings()
    student = db_session.get(User, ids["student_id"])
    admin = db_session.get(User, ids["admin_id"])
    assert student is not None and admin is not None

    setter = User(
        username="setter01",
        email="setter01@antoj.local",
        password_hash="hash",
        role="SETTER",
    )
    db_session.add(setter)
    db_session.commit()
    db_session.refresh(setter)

    student_headers = {"Authorization": f"Bearer {create_access_token(user=student, settings=test_settings)}"}
    setter_headers = {"Authorization": f"Bearer {create_access_token(user=setter, settings=test_settings)}"}
    admin_headers = {"Authorization": f"Bearer {create_access_token(user=admin, settings=test_settings)}"}

    # Anonymous and STUDENT blocked from management endpoints
    assert client.get("/api/problems/manage").status_code == 401
    assert client.get("/api/problems/manage", headers=student_headers).status_code == 403
    assert client.post(
        "/api/problems",
        json={"code": "NOPE", "title": "Nope", "description": "No"},
        headers=student_headers,
    ).status_code == 403

    # SETTER can inspect hidden drafts and list all problems with test case counts
    setter_detail = client.get("/api/problems/DRAFT01", headers=setter_headers)
    assert setter_detail.status_code == 200
    assert setter_detail.json()["code"] == "DRAFT01"

    manage_res = client.get("/api/problems/manage", headers=setter_headers)
    assert manage_res.status_code == 200
    manage_body = manage_res.json()
    assert manage_body["total"] == 4
    by_code = {item["code"]: item for item in manage_body["items"]}
    assert by_code["APLUSB"]["test_case_count"] == 3
    assert by_code["APLUSB"]["sample_count"] == 2
    assert "DRAFT01" in by_code

    hidden_only = client.get(
        "/api/problems/manage",
        params={"visibility": "HIDDEN"},
        headers=setter_headers,
    )
    assert hidden_only.status_code == 200
    assert [i["code"] for i in hidden_only.json()["items"]] == ["DRAFT01"]

    # Full CRUD lifecycle for problem + test cases (.in/.out and .zip)
    create_res = client.post(
        "/api/problems",
        json={
            "code": "SUMARR",
            "title": "Tổng mảng",
            "description": "Tính tổng các phần tử trong mảng.",
            "difficulty": "EASY",
            "time_limit_ms": 1000,
            "memory_limit_mb": 256,
            "is_public": False,
        },
        headers=setter_headers,
    )
    assert create_res.status_code == 201
    new_pid = create_res.json()["id"]

    update_res = client.put(
        f"/api/problems/{new_pid}",
        json={"title": "Tổng mảng 1D", "is_public": True},
        headers=setter_headers,
    )
    assert update_res.status_code == 200
    assert update_res.json()["title"] == "Tổng mảng 1D"
    assert update_res.json()["is_public"] is True

    # Upload .in/.out pair
    pair_res = client.post(
        f"/api/problems/{new_pid}/testcases",
        params={"is_sample": "true"},
        files=[
            ("files", ("t1.in", b"3\n1 2 3\n", "text/plain")),
            ("files", ("t1.out", b"6\n", "text/plain")),
        ],
        headers=setter_headers,
    )
    assert pair_res.status_code == 201
    assert pair_res.json()["uploaded_count"] == 1
    first_tc_id = pair_res.json()["test_cases"][0]["id"]

    # Upload .zip archive
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("t2.in", "2\n10 20\n")
        zf.writestr("t2.out", "30\n")
    buf.seek(0)
    zip_res = client.post(
        f"/api/problems/{new_pid}/testcases",
        files=[("files", ("tests.zip", buf.getvalue(), "application/zip"))],
        headers=admin_headers,
    )
    assert zip_res.status_code == 201
    assert zip_res.json()["uploaded_count"] == 1

    # Toggle sample flag & delete single test case
    toggle_res = client.patch(
        f"/api/problems/{new_pid}/testcases/{first_tc_id}/sample",
        params={"is_sample": "false"},
        headers=setter_headers,
    )
    assert toggle_res.status_code == 200
    assert toggle_res.json()["is_sample"] is False

    list_tc = client.get(f"/api/problems/{new_pid}/testcases", headers=setter_headers)
    assert list_tc.status_code == 200
    assert len(list_tc.json()) == 2

    del_tc = client.delete(
        f"/api/problems/{new_pid}/testcases/{first_tc_id}",
        headers=setter_headers,
    )
    assert del_tc.status_code == 200

    # Delete problem
    del_prob = client.delete(f"/api/problems/{new_pid}", headers=admin_headers)
    assert del_prob.status_code == 200
    assert client.get(f"/api/problems/{new_pid}", headers=admin_headers).status_code == 404


def test_problems_ac_stats_personal_status_filter_and_sort(
    client: TestClient, db_session: Session
) -> None:
    from sqlalchemy import select
    from app.models.submission import Submission

    ids = _seed_problems(db_session)
    test_settings = get_test_settings()
    student = db_session.get(User, ids["student_id"])
    admin = db_session.get(User, ids["admin_id"])
    assert student is not None and admin is not None

    p1 = db_session.scalar(select(Problem).where(Problem.code == "APLUSB"))
    p2 = db_session.scalar(select(Problem).where(Problem.code == "TWOSUM"))
    p3 = db_session.scalar(select(Problem).where(Problem.code == "SHORTPATH"))
    assert p1 is not None and p2 is not None and p3 is not None

    # APLUSB: 2 users AC (student + admin), 3 submissions (2 AC, 1 WA) => ac_rate 66.7, accepted_count 2
    # TWOSUM: 0 users AC, 1 submission (student WA) => ac_rate 0.0, accepted_count 0, student=ATTEMPTED
    # SHORTPATH: 0 submissions => ac_rate 0.0, accepted_count 0, student=UNTRIED
    db_session.add_all(
        [
            Submission(user_id=student.id, problem_id=p1.id, language="python", source_code="print(1)", status="Completed", verdict="WA"),
            Submission(user_id=student.id, problem_id=p1.id, language="python", source_code="print(2)", status="Completed", verdict="AC"),
            Submission(user_id=admin.id, problem_id=p1.id, language="cpp", source_code="int main(){}", status="Completed", verdict="AC"),
            Submission(user_id=student.id, problem_id=p2.id, language="python", source_code="pass", status="Completed", verdict="WA"),
        ]
    )
    db_session.commit()

    # Anonymous sees stats but user_status is None
    anon_res = client.get("/api/problems")
    assert anon_res.status_code == 200
    by_code_anon = {i["code"]: i for i in anon_res.json()["items"]}
    assert by_code_anon["APLUSB"]["accepted_count"] == 2
    assert by_code_anon["APLUSB"]["submission_count"] == 3
    assert by_code_anon["APLUSB"]["acceptance_rate"] == 66.7
    assert by_code_anon["APLUSB"]["user_status"] is None
    assert by_code_anon["SHORTPATH"]["submission_count"] == 0
    assert by_code_anon["SHORTPATH"]["acceptance_rate"] == 0.0

    # Authenticated sees personal status
    student_headers = {
        "Authorization": f"Bearer {create_access_token(user=student, settings=test_settings)}"
    }
    auth_res = client.get("/api/problems", headers=student_headers)
    assert auth_res.status_code == 200
    by_code_auth = {i["code"]: i for i in auth_res.json()["items"]}
    assert by_code_auth["APLUSB"]["user_status"] == "AC"
    assert by_code_auth["TWOSUM"]["user_status"] == "ATTEMPTED"
    assert by_code_auth["SHORTPATH"]["user_status"] == "UNTRIED"

    # Status filters
    solved = client.get("/api/problems", params={"status_filter": "SOLVED"}, headers=student_headers)
    assert [i["code"] for i in solved.json()["items"]] == ["APLUSB"]

    attempted = client.get("/api/problems", params={"status_filter": "ATTEMPTED"}, headers=student_headers)
    assert [i["code"] for i in attempted.json()["items"]] == ["TWOSUM"]

    unsolved = client.get("/api/problems", params={"status_filter": "UNSOLVED"}, headers=student_headers)
    assert [i["code"] for i in unsolved.json()["items"]] == ["TWOSUM", "SHORTPATH"]

    # Sorting
    by_ac_rate = client.get("/api/problems", params={"sort_by": "ac_rate", "sort_order": "desc"})
    assert [i["code"] for i in by_ac_rate.json()["items"]][0] == "APLUSB"

    by_diff_desc = client.get("/api/problems", params={"sort_by": "difficulty", "sort_order": "desc"})
    assert [i["code"] for i in by_diff_desc.json()["items"]] == ["SHORTPATH", "TWOSUM", "APLUSB"]

    by_code_asc = client.get("/api/problems", params={"sort_by": "code", "sort_order": "asc"})
    assert [i["code"] for i in by_code_asc.json()["items"]] == ["APLUSB", "SHORTPATH", "TWOSUM"]

    # Detail endpoint also returns stats + personal status
    detail = client.get("/api/problems/APLUSB", headers=student_headers)
    assert detail.status_code == 200
    assert detail.json()["accepted_count"] == 2
    assert detail.json()["acceptance_rate"] == 66.7
    assert detail.json()["user_status"] == "AC"
