"""In-container single test-case runner for the ANTOJ sandbox.

Executes a target command with stdin from a file, enforces wall-clock timeout,
caps captured output, measures elapsed ms and peak child RSS (KiB), and emits
a single JSON summary object to stdout.
"""

import json
import os
import resource
import subprocess
import sys
import time


def _read_capped(path: str, max_bytes: int) -> tuple[str, bool]:
    with open(path, "rb") as fh:
        data = fh.read(max_bytes + 1)
    truncated = len(data) > max_bytes
    if truncated:
        data = data[:max_bytes]
    return data.decode("utf-8", errors="replace"), truncated


def main() -> int:
    if len(sys.argv) < 5:
        print(
            json.dumps({"error": "Usage: run_case.py <time_limit_ms> <max_output_bytes> <input_path> -- <cmd...>"}),
            flush=True,
        )
        return 2

    time_limit_ms = int(sys.argv[1])
    max_output_bytes = int(sys.argv[2])
    input_path = sys.argv[3]
    if sys.argv[4] != "--" or len(sys.argv) < 6:
        print(json.dumps({"error": "Missing '-- <cmd...>' arguments"}), flush=True)
        return 2
    cmd = sys.argv[5:]

    out_path = "/tmp/antoj_stdout.bin"
    err_path = "/tmp/antoj_stderr.bin"

    def _set_child_limits() -> None:
        # Cap output file size written to /tmp to prevent tmpfs exhaustion.
        fsize_limit = max(max_output_bytes * 2, 1024 * 1024)
        resource.setrlimit(resource.RLIMIT_FSIZE, (fsize_limit, fsize_limit))

    start_ns = time.perf_counter_ns()
    timed_out = False
    returncode = -1

    with open(input_path, "rb") as fin, open(out_path, "wb") as fout, open(err_path, "wb") as ferr:
        proc = subprocess.Popen(
            cmd,
            stdin=fin,
            stdout=fout,
            stderr=ferr,
            cwd="/work",
            preexec_fn=_set_child_limits,
        )
        try:
            returncode = proc.wait(timeout=time_limit_ms / 1000.0)
        except subprocess.TimeoutExpired:
            timed_out = True
            proc.kill()
            returncode = proc.wait()

    elapsed_ms = max(1, (time.perf_counter_ns() - start_ns) // 1_000_000)
    usage = resource.getrusage(resource.RUSAGE_CHILDREN)
    memory_kb = int(usage.ru_maxrss)

    stdout_text, stdout_truncated = _read_capped(out_path, max_output_bytes)
    stderr_text, _ = _read_capped(err_path, min(max_output_bytes, 16384))

    for p in (out_path, err_path):
        try:
            os.remove(p)
        except OSError:
            pass

    result = {
        "returncode": returncode,
        "timed_out": timed_out,
        "execution_time_ms": elapsed_ms,
        "memory_kb": memory_kb,
        "stdout": stdout_text,
        "stdout_truncated": stdout_truncated,
        "stderr": stderr_text,
    }
    print(json.dumps(result), flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
