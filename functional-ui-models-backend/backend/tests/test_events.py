"""E1 live progress over Server-Sent Events (docs/features/05-platform.md, "Tests").

* event order is queued -> running(progress...) -> done, driven by the real job
  functions a worker calls, from another thread, through fakeredis pub/sub;
* progress semantics (CLAUDE.md rule 6) hold in the stream: 0 -> 1 over frames, then
  1.0 through ``audio`` and ``finalising``;
* a stream for a finished job sends one final event and closes;
* 404 before the stream opens; the stream cap answers 503 and frees its slot;
* every stream releases its slot, also when the client goes away.
"""

from __future__ import annotations

import json
import threading
import time

import pytest

from app.core.config import settings
from app.schemas import DISCLAIMER, AnalysisResult, ModelScore
from app.services import events, jobs
from app.services.pipelines import PipelineOutput
from app.services.results import save_output


def parse(lines: list[str]) -> list[tuple[str, dict]]:
    """SSE lines -> [(event, data)], ignoring comments and retry hints."""
    out, name = [], None
    for line in lines:
        if line.startswith("event: "):
            name = line[len("event: ") :]
        elif line.startswith("data: ") and name:
            out.append((name, json.loads(line[len("data: ") :])))
            name = None
    return out


def _result(analysis_id: str) -> PipelineOutput:
    return PipelineOutput(
        result=AnalysisResult(
            analysis_id=analysis_id,
            media_type="video",
            verdict="likely_fake",
            fake_probability=0.8,
            scores=[ModelScore(model="m", task="face_manipulation", fake_probability=0.8)],
            segments=[],
            details={"frames_sampled": 24},
            processing_ms=5,
            disclaimer=DISCLAIMER,
        )
    )


def _drive(job_id: str, analysis_id: str, delay: float = 0.3) -> threading.Thread:
    """What analyze_video does to the job, in the order it does it."""

    def run() -> None:
        time.sleep(delay)
        jobs.mark_running(job_id)
        rep = jobs.ProgressReporter(job_id, min_interval_s=0)
        for p in (0.25, 0.5, 1.0):
            rep.progress(p)
            time.sleep(0.05)
        rep.stage("audio")
        time.sleep(0.05)
        rep.stage("finalising")
        time.sleep(0.05)
        save_output(_result(analysis_id))
        jobs.mark_done(job_id)

    t = threading.Thread(target=run, daemon=True)
    t.start()
    return t


def test_stream_follows_a_job_to_done(client):
    job_id, analysis_id = jobs.create_job()
    worker = _drive(job_id, analysis_id)
    with client.stream("GET", f"/api/v1/jobs/{job_id}/events") as r:
        assert r.status_code == 200
        assert r.headers["content-type"].startswith("text/event-stream")
        assert r.headers["x-accel-buffering"] == "no" and r.headers["cache-control"] == "no-cache"
        got = parse(list(r.iter_lines()))
    worker.join(5)

    names = [n for n, _ in got]
    assert names[0] == "progress" and got[0][1]["status"] == "queued"
    assert names[-1] == "done" and names.count("done") == 1
    final = got[-1][1]
    assert final["result"]["analysis_id"] == analysis_id and final["progress"] == 1.0

    running = [d for n, d in got if n == "progress" and d["status"] == "running"]
    assert running, "at least one running update must be pushed"
    progress = [d["progress"] for d in running]
    assert progress == sorted(progress)  # never goes backwards
    # Rule 6: once past "frames", progress holds at 1.0.
    for d in running:
        if d.get("stage") in ("audio", "finalising"):
            assert d["progress"] == 1.0
    assert "result" not in got[0][1]  # progress events stay small
    assert events.open_streams() == 0


def test_finished_job_sends_one_event_and_closes(client):
    job_id, analysis_id = jobs.create_job()
    save_output(_result(analysis_id))
    jobs.mark_done(job_id)
    with client.stream("GET", f"/api/v1/jobs/{job_id}/events") as r:
        got = parse(list(r.iter_lines()))
    assert [n for n, _ in got] == ["done"]
    assert events.open_streams() == 0


def test_failed_job_reports_the_error(client):
    job_id, _ = jobs.create_job()

    def fail() -> None:
        time.sleep(0.3)
        jobs.mark_running(job_id)
        jobs.mark_failed(job_id, "No face was detected, so the face-manipulation check could not run.")

    threading.Thread(target=fail, daemon=True).start()
    with client.stream("GET", f"/api/v1/jobs/{job_id}/events") as r:
        got = parse(list(r.iter_lines()))
    assert got[-1][0] == "failed" and "No face" in got[-1][1]["error"]


