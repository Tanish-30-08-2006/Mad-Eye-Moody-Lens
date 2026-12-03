"""Unit tests: API error mapping, formatting, throttling and media routing (no network)."""

from __future__ import annotations

import asyncio
import json
from contextlib import asynccontextmanager
from types import SimpleNamespace

import httpx
import pytest
from telegram import Update
from telegram.request import HTTPXRequest

from mml_bot.bot import build_application, pick_media
from mml_bot.client import ApiError, MoodyLensClient
from mml_bot.config import BotSettings
from mml_bot.format import format_progress, format_result, gauge
from mml_bot.limits import UserLimiter
from mml_bot.reports import REPORT_FILENAME, report_analysis_id, report_button_data, scan_report_json


def _client(handler) -> MoodyLensClient:
    return MoodyLensClient("http://api.test/api/v1", "k", transport=httpx.MockTransport(handler))


def test_api_error_message_is_passed_through_verbatim():
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers["x-api-key"] == "k"
        assert b'filename="upload.img"' in request.content  # never the user's file name
        return httpx.Response(429, json={"error": "Too many requests."}, headers={"Retry-After": "12"})

    async def run() -> ApiError:
        with pytest.raises(ApiError) as info:
            await _client(handler).analyze("image", b"\x89PNG....")
        return info.value

    err = asyncio.run(run())
    assert (err.message, err.status, err.retry_after) == ("Too many requests.", 429, 12)


def test_unreachable_api_is_a_plain_message():
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("refused", request=request)

    async def run() -> None:
        await _client(handler).analyze("audio", b"x")

    with pytest.raises(ApiError, match="unreachable"):
        asyncio.run(run())


def test_video_timeout_cancels_the_job():
    calls: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request.method)
        if request.method == "DELETE":
            return httpx.Response(204)
        return httpx.Response(200, json={"job_id": "j", "status": "running", "progress": 0.5, "stage": "frames"})

    async def run() -> None:
        await _client(handler).wait_for_video("j", timeout_s=0, poll_s=0)

    with pytest.raises(ApiError, match="cancelled"):
        asyncio.run(run())
    assert calls == ["GET", "DELETE"]


RESULT = {
    "media_type": "video",
    "verdict": "likely_fake",
    "fake_probability": 0.8,
    "scores": [{"model": "<b>m</b>", "task": "face_manipulation", "fake_probability": 0.8}],
    "segments": [],
    "details": {"frames_sampled": 24, "frames_with_face": 20, "fraction_flagged": 0.5},
    "disclaimer": "Estimate & not proof.",
}


def test_format_result_escapes_and_reports_missing_audio():
    text = format_result(RESULT)
    assert "Likely AI-generated" in text and "80%" in text
    assert "&lt;b&gt;m&lt;/b&gt;" in text and "Estimate &amp; not proof." in text
    assert "20/24" in text and "none (or silent)" in text


def test_format_progress_and_gauge():
    assert "50%" in format_progress({"status": "running", "stage": "frames", "progress": 0.5})
    assert "soundtrack" in format_progress({"status": "running", "stage": "audio", "progress": 1.0})
    assert gauge(0.34) == "🟥🟥🟥⬜⬜⬜⬜⬜⬜⬜"


def test_limiter_window_and_one_video_per_user():
    lim = UserLimiter(per_window=2, window_s=60)
    assert lim.allow(1, now=0) and lim.allow(1, now=1) and not lim.allow(1, now=2)
    assert lim.allow(2, now=2)  # other users are unaffected
    assert lim.allow(1, now=61)  # the window slides
    assert lim.begin_video(1) and not lim.begin_video(1)
    lim.end_video(1)
    assert lim.begin_video(1)
    lim.prune(now=500)
    assert not lim._hits


def test_pick_media_routes_by_attachment_type():
    def msg(**kw):
        base = dict(photo=(), voice=None, audio=None, video=None, video_note=None, animation=None, document=None)
        return SimpleNamespace(**{**base, **kw})

    assert pick_media(msg(photo=("small", "large"))) == ("image", "large")
    assert pick_media(msg(voice="v"))[0] == "audio"
    doc = SimpleNamespace(mime_type="video/webm")
    assert pick_media(msg(document=doc)) == ("video", doc)
    assert pick_media(msg(document=SimpleNamespace(mime_type="application/pdf"))) is None


