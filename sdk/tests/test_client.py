"""MoodyLensClient against a scripted server (httpx.MockTransport): retries, errors, privacy, SSE."""

from __future__ import annotations

import json

import httpx
import pytest

from mml_sdk.client import ApiError, MoodyLensClient, parse_sse, server_root

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
RESULT = {
    "analysis_id": "a" * 32, "media_type": "image", "verdict": "likely_fake", "fake_probability": 0.9,
    "scores": [{"model": "m", "task": "ai_generated_image", "fake_probability": 0.9}], "segments": [],
    "details": {}, "processing_ms": 10, "disclaimer": "Probabilistic estimate.",
}  # fmt: skip


def make(handler, **kwargs) -> tuple[MoodyLensClient, list[float]]:
    slept: list[float] = []
    http = httpx.Client(base_url="http://mml", transport=httpx.MockTransport(handler))
    return MoodyLensClient(http=http, sleep=slept.append, **kwargs), slept


@pytest.fixture
def png(tmp_path):
    path = tmp_path / "my-private-holiday.png"
    path.write_bytes(PNG)
    return path


@pytest.mark.parametrize(
    "given", ["http://h:8080", "http://h:8080/", "http://h:8080/api/v1", " http://h:8080/api/v1/ "]
)
def test_server_root(given):
    assert server_root(given) == "http://h:8080"


def test_upload_sends_bytes_under_a_generic_name(png):
    seen = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["path"], seen["body"], seen["headers"] = request.url.path, request.read(), request.headers
        return httpx.Response(200, json=RESULT)

    client, _ = make(handler)
    assert client.analyze(png) == RESULT  # sniffed as an image
    assert seen["path"] == "/api/v1/analyze/image"
    assert b'filename="upload.img"' in seen["body"] and PNG in seen["body"]
    assert b"my-private-holiday" not in seen["body"]
    assert seen["headers"]["x-client"] == "mml-sdk" and "x-api-key" not in seen["headers"]


def test_api_key_header(png):
    seen = {}

    def handler(request):
        seen.update(request.headers)
        return httpx.Response(200, json=RESULT)

    http = httpx.Client(base_url="http://mml", transport=httpx.MockTransport(handler))
    MoodyLensClient(api_key="k-123", http=http).analyze_image(png)
    assert seen["x-api-key"] == "k-123"


def test_429_and_503_wait_the_servers_retry_after(png):
    answers = iter([
        httpx.Response(429, json={"error": "Too many requests. Try again in 7 seconds."}, headers={"Retry-After": "7"}),
        httpx.Response(503, json={"error": "The detectors are still loading. Try again shortly."}),
        httpx.Response(200, json=RESULT),
    ])  # fmt: skip
    def respond(request):
        assert PNG in request.read()
        return next(answers)

    client, slept = make(respond)
    assert client.analyze_image(png)["verdict"] == "likely_fake"
    assert slept == [7.0, 2.0]  # Retry-After, then the default for a 503 without one


def test_retries_give_up_with_the_servers_message(png):
    busy_text = "The server is busy. Try again in a minute."
    busy = httpx.Response(503, json={"error": busy_text}, headers={"Retry-After": "600"})
    client, slept = make(lambda request: busy, max_retries=2, max_retry_wait_s=30)
    with pytest.raises(ApiError) as exc:
        client.analyze_image(png)
    assert (exc.value.status, exc.value.message, exc.value.retry_after) == (503, busy_text, 600)
    assert slept == [30.0, 30.0]  # capped


@pytest.mark.parametrize("status", [413, 415, 422, 504])
def test_other_errors_are_not_retried(png, status):
    calls = []

    def handler(request):
        calls.append(1)
        return httpx.Response(status, json={"error": f"server says {status}"})

    client, _ = make(handler)
    with pytest.raises(ApiError, match=f"server says {status}"):
        client.analyze_image(png)
    assert len(calls) == 1


