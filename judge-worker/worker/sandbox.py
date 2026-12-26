"""Isolated Docker sandbox compiler and test-case runner for C, C++, Python, Java, and JavaScript."""

from dataclasses import dataclass
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import uuid

from worker.config import WorkerSettings
from worker.db import CaseExecutionResult, SubmissionJobContext


@dataclass(frozen=True)
class JudgeOutcome:
    """Aggregated verdict and resource metrics for a judged submission."""

    status: str
    verdict: str
    execution_time_ms: int
    memory_kb: int
    case_results: list[CaseExecutionResult]
    detail: str | None = None
    score: float = 0.0
    max_score: int = 100


def normalize_output(text: str) -> str:
    """Normalize line endings and trailing whitespace for OJ output comparison."""
    normalized = text.replace("\r\n", "\n").replace("\r", "\n")
    lines = [line.rstrip(" \t") for line in normalized.split("\n")]
    return "\n".join(lines).rstrip("\n")


SUPPORTED_LANGUAGES = ("c", "cpp", "python", "java", "javascript")

LANGUAGE_SPECS: dict[str, dict[str, object]] = {
    "c": {
        "source_file": "main.c",
        "compile_cmd": ["gcc", "-O2", "-std=c11", "-pipe", "-o", "/work/main", "/work/main.c"],
        "run_cmd": ["/work/main"],
        "expected_artifact": "main",
    },
    "cpp": {
        "source_file": "main.cpp",
        "compile_cmd": ["g++", "-O2", "-std=c++17", "-pipe", "-o", "/work/main", "/work/main.cpp"],
        "run_cmd": ["/work/main"],
        "expected_artifact": "main",
    },
    "python": {
        "source_file": "solution.py",
        "compile_cmd": None,
        "run_cmd": ["python3", "/work/solution.py"],
        "expected_artifact": None,
    },
    "java": {
        "source_file": "Main.java",
        "compile_cmd": ["javac", "-d", "/work", "/work/Main.java"],
        "run_cmd": ["java", "-cp", "/work", "Main"],
        "expected_artifact": "Main.class",
    },
    "javascript": {
        "source_file": "solution.js",
        "compile_cmd": None,
        "run_cmd": ["node", "/work/solution.js"],
        "expected_artifact": None,
    },
}


