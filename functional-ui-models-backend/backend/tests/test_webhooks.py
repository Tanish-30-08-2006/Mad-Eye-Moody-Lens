"""E2 signed webhooks: signing, submit checks, delivery, retries, SSRF re-check, privacy."""

from __future__ import annotations

import io
import json
import uuid

import pytest

from app.core import fetch
from app.core.config import settings
from app.detectors.registry import get_registry
from app.services import receipts, webhooks

KEY, OTHER_KEY = "webhook-test-key-1", "webhook-test-key-2"
HOOK = "https://hooks.example.org/mml?token=abc123"
PUBLIC, PRIVATE = "93.184.216.34", "10.0.0.7"


class Response:
    def __init__(self, status: int) -> None:
        self.status = status
        self.body = io.BytesIO(b"x" * 100_000)

    def read(self, n: int = -1) -> bytes:
        return self.body.read(n)


class Receiver:
    """A fake HTTPS endpoint: answers with ``statuses`` in turn and records every POST."""

    def __init__(self, statuses: list[int] | None = None, dns: list[str] | None = None) -> None:
        self.statuses = list(statuses or [200])
        self.dns = [dns or [PUBLIC]]
        self.posts: list[dict] = []
        self.connections: list[tuple[str, str, float]] = []

    def resolve(self, host: str, port: int) -> list[str]:
        return self.dns[0]

    def connect(self, target, address, timeout):  # noqa: ANN001, ANN201
        rec = self
        rec.connections.append((target.host, address, timeout))

        class Conn:
            def request(self, method, path, body=None, headers=None):  # noqa: ANN001
                rec.posts.append({"method": method, "path": path, "body": body, "headers": dict(headers or {})})

            def getresponse(self):  # noqa: ANN202
                status = rec.statuses.pop(0) if len(rec.statuses) > 1 else rec.statuses[0]
                return Response(status)

            def close(self) -> None:
                pass

        return Conn()


@pytest.fixture
def receiver(monkeypatch):
    rec = Receiver()
    monkeypatch.setattr(fetch, "system_resolver", rec.resolve)
    monkeypatch.setattr(fetch, "https_connector", rec.connect)
    monkeypatch.setattr(settings, "webhooks_enabled", True)
    monkeypatch.setattr(settings, "api_keys", [KEY, OTHER_KEY])
    return rec


def _video(client, mp4_bytes, key: str | None = KEY, callback: str | None = HOOK):
    headers = {"X-API-Key": key} if key else {}
    data = {"callback_url": callback} if callback is not None else {}
    return client.post(
        "/api/v1/analyze/video", files={"file": ("v.mp4", mp4_bytes, "video/mp4")}, data=data, headers=headers
    )


# ------------------------------------------------------------------ signing
def test_sign_and_verify():
    body, secret = b'{"job_id": "x"}', webhooks.secret_for("abc")
    sig = webhooks.sign(secret, 1_700_000_000, body)
    assert sig.startswith("sha256=") and len(sig) == 7 + 64
    assert webhooks.verify(secret, "1700000000", body, sig, now=1_700_000_100)
    assert not webhooks.verify(secret, "1700000000", body + b" ", sig, now=1_700_000_100)  # tampered body
    assert not webhooks.verify(secret, "1700000001", body, sig, now=1_700_000_100)  # timestamp is signed
    assert not webhooks.verify(secret, "1700000000", body, sig, now=1_700_000_301)  # replay window
    assert not webhooks.verify(secret, "soon", body, sig)
    assert not webhooks.verify(webhooks.secret_for("abd"), "1700000000", body, sig, now=1_700_000_000)


def test_secrets_are_per_key_and_separate_from_other_keys(monkeypatch):
    a, b = webhooks.secret_for_api_key(KEY), webhooks.secret_for_api_key(OTHER_KEY)
    assert a != b and KEY not in a
    assert bytes.fromhex(a) != receipts._key()  # not the receipt key, not the rate-limit secret
    monkeypatch.setattr(settings, "webhook_secret", "explicit-master")
    assert webhooks.secret_for_api_key(KEY) != a  # rotating the master rotates every secret


