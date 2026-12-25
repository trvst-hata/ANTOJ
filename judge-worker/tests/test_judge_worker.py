"""Unit and Docker sandbox integration tests for ANTOJ-48 judge worker."""

from dataclasses import replace
import json
import os
import subprocess
import unittest

from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from worker.config import WorkerSettings, get_worker_settings
from worker.db import (
    Base,
    Problem,
    Submission,
    SubmissionResult,
    TestCase,
    claim_submission_for_judging,
)
from worker.main import WORKER_HEARTBEAT_KEY, parse_job_submission_id, process_job, publish_worker_heartbeat
from worker.sandbox import LANGUAGE_SPECS, SUPPORTED_LANGUAGES, DockerSandboxRunner, normalize_output


def _docker_sandbox_available(image_name: str) -> bool:
    if os.getenv("SKIP_DOCKER_TESTS") == "1":
        return False
    proc = subprocess.run(
        ["docker", "image", "inspect", image_name],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        check=False,
    )
    return proc.returncode == 0


class JudgeWorkerUnitTests(unittest.TestCase):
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
            problem = Problem(code="APLUSB", time_limit_ms=1000, memory_limit_mb=128)
            session.add(problem)
            session.flush()
            session.add_all(
                [
                    TestCase(
                        problem_id=problem.id,
                        input_data="1 2",
                        expected_output="3",
                        is_sample=True,
                        order_index=1,
                    ),
                    TestCase(
                        problem_id=problem.id,
                        input_data="100 250",
                        expected_output="350",
                        is_sample=False,
                        order_index=2,
                    ),
                    TestCase(
                        problem_id=problem.id,
                        input_data="-5 10",
                        expected_output="5",
                        is_sample=False,
                        order_index=3,
                    ),
                ]
            )
            session.commit()

        self.settings: WorkerSettings = replace(
            get_worker_settings(),
            sandbox_image=os.getenv("SANDBOX_IMAGE", "antoj-judge-sandbox:latest"),
        )

    def tearDown(self) -> None:
        Base.metadata.drop_all(self.engine)
        self.engine.dispose()

    def _create_submission(self, language: str, source_code: str, status: str = "Pending") -> int:
        with self.SessionTesting() as session:
            sub = Submission(
                user_id=1,
                problem_id=1,
                language=language,
                source_code=source_code,
                status=status,
                verdict=None if status != "Completed" else "AC",
            )
            session.add(sub)
            session.commit()
            return sub.id

    def test_normalize_output_and_payload_parsing(self) -> None:
        self.assertEqual(normalize_output("3 \r\n5\t \r\n\n"), "3\n5")
        self.assertEqual(parse_job_submission_id('{"submission_id": 42}'), 42)
        self.assertEqual(parse_job_submission_id("7"), 7)
        with self.assertRaises(ValueError):
            parse_job_submission_id('{"problem_id": 1}')

    def test_idempotency_skips_completed_submission(self) -> None:
        sub_id = self._create_submission("python", "print(0)", status="Completed")
        with self.SessionTesting() as session:
            self.assertEqual(claim_submission_for_judging(session, sub_id), "already_completed")

        runner = DockerSandboxRunner(self.settings)
        verdict = process_job(
            json.dumps({"submission_id": sub_id}),
            self.SessionTesting,
            runner,
            self.settings,
        )
        self.assertEqual(verdict, "SKIPPED")

    def test_process_job_publishes_realtime_events_on_failure(self) -> None:
        class FakePubSubRedis:
            def __init__(self) -> None:
                self.published: list[tuple[str, str]] = []

            def publish(self, channel: str, message: str) -> int:
                self.published.append((channel, message))
                return 1

        sub_id = self._create_submission("python", "print(1)")

        class FailingRunner(DockerSandboxRunner):
            def judge(self, ctx):  # type: ignore[override]
                raise RuntimeError("Simulated docker failure")

        fake_redis = FakePubSubRedis()
        verdict = process_job(
            json.dumps({"submission_id": sub_id}),
            self.SessionTesting,
            FailingRunner(self.settings),
            self.settings,
            redis_client=fake_redis,  # type: ignore[arg-type]
        )
        self.assertEqual(verdict, "FAILED")
        self.assertEqual(len(fake_redis.published), 2)
        self.assertEqual(fake_redis.published[0][0], f"antoj:submission:{sub_id}:events")
        self.assertEqual(json.loads(fake_redis.published[0][1])["status"], "Judging")
        self.assertEqual(json.loads(fake_redis.published[1][1])["status"], "Failed")

    def test_live_docker_verdicts_cpp_and_python(self) -> None:
        if not _docker_sandbox_available(self.settings.sandbox_image):
            self.skipTest("Docker sandbox image not available in this environment")

        runner = DockerSandboxRunner(self.settings)

        # 1. AC (C++)
        cpp_ac = (
            "#include <iostream>\n"
            "int main(){long long a,b; if(std::cin>>a>>b) std::cout<<(a+b)<<\"\\n\"; return 0;}\n"
        )
        sub_ac_cpp = self._create_submission("cpp", cpp_ac)
        self.assertEqual(
            process_job(json.dumps({"submission_id": sub_ac_cpp}), self.SessionTesting, runner, self.settings),
            "AC",
        )

        # 2. AC (Python)
        py_ac = "a, b = map(int, input().split())\nprint(a + b)\n"
        sub_ac_py = self._create_submission("python", py_ac)
        self.assertEqual(
            process_job(json.dumps({"submission_id": sub_ac_py}), self.SessionTesting, runner, self.settings),
            "AC",
        )

        # 3. WA (Python)
        sub_wa = self._create_submission("python", "a, b = map(int, input().split())\nprint(a - b)\n")
        self.assertEqual(
            process_job(json.dumps({"submission_id": sub_wa}), self.SessionTesting, runner, self.settings),
            "WA",
        )

        # 4. TLE (Python infinite loop)
        sub_tle = self._create_submission("python", "while True:\n    pass\n")
        self.assertEqual(
            process_job(json.dumps({"submission_id": sub_tle}), self.SessionTesting, runner, self.settings),
            "TLE",
        )

        # 5. RE (Python division by zero)
        sub_re = self._create_submission("python", "print(1 // 0)\n")
        self.assertEqual(
            process_job(json.dumps({"submission_id": sub_re}), self.SessionTesting, runner, self.settings),
            "RE",
        )

        # 6. CE (C++ syntax error)
        sub_ce = self._create_submission("cpp", "int main() { return undeclared_var; }\n")
        self.assertEqual(
            process_job(json.dumps({"submission_id": sub_ce}), self.SessionTesting, runner, self.settings),
            "CE",
        )

        # 7. MLE (Python allocating > 128 MB)
        sub_mle = self._create_submission("python", "data = bytearray(256 * 1024 * 1024)\nprint(len(data))\n")
        self.assertEqual(
            process_job(json.dumps({"submission_id": sub_mle}), self.SessionTesting, runner, self.settings),
            "MLE",
        )

        with self.SessionTesting() as session:
            s_ac = session.get(Submission, sub_ac_cpp)
            assert s_ac is not None
            self.assertEqual(s_ac.status, "Completed")
            self.assertEqual(s_ac.verdict, "AC")
            self.assertIsNotNone(s_ac.execution_time_ms)
            self.assertIsNotNone(s_ac.memory_kb)

            results_ac = session.scalars(
                select(SubmissionResult).where(SubmissionResult.submission_id == sub_ac_cpp)
            ).all()
            self.assertEqual(len(results_ac), 3)
            self.assertTrue(all(r.status == "AC" for r in results_ac))
            self.assertTrue(all(r.memory_kb is not None for r in results_ac))

            s_ce = session.get(Submission, sub_ce)
            assert s_ce is not None
            self.assertEqual(s_ce.verdict, "CE")
            self.assertIsNotNone(s_ce.compile_error)
            self.assertIn("undeclared_var", s_ce.compile_error or "")

            s_re = session.get(Submission, sub_re)
            assert s_re is not None
            self.assertEqual(s_re.verdict, "RE")
            self.assertIsNotNone(s_re.compile_error)

    def test_expanded_language_specs_and_worker_heartbeat(self) -> None:
        self.assertEqual(set(SUPPORTED_LANGUAGES), {"c", "cpp", "python", "java", "javascript"})
        self.assertEqual(LANGUAGE_SPECS["c"]["source_file"], "main.c")
        self.assertIn("gcc", LANGUAGE_SPECS["c"]["compile_cmd"])  # type: ignore[arg-type]
        self.assertEqual(LANGUAGE_SPECS["java"]["source_file"], "Main.java")
        self.assertIn("javac", LANGUAGE_SPECS["java"]["compile_cmd"])  # type: ignore[arg-type]
        self.assertEqual(LANGUAGE_SPECS["javascript"]["source_file"], "solution.js")
        self.assertIsNone(LANGUAGE_SPECS["javascript"]["compile_cmd"])
        self.assertIn("node", LANGUAGE_SPECS["javascript"]["run_cmd"])  # type: ignore[arg-type]

        saved: dict[str, tuple[str, int | None]] = {}

        class FakeRedis:
            def set(self, key: str, value: str, ex: int | None = None) -> bool:
                saved[key] = (value, ex)
                return True

        publish_worker_heartbeat(FakeRedis(), self.settings)  # type: ignore[arg-type]
        self.assertIn(WORKER_HEARTBEAT_KEY, saved)
        raw, ttl = saved[WORKER_HEARTBEAT_KEY]
        self.assertEqual(ttl, 30)
        payload = json.loads(raw)
        self.assertEqual(set(payload["supported_languages"]), set(SUPPORTED_LANGUAGES))
        self.assertIn("updated_at", payload)


if __name__ == "__main__":
    unittest.main()