class DockerSandboxRunner:
    """Compiles and executes untrusted submissions inside hardened Docker containers."""

    def __init__(self, settings: WorkerSettings) -> None:
        self._settings = settings

    def _base_security_flags(self, container_name: str, memory_mb: int, tmpfs_opt: str) -> list[str]:
        return [
            "docker",
            "run",
            "--name",
            container_name,
            "--network",
            "none",
            "--cpus",
            self._settings.sandbox_cpus,
            "--memory",
            f"{memory_mb}m",
            "--memory-swap",
            f"{memory_mb}m",
            "--pids-limit",
            str(self._settings.sandbox_pids_limit),
            "--cap-drop=ALL",
            "--security-opt=no-new-privileges:true",
            "--read-only",
            "--tmpfs",
            tmpfs_opt,
            "--user",
            self._settings.sandbox_user,
        ]

    @staticmethod
    def _force_remove_container(container_name: str) -> None:
        subprocess.run(
            ["docker", "rm", "-f", container_name],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=False,
        )

    @staticmethod
    def _inspect_oom_killed(container_name: str) -> bool:
        proc = subprocess.run(
            ["docker", "inspect", "--format", "{{.State.OOMKilled}}", container_name],
            capture_output=True,
            text=True,
            check=False,
        )
        return proc.returncode == 0 and proc.stdout.strip().lower() == "true"

    def _check_python_syntax(self, work_dir: Path, submission_id: int) -> tuple[bool, str | None]:
        container_name = f"antoj-pycheck-{submission_id}-{uuid.uuid4().hex[:8]}"
        cmd = [
            *self._base_security_flags(
                container_name=container_name,
                memory_mb=self._settings.compile_memory_mb,
                tmpfs_opt="/tmp:rw,nosuid,nodev,size=32m",
            ),
            "-v",
            f"{work_dir}:/work:ro",
            self._settings.sandbox_image,
            "python3",
            "-c",
            "import ast, sys; ast.parse(open(sys.argv[1], encoding='utf-8').read(), filename=sys.argv[1])",
            "/work/solution.py",
        ]
        try:
            proc = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                timeout=10,
                check=False,
            )
        except subprocess.TimeoutExpired:
            self._force_remove_container(container_name)
            return False, "Python syntax check timed out."
        finally:
            self._force_remove_container(container_name)

        if proc.returncode != 0:
            err = (proc.stderr or proc.stdout or "Python syntax error.").strip()
            return False, err[:2000]
        return True, None

    def _compile_source(
        self, work_dir: Path, submission_id: int, language: str
    ) -> tuple[bool, str | None]:
        spec = LANGUAGE_SPECS[language]
        compile_cmd = spec["compile_cmd"]
        if not compile_cmd:
            return True, None

        os.chmod(work_dir, 0o777)
        container_name = f"antoj-compile-{submission_id}-{uuid.uuid4().hex[:8]}"
        cmd = [
            *self._base_security_flags(
                container_name=container_name,
                memory_mb=self._settings.compile_memory_mb,
                tmpfs_opt="/tmp:rw,nosuid,nodev,size=128m",
            ),
            "-v",
            f"{work_dir}:/work:rw",
            self._settings.sandbox_image,
            *[str(part) for part in compile_cmd],  # type: ignore[union-attr]
        ]

        try:
            proc = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                timeout=self._settings.compile_timeout_s,
                check=False,
            )
        except subprocess.TimeoutExpired:
            self._force_remove_container(container_name)
            return False, "Compilation timed out."
        finally:
            self._force_remove_container(container_name)

        if proc.returncode != 0:
            err = (proc.stderr or proc.stdout or "Compilation failed.").strip()
            return False, err[:2000]

        artifact = spec.get("expected_artifact")
        if isinstance(artifact, str) and not (work_dir / artifact).is_file():
            return False, f"Compiled artifact missing: {artifact}."

        os.chmod(work_dir, 0o755)
        return True, None

    def _run_single_case(
        self,
        work_dir: Path,
        submission_id: int,
        language: str,
        order_index: int,
        test_case_id: int | None,
        input_data: str,
        expected_output: str,
        time_limit_ms: int,
        memory_limit_mb: int,
    ) -> CaseExecutionResult:
        input_path = work_dir / "input.txt"
        input_path.write_text(input_data, encoding="utf-8")
        os.chmod(input_path, 0o644)

        raw_run_cmd = LANGUAGE_SPECS[language]["run_cmd"]
        target_cmd = [str(part) for part in raw_run_cmd]  # type: ignore[union-attr]
        if language == "java":
            target_cmd = ["java", f"-Xmx{memory_limit_mb}m", "-cp", "/work", "Main"]
        container_name = f"antoj-exec-{submission_id}-{order_index}-{uuid.uuid4().hex[:8]}"
        cmd = [
            *self._base_security_flags(
                container_name=container_name,
                memory_mb=memory_limit_mb,
                tmpfs_opt="/tmp:rw,noexec,nosuid,nodev,size=16m",
            ),
            "-v",
            f"{work_dir}:/work:ro",
            self._settings.sandbox_image,
            "python3",
            "/opt/sandbox/run_case.py",
            str(time_limit_ms),
            str(self._settings.max_output_bytes),
            "/work/input.txt",
            "--",
            *target_cmd,
        ]

        host_timeout_s = (time_limit_ms / 1000.0) + self._settings.container_grace_timeout_s
        oom_killed = False
        host_timed_out = False

        try:
            proc = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                timeout=host_timeout_s,
                check=False,
            )
            oom_killed = self._inspect_oom_killed(container_name)
        except subprocess.TimeoutExpired:
            host_timed_out = True
            proc = None
        finally:
            self._force_remove_container(container_name)

        if host_timed_out or proc is None:
            return CaseExecutionResult(
                test_case_id=test_case_id,
                order_index=order_index,
                status="TLE",
                execution_time_ms=time_limit_ms,
                memory_kb=0,
                actual_output=None,
            )

        if oom_killed or proc.returncode == 137:
            return CaseExecutionResult(
                test_case_id=test_case_id,
                order_index=order_index,
                status="MLE",
                execution_time_ms=0,
                memory_kb=memory_limit_mb * 1024,
                actual_output=None,
            )

        raw_stdout = (proc.stdout or "").strip()
        if proc.returncode != 0 or not raw_stdout:
            return CaseExecutionResult(
                test_case_id=test_case_id,
                order_index=order_index,
                status="RE",
                execution_time_ms=0,
                memory_kb=0,
                actual_output=(proc.stderr or raw_stdout)[:1000] or None,
            )

        try:
            payload = json.loads(raw_stdout.splitlines()[-1])
        except json.JSONDecodeError:
            return CaseExecutionResult(
                test_case_id=test_case_id,
                order_index=order_index,
                status="RE",
                execution_time_ms=0,
                memory_kb=0,
                actual_output=raw_stdout[:1000],
            )

        exec_ms = int(payload.get("execution_time_ms", 0))
        mem_kb = int(payload.get("memory_kb", 0))
        returncode = int(payload.get("returncode", -1))
        timed_out = bool(payload.get("timed_out", False))
        actual_stdout = str(payload.get("stdout", ""))
        stdout_truncated = bool(payload.get("stdout_truncated", False))
        stderr_text = str(payload.get("stderr", ""))

        if timed_out or exec_ms > time_limit_ms:
            verdict = "TLE"
        elif mem_kb > memory_limit_mb * 1024 or (
            returncode in (-9, 137) and mem_kb >= int(memory_limit_mb * 1024 * 0.85)
        ) or ("MemoryError" in stderr_text and mem_kb >= int(memory_limit_mb * 1024 * 0.5)):
            verdict = "MLE"
        elif returncode != 0:
            verdict = "RE"
        elif stdout_truncated or normalize_output(actual_stdout) != normalize_output(expected_output):
            verdict = "WA"
        else:
            verdict = "AC"

        return CaseExecutionResult(
            test_case_id=test_case_id,
            order_index=order_index,
            status=verdict,
            execution_time_ms=exec_ms,
            memory_kb=mem_kb,
            actual_output=actual_stdout if verdict in ("AC", "WA") else stderr_text[:1000] or None,
        )

    def judge(self, ctx: SubmissionJobContext) -> JudgeOutcome:
        """Compile (if needed) and run all test cases for a submission in isolated containers."""
        if ctx.language not in LANGUAGE_SPECS:
            return JudgeOutcome(
                status="Failed",
                verdict="CE",
                execution_time_ms=0,
                memory_kb=0,
                case_results=[],
                detail=f"Unsupported language: {ctx.language}",
            )

        if not ctx.test_cases:
            raise RuntimeError(f"No test cases configured for problem_id={ctx.problem_id}")

        job_root = Path(tempfile.mkdtemp(prefix=f"antoj_sub_{ctx.submission_id}_"))
        work_dir = job_root / "work"
        work_dir.mkdir(mode=0o755)

        try:
            spec = LANGUAGE_SPECS[ctx.language]
            src_path = work_dir / str(spec["source_file"])
            src_path.write_text(ctx.source_code, encoding="utf-8")
            os.chmod(src_path, 0o644)

            if ctx.language == "python":
                compiled, compile_err = self._check_python_syntax(work_dir, ctx.submission_id)
            else:
                compiled, compile_err = self._compile_source(work_dir, ctx.submission_id, ctx.language)

            if not compiled:
                return JudgeOutcome(
                    status="Completed",
                    verdict="CE",
                    execution_time_ms=0,
                    memory_kb=0,
                    case_results=[],
                    detail=compile_err,
                    score=0.0,
                    max_score=ctx.max_score,
                )

            case_results: list[CaseExecutionResult] = []
            max_time_ms = 0
            max_memory_kb = 0
            passed_count = 0
            first_error_verdict: str | None = None
            error_detail: str | None = None

            for case in ctx.test_cases:
                res = self._run_single_case(
                    work_dir=work_dir,
                    submission_id=ctx.submission_id,
                    language=ctx.language,
                    order_index=case.order_index,
                    test_case_id=case.test_case_id,
                    input_data=case.input_data,
                    expected_output=case.expected_output,
                    time_limit_ms=ctx.time_limit_ms,
                    memory_limit_mb=ctx.memory_limit_mb,
                )
                case_results.append(res)
                max_time_ms = max(max_time_ms, res.execution_time_ms)
                max_memory_kb = max(max_memory_kb, res.memory_kb)
                if res.status == "AC":
                    passed_count += 1
                else:
                    if first_error_verdict is None:
                        first_error_verdict = res.status
                    if error_detail is None and res.status == "RE" and res.actual_output:
                        error_detail = f"Test #{case.order_index} (RE): {res.actual_output.strip()}"[:2000]

            total_cases = len(ctx.test_cases)
            score = round((passed_count / total_cases) * ctx.max_score, 2) if total_cases > 0 else 0.0
            if passed_count == total_cases:
                final_verdict = "AC"
            elif passed_count > 0:
                final_verdict = "PA"
            else:
                final_verdict = first_error_verdict or "WA"

            return JudgeOutcome(
                status="Completed",
                verdict=final_verdict,
                execution_time_ms=max_time_ms,
                memory_kb=max_memory_kb,
                case_results=case_results,
                detail=error_detail,
                score=score,
                max_score=ctx.max_score,
            )
        finally:
            shutil.rmtree(job_root, ignore_errors=True)