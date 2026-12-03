"""mml_sdk.webhooks (E2): signature checks a receiver relies on, and the callback_url form field."""

from __future__ import annotations

import hashlib
import hmac
import json

import httpx
import pytest

from mml_sdk import InvalidWebhook, MoodyLensClient, parse_webhook, verify_webhook
from mml_sdk.webhooks import signature

SECRET = "ab" * 32
BODY = json.dumps({"job_id": "j1", "status": "done", "progress": 1.0}).encode()
TS = 1_800_000_000


def _headers(**over: str) -> dict[str, str]:
    return {"X-MML-Timestamp": str(TS), "X-MML-Signature": signature(SECRET, TS, BODY), **over}


def test_signature_is_hmac_over_timestamp_dot_body():
    expected = hmac.new(SECRET.encode(), f"{TS}.".encode() + BODY, hashlib.sha256).hexdigest()
    assert signature(SECRET, TS, BODY) == "sha256=" + expected


@pytest.mark.parametrize(
    ("body", "ts", "sig", "now", "ok"),
    [
        (BODY, TS, None, TS, True),
        (BODY + b" ", TS, None, TS, False),  # body changed
        (BODY, TS + 1, None, TS, False),  # timestamp changed (it is signed)
        (BODY, TS, None, TS + 301, False),  # replayed after the window
        (BODY, TS, None, TS - 301, False),  # from the future
        (BODY, "nope", None, TS, False),
        (BODY, None, None, TS, False),
        (BODY, TS, "", TS, False),
        (BODY, TS, "invalid–signature", TS, False),
    ],
)
def test_verify(body, ts, sig, now, ok):
    sig = signature(SECRET, TS, BODY) if sig is None else sig
    assert verify_webhook(SECRET, body, ts, sig, now=now) is ok


def test_empty_verification_secret_is_rejected():
    assert not verify_webhook("", BODY, TS, signature("", TS, BODY), now=TS)


def test_parse_webhook_is_case_insensitive_and_strict():
    lower = {k.lower(): v for k, v in _headers().items()}
    assert parse_webhook(BODY, lower, SECRET, now=TS)["job_id"] == "j1"
    with pytest.raises(InvalidWebhook, match="signature"):
        parse_webhook(BODY, _headers(**{"X-MML-Signature": "sha256=" + "0" * 64}), SECRET, now=TS)
    with pytest.raises(InvalidWebhook, match="signature"):
        parse_webhook(BODY, {}, SECRET, now=TS)
    for body, message in ((b"not json", "not JSON"), (b"[1]", "not a job status")):
        headers = {"X-MML-Timestamp": str(TS), "X-MML-Signature": signature(SECRET, TS, body)}
        with pytest.raises(InvalidWebhook, match=message):
            parse_webhook(body, headers, SECRET, now=TS)


def test_start_video_sends_callback_url_and_reads_the_secret(tmp_path):
    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        if request.url.path.endswith("/webhooks/secret"):
            return httpx.Response(
                200,
                json={
                    "secret": SECRET,
                    "signature_header": "X-MML-Signature",
                    "timestamp_header": "X-MML-Timestamp",
                    "scheme": "s",
                    "tolerance_s": 300,
                },
            )
        return httpx.Response(202, json={"job_id": "j1", "status": "queued", "progress": 0.0})

    clip = tmp_path / "clip.mp4"
    clip.write_bytes(b"\x00\x00\x00\x18ftypmp42" + b"\x00" * 64)
    http = httpx.Client(base_url="http://mml", transport=httpx.MockTransport(handler))
    client = MoodyLensClient(api_key="k", http=http)
    client.start_video(clip, callback_url="https://hooks.example.org/x")
    client.start_video(clip)
    with_cb, without = seen[0].content, seen[1].content
    assert b'name="callback_url"' in with_cb and b"https://hooks.example.org/x" in with_cb
    assert b"callback_url" not in without
    assert client.webhook_secret()["secret"] == SECRET
    assert seen[-1].headers["X-API-Key"] == "k"