ANALYSIS_ID = "12345678123456781234567812345678"
BOT = {"id": 123, "is_bot": True, "first_name": "Fixture bot", "username": "fixture_bot"}
SENDER = {"id": 456, "is_bot": False, "first_name": "Fixture sender"}
DIRECT = {"id": SENDER["id"], "type": "private"}
GROUP = {"id": -602, "type": "group", "title": "Fixture group"}
FILE = {"file_id": "fixture-media", "file_unique_id": "fixture-id", "file_size": 13}
SETTINGS = BotSettings(token="123:fixture-token", model_mode="backend")


def test_report_button_is_bound_to_sender_chat_result_and_token():
    scope = {"token": SETTINGS.token, "chat_id": DIRECT["id"], "user_id": SENDER["id"]}
    data = report_button_data(ANALYSIS_ID, **scope)
    assert len(data.encode("ascii")) == 64
    assert report_analysis_id(data, **scope) == ANALYSIS_ID
    assert report_analysis_id(data, **{**scope, "chat_id": GROUP["id"]}) is None
    assert report_analysis_id(data, **{**scope, "user_id": 999}) is None
    assert report_analysis_id(data, **{**scope, "token": "different-token"}) is None
    assert report_analysis_id(data.replace(ANALYSIS_ID, "a" * 32), **scope) is None
    assert report_analysis_id(data + "0", **scope) is None
    assert report_button_data("../private", **scope) is None
    assert report_button_data(None, **scope) is None


def test_report_preserves_video_evidence_and_uses_an_allowlist():
    result = {
        **RESULT,
        "analysis_id": ANALYSIS_ID,
        "url": "https://example.test/private",
        "filename": "original-filename.mp4",
        "processing_ms": 0,
        "segments": [{"start": 0, "end": 1.25, "fake_probability": 0.8, "payload": "private-raw-data"}],
        "details": {**RESULT["details"], "audio_checked": False, "api_key": "private-token"},
    }
    report = scan_report_json(result)
    assert json.loads(report) == {
        "schema_version": 1,
        "media_type": "video",
        "verdict": "likely_fake",
        "fake_probability": 0.8,
        "processing_ms": 0,
        "scores": [{"task": "face_manipulation", "fake_probability": 0.8}],
        "segment_type": "video_segment",
        "segments": [{"start_s": 0, "end_s": 1.25, "fake_probability": 0.8}],
        "coverage": {"frames_sampled": 24, "frames_with_face": 20, "fraction_flagged": 0.5, "audio_checked": False},
        "interpretation": "Scores are probabilistic estimates from pretrained models.",
    }
    for sensitive in (ANALYSIS_ID, "https://", "original-filename", "private-raw-data", "private-token", "<b>m</b>"):
        assert sensitive.encode() not in report


def test_report_keeps_zero_and_valid_windows_when_optional_fields_are_missing_or_malformed():
    audio = json.loads(scan_report_json({
        "media_type": "audio",
        "verdict": "uncertain",
        "fake_probability": float("nan"),
        "details": {"duration_s": -3},
        "segments": [
            None,
            {"start": 5, "end": 3, "fake_probability": 0.5},
            {"start": 0, "end": 4, "fake_probability": 0},
            {"start": 4, "end": 8, "fake_probability": True},
        ],
        "scores": [{"task": "unknown-task", "fake_probability": 0.5}],
    }))
    assert audio["fake_probability"] is None
    assert audio["coverage"] == {}
    assert audio["scores"] == []
    assert audio["segment_type"] == "speech_window"
    assert audio["segments"] == [{"start_s": 0, "end_s": 4, "fake_probability": 0}]
    still = json.loads(scan_report_json({"media_type": "image", "details": {"faces_found": 0}}))
    assert still["coverage"] == {"faces_found": 0}
    assert still["segments"] == [] and still["segment_type"] is None


@pytest.mark.parametrize("body", [b"invalid JSON", b"[]", b'{"analysis_id": "a different result"}'])
def test_analysis_lookup_checks_response_identity(body):
    async def run():
        client = _client(lambda _req: httpx.Response(200, content=body))
        try:
            with pytest.raises(ApiError, match="invalid report") as error:
                await client.get_analysis(ANALYSIS_ID)
            assert error.value.status == 502
        finally:
            await client.aclose()

    asyncio.run(run())


