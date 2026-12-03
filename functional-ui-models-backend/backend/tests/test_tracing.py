"""E7 tracing: one trace from the API through Celery to the worker, and nothing private in it.

Runs the real instrumentation with OpenTelemetry's in-memory exporter (no collector).
"""

from __future__ import annotations

import pytest

pytest.importorskip("opentelemetry.sdk")

from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter  # noqa: E402

from app.core import tracing  # noqa: E402
from tests.conftest import png_bytes  # noqa: E402

CLIENT_IP = "203.0.113.77"
FILE_NAME = "secret-holiday-photo.png"


@pytest.fixture
def spans():
    tracing.reset()
    exporter = InMemorySpanExporter()
    assert tracing.init_tracing("mml-test", exporter=exporter)
    yield exporter
    tracing.reset()


def _by_name(exporter):  # type: ignore[no-untyped-def]
    out: dict[str, list] = {}
    for s in exporter.get_finished_spans():
        out.setdefault(s.name, []).append(s)
    return out


def test_one_trace_from_request_to_worker(client, spans):
    r = client.post("/api/v1/analyze/image", files={"file": (FILE_NAME, png_bytes(), "image/png")})
    assert r.status_code == 200
    named = _by_name(spans)
    for expected in ("http.request", "upload.validate", "enqueue", "task.analyze_fast", "model", "evidence",
                     "evidence.extractor", "explain", "store"):  # fmt: skip
        assert expected in named, f"missing span {expected}: {sorted(named)}"

    request = next(s for s in named["http.request"] if s.attributes.get("http.route") == "/api/v1/analyze/image")
    trace_id = request.context.trace_id
    analysis = [s for s in spans.get_finished_spans() if s.name != "http.request" or s is request]
    assert {s.context.trace_id for s in analysis} == {trace_id}  # one trace, API -> worker

    enqueue, task = named["enqueue"][0], named["task.analyze_fast"][0]
    assert task.parent.span_id == enqueue.context.span_id  # continued from the Celery carrier
    assert isinstance(task.attributes["mml.queue_wait_ms"], int)
    assert task.attributes["mml.verdict"] == r.json()["verdict"]
    assert enqueue.attributes["mml.cache"] == "miss"
    extractors = {s.attributes["mml.extractor"] for s in named["evidence.extractor"]}
    assert {"ela", "metadata"} <= extractors


def test_no_file_name_ip_or_raw_path_in_any_span(client, spans):
    client.post(
        "/api/v1/analyze/image",
        files={"file": (FILE_NAME, png_bytes(), "image/png")},
        headers={"X-Forwarded-For": CLIENT_IP},
    )
    aid = next(s for s in spans.get_finished_spans() if s.name == "enqueue").attributes["mml.analysis_id"]
    client.get(f"/api/v1/analyses/{aid}", headers={"X-Forwarded-For": CLIENT_IP})
    for s in spans.get_finished_spans():
        assert set(s.attributes) <= tracing.ALLOWED_ATTRIBUTES, (s.name, set(s.attributes))
        blob = " ".join(str(v) for v in s.attributes.values())
        assert FILE_NAME not in blob and CLIENT_IP not in blob and "secret" not in blob
    routes = {s.attributes.get("http.route") for s in spans.get_finished_spans() if s.name == "http.request"}
    assert "/api/v1/analyses/{analysis_id}" in routes and f"/api/v1/analyses/{aid}" not in routes


def test_video_jobs_are_traced_with_their_job(client, spans, mp4_bytes):
    job = client.post("/api/v1/analyze/video", files={"file": ("v.mp4", mp4_bytes, "video/mp4")}).json()
    named = _by_name(spans)
    task = named["task.analyze_video"][0]
    assert task.attributes["mml.job_id"] == job["job_id"]
    enqueue = next(s for s in named["enqueue"] if s.attributes.get("mml.queue") == "inference.video")
    assert task.parent.span_id == enqueue.context.span_id


def test_cache_hits_are_visible(client, spans):
    data = png_bytes((70, 70))
    client.post("/api/v1/analyze/image", files={"file": ("a.png", data, "image/png")})
    client.post("/api/v1/analyze/image", files={"file": ("b.png", data, "image/png")})
    outcomes = [s.attributes["mml.cache"] for s in spans.get_finished_spans() if s.name == "enqueue"]
    assert outcomes == ["miss", "hit"]


def test_attribute_allow_list():
    cleaned = tracing.clean_attributes(
        {"mml.media_type": "image", "file.name": "x.png", "client.ip": "1.2.3.4", "mml.items": 3,
         "mml.model": "m" * 500, "mml.stage": {"nested": 1}, "mml.verdict": None}  # fmt: skip
    )
    assert cleaned == {"mml.media_type": "image", "mml.items": 3, "mml.model": "m" * tracing.MAX_STRING}


def test_off_by_default_costs_nothing(monkeypatch):
    tracing.reset()
    from app.core.config import settings

    monkeypatch.setattr(settings, "otel_endpoint", None)
    assert tracing.init_tracing("mml-test") is False and not tracing.enabled()
    with tracing.span("anything", **{"mml.items": 1}) as sp:
        sp.set(**{"mml.items": 2})  # no-op, no error
    assert tracing.inject() is None
    with tracing.task_span("task", {"traceparent": "garbage"}) as sp:
        sp.set(**{"mml.outcome": "ok"})


def test_the_carrier_alone_continues_the_trace_in_another_thread(spans):
    """Eager Celery shares the thread (and its context), so the request tests alone could pass
    even if the carrier were ignored. A real worker has only the carrier: simulate that."""
    import threading

    with tracing.span("enqueue", **{"mml.queue": "inference.fast"}):
        carrier = tracing.inject()
    assert carrier and "traceparent" in carrier and "enqueued_at" in carrier

    def worker() -> None:  # a fresh thread starts with an empty context
        with tracing.task_span("task.analyze_fast", carrier):
            pass

    t = threading.Thread(target=worker)
    t.start()
    t.join()
    named = _by_name(spans)
    task, enqueue = named["task.analyze_fast"][0], named["enqueue"][0]
    assert task.context.trace_id == enqueue.context.trace_id
    assert task.parent.span_id == enqueue.context.span_id

    def orphan() -> None:  # and without a carrier the worker starts a new trace
        with tracing.task_span("task.orphan", None):
            pass

    t = threading.Thread(target=orphan)
    t.start()
    t.join()
    assert _by_name(spans)["task.orphan"][0].context.trace_id != enqueue.context.trace_id


def test_worker_gauges_reflect_now_not_the_last_upload(client, infra):
    """Bug: gauges changed only on uploads, and a queue that lost all workers was never set to 0,
    so a "worker missing" alert could not fire on a quiet night."""
    import re

    def gauge(text: str, queue: str) -> float:
        m = re.search(rf'mml_workers_ready{{queue="{re.escape(queue)}"}} ([0-9.]+)', text)
        return float(m.group(1)) if m else -1.0

    first = client.get("/api/v1/metrics").text
    assert gauge(first, "inference.fast") >= 1 and gauge(first, "inference.video") >= 1
    for key in infra.scan_iter("worker:*"):  # every worker dies; no upload happens afterwards
        infra.delete(key)
    later = client.get("/api/v1/metrics").text
    assert gauge(later, "inference.fast") == 0 and gauge(later, "inference.video") == 0
    assert 'mml_queue_depth{queue="inference.video"}' in later