# ------------------------------------------------------------------ submit checks
def test_prepare_rules(receiver, monkeypatch):
    assert webhooks.prepare(None, KEY, True) is None and webhooks.prepare("  ", KEY, True) is None
    hook = webhooks.prepare(f"  {HOOK} ", KEY, True)
    assert hook == {"url": HOOK, "key_id": webhooks.api_key_id(KEY)} and KEY not in json.dumps(hook)
    with pytest.raises(webhooks.WebhookNeedsKey):
        webhooks.prepare(HOOK, None, False)
    with pytest.raises(webhooks.AnalysisError) as plain:
        webhooks.prepare("http://hooks.example.org/x", KEY, True)
    assert (plain.value.message, plain.value.status_code) == (webhooks.BAD_CALLBACK, 422)
    receiver.dns[0] = [PRIVATE]
    with pytest.raises(webhooks.AnalysisError) as private:
        webhooks.prepare(HOOK, KEY, True)
    assert private.value.status_code == 403 and HOOK not in private.value.message
    monkeypatch.setattr(settings, "webhooks_enabled", False)
    with pytest.raises(webhooks.WebhooksDisabled):
        webhooks.prepare(HOOK, KEY, True)


@pytest.mark.parametrize(
    ("key", "callback", "enabled", "status", "message"),
    [
        (None, HOOK, True, 403, "Webhooks need an API key (X-API-Key header)."),
        ("not-a-key", HOOK, True, 401, "This API key is not valid or has been revoked."),  # E3: never anonymous
        (KEY, HOOK, False, 422, "Webhooks are not enabled on this server."),
        (KEY, "https://localhost/hook", True, 403, webhooks.BAD_CALLBACK),
        (KEY, "ftp://hooks.example.org/x", True, 422, webhooks.BAD_CALLBACK),
    ],
)
def test_refused_callbacks_store_nothing(
    client, receiver, mp4_bytes, store_root, monkeypatch, key, callback, enabled, status, message
):
    monkeypatch.setattr(settings, "webhooks_enabled", enabled)
    if "localhost" in callback:
        receiver.dns[0] = ["127.0.0.1"]
    r = _video(client, mp4_bytes, key=key, callback=callback)
    assert (r.status_code, r.json()) == (status, {"error": message})
    assert not store_root.exists() or not any(p.is_file() for p in store_root.rglob("*"))
    assert receiver.posts == []


def test_video_without_callback_is_unchanged(client, receiver, mp4_bytes):
    r = _video(client, mp4_bytes, key=None, callback=None)
    assert r.status_code == 202 and receiver.posts == []


# ------------------------------------------------------------------ delivery
def test_done_job_is_delivered_signed(client, receiver, mp4_bytes, capsys, caplog):
    r = _video(client, mp4_bytes)
    assert r.status_code == 202, r.text
    job_id = r.json()["job_id"]
    assert len(receiver.posts) == 1
    post = receiver.posts[0]
    assert post["method"] == "POST" and post["path"] == "/mml?token=abc123"
    assert receiver.connections[0] == ("hooks.example.org", PUBLIC, settings.webhook_timeout_s)
    h = post["headers"]
    assert h["X-MML-Event"] == "job.done" and h["Content-Type"] == "application/json"
    uuid.UUID(h["X-MML-Delivery"])

    secret = client.get("/api/v1/webhooks/secret", headers={"X-API-Key": KEY}).json()
    assert secret["signature_header"] == "X-MML-Signature" and secret["tolerance_s"] == 300
    assert webhooks.verify(secret["secret"], h["X-MML-Timestamp"], post["body"], h["X-MML-Signature"])

    body = json.loads(post["body"])
    assert body == client.get(f"/api/v1/jobs/{job_id}").json()
    assert body["status"] == "done" and body["result"]["media_type"] == "video"

    # Privacy: the callback URL (and its token) never reaches the payload, the logs or the stdout.
    logs = caplog.text + "".join(capsys.readouterr())
    for secret_bit in (HOOK, "abc123", "hooks.example.org", KEY):
        assert secret_bit not in post["body"].decode()
        assert secret_bit not in logs


def test_callback_url_is_never_stored(client, receiver, mp4_bytes):
    from sqlalchemy import inspect, text

    from app.db.session import session_scope

    _video(client, mp4_bytes)
    with session_scope() as s:
        for table in inspect(s.get_bind()).get_table_names():
            for row in s.execute(text(f'SELECT * FROM "{table}"')):  # noqa: S608 - table names from the schema
                assert "hooks.example.org" not in repr(row)
    from app.core.redis import get_redis

    r = get_redis()
    for key in r.keys("*"):
        value = r.dump(key) or b""
        assert b"hooks.example.org" not in value