@pytest.fixture
def telegram_transport(monkeypatch):
    state = SimpleNamespace(calls=[], fail_delivery=False, admin_status="member")

    async def request(_request, url, method, request_data=None, **_timeouts):
        operation = url.rsplit("/", 1)[-1]
        params = request_data.parameters if request_data else {}
        parts = request_data.multipart_data if request_data else {}
        state.calls.append((operation, params, parts))
        if operation == "fixture.upload":
            return 200, b"fixture bytes"
        if operation == "getMe":
            result = BOT
        elif operation == "getFile":
            result = {**FILE, "file_path": "fixture.upload"}
        elif operation == "getChatMember":
            result = {"user": SENDER, "status": state.admin_status}
            if state.admin_status == "administrator":
                result.update({
                    "can_be_edited": False, "is_anonymous": False, "can_manage_chat": True,
                    "can_delete_messages": False, "can_manage_video_chats": False,
                    "can_restrict_members": False, "can_promote_members": False,
                    "can_change_info": False, "can_invite_users": False,
                    "can_post_stories": False, "can_edit_stories": False, "can_delete_stories": False,
                })
        elif operation in {"sendChatAction", "answerCallbackQuery", "setMyCommands"}:
            result = True
        elif operation in {"sendMessage", "editMessageText", "sendDocument"}:
            if operation == "sendDocument" and state.fail_delivery:
                return 400, b'{"ok":false,"description":"Bad Request: fixture report delivery failed"}'
            chat = DIRECT if params["chat_id"] == DIRECT["id"] else GROUP
            result = {
                "message_id": params.get("message_id", 100 + len(state.calls)),
                "date": 1,
                "chat": chat,
                "from": BOT,
                "text": params.get("text", ""),
            }
            state.last_message = result
        else:
            pytest.fail(f"Unexpected Telegram request {operation}")
        return 200, json.dumps({"ok": True, "result": result}).encode()

    monkeypatch.setattr(HTTPXRequest, "do_request", request)
    return state


@asynccontextmanager
async def _bot_application(host, settings=SETTINGS):
    app = build_application(settings)
    client = _client(host)
    app.bot_data.update(client=client, limiter=UserLimiter(per_window=6))
    try:
        async with app:
            yield app
    finally:
        await client.aclose()


async def _send_media(app, kind, chat=DIRECT):
    media = {
        "image": {"photo": [{**FILE, "width": 100, "height": 100}]},
        "audio": {"voice": {**FILE, "duration": 8}},
        "video": {"video": {**FILE, "width": 100, "height": 100, "duration": 6}},
    }
    await app.process_update(Update.de_json({
        "update_id": 1,
        "message": {"message_id": 10, "date": 1, "chat": chat, "from": SENDER, **media[kind]},
    }, app.bot))


async def _send_groupmode(app, value, chat=GROUP):
    await app.process_update(Update.de_json({
        "update_id": 3,
        "message": {
            "message_id": 11, "date": 1, "chat": chat, "from": SENDER,
            "text": f"/groupmode {value}",
            "entities": [{"type": "bot_command", "offset": 0, "length": 10}],
        },
    }, app.bot))


async def _press_report(app, data, message, sender=SENDER):
    await app.process_update(Update.de_json({
        "update_id": 2,
        "callback_query": {"id": "fixture-callback", "from": sender, "chat_instance": "1", "data": data, "message": message},
    }, app.bot))


def test_private_explanation_uses_the_original_sender_and_signed_action(telegram_transport):
    result = {**RESULT, "analysis_id": ANALYSIS_ID, "summary": [{"text": "Two model checks agree."}]}
    def host(request):
        return httpx.Response(200, json=result)

    async def run():
        async with _bot_application(host) as app:
            await _send_media(app, "image")
            summary = telegram_transport.last_message
            buttons = telegram_transport.calls[-1][1]["reply_markup"]["inline_keyboard"][0]
            data = next(b["callback_data"] for b in buttons if b["text"] == "Explain")
            await _press_report(app, data, summary)
            assert "Two model checks agree." in telegram_transport.calls[-1][1]["text"]
            await _press_report(app, data, summary, sender={**SENDER, "id": 987})
            assert telegram_transport.calls[-1][1]["show_alert"]
            await _press_report(app, data.replace("reason:", "report:"), summary)
            assert telegram_transport.calls[-1][1]["show_alert"]
    asyncio.run(run())


