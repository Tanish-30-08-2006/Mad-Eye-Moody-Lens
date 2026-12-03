"""G3: group mode, /check, verbosity, forwarded context, Explain / Full report buttons, albums.

Handlers run against small fakes of PTB's objects (no network, no Telegram): what matters is
what the bot analyses, when it speaks, and what it says.
"""

from __future__ import annotations

import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock

import httpx
import pytest

from mml_bot import bot, groups
from mml_bot.client import ApiError, MoodyLensClient
from mml_bot.config import BotSettings
from mml_bot.limits import UserLimiter

AID = "a" * 32
REAL = {
    "analysis_id": AID,
    "verdict": "likely_real",
    "fake_probability": 0.1,
    "scores": [],
    "evidence": [],
    "summary": [],
}
FAKE = {**REAL, "verdict": "likely_fake", "fake_probability": 0.9}
KNOWN = {
    **REAL,
    "evidence": [{"kind": "known_match", "strength": "strong", "direction": "fake", "summary": "Matches media..."}],
}


# ------------------------------------------------------------------ pure rules
@pytest.mark.parametrize(
    ("chat", "mode", "explicit", "analyse"),
    [("private", False, False, True), ("group", False, False, False), ("group", False, True, True),
     ("supergroup", True, False, True)],
)  # fmt: skip
def test_what_gets_analysed(chat, mode, explicit, analyse):
    assert groups.should_analyse(chat, mode, explicit) is analyse


@pytest.mark.parametrize("chat", ["group", "supergroup"])
@pytest.mark.parametrize("mode", [None, False])
def test_groups_without_opt_in_neither_analyse_nor_publish(chat, mode):
    assert groups.should_analyse(chat, mode, explicit=False) is False
    for result in (REAL, FAKE, KNOWN):
        assert groups.should_speak(result, chat, mode, explicit=False) is False
        assert groups.album_should_speak({"items": [{"result": result}]}, chat, mode, explicit=False) is False
    # A person can still request an individual check without enabling automatic scanning.
    assert groups.should_analyse(chat, mode, explicit=True) is True
    assert groups.should_speak(REAL, chat, mode, explicit=True) is True
    assert groups.album_should_speak({"items": [{"result": REAL}]}, chat, mode, explicit=True) is True


def test_missing_preferences_default_to_disabled_scanning():
    assert groups.ChatPrefs().group_mode is False
    assert groups.prefs(None).group_mode is False
    assert groups.prefs({}).group_mode is False


def test_group_mode_only_speaks_about_fakes_and_known_matches():
    assert groups.should_speak(REAL, "group", True, False) is False
    assert groups.should_speak(FAKE, "group", True, False) is True
    assert groups.should_speak(KNOWN, "group", True, False) is True
    assert groups.should_speak(REAL, "group", True, True) is True  # asked with /check: always answer
    assert groups.should_speak(REAL, "private", True, False) is True


def test_forward_note_shows_the_source_without_storing_it():
    user = SimpleNamespace(
        forward_origin=SimpleNamespace(type="user", sender_user=SimpleNamespace(first_name="Asha <b>"))
    )
    assert groups.forward_note(user) == "↪️ Forwarded from <b>Asha &lt;b&gt;</b>"
    channel = SimpleNamespace(forward_origin=SimpleNamespace(type="channel", chat=SimpleNamespace(title="News 24")))
    assert "News 24" in groups.forward_note(channel)
    hidden = SimpleNamespace(forward_origin=SimpleNamespace(type="hidden_user", sender_user_name="R."))
    assert "R." in groups.forward_note(hidden)
    assert groups.forward_note(SimpleNamespace(forward_origin=None)) is None




def test_album_format():
    status = {
        "items": [
            {"index": 1, "status": "failed", "error": "Unsupported file."},
            {"index": 0, "status": "done", "result": KNOWN},
            {"index": 2, "status": "running"},
        ]
    }
    lines = groups.format_album(status).splitlines()
    assert lines[0] == "🗂️ <b>Album</b> · 3 files"
    assert lines[1].startswith("1. 🟢") and "known fake" in lines[1]
    assert lines[2] == "2. ⚠️ Unsupported file." and "still running" in lines[3]
    assert groups.album_should_speak(status, "group", True, False) is True
    assert groups.album_should_speak({"items": [{"result": REAL}]}, "group", True, False) is False


def test_album_collector_waits_for_every_part_then_flushes_once():
    flushed: list[tuple] = []

    async def flush(key, items):  # noqa: ANN001, ANN202
        flushed.append((key, items))

    async def run() -> None:
        c = groups.AlbumCollector(0.05, flush)
        for i in range(3):
            c.add((1, "g"), i)
            await asyncio.sleep(0.01)
        c.add((2, "other"), "x")
        assert c.waiting == 2
        await asyncio.sleep(0.12)
        assert c.waiting == 0

    asyncio.run(run())
    assert sorted(flushed) == [((1, "g"), [0, 1, 2]), ((2, "other"), ["x"])]


