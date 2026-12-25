"""Run-code sandbox execution service with Redis per-user rate limiting (ANTOJ-90 / US-15)."""

from __future__ import annotations

import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import uuid

from fastapi import HTTPException, status
from redis import Redis
from redis.exceptions import RedisError

from app.core.config import Settings
from app.schemas.submission import RunCodeRequest, RunCodeResponse

RUN_CODE_RATE_LIMIT_MAX = 5
RUN_CODE_RATE_LIMIT_WINDOW_S = 60
SANDBOX_IMAGE = os.getenv("SANDBOX_IMAGE", "antoj-judge-sandbox:latest")
SANDBOX_USER = os.getenv("SANDBOX_USER", "10001:10001")
SANDBOX_CPUS = os.getenv("SANDBOX_CPUS", "1.0")
MAX_CUSTOM_OUTPUT_BYTES = 65536


def enforce_run_code_rate_limit(redis_client: Redis, user_id: int) -> None:
    """Allow at most 5 run-code requests per 60 seconds per user (graceful if Redis is down)."""
    key = f"antoj:ratelimit:run:{user_id}"
    try:
        count = int(redis_client.incr(key))
        if count == 1:
            redis_client.expire(key, RUN_CODE_RATE_LIMIT_WINDOW_S)
    except RedisError:
        return
    if count > RUN_CODE_RATE_LIMIT_MAX:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Bạn thao tác chạy thử quá nhanh. Vui lòng thử lại sau ít phút.",
        )


def _base_docker_flags(container_name: str, memory_mb: int, tmpfs_opt: str) -> list[str]:
    return [
        "docker",
        "run",
        "--name",
        container_name,
        "--network",
        "none",
        "--cpus",
        SANDBOX_CPUS,
        "--memory",
        f"{memory_mb}m",
        "--memory-swap",
        f"{memory_mb}m",
        "--pids-limit",
        "64",
        "--cap-drop=ALL",
        "--security-opt=no-new-privileges:true",
        "--read-only",
        "--tmpfs",
        tmpfs_opt,
        "--user",
        SANDBOX_USER,
    ]


def _force_rm(container_name: str) -> None:
    subprocess.run(
        ["docker", "rm", "-f", container_name],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        check=False,
    )