@pytest.mark.parametrize("kind", ["image", "audio", "video"])
def test_completed_scans_deliver_a_report_via_the_telegram_transport(kind, telegram_transport):
    result = {**RESULT, "analysis_id": ANALYSIS_ID, "media_type": kind}
    host_calls = []

    def host(request):
        path = request.url.path.removeprefix("/api/v1")
        host_calls.append((request.method, path))
        if path == f"/analyze/{kind}":
            assert b"fixture bytes" in request.content
            if kind == "video":
                return httpx.Response(202, json={"job_id": "job", "status": "queued"})
            return httpx.Response(200, json=result)
        if path == "/jobs/job":
            if host_calls.count(("GET", "/jobs/job")) == 1:
                return httpx.Response(200, json={"status": "running", "stage": "frames", "progress": 0.5})
            return httpx.Response(200, json={"status": "done", "result": result})
        assert path == f"/analyses/{ANALYSIS_ID}" and request.method == "GET"
        assert telegram_transport.calls[-1][0] == "answerCallbackQuery"
        return httpx.Response(200, json=result)

    async def run():
        async with _bot_application(host) as app:
            await _send_media(app, kind)
            summary = telegram_transport.last_message
            operation = "editMessageText" if kind == "video" else "sendMessage"
            method, params, _ = telegram_transport.calls[-1]
            assert method == operation and "Likely AI-generated" in params["text"]
            if kind == "video":
                progress, final = [params for method, params, _ in telegram_transport.calls if method == "editMessageText"]
                assert "50%" in progress["text"] and "reply_markup" not in progress
                assert final["message_id"] == summary["message_id"]
            button = params["reply_markup"]["inline_keyboard"][0][0]
            assert button["text"] == "Download scan report"
            await _press_report(app, button["callback_data"], summary)
            method, params, parts = telegram_transport.calls[-1]
            assert method == "sendDocument"
            assert params["reply_parameters"]["message_id"] == summary["message_id"]
            [(filename, data, content_type)] = parts.values()
            assert filename == REPORT_FILENAME and content_type == "application/json"
            assert json.loads(data)["media_type"] == kind
            assert ANALYSIS_ID.encode() not in data

    asyncio.run(run())
    expected = [("POST", f"/analyze/{kind}")]
    if kind == "video":
        expected.extend([("GET", "/jobs/job")] * 2)
    assert host_calls == [*expected, ("GET", f"/analyses/{ANALYSIS_ID}")]


def test_group_results_keep_the_summary_and_other_senders_cannot_fetch_details(telegram_transport):
    def host(request):
        assert request.method == "POST"
        return httpx.Response(200, json={**RESULT, "media_type": "image", "analysis_id": ANALYSIS_ID})

    async def run():
        async with _bot_application(host) as app:
            telegram_transport.admin_status = "administrator"
            await _send_groupmode(app, "on")
            await _send_media(app, "image", GROUP)
            group_summary = telegram_transport.last_message
            _, params, _ = telegram_transport.calls[-1]
            assert "Likely AI-generated" in params["text"]
            assert "reply_markup" not in params
            auth = report_button_data(ANALYSIS_ID, token=SETTINGS.token, chat_id=DIRECT["id"], user_id=SENDER["id"])
            await _press_report(app, auth, group_summary)
            assert telegram_transport.calls[-1][0] == "answerCallbackQuery"
            assert telegram_transport.calls[-1][1]["show_alert"] is True
            await _press_report(app, auth, {**group_summary, "chat": DIRECT}, sender={**SENDER, "id": 987})
            assert telegram_transport.calls[-1][0] == "answerCallbackQuery"
            assert telegram_transport.calls[-1][1]["show_alert"] is True

    asyncio.run(run())


