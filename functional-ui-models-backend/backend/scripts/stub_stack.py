"""Throwaway stub stack for end-to-end, extension and load tests (H1 / H3).

Starts a private Redis, one Celery worker on every queue and the API, all with stub detectors,
in a fresh temp folder, then blocks until it gets SIGINT/SIGTERM and removes everything.

Why a script and not the test fixtures in ``tests/conftest.py``: those run Celery eagerly
against fakeredis inside one process. Playwright, the extension smoke test and the load test
need the real thing: separate processes, a real broker, real queue depth and the real
202 → poll path for video. Nothing here touches the developer's ``backend/.env`` database or
upload folder: every setting that names a path or a service is overridden below, and
environment variables beat ``.env`` in pydantic-settings.

    python -m scripts.stub_stack                    # API on 127.0.0.1:8000
    python -m scripts.stub_stack --port 8100 --rate-limits

It prints ``READY <base-url>`` once ``GET /api/v1/ready`` answers 200, so callers (Playwright's
``webServer``, CI steps) can wait for that line or poll the URL.
"""

from __future__ import annotations

import argparse
import os
import shutil
import signal
import socket
import subprocess  # nosec B404 - launches our own fixed commands, never user input
import sys
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path
from types import FrameType

BACKEND = Path(__file__).resolve().parents[1]


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def wait_ready(url: str, procs: list[subprocess.Popen[bytes]], timeout_s: float) -> None:
    deadline = time.monotonic() + timeout_s
    while time.monotonic() < deadline:
        for p in procs:
            if p.poll() is not None:
                raise SystemExit(f"stub stack: {p.args!r} exited with {p.returncode} before the API was ready")
        try:
            with urllib.request.urlopen(url, timeout=2) as r:  # nosec B310 - fixed http://127.0.0.1 URL
                if r.status == 200:
                    return
        except (urllib.error.URLError, ConnectionError, TimeoutError):
            pass
        time.sleep(0.25)
    raise SystemExit(f"stub stack: {url} was not ready after {timeout_s:.0f} s")


def stack_env(tmp: Path, redis_port: int, rate_limits: bool, cors: list[str]) -> dict[str, str]:
    env = dict(os.environ)
    env.update(
        {
            # "development" keeps /docs and coloured logs; production-only checks (secrets) stay off.
            "MML_ENV": "development",
            "MML_DETECTOR_BACKEND": "stub",
            "MML_DEVICE": "cpu",
            "MML_DATABASE_URL": f"sqlite:///{tmp}/mml.db",
            "MML_REDIS_URL": f"redis://127.0.0.1:{redis_port}/0",
            "MML_STORAGE_BACKEND": "local",
            "MML_STORAGE_ROOT": str(tmp / "uploads"),
            "MML_TMP_DIR": str(tmp / "tmp"),
            "MML_WORKER_QUEUES": "inference.fast,inference.video,maintenance",
            "MML_RATE_LIMIT_ENABLED": "true" if rate_limits else "false",
            "MML_CORS_ORIGINS": "[" + ",".join(f'"{o}"' for o in cors) + "]",
            # Heartbeats every second so /ready turns green quickly after the worker starts.
            "MML_HEARTBEAT_INTERVAL_S": "1",
            "PYTHONUNBUFFERED": "1",
        }
    )
    return env


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--port", type=int, default=8000, help="API port (default 8000)")
    ap.add_argument("--redis-port", type=int, default=0, help="Redis port (default: a free one)")
    ap.add_argument("--rate-limits", action="store_true", help="keep rate limiting on (load test)")
    ap.add_argument("--cors", action="append", default=[], help="extra allowed origin (repeatable)")
    ap.add_argument("--timeout", type=float, default=90.0, help="seconds to wait for /ready")
    ap.add_argument("--quiet", action="store_true", help="send worker/API logs to files in the temp folder")
    args = ap.parse_args(argv)

    redis_bin = shutil.which("redis-server")
    if not redis_bin:
        print("stub stack: redis-server not found (brew install redis / apt-get install redis-server)", file=sys.stderr)
        return 2

    tmp = Path(tempfile.mkdtemp(prefix="mml-stub-stack-"))
    redis_port = args.redis_port or free_port()
    cors = ["http://localhost:5173", "http://127.0.0.1:5173", *args.cors]
    env = stack_env(tmp, redis_port, args.rate_limits, cors)
    py = sys.executable
    procs: list[subprocess.Popen[bytes]] = []

    def out(name: str) -> int | None:
        if not args.quiet:
            return None
        return os.open(tmp / f"{name}.log", os.O_WRONLY | os.O_CREAT, 0o600)

    def stop(*_: object) -> None:
        for p in reversed(procs):
            if p.poll() is None:
                p.terminate()
        for p in reversed(procs):
            try:
                p.wait(timeout=10)
            except subprocess.TimeoutExpired:
                p.kill()
        shutil.rmtree(tmp, ignore_errors=True)

    def on_signal(signum: int, _frame: FrameType | None) -> None:
        stop()
        raise SystemExit(128 + signum)

    signal.signal(signal.SIGINT, on_signal)
    signal.signal(signal.SIGTERM, on_signal)

    try:
        subprocess.run(
            [py, "-m", "alembic", "upgrade", "head"], cwd=BACKEND, env=env, check=True, stdout=out("alembic")
        )  # nosec B603
        procs.append(
            subprocess.Popen(  # nosec B603
                [redis_bin, "--port", str(redis_port), "--bind", "127.0.0.1", "--save", "", "--appendonly", "no"],
                cwd=tmp,
                stdout=subprocess.DEVNULL,
            )
        )
        procs.append(
            subprocess.Popen(  # nosec B603
                [py, "-m", "celery", "-A", "app.worker.celery_app", "worker", "-Q", env["MML_WORKER_QUEUES"],
                 "--pool=solo", "-n", f"stub-{redis_port}@%h", "--loglevel=WARNING"],
                cwd=BACKEND, env=env, stdout=out("worker"), stderr=subprocess.STDOUT if args.quiet else None,
            )
        )  # fmt: skip
        procs.append(
            subprocess.Popen(  # nosec B603
                [py, "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", str(args.port),
                 "--log-level", "warning"],
                cwd=BACKEND, env=env, stdout=out("api"), stderr=subprocess.STDOUT if args.quiet else None,
            )
        )  # fmt: skip
        base = f"http://127.0.0.1:{args.port}"
        wait_ready(f"{base}/api/v1/ready", procs, args.timeout)
        print(f"READY {base}", flush=True)
        while all(p.poll() is None for p in procs):
            time.sleep(0.5)
        failed = next(p for p in procs if p.poll() is not None)
        print(f"stub stack: {failed.args!r} exited with {failed.returncode}", file=sys.stderr)
        return 1
    finally:
        stop()


if __name__ == "__main__":
    raise SystemExit(main())