def test_cancel_is_pushed(client):
    job_id, _ = jobs.create_job()

    def cancel() -> None:
        time.sleep(0.3)
        jobs.request_cancel(job_id)  # queued -> failed "Cancelled."

    threading.Thread(target=cancel, daemon=True).start()
    with client.stream("GET", f"/api/v1/jobs/{job_id}/events") as r:
        got = parse(list(r.iter_lines()))
    assert got[-1] == ("failed", got[-1][1]) and got[-1][1]["error"] == "Cancelled."


def test_unknown_job_is_404_before_streaming(client):
    r = client.get("/api/v1/jobs/" + "0" * 32 + "/events")
    assert r.status_code == 404 and r.json() == {"error": "Job not found."}
    assert events.open_streams() == 0


def test_stream_cap_returns_503_and_releases(client, monkeypatch):
    monkeypatch.setattr(settings, "sse_max_streams", 0)
    job_id, _ = jobs.create_job()
    r = client.get(f"/api/v1/jobs/{job_id}/events")
    assert r.status_code == 503 and r.headers["retry-after"] == "5"
    assert "every few seconds" in r.json()["error"]
    assert events.open_streams() == 0


def test_time_cap_closes_an_idle_stream(client, monkeypatch):
    monkeypatch.setattr(settings, "sse_max_s", 0.5)
    monkeypatch.setattr(settings, "sse_keepalive_s", 0.2)
    job_id, _ = jobs.create_job()  # never progresses
    t0 = time.monotonic()
    with client.stream("GET", f"/api/v1/jobs/{job_id}/events") as r:
        lines = list(r.iter_lines())
    assert time.monotonic() - t0 < 5
    assert ": keepalive" in lines  # proxies see traffic while nothing changes
    assert events.open_streams() == 0


def test_missed_message_is_recovered_by_the_safety_reread(client, monkeypatch):
    """A publish lost on the wire only delays the update (SAFETY_REREAD_S), never loses it."""
    monkeypatch.setattr(events, "SAFETY_REREAD_S", 0.3)
    monkeypatch.setattr(jobs, "_publish", lambda job_id: None)  # every message is "lost"
    job_id, analysis_id = jobs.create_job()
    _drive(job_id, analysis_id, delay=0.2)
    with client.stream("GET", f"/api/v1/jobs/{job_id}/events") as r:
        got = parse(list(r.iter_lines()))
    assert got[-1][0] == "done"


def test_format_event_names():
    from app.schemas import JobStatus

    assert events.format_event(JobStatus(job_id="j", status="running", progress=0.5)).startswith("event: progress\n")
    assert events.format_event(JobStatus(job_id="j", status="failed", progress=0.5, error="x")).startswith(
        "event: failed\n"
    )


@pytest.mark.parametrize("bucket_limit", [1])
def test_rate_limit_counts_once_per_connection(client, monkeypatch, bucket_limit):
    from app.core import ratelimit

    monkeypatch.setattr(settings, "rate_limit_enabled", True)
    limits = ratelimit._limits()
    monkeypatch.setattr(
        ratelimit, "_limits", lambda: {**limits, "poll": limits["poll"].__class__(bucket_limit, bucket_limit, 60)}
    )
    job_id, analysis_id = jobs.create_job()
    save_output(_result(analysis_id))
    jobs.mark_done(job_id)
    with client.stream("GET", f"/api/v1/jobs/{job_id}/events") as r:
        assert r.status_code == 200
        list(r.iter_lines())
    assert client.get(f"/api/v1/jobs/{job_id}/events").status_code == 429


def test_every_wakeup_sees_committed_state(client, monkeypatch):
    """Regression: request_cancel used to set Redis status=failed (and now publish) inside its DB
    transaction, so a reader could see "failed" with no error message. At every publish, the
    state a reader gets must already be complete."""
    seen: list = []
    monkeypatch.setattr(jobs, "_publish", lambda job_id: seen.append(jobs.get_job(job_id)))
    job_id, analysis_id = jobs.create_job()
    jobs.request_cancel(job_id)
    other, _ = jobs.create_job()
    jobs.mark_running(other)
    jobs.mark_failed(other, "The analysis took too long. Try a shorter video.")
    assert [(j.status, j.error) for j in seen] == [
        ("failed", "Cancelled."),
        ("running", None),
        ("failed", "The analysis took too long. Try a shorter video."),
    ]