@pytest.mark.parametrize("chat_type", ["group", "supergroup"])
@pytest.mark.parametrize("last_choice", ["on", "off"])
def test_restart_requires_fresh_admin_opt_in(telegram_transport, chat_type, last_choice):
    chat = {**GROUP, "type": chat_type}
    host_calls = []

    def host(request):
        host_calls.append(request.url.path)
        return httpx.Response(200, json={**RESULT, "media_type": "image", "analysis_id": ANALYSIS_ID})

    async def assert_no_automatic_media(app):
        call_count = len(telegram_transport.calls)
        for kind in ("image", "audio", "video"):
            await _send_media(app, kind, chat)
        # No Telegram download, progress, reply, or backend request for unasked group media.
        assert len(telegram_transport.calls) == call_count
        assert host_calls == []

    async def run():
        async with _bot_application(host) as first:
            await assert_no_automatic_media(first)
            await _send_groupmode(first, "on", chat)  # ordinary members cannot opt the group in
            await assert_no_automatic_media(first)
            telegram_transport.admin_status = "administrator"
            await _send_groupmode(first, "on", chat)
            await _send_media(first, "image", chat)
            assert host_calls == ["/api/v1/analyze/image"]
            host_calls.clear()
            if last_choice == "off":
                await _send_groupmode(first, "off", chat)
                await assert_no_automatic_media(first)

        # A new Application represents a process restart: in-memory preferences are absent.
        async with _bot_application(host) as restarted:
            await assert_no_automatic_media(restarted)
            await _send_groupmode(restarted, "on", chat)
            await _send_media(restarted, "image", chat)
            assert host_calls == ["/api/v1/analyze/image"]
            assert "Likely AI-generated" in telegram_transport.last_message["text"]

    asyncio.run(run())


def test_report_retains_the_bot_chat_allowlist(telegram_transport):
    def host(_request):
        pytest.fail("A disallowed chat reached the API")

    async def run():
        data = report_button_data(ANALYSIS_ID, token=SETTINGS.token, chat_id=DIRECT["id"], user_id=SENDER["id"])
        message = {"message_id": 22, "date": 1, "chat": DIRECT, "from": BOT, "text": "Scan summary"}
        settings = BotSettings(token=SETTINGS.token, allowed_chat_ids=frozenset({999}))
        async with _bot_application(host, settings) as app:
            await _press_report(app, data, message)
        method, params, _ = telegram_transport.calls[-1]
        assert method == "answerCallbackQuery" and params["show_alert"] is True

    asyncio.run(run())


@pytest.mark.parametrize(("status", "label"), [
    (404, "Send the media again"),
    (429, "Try again in 12 seconds"),
    (503, "temporarily unavailable"),
    (200, "Telegram could not send the report"),
])
def test_failed_or_expired_report_keeps_the_scan_and_explains_recovery(status, label, telegram_transport):
    result = {**RESULT, "analysis_id": ANALYSIS_ID}

    def host(request):
        assert request.method == "GET"
        if status == 200:
            return httpx.Response(200, json=result)
        return httpx.Response(status, json={"error": "private service text"}, headers={"Retry-After": "12"})

    telegram_transport.fail_delivery = status == 200

    async def run():
        data = report_button_data(ANALYSIS_ID, token=SETTINGS.token, chat_id=DIRECT["id"], user_id=SENDER["id"])
        message = {"message_id": 22, "date": 1, "chat": DIRECT, "from": BOT, "text": "Scan summary"}
        async with _bot_application(host) as app:
            await _press_report(app, data, message)
            method, params, _ = telegram_transport.calls[-1]
            assert method == "sendMessage" and label in params["text"]
            assert "private service text" not in params["text"]
            assert not any(call[0] == "editMessageText" for call in telegram_transport.calls)
            if status == 200:
                telegram_transport.fail_delivery = False
                await _press_report(app, data, message)
                assert telegram_transport.calls[-1][0] == "sendDocument"

    asyncio.run(run())