def execute_code_in_sandbox(
    payload: RunCodeRequest, settings: Settings
) -> RunCodeResponse:
    """Compile (if C++) and run code with custom input in an isolated container without persisting."""
    if len(payload.source_code.encode("utf-8")) > settings.max_source_code_bytes:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"Mã nguồn vượt quá giới hạn {settings.max_source_code_bytes} byte.",
        )

    run_id = uuid.uuid4().hex[:10]
    root_dir = Path(tempfile.mkdtemp(prefix=f"antoj_run_{run_id}_"))
    work_dir = root_dir / "work"
    work_dir.mkdir(mode=0o755)

    try:
        if payload.language == "cpp":
            src = work_dir / "main.cpp"
            src.write_text(payload.source_code, encoding="utf-8")
            os.chmod(src, 0o644)
            os.chmod(work_dir, 0o777)

            compile_name = f"antoj-run-compile-{run_id}"
            compile_cmd = [
                *_base_docker_flags(compile_name, 512, "/tmp:rw,nosuid,nodev,size=128m"),
                "-v",
                f"{work_dir}:/work:rw",
                SANDBOX_IMAGE,
                "g++",
                "-O2",
                "-std=c++17",
                "-pipe",
                "-o",
                "/work/main",
                "/work/main.cpp",
            ]
            try:
                c_proc = subprocess.run(
                    compile_cmd, capture_output=True, text=True, timeout=15, check=False
                )
            except subprocess.TimeoutExpired:
                _force_rm(compile_name)
                return RunCodeResponse(
                    status="CE",
                    compile_error="Quá thời gian biên dịch (15s).",
                )
            finally:
                _force_rm(compile_name)

            if c_proc.returncode != 0:
                err = (c_proc.stderr or c_proc.stdout or "Lỗi biên dịch.").strip()
                return RunCodeResponse(status="CE", compile_error=err[:2000])

            os.chmod(work_dir, 0o755)
            target_cmd = ["/work/main"]
        else:
            src = work_dir / "solution.py"
            src.write_text(payload.source_code, encoding="utf-8")
            os.chmod(src, 0o644)
            target_cmd = ["python3", "/work/solution.py"]

        input_path = work_dir / "input.txt"
        input_path.write_text(payload.custom_input, encoding="utf-8")
        os.chmod(input_path, 0o644)

        exec_name = f"antoj-run-exec-{run_id}"
        exec_cmd = [
            *_base_docker_flags(
                exec_name, payload.memory_limit_mb, "/tmp:rw,noexec,nosuid,nodev,size=16m"
            ),
            "-v",
            f"{work_dir}:/work:ro",
            SANDBOX_IMAGE,
            "python3",
            "/opt/sandbox/run_case.py",
            str(payload.time_limit_ms),
            str(MAX_CUSTOM_OUTPUT_BYTES),
            "/work/input.txt",
            "--",
            *target_cmd,
        ]
        host_timeout_s = (payload.time_limit_ms / 1000.0) + 3.0
        try:
            proc = subprocess.run(
                exec_cmd, capture_output=True, text=True, timeout=host_timeout_s, check=False
            )
        except subprocess.TimeoutExpired:
            _force_rm(exec_name)
            return RunCodeResponse(
                status="TLE",
                stderr=f"Quá thời gian thực thi ({payload.time_limit_ms} ms).",
                execution_time_ms=payload.time_limit_ms,
            )
        finally:
            _force_rm(exec_name)

        if proc.returncode == 137:
            return RunCodeResponse(
                status="MLE",
                stderr="Vượt quá giới hạn bộ nhớ cho phép.",
                memory_kb=payload.memory_limit_mb * 1024,
            )

        raw = (proc.stdout or "").strip()
        if proc.returncode != 0 or not raw:
            return RunCodeResponse(
                status="RE",
                stderr=(proc.stderr or raw or "Lỗi thực thi.")[:2000],
            )

        try:
            data = json.loads(raw.splitlines()[-1])
        except json.JSONDecodeError:
            return RunCodeResponse(status="FAILED", stderr=raw[:1000])

        exec_ms = int(data.get("execution_time_ms", 0))
        mem_kb = int(data.get("memory_kb", 0))
        returncode = int(data.get("returncode", -1))
        timed_out = bool(data.get("timed_out", False))
        stdout_text = str(data.get("stdout", ""))
        stderr_text = str(data.get("stderr", ""))

        if timed_out or exec_ms > payload.time_limit_ms:
            return RunCodeResponse(
                status="TLE",
                stdout=stdout_text,
                stderr=stderr_text or f"Quá thời gian thực thi ({payload.time_limit_ms} ms).",
                execution_time_ms=exec_ms,
                memory_kb=mem_kb,
            )
        if mem_kb > payload.memory_limit_mb * 1024:
            return RunCodeResponse(
                status="MLE",
                stdout=stdout_text,
                stderr="Vượt quá giới hạn bộ nhớ cho phép.",
                execution_time_ms=exec_ms,
                memory_kb=mem_kb,
            )
        if returncode != 0:
            return RunCodeResponse(
                status="RE",
                stdout=stdout_text,
                stderr=stderr_text[:2000] or f"Chương trình thoát với mã {returncode}.",
                execution_time_ms=exec_ms,
                memory_kb=mem_kb,
            )
        return RunCodeResponse(
            status="OK",
            stdout=stdout_text,
            stderr=stderr_text[:2000],
            execution_time_ms=exec_ms,
            memory_kb=mem_kb,
        )
    except OSError as exc:
        return RunCodeResponse(
            status="FAILED",
            stderr=f"Không thể khởi chạy môi trường sandbox: {exc}",
        )
    finally:
        shutil.rmtree(root_dir, ignore_errors=True)