def test_failed_job_is_delivered_as_job_failed(client, receiver, mp4_bytes, monkeypatch):
    monkeypatch.setattr(get_registry()["face"], "faces", False)
    _video(client, mp4_bytes)
    (post,) = receiver.posts
    assert post["headers"]["X-MML-Event"] == "job.failed"
    assert json.loads(post["body"])["error"].startswith("No face was detected")


def test_cached_result_still_notifies(client, receiver, mp4_bytes):
    first = _video(client, mp4_bytes).json()
    second = _video(client, mp4_bytes).json()
    assert second["job_id"] != first["job_id"]
    assert len(receiver.posts) == 2
    assert json.loads(receiver.posts[1]["body"])["job_id"] == second["job_id"]


def test_retries_reuse_the_delivery_id_then_succeed(client, receiver, mp4_bytes):
    receiver.statuses = [500, 503, 200]
    _video(client, mp4_bytes)
    assert len(receiver.posts) == 3
    assert len({p["headers"]["X-MML-Delivery"] for p in receiver.posts}) == 1


def test_retries_are_bounded(client, receiver, mp4_bytes):
    receiver.statuses = [500]
    _video(client, mp4_bytes)
    assert len(receiver.posts) == 1 + len(settings.webhook_retry_countdowns)


def test_redirects_are_not_followed(client, receiver, mp4_bytes):
    receiver.statuses = [302]
    _video(client, mp4_bytes)
    assert {c[0] for c in receiver.connections} == {"hooks.example.org"}  # never a second host
    assert len(receiver.posts) == 1 + len(settings.webhook_retry_countdowns)


def test_dns_is_rechecked_at_delivery(receiver, monkeypatch):
    """Rebinding: public when submitted, private when the worker delivers -> refused, no retry."""
    from app.worker.tasks import deliver_webhook

    hook = webhooks.prepare(HOOK, KEY, True)
    receiver.dns[0] = [PUBLIC, PRIVATE]
    monkeypatch.setattr(webhooks, "payload", lambda job_id: ("job.done", b"{}"))
    out = deliver_webhook.apply(args=["j", hook["url"], hook["key_id"], "d"]).get()
    assert out == {"ok": False, "outcome": "refused"} and receiver.posts == []


def test_expired_job_is_skipped(receiver):
    from app.worker.tasks import deliver_webhook

    out = deliver_webhook.apply(args=[uuid.uuid4().hex, HOOK, "kid", "d"]).get()
    assert out == {"ok": False, "outcome": "skipped"} and receiver.posts == []


# ------------------------------------------------------------------ secret endpoint + features
def test_secret_endpoint(client, receiver, monkeypatch):
    assert client.get("/api/v1/webhooks/secret").status_code == 403
    assert client.get("/api/v1/webhooks/secret", headers={"X-API-Key": "nope"}).status_code == 401  # E3
    mine = client.get("/api/v1/webhooks/secret", headers={"X-API-Key": KEY}).json()
    other = client.get("/api/v1/webhooks/secret", headers={"X-API-Key": OTHER_KEY}).json()
    assert mine["secret"] == webhooks.secret_for_api_key(KEY) != other["secret"]
    monkeypatch.setattr(settings, "webhooks_enabled", False)
    r = client.get("/api/v1/webhooks/secret", headers={"X-API-Key": KEY})
    assert (r.status_code, r.json()) == (422, {"error": "Webhooks are not enabled on this server."})


def test_features_report_webhooks(client, monkeypatch):
    assert client.get("/api/v1/features").json()["webhooks"] is False
    monkeypatch.setattr(settings, "webhooks_enabled", True)
    body = client.get("/api/v1/features").json()
    assert body["webhooks"] is True and body["api_version"] == "1.9"


# ------------------------------------------------------------------ fetch.post
def test_post_reads_a_bounded_reply_and_maps_errors(receiver):
    assert fetch.post(HOOK, b"{}", {}, timeout=2.0) == 200
    receiver.statuses = [404]
    with pytest.raises(fetch.LinkFailed, match="HTTP 404"):
        fetch.post(HOOK, b"{}", {}, timeout=2.0)

    def broken(target, address, timeout):  # noqa: ANN001, ANN202
        raise TimeoutError("timed out talking to hooks.example.org")

    with pytest.raises(fetch.LinkFailed) as exc:
        fetch.post(HOOK, b"{}", {}, timeout=2.0, connector=broken)
    assert "hooks.example.org" not in exc.value.message
