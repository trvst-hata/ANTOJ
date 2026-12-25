"""Unit and API tests for ANTOJ-47 submissions endpoints and Redis producer."""

import asyncio
from dataclasses import replace
import json
import unittest
from typing import Any

from redis.exceptions import ConnectionError as RedisConnectionError
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.routes.submissions import get_redis
from app.core.config import Settings, get_settings
from app.core.security import create_access_token
from app.db.base import Base
from app.db.session import get_db, get_session_factory
from app.main import create_app
from app.models.problem import Problem
from app.models.submission import Submission
from app.models.submission_result import SubmissionResult
from app.models.test_case import TestCase
from app.models.user import User
from app.services.submission_service import get_submission_detail, stream_submission_events


class FakeRedis:
    """Minimal in-memory Redis List & Pub/Sub stub for isolated API tests."""

    def __init__(self, fail_on_push: bool = False) -> None:
        self.lists: dict[str, list[str]] = {}
        self.published: list[tuple[str, str]] = []
        self.fail_on_push = fail_on_push

    def rpush(self, key: str, value: str) -> int:
        if self.fail_on_push:
            raise RedisConnectionError("Simulated Redis outage")
        bucket = self.lists.setdefault(key, [])
        bucket.append(value)
        return len(bucket)

    def publish(self, channel: str, message: str) -> int:
        self.published.append((channel, message))
        return 1

    def lrange(self, key: str, start: int, end: int) -> list[str]:
        items = self.lists.get(key, [])
        if end == -1:
            return items[start:]
        return items[start : end + 1]

    def ping(self) -> bool:
        return not self.fail_on_push


async def _call_asgi(
    app: Any,
    method: str,
    path: str,
    body: dict[str, Any] | None = None,
    headers: dict[str, str] | None = None,
) -> tuple[int, dict[str, Any]]:
    raw_body = json.dumps(body).encode("utf-8") if body is not None else b""
    req_headers: list[tuple[bytes, bytes]] = [
        (b"host", b"testserver"),
        (b"content-type", b"application/json"),
        (b"content-length", str(len(raw_body)).encode("ascii")),
    ]
    for key, value in (headers or {}).items():
        req_headers.append((key.lower().encode("ascii"), value.encode("utf-8")))

    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": method.upper(),
        "scheme": "http",
        "path": path,
        "raw_path": path.encode("ascii"),
        "query_string": b"",
        "headers": req_headers,
        "client": ("127.0.0.1", 50000),
        "server": ("testserver", 80),
    }

    sent_request = False
    status_code = 500
    chunks: list[bytes] = []

    async def receive() -> dict[str, Any]:
        nonlocal sent_request
        if not sent_request:
            sent_request = True
            return {"type": "http.request", "body": raw_body, "more_body": False}
        return {"type": "http.disconnect"}

    async def send(message: dict[str, Any]) -> None:
        nonlocal status_code
        if message["type"] == "http.response.start":
            status_code = message["status"]
        elif message["type"] == "http.response.body":
            chunks.append(message.get("body", b""))

    await app(scope, receive, send)
    payload = json.loads(b"".join(chunks).decode("utf-8"))
    return status_code, payload


class SubmissionsApiTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine(
            "sqlite:///:memory:",
            connect_args={"check_same_thread": False},
            poolclass=StaticPool,
            future=True,
        )
        Base.metadata.create_all(self.engine)
        self.SessionTesting = sessionmaker(
            bind=self.engine, autocommit=False, autoflush=False, expire_on_commit=False
        )

        with self.SessionTesting() as session:
            user = User(
                username="tester",
                email="tester@antoj.local",
                password_hash="hashed",
                role="USER",
            )
            problem = Problem(
                code="APLUSB",
                title="A + B",
                description="Sum two integers",
                difficulty="EASY",
                time_limit_ms=1000,
                memory_limit_mb=256,
                created_by=1,
            )
            session.add_all([user, problem])
            session.commit()

        self.fake_redis = FakeRedis()
        self.settings: Settings = replace(
            get_settings(),
            jwt_secret_key="test-jwt-secret-key",
            judge_queue_key="antoj:judge:queue",
            auth_dev_fallback_enabled=True,
            auth_dev_default_user_id=1,
            max_source_code_bytes=1024,
        )
        self.app = create_app()

        def override_db():
            db = self.SessionTesting()
            try:
                yield db
            finally:
                db.close()

        self.app.dependency_overrides[get_db] = override_db
        self.app.dependency_overrides[get_session_factory] = lambda: self.SessionTesting
        self.app.dependency_overrides[get_redis] = lambda: self.fake_redis
        self.app.dependency_overrides[get_settings] = lambda: self.settings

    def tearDown(self) -> None:
        self.app.dependency_overrides.clear()
        Base.metadata.drop_all(self.engine)
        self.engine.dispose()

    def request(
        self,
        method: str,
        path: str,
        body: dict[str, Any] | None = None,
        headers: dict[str, str] | None = None,
    ) -> tuple[int, dict[str, Any]]:
        return asyncio.run(_call_asgi(self.app, method, path, body=body, headers=headers))

    def test_submit_with_jwt_persists_and_enqueues_job(self) -> None:
        token = create_access_token(user_id=1, secret_key=self.settings.jwt_secret_key)
        code = '#include <iostream>\nint main(){int a,b;std::cin>>a>>b;std::cout<<a+b;}\n'

        status_code, data = self.request(
            "POST",
            "/api/submissions",
            body={"problem_id": 1, "language": "cpp", "source_code": code},
            headers={"Authorization": f"Bearer {token}"},
        )

        self.assertEqual(status_code, 201)
        self.assertEqual(data["submission_id"], 1)
        self.assertEqual(data["user_id"], 1)
        self.assertEqual(data["problem_id"], 1)
        self.assertEqual(data["language"], "cpp")
        self.assertEqual(data["status"], "Pending")
        self.assertIsNone(data["verdict"])
        self.assertEqual(data["queue_name"], "antoj:judge:queue")

        queued = self.fake_redis.lrange("antoj:judge:queue", 0, -1)
        self.assertEqual(len(queued), 1)
        job = json.loads(queued[0])
        self.assertEqual(job["submission_id"], 1)
        self.assertEqual(job["problem_id"], 1)
        self.assertEqual(job["user_id"], 1)
        self.assertEqual(job["language"], "cpp")
        self.assertEqual(job["source_code"], code)
        self.assertEqual(job["time_limit_ms"], 1000)
        self.assertEqual(job["memory_limit_mb"], 256)
        self.assertIn("enqueued_at", job)

        get_status, detail = self.request("GET", "/api/submissions/1")
        self.assertEqual(get_status, 200)
        self.assertEqual(detail["id"], 1)
        self.assertEqual(detail["submission_id"], 1)
        self.assertEqual(detail["status"], "Pending")
        self.assertIsNone(detail["verdict"])
        self.assertIsNone(detail["execution_time_ms"])
        self.assertIsNone(detail["memory_kb"])

    def test_submit_standalone_dev_fallback_and_python_language(self) -> None:
        status_code, data = self.request(
            "POST",
            "/api/submissions",
            body={
                "problem_id": 1,
                "language": "python",
                "source_code": "a, b = map(int, input().split())\nprint(a + b)\n",
            },
        )
        self.assertEqual(status_code, 201)
        self.assertEqual(data["user_id"], 1)
        self.assertEqual(data["language"], "python")
        self.assertEqual(data["status"], "Pending")

    def test_invalid_jwt_returns_401_even_with_fallback_enabled(self) -> None:
        status_code, _ = self.request(
            "POST",
            "/api/submissions",
            body={"problem_id": 1, "language": "python", "source_code": "print(1)"},
            headers={"Authorization": "Bearer invalid.token.value"},
        )
        self.assertEqual(status_code, 401)

    def test_missing_auth_returns_401_when_fallback_disabled(self) -> None:
        self.settings = replace(self.settings, auth_dev_fallback_enabled=False)
        status_code, _ = self.request(
            "POST",
            "/api/submissions",
            body={"problem_id": 1, "language": "python", "source_code": "print(1)"},
        )
        self.assertEqual(status_code, 401)

    def test_validation_rejects_invalid_language_blank_code_and_missing_problem(self) -> None:
        s1, _ = self.request(
            "POST",
            "/api/submissions",
            body={"problem_id": 1, "language": "rust", "source_code": "fn main() {}"},
        )
        self.assertEqual(s1, 422)

        s2, _ = self.request(
            "POST",
            "/api/submissions",
            body={"problem_id": 1, "language": "python", "source_code": "   \n\t  "},
        )
        self.assertEqual(s2, 422)

        s3, _ = self.request(
            "POST",
            "/api/submissions",
            body={"problem_id": 999, "language": "python", "source_code": "print(1)"},
        )
        self.assertEqual(s3, 404)

        s4, _ = self.request(
            "POST",
            "/api/submissions",
            body={"problem_id": 1, "language": "python", "source_code": "x" * 2048},
        )
        self.assertEqual(s4, 422)

    def test_redis_outage_compensates_db_row_and_returns_503(self) -> None:
        self.fake_redis.fail_on_push = True
        status_code, _ = self.request(
            "POST",
            "/api/submissions",
            body={"problem_id": 1, "language": "python", "source_code": "print(3)"},
        )
        self.assertEqual(status_code, 503)

        with self.SessionTesting() as session:
            rows = session.scalars(select(Submission)).all()
            self.assertEqual(len(rows), 0)

    def test_get_submission_not_found(self) -> None:
        status_code, _ = self.request("GET", "/api/submissions/9999")
        self.assertEqual(status_code, 404)

    def test_submission_history_isolation_and_hidden_test_masking(self) -> None:
        with self.SessionTesting() as session:
            other_user = User(
                username="other_student",
                email="other@antoj.local",
                password_hash="hashed",
                role="STUDENT",
            )
            admin_user = User(
                username="admin_user",
                email="admin@antoj.local",
                password_hash="hashed",
                role="ADMIN",
            )
            session.add_all([other_user, admin_user])
            session.flush()

            sample_tc = TestCase(
                problem_id=1,
                input_data="1 2",
                expected_output="3",
                is_sample=True,
                order_index=1,
            )
            hidden_tc = TestCase(
                problem_id=1,
                input_data="100 200",
                expected_output="300",
                is_sample=False,
                order_index=2,
            )
            session.add_all([sample_tc, hidden_tc])
            session.flush()

            sub_u1 = Submission(
                user_id=1,
                problem_id=1,
                language="cpp",
                source_code="int main(){return 0;}",
                status="Completed",
                verdict="WA",
                execution_time_ms=15,
                memory_kb=1024,
            )
            sub_u2 = Submission(
                user_id=other_user.id,
                problem_id=1,
                language="python",
                source_code="print(42)",
                status="Completed",
                verdict="AC",
                execution_time_ms=30,
                memory_kb=4096,
            )
            session.add_all([sub_u1, sub_u2])
            session.flush()

            session.add_all(
                [
                    SubmissionResult(
                        submission_id=sub_u1.id,
                        test_case_id=sample_tc.id,
                        status="AC",
                        execution_time_ms=10,
                        actual_output="3",
                    ),
                    SubmissionResult(
                        submission_id=sub_u1.id,
                        test_case_id=hidden_tc.id,
                        status="WA",
                        execution_time_ms=15,
                        actual_output="299",
                    ),
                ]
            )
            session.commit()
            sub_u1_id = sub_u1.id
            sub_u2_id = sub_u2.id
            other_id = other_user.id
            admin_id = admin_user.id

        u1_token = create_access_token(user_id=1, secret_key=self.settings.jwt_secret_key)
        u2_token = create_access_token(user_id=other_id, secret_key=self.settings.jwt_secret_key)
        admin_token = create_access_token(user_id=admin_id, secret_key=self.settings.jwt_secret_key)

        # User 1 sees only own submissions with passed/total counts
        list_status, list_body = self.request(
            "GET",
            "/api/submissions",
            headers={"Authorization": f"Bearer {u1_token}"},
        )
        self.assertEqual(list_status, 200)
        self.assertEqual(list_body["total"], 1)
        item = list_body["items"][0]
        self.assertEqual(item["submission_id"], sub_u1_id)
        self.assertEqual(item["problem_code"], "APLUSB")
        self.assertEqual(item["problem_title"], "A + B")
        self.assertEqual(item["passed_test_cases"], 1)
        self.assertEqual(item["total_test_cases"], 2)

        # Owner sees full code and sample I/O, while hidden test I/O is masked
        det_status, det_body = self.request(
            "GET",
            f"/api/submissions/{sub_u1_id}",
            headers={"Authorization": f"Bearer {u1_token}"},
        )
        self.assertEqual(det_status, 200)
        self.assertEqual(det_body["source_code"], "int main(){return 0;}")
        self.assertEqual(len(det_body["test_results"]), 2)
        tc1, tc2 = det_body["test_results"]
        self.assertTrue(tc1["is_sample"])
        self.assertTrue(tc1["passed"])
        self.assertEqual(tc1["input_data"], "1 2")
        self.assertEqual(tc1["expected_output"], "3")
        self.assertEqual(tc1["actual_output"], "3")
        self.assertFalse(tc2["is_sample"])
        self.assertFalse(tc2["passed"])
        self.assertIsNone(tc2["input_data"])
        self.assertIsNone(tc2["expected_output"])
        self.assertIsNone(tc2["actual_output"])

        # Another student cannot view user 1's submission
        forbid_status, _ = self.request(
            "GET",
            f"/api/submissions/{sub_u1_id}",
            headers={"Authorization": f"Bearer {u2_token}"},
        )
        self.assertEqual(forbid_status, 403)

        # Admin can inspect any submission
        admin_status, _ = self.request(
            "GET",
            f"/api/submissions/{sub_u2_id}",
            headers={"Authorization": f"Bearer {admin_token}"},
        )
        self.assertEqual(admin_status, 200)

        # Unauthenticated returns 401 when dev fallback is disabled
        self.settings = replace(self.settings, auth_dev_fallback_enabled=False)
        unauth_list, _ = self.request("GET", "/api/submissions")
        unauth_detail, _ = self.request("GET", f"/api/submissions/{sub_u1_id}")
        self.assertEqual(unauth_list, 401)
        self.assertEqual(unauth_detail, 401)

    def test_submission_detail_returns_compile_error_and_per_case_memory_kb(self) -> None:
        with self.SessionTesting() as db:
            u1 = User(
                username="ce_user",
                email="ce_user@antoj.local",
                password_hash="h",
                role="STUDENT",
            )
            problem = Problem(
                code="CE_PROB",
                title="CE Problem",
                description="Desc",
                difficulty="EASY",
                time_limit_ms=1000,
                memory_limit_mb=128,
                is_public=True,
            )
            db.add_all([u1, problem])
            db.flush()
            tc_sample = TestCase(
                problem_id=problem.id,
                input_data="1 2",
                expected_output="3",
                is_sample=True,
                order_index=1,
            )
            tc_hidden = TestCase(
                problem_id=problem.id,
                input_data="secret",
                expected_output="hidden",
                is_sample=False,
                order_index=2,
            )
            db.add_all([tc_sample, tc_hidden])
            db.flush()

            sub_ce = Submission(
                user_id=u1.id,
                problem_id=problem.id,
                language="cpp",
                source_code="int main(){ return oops; }",
                status="Completed",
                verdict="CE",
                execution_time_ms=0,
                memory_kb=0,
                compile_error="error: 'oops' was not declared in this scope",
            )
            sub_ac = Submission(
                user_id=u1.id,
                problem_id=problem.id,
                language="cpp",
                source_code="int main(){ return 0; }",
                status="Completed",
                verdict="AC",
                execution_time_ms=12,
                memory_kb=2048,
            )
            db.add_all([sub_ce, sub_ac])
            db.flush()

            db.add_all(
                [
                    SubmissionResult(
                        submission_id=sub_ac.id,
                        test_case_id=tc_sample.id,
                        status="AC",
                        execution_time_ms=8,
                        memory_kb=1024,
                        actual_output="3",
                    ),
                    SubmissionResult(
                        submission_id=sub_ac.id,
                        test_case_id=tc_hidden.id,
                        status="AC",
                        execution_time_ms=12,
                        memory_kb=2048,
                        actual_output="hidden",
                    ),
                ]
            )
            db.commit()
            token = create_access_token(user=u1, settings=self.settings)
            ce_id, ac_id = sub_ce.id, sub_ac.id

        headers = {"Authorization": f"Bearer {token}"}
        ce_status, ce_body = self.request("GET", f"/api/submissions/{ce_id}", headers=headers)
        self.assertEqual(ce_status, 200)
        self.assertEqual(ce_body["verdict"], "CE")
        self.assertIn("oops", ce_body["compile_error"])

        ac_status, ac_body = self.request("GET", f"/api/submissions/{ac_id}", headers=headers)
        self.assertEqual(ac_status, 200)
        self.assertEqual(len(ac_body["test_results"]), 2)
        tc1, tc2 = ac_body["test_results"]
        self.assertEqual(tc1["memory_kb"], 1024)
        self.assertEqual(tc2["memory_kb"], 2048)
        self.assertIsNone(tc2["input_data"])
        self.assertIsNone(tc2["expected_output"])
        self.assertIsNone(tc2["actual_output"])
    def test_stream_submission_not_found(self) -> None:
        status_code, _ = self.request("GET", "/api/submissions/9999/stream")
        self.assertEqual(status_code, 404)

    def test_stream_completed_submission_emits_status_and_done_via_http(self) -> None:
        with self.SessionTesting() as session:
            sub = Submission(
                user_id=1,
                problem_id=1,
                language="python",
                source_code="print(3)",
                status="Completed",
                verdict="AC",
                execution_time_ms=12,
                memory_kb=1024,
            )
            session.add(sub)
            session.commit()
            sub_id = sub.id

        async def _call_stream() -> tuple[int, str]:
            scope = {
                "type": "http",
                "asgi": {"version": "3.0"},
                "http_version": "1.1",
                "method": "GET",
                "scheme": "http",
                "path": f"/api/submissions/{sub_id}/stream",
                "raw_path": f"/api/submissions/{sub_id}/stream".encode("ascii"),
                "query_string": b"",
                "headers": [(b"host", b"testserver")],
                "client": ("127.0.0.1", 50000),
                "server": ("testserver", 80),
            }
            status_code = 500
            chunks: list[bytes] = []

            async def receive() -> dict[str, Any]:
                return {"type": "http.disconnect"}

            async def send(message: dict[str, Any]) -> None:
                nonlocal status_code
                if message["type"] == "http.response.start":
                    status_code = message["status"]
                elif message["type"] == "http.response.body":
                    chunks.append(message.get("body", b""))

            await self.app(scope, receive, send)
            return status_code, b"".join(chunks).decode("utf-8")

        status_code, body = asyncio.run(_call_stream())
        self.assertEqual(status_code, 200)
        self.assertIn("event: status", body)
        self.assertIn("event: done", body)
        self.assertIn('"verdict":"AC"', body)

    def test_stream_submission_events_tracks_pending_to_judging_to_completed(self) -> None:
        with self.SessionTesting() as session:
            sub = Submission(
                user_id=1,
                problem_id=1,
                language="cpp",
                source_code="int main(){}",
                status="Pending",
                verdict=None,
            )
            session.add(sub)
            session.commit()
            sub_id = sub.id
            initial = get_submission_detail(db=session, submission_id=sub_id)

        async def _collect_transitions() -> list[str]:
            async def _simulate_worker() -> None:
                await asyncio.sleep(0.03)
                with self.SessionTesting() as db:
                    row = db.get(Submission, sub_id)
                    assert row is not None
                    row.status = "Judging"
                    db.commit()
                await asyncio.sleep(0.03)
                with self.SessionTesting() as db:
                    row = db.get(Submission, sub_id)
                    assert row is not None
                    row.status = "Completed"
                    row.verdict = "AC"
                    row.execution_time_ms = 25
                    row.memory_kb = 2048
                    db.commit()

            worker_task = asyncio.create_task(_simulate_worker())
            frames: list[str] = []
            async for frame in stream_submission_events(
                submission_id=sub_id,
                initial_detail=initial,
                session_factory=self.SessionTesting,
                redis_client=self.fake_redis,  # type: ignore[arg-type]
                poll_interval_s=0.01,
                max_wait_s=2.0,
            ):
                frames.append(frame)
            await worker_task
            return frames

        frames = asyncio.run(_collect_transitions())
        joined = "".join(frames)
        self.assertIn('"status":"Pending"', joined)
        self.assertIn('"status":"Judging"', joined)
        self.assertIn('"status":"Completed"', joined)
        self.assertIn('"verdict":"AC"', joined)
        self.assertTrue(frames[-1].startswith("event: done"))

    def test_stream_submission_auth_and_ownership_enforcement(self) -> None:
        with self.SessionTesting() as session:
            other_user = User(
                username="sse_other",
                email="sse_other@antoj.local",
                password_hash="hashed",
                role="STUDENT",
            )
            admin_user = User(
                username="sse_admin",
                email="sse_admin@antoj.local",
                password_hash="hashed",
                role="ADMIN",
            )
            session.add_all([other_user, admin_user])
            session.flush()

            sub = Submission(
                user_id=1,
                problem_id=1,
                language="python",
                source_code="print(3)",
                status="Completed",
                verdict="AC",
                execution_time_ms=10,
                memory_kb=1024,
            )
            session.add(sub)
            session.commit()
            sub_id = sub.id
            other_id = other_user.id
            admin_id = admin_user.id

        self.settings = replace(self.settings, auth_dev_fallback_enabled=False)
        owner_token = create_access_token(user_id=1, secret_key=self.settings.jwt_secret_key)
        other_token = create_access_token(user_id=other_id, secret_key=self.settings.jwt_secret_key)
        admin_token = create_access_token(user_id=admin_id, secret_key=self.settings.jwt_secret_key)

        async def _check_stream_status(token: str | None) -> int:
            status_code = 0
            sent = False

            async def receive() -> dict[str, Any]:
                nonlocal sent
                if not sent:
                    sent = True
                    return {"type": "http.request", "body": b"", "more_body": False}
                return {"type": "http.disconnect"}

            async def send(message: dict[str, Any]) -> None:
                nonlocal status_code
                if message["type"] == "http.response.start":
                    status_code = message["status"]

            scope = {
                "type": "http",
                "asgi": {"version": "3.0"},
                "http_version": "1.1",
                "method": "GET",
                "scheme": "http",
                "path": f"/api/submissions/{sub_id}/stream",
                "raw_path": f"/api/submissions/{sub_id}/stream".encode("ascii"),
                "query_string": f"token={token}".encode("ascii") if token else b"",
                "headers": [],
            }
            await self.app(scope, receive, send)
            return status_code

        self.assertEqual(asyncio.run(_check_stream_status(None)), 401)
        self.assertEqual(asyncio.run(_check_stream_status(other_token)), 403)
        self.assertEqual(asyncio.run(_check_stream_status(owner_token)), 200)
        self.assertEqual(asyncio.run(_check_stream_status(admin_token)), 200)


if __name__ == "__main__":
    unittest.main()