def test_errors_without_a_body_get_a_plain_message(png):
    client, _ = make(lambda request: httpx.Response(413, text="<html>nginx</html>"))
    with pytest.raises(ApiError, match="The file is too large."):
        client.analyze_image(png)


def test_unreachable_server(png):
    def handler(request):
        raise httpx.ConnectError("refused")

    client, _ = make(handler)
    with pytest.raises(ApiError, match="can't be reached") as exc:
        client.analyze_image(png)
    assert exc.value.status == 0


# ------------------------------------------------------------------ video
def _job(status, progress=0.0, **extra):
    return {"job_id": "j1", "status": status, "progress": progress, **extra}


def test_video_waits_and_reports_progress(tmp_path):
    clip = tmp_path / "c.mp4"
    clip.write_bytes(b"\x00\x00\x00\x18ftypmp42" + b"\x00" * 64)
    polls = iter([_job("running", 0.5, stage="frames"), _job("running", 1.0, stage="audio"),
                  _job("done", 1.0, result=RESULT)])  # fmt: skip

    def handler(request):
        if request.method == "POST":
            return httpx.Response(202, json=_job("queued"))
        return httpx.Response(200, json=next(polls))

    client, slept = make(handler)
    seen = []
    assert client.analyze(clip, on_progress=lambda j: seen.append(j.get("stage"))) == RESULT
    assert seen == ["frames", "audio"] and slept == [2.0, 2.0]


def test_a_failed_job_raises_its_message():
    client, _ = make(lambda r: httpx.Response(200, json=_job("failed", error="No face was detected.")))
    with pytest.raises(ApiError, match="No face was detected."):
        client.wait("j1")


def test_a_slow_job_is_cancelled_at_the_deadline():
    now = [0.0]
    methods = []

    def handler(request):
        methods.append(request.method)
        if request.method == "DELETE":
            return httpx.Response(204)
        now[0] += 10
        return httpx.Response(200, json=_job("running", 0.3, stage="frames"))

    http = httpx.Client(base_url="http://mml", transport=httpx.MockTransport(handler))
    client = MoodyLensClient(http=http, sleep=lambda s: None, clock=lambda: now[0])
    with pytest.raises(ApiError, match="took too long and was cancelled") as exc:
        client.wait("j1", timeout_s=25)
    assert exc.value.status == 504 and methods[-1] == "DELETE"


# -------------------------------------------------------------------- SSE
def test_parse_sse_skips_keepalives_and_stops_at_the_final_event():
    lines = [
        "retry: 3000", "",
        "event: progress", f"data: {json.dumps(_job('running', 0.25, stage='frames'))}", "",
        ": keepalive", "",
        "event: done", f"data: {json.dumps(_job('done', 1.0, result=RESULT))}", "",
        "event: progress", "data: {}", "",  # never reached
    ]  # fmt: skip
    events = list(parse_sse(lines))
    assert [e["event"] for e in events] == ["progress", "done"]
    assert events[1]["job"]["result"] == RESULT


def test_stream_events_raises_the_servers_refusal():
    client, _ = make(lambda r: httpx.Response(503, json={"error": "Too many live updates are open."}))
    with pytest.raises(ApiError, match="Too many live updates"):
        list(client.stream_events("j1"))


# ------------------------------------------------------------------- misc
def test_ready_never_retries_and_reports_the_body():
    calls = []

    def handler(request):
        calls.append(1)
        return httpx.Response(503, json={"error": "The service is not ready yet.", "checks": {}})

    client, slept = make(handler)
    assert client.ready() == (False, {"error": "The service is not ready yet.", "checks": {}})
    assert len(calls) == 1 and slept == []


def test_closing_leaves_an_injected_http_client_open():
    http = httpx.Client(base_url="http://mml", transport=httpx.MockTransport(lambda r: httpx.Response(200, json={})))
    with MoodyLensClient(http=http):
        pass
    assert not http.is_closed