@pytest.mark.parametrize("mode", ["real", "stub", "backend"])
@pytest.mark.parametrize("kind", ["image", "audio", "video"])
def test_initialized_execution_modes_offer_reports_only_for_backend_results(mode, kind, telegram_transport, monkeypatch):
    from mml_bot import bot

    result = {**RESULT, "analysis_id": ANALYSIS_ID, "media_type": kind}
    scorer_calls = []
    host_calls = []

    class Scorer:
        def score(self, data):
            assert data == b"fixture bytes"
            scorer_calls.append(kind)
            return result

        analyze_image_sync = score
        analyze_audio_sync = score
        analyze_video_sync = score

        async def aclose(self):
            scorer_calls.append("closed")

    def host(request):
        host_calls.append(request.url.path)
        if request.url.path.endswith("/analyze/video"):
            return httpx.Response(202, json={"job_id": "job"})
        if request.url.path.endswith("/jobs/job"):
            return httpx.Response(200, json={"status": "done", "result": result})
        return httpx.Response(200, json=result)

    monkeypatch.setattr(bot, "LightweightForensicScorer", Scorer)
    monkeypatch.setattr(bot, "StubScorer", Scorer)
    monkeypatch.setattr(bot, "MoodyLensClient", lambda *_args: _client(host))
    settings = BotSettings(token=SETTINGS.token, model_mode=mode)

    async def run():
        app = build_application(settings)
        async with app:
            await bot._post_init(app)
            try:
                assert (app.bot_data["client"] is not None) == (mode == "backend")
                assert (app.bot_data["scorer"] is not None) == (mode != "backend")
                await _send_media(app, kind)
                method, params, _ = telegram_transport.calls[-1]
                assert method == ("editMessageText" if kind == "video" else "sendMessage")
                assert "Likely AI-generated" in params["text"]
                if mode == "backend":
                    button = params["reply_markup"]["inline_keyboard"][0][0]
                    await _press_report(app, button["callback_data"], telegram_transport.last_message)
                    assert telegram_transport.calls[-1][0] == "sendDocument"
                else:
                    assert "reply_markup" not in params
                    assert scorer_calls == [kind]
                    assert not host_calls
            finally:
                await bot._post_shutdown(app)

    asyncio.run(run())
    if mode != "backend":
        assert scorer_calls == [kind, "closed"]
    else:
        assert host_calls[-1] == f"/api/v1/analyses/{ANALYSIS_ID}"


@pytest.mark.parametrize("mode", ["real", "stub", "backend"])
def test_old_report_button_is_refused_when_backend_client_is_unavailable(mode, telegram_transport):
    def host(_request):
        pytest.fail("An unavailable report source reached the API")

    async def run():
        settings = BotSettings(token=SETTINGS.token, model_mode=mode)
        async with _bot_application(host, settings) as app:
            app.bot_data["client"] = None
            data = report_button_data(ANALYSIS_ID, token=settings.token, chat_id=DIRECT["id"], user_id=SENDER["id"])
            message = {"message_id": 22, "date": 1, "chat": DIRECT, "from": BOT, "text": "Scan summary"}
            await _press_report(app, data, message)
            method, params, _ = telegram_transport.calls[-1]
            assert method == "answerCallbackQuery" and params["show_alert"] is True
            assert "shared-backend mode" in params["text"]
            assert not any(call[0] in {"sendDocument", "editMessageText"} for call in telegram_transport.calls)

    asyncio.run(run())


def test_load_settings_supports_env_aliases_and_port(monkeypatch):
    from mml_bot.config import load_settings

    for k in ("TELEGRAM_BOT_TOKEN", "BOT_TOKEN", "MML_API_BASE_URL", "BACKEND_URL", "MODEL_MODE", "PORT"):
        monkeypatch.delenv(k, raising=False)
    monkeypatch.setenv("BOT_TOKEN", "123:abc")
    monkeypatch.setenv("BACKEND_URL", "https://example.onrender.com/")
    monkeypatch.setenv("PORT", "10000")

    s = load_settings()
    assert s.token == "123:abc"
    assert s.api_base_url == "https://example.onrender.com/api/v1"
    assert s.model_mode == "real"
    assert s.port == 10000

    monkeypatch.setenv("MODEL_MODE", "stub")
    assert load_settings().model_mode == "stub"

    monkeypatch.setenv("MODEL_MODE", "invalid_mode")
    with pytest.raises(SystemExit):
        load_settings()