# ------------------------------------------------------------------ handlers with fakes
class FakeClient:
    def __init__(self, result=None):  # noqa: ANN001
        self.result = result or FAKE
        self.analyzed: list[str] = []
        self.batches: list[list[str]] = []

    async def analyze(self, kind: str, data: bytes):  # noqa: ANN201
        self.analyzed.append(kind)
        return self.result

    async def analysis(self, analysis_id: str):  # noqa: ANN201
        if analysis_id != AID:
            raise ApiError("Analysis not found.", 404)
        return {**FAKE, "summary": [{"text": "The image check scored 90%."}]}

    async def start_batch(self, items):  # noqa: ANN001, ANN201
        self.batches.append([k for k, _ in items])
        return {"batch_id": "b1"}

    async def wait_for_batch(self, batch_id, timeout_s):  # noqa: ANN001, ANN201
        return {"items": [{"index": i, "status": "done", "result": self.result} for i in range(len(self.batches[-1]))]}


def _photo():  # noqa: ANN202
    tg_file = SimpleNamespace(download_as_bytearray=AsyncMock(return_value=bytearray(b"\\x89PNG")))
    return [SimpleNamespace(file_size=10, get_file=AsyncMock(return_value=tg_file))]


def _message(chat_type="private", media=True, group_id=None, message_id=1, forward=None):  # noqa: ANN001, ANN202
    return SimpleNamespace(
        chat=SimpleNamespace(type=chat_type, id=-100),
        chat_id=-100,
        message_id=message_id,
        from_user=SimpleNamespace(id=7, first_name="Asha"),
        photo=_photo() if media else None,
        voice=None, audio=None, video=None, video_note=None, animation=None, document=None,
        media_group_id=group_id,
        forward_origin=forward,
        reply_to_message=None,
        reply_text=AsyncMock(),
    )  # fmt: skip


def _context(client, chat_data=None, admin=False):  # noqa: ANN001, ANN202
    settings = BotSettings(token="t", model_mode="backend")
    status = "administrator" if admin else "member"
    ctx = SimpleNamespace(
        chat_data=chat_data if chat_data is not None else {},
        args=[],
        application=SimpleNamespace(bot_data={"settings": settings, "client": client, "limiter": UserLimiter(60)}),
        bot=SimpleNamespace(
            send_chat_action=AsyncMock(),
            send_message=AsyncMock(),
            get_chat_member=AsyncMock(return_value=SimpleNamespace(status=status)),
        ),
    )
    return ctx


def _update(message, user_id=7):  # noqa: ANN001, ANN202
    return SimpleNamespace(
        effective_message=message,
        effective_user=SimpleNamespace(id=user_id, first_name="Asha"),
        effective_chat=message.chat,
        callback_query=None,
    )


def test_private_chat_answers_with_buttons():
    client, msg = FakeClient(), _message()
    asyncio.run(bot.on_media(_update(msg), _context(client)))
    assert client.analyzed == ["image"]
    text = msg.reply_text.call_args.args[0]
    markup = msg.reply_text.call_args.kwargs["reply_markup"]
    assert "Likely AI-generated" in text
    assert markup.inline_keyboard[0][0].text == "Download scan report"
    assert markup.inline_keyboard[0][0].callback_data


def test_group_with_automatic_checks_disabled_ignores_media():
    client, msg = FakeClient(), _message("group")
    asyncio.run(bot.on_media(_update(msg), _context(client, {"prefs": groups.ChatPrefs(group_mode=False)})))
    assert client.analyzed == [] and msg.reply_text.await_count == 0


@pytest.mark.parametrize("chat_type", ["group", "supergroup"])
@pytest.mark.parametrize("group_id", [None, "album"])
def test_new_groups_do_not_download_analyse_reply_or_queue_albums(chat_type, group_id):
    client, msg = FakeClient(), _message(chat_type, group_id=group_id)
    ctx = _context(client)
    queued = []
    ctx.application.bot_data["albums"] = SimpleNamespace(add=lambda *args: queued.append(args))
    asyncio.run(bot.on_media(_update(msg), ctx))
    assert client.analyzed == [] and client.batches == [] and queued == []
    msg.photo[-1].get_file.assert_not_awaited()
    msg.reply_text.assert_not_awaited()
    ctx.bot.send_chat_action.assert_not_awaited()


def test_queued_album_is_not_downloaded_after_admin_disables_scanning():
    async def run():
        client, msg = FakeClient(), _message("group", group_id="album")
        ctx = _context(client, {"prefs": groups.ChatPrefs(group_mode=True)}, admin=True)
        queued = []
        ctx.application.bot_data["albums"] = SimpleNamespace(add=lambda key, item: queued.append((key, item)))
        await bot.on_media(_update(msg), ctx)
        assert len(queued) == 1
        ctx.args = ["off"]
        await bot.cmd_groupmode(_update(_message("group", media=False)), ctx)
        key, item = queued[0]
        await bot._flush_album(key, [item])
        assert client.analyzed == [] and client.batches == []
        msg.photo[-1].get_file.assert_not_awaited()
        msg.reply_text.assert_not_awaited()

    asyncio.run(run())