def test_lightweight_scorer_produces_input_dependent_image_and_audio_scores():
    import io
    import wave

    import numpy as np
    from PIL import Image, PngImagePlugin

    from mml_bot.scorer import LightweightForensicScorer

    scorer = LightweightForensicScorer()
    rng = np.random.default_rng(42)

    # 1. Natural camera-like photo: broadband texture + sensor noise + camera EXIF tags.
    yy, xx = np.mgrid[0:128, 0:128]
    base = 120.0 + 40.0 * np.sin(xx / 11.0) * np.cos(yy / 13.0)
    natural_rgb = np.clip(
        np.stack([base, base * 0.95, base * 0.9], axis=-1) + rng.normal(0.0, 9.0, (128, 128, 3)),
        0,
        255,
    ).astype(np.uint8)
    nat_buf = io.BytesIO()
    exif = Image.Exif()
    exif[271] = "Canon"
    exif[272] = "EOS R6"
    exif[33434] = (1, 125)
    Image.fromarray(natural_rgb).save(nat_buf, format="JPEG", quality=92, exif=exif)

    # 2. Synthetic AI-marked smooth image with periodic grid artifact.
    grid = 128.0 + 30.0 * ((xx % 4 == 0) & (yy % 4 == 0)).astype(np.float32)
    synth_rgb = np.clip(np.stack([grid, grid, grid], axis=-1), 0, 255).astype(np.uint8)
    syn_buf = io.BytesIO()
    meta = PngImagePlugin.PngInfo()
    meta.add_text("Software", "Stable Diffusion Automatic1111")
    Image.fromarray(synth_rgb).save(syn_buf, format="PNG", pnginfo=meta)

    res_real = scorer.analyze_image_sync(nat_buf.getvalue())
    res_synth = scorer.analyze_image_sync(syn_buf.getvalue())

    assert res_real["fake_probability"] != res_synth["fake_probability"]
    assert res_real["fake_probability"] < res_synth["fake_probability"]
    assert res_synth["verdict"] == "likely_fake"
    assert res_real["verdict"] in {"likely_real", "uncertain"}
    assert "Likely" in format_result(res_real) or "Uncertain" in format_result(res_real)
    assert "Likely AI-generated" in format_result(res_synth)

    # Invalid bytes must raise ApiError, never silently fall back to stub.
    with pytest.raises(ApiError):
        scorer.analyze_image_sync(b"not an image")

    # 3. Audio: natural noisy waveform vs pure synthetic digital-silence tone.
    sr = 16000
    t = np.linspace(0, 2.0, sr * 2, endpoint=False)
    natural_wav = np.clip(
        0.15 * np.sin(2 * np.pi * 240 * t) + 0.06 * np.sin(2 * np.pi * 1700 * t) + rng.normal(0.0, 0.025, t.size),
        -1.0,
        1.0,
    )
    synth_wav = np.zeros_like(t)
    synth_wav[sr // 2 : sr] = 0.25 * np.sin(2 * np.pi * 220 * t[sr // 2 : sr])

    def to_wav(samples: np.ndarray) -> bytes:
        out = io.BytesIO()
        with wave.open(out, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(sr)
            wf.writeframes((samples * 32767.0).astype(np.int16).tobytes())
        return out.getvalue()

    a_real = scorer.analyze_audio_sync(to_wav(natural_wav))
    a_synth = scorer.analyze_audio_sync(to_wav(synth_wav))
    assert a_real["fake_probability"] != a_synth["fake_probability"]
    assert a_real["segments"] and a_synth["segments"]


def test_verdict_band_edges_and_error_fallback():
    from mml_bot.scorer import BAND_HIGH, BAND_LOW, verdict_for

    assert verdict_for(BAND_LOW) == "likely_real"
    assert verdict_for(BAND_LOW + 0.0001) == "uncertain"
    assert verdict_for(BAND_HIGH - 0.0001) == "uncertain"
    assert verdict_for(BAND_HIGH) == "likely_fake"
    assert verdict_for(float("nan")) == "uncertain"
    assert verdict_for(float("inf")) == "uncertain"


def test_faceswap_and_recompressed_ai_not_classified_likely_real():
    import io

    import numpy as np
    from PIL import Image

    from mml_bot.scorer import LightweightForensicScorer

    scorer = LightweightForensicScorer()
    rng = np.random.default_rng(1234)
    yy, xx = np.mgrid[0:256, 0:256]

    # Localized face-swap inside a noisy camera photo with camera EXIF must not clear as likely_real.
    bg = 120.0 + 40.0 * np.sin(xx / 12.0) * np.cos(yy / 14.0)
    swapped = np.clip(
        np.stack([bg, bg * 0.95, bg * 0.90], axis=-1) + rng.normal(0.0, 10.0, (256, 256, 3)),
        0,
        255,
    ).astype(np.uint8)
    patch = 135.0 + 25.0 * np.sin(xx[64:192, 64:192] / 25.0)
    swapped[64:192, 64:192] = np.clip(
        np.stack([patch * 1.04, patch * 0.96, patch * 0.91], axis=-1) + rng.normal(0.0, 1.8, (128, 128, 3)),
        0,
        255,
    ).astype(np.uint8)
    exif = Image.Exif()
    exif[271] = "Canon"
    exif[272] = "EOS R6"
    exif[33434] = (1, 125)
    buf = io.BytesIO()
    Image.fromarray(swapped).save(buf, format="JPEG", quality=88, exif=exif)

    res = scorer.analyze_image_sync(buf.getvalue())
    assert res["verdict"] in {"uncertain", "likely_fake"}
    assert res["fake_probability"] > 0.30


def test_bot_handlers_regression_start_photo_document_and_error():
    import io
    from unittest.mock import AsyncMock

    import numpy as np
    from PIL import Image

    from mml_bot.bot import cmd_start, on_media
    from mml_bot.config import BotSettings
    from mml_bot.limits import UserLimiter
    from mml_bot.scorer import LightweightForensicScorer

    rng = np.random.default_rng(7)
    yy, xx = np.mgrid[0:128, 0:128]
    base = 125.0 + 40.0 * np.sin(xx / 13.0) * np.cos(yy / 15.0)
    arr = np.clip(np.stack([base, base * 0.96, base * 0.91], axis=-1) + rng.normal(0, 9, (128, 128, 3)), 0, 255).astype(
        np.uint8
    )
    img_buf = io.BytesIO()
    Image.fromarray(arr).save(img_buf, format="JPEG", quality=92)
    valid_bytes = img_buf.getvalue()

    app = SimpleNamespace(
        bot_data={
            "settings": BotSettings(token="123:test", model_mode="real"),
            "scorer": LightweightForensicScorer(),
            "client": None,
            "limiter": UserLimiter(10),
        }
    )
    bot = SimpleNamespace(send_chat_action=AsyncMock())
    ctx = SimpleNamespace(application=app, bot=bot, chat_data={})

    def make_update(media_kwargs: dict):
        replies: list[str] = []

        async def reply_text(text, **_kw):
            replies.append(text)
            return SimpleNamespace(text=text)

        base_msg = dict(
            chat_id=100,
            chat=SimpleNamespace(type="private", id=100),
            media_group_id=None,
            caption=None,
            forward_origin=None,
            from_user=SimpleNamespace(id=1),
            photo=(),
            voice=None,
            audio=None,
            video=None,
            video_note=None,
            animation=None,
            document=None,
            reply_text=reply_text,
        )
        msg = SimpleNamespace(**{**base_msg, **media_kwargs})
        upd = SimpleNamespace(
            effective_message=msg,
            effective_user=SimpleNamespace(id=1, first_name="Tester"),
            effective_chat=SimpleNamespace(id=100),
        )
        return upd, replies

    def tg_media(payload: bytes, **extra):
        tg_file = SimpleNamespace(download_as_bytearray=AsyncMock(return_value=bytearray(payload)))
        return SimpleNamespace(file_size=len(payload), get_file=AsyncMock(return_value=tg_file), **extra)

    async def run():
        # 1. /start
        u_start, r_start = make_update({})
        await cmd_start(u_start, ctx)
        assert "Hello Tester" in r_start[0] and "20 MB" in r_start[0]

        # 2. Normal photo upload
        u_photo, r_photo = make_update({"photo": (tg_media(valid_bytes),)})
        await on_media(u_photo, ctx)
        assert "Fake probability:" in r_photo[0]

        # 3. Image sent as document
        u_doc, r_doc = make_update({"document": tg_media(valid_bytes, mime_type="image/jpeg")})
        await on_media(u_doc, ctx)
        assert "Fake probability:" in r_doc[0]

        # 4. Invalid media error case (must reply with warning, never "Likely real")
        u_err, r_err = make_update({"document": tg_media(b"not-an-image", mime_type="image/png")})
        await on_media(u_err, ctx)
        assert "⚠️" in r_err[0] and "Likely real" not in r_err[0]

    asyncio.run(run())