def test_group_mode_is_quiet_about_real_and_speaks_about_fakes():
    chat = {"prefs": groups.ChatPrefs(group_mode=True)}
    real_client, real_msg = FakeClient(REAL), _message("group")
    asyncio.run(bot.on_media(_update(real_msg), _context(real_client, chat)))
    assert real_client.analyzed == ["image"] and real_msg.reply_text.await_count == 0  # checked, silent

    fake_client, fake_msg = (
        FakeClient(FAKE),
        _message("group", forward=SimpleNamespace(type="channel", chat=SimpleNamespace(title="Daily Buzz"))),
    )
    asyncio.run(bot.on_media(_update(fake_msg), _context(fake_client, chat)))
    text = fake_msg.reply_text.call_args.args[0]
    assert text.startswith("↪️ Forwarded from <b>Daily Buzz</b>") and "Likely AI-generated" in text


def test_check_command_analyses_the_replied_message_in_any_group():
    client = FakeClient(REAL)
    target = _message("group")
    command = _message("group", media=False)
    command.reply_to_message = target
    asyncio.run(bot.cmd_check(_update(command), _context(client)))
    assert client.analyzed == ["image"]
    assert "Likely real" in command.reply_text.call_args.args[0]  # asked for: answered even if real

    lone = _message("group", media=False)
    asyncio.run(bot.cmd_check(_update(lone), _context(client)))
    assert "Reply to a photo" in lone.reply_text.call_args.args[0]


def test_group_mode_needs_a_group_admin():
    chat: dict = {}
    msg = _message("group", media=False)
    ctx = _context(FakeClient(), chat, admin=False)
    ctx.args = ["on"]
    asyncio.run(bot.cmd_groupmode(_update(msg), ctx))
    assert "Only a group admin" in msg.reply_text.call_args.args[0] and not groups.prefs(chat).group_mode
    ctx = _context(FakeClient(), chat, admin=True)
    ctx.args = ["on"]
    asyncio.run(bot.cmd_groupmode(_update(msg), ctx))
    assert groups.prefs(chat).group_mode and "Group mode is on" in msg.reply_text.call_args.args[0]
    private = _message("private", media=False)
    asyncio.run(bot.cmd_groupmode(_update(private), _context(FakeClient())))
    assert "for groups" in private.reply_text.call_args.args[0]


def test_groupmode_reports_default_as_off():
    msg = _message("group", media=False)
    asyncio.run(bot.cmd_groupmode(_update(msg), _context(FakeClient())))
    assert "Group mode is <b>off</b>" in msg.reply_text.call_args.args[0]


def test_verbose_off_gives_one_line():
    chat: dict = {}
    msg = _message(media=False)
    ctx = _context(FakeClient(), chat)
    ctx.args = ["off"]
    asyncio.run(bot.cmd_verbose(_update(msg), ctx))
    media = _message()
    asyncio.run(bot.on_media(_update(media), _context(FakeClient(), chat)))
    text = media.reply_text.call_args.args[0]
    assert "\n" not in text.strip() and "90%" in text



def test_an_album_is_one_batch_and_one_reply():
    client = FakeClient(FAKE)
    ctx = _context(client)
    parts = [_message(group_id="g1", message_id=i) for i in (3, 1, 2)]
    asyncio.run(bot._flush_album((-100, "g1"), [(m, ctx) for m in parts]))
    assert client.batches == [["image", "image", "image"]]
    (call,) = parts[0].reply_text.call_args_list
    assert call.args[0].startswith("🗂️ <b>Album</b> · 3 files")


# ------------------------------------------------------------------ client calls (mock transport)
def test_client_batch_and_analysis_calls():
    seen: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        if request.url.path.endswith("/analyze/batch"):
            return httpx.Response(202, json={"batch_id": "b1", "status": "running", "items": []})
        if request.url.path.endswith("/batches/b1"):
            return httpx.Response(200, json={"batch_id": "b1", "status": "done", "items": []})
        return httpx.Response(404, json={"error": "Analysis not found."})

    async def run():  # noqa: ANN202
        c = MoodyLensClient("http://api.test/api/v1", transport=httpx.MockTransport(handler))
        started = await c.start_batch([("image", b"a"), ("audio", b"b")])
        final = await c.wait_for_batch(started["batch_id"], timeout_s=5)
        with pytest.raises(ApiError, match="not found"):
            await c.get_analysis("c" * 32)
        await c.aclose()
        return final

    assert asyncio.run(run())["status"] == "done"
    body = seen[0].content
    assert b'filename="upload-0"' in body and b'filename="upload-1"' in body  # never the users' file names
