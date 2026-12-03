"""G4 Discord bot: formatting, the /check flow with fake interactions, buttons, command registry.

No Discord connection: interactions and attachments are small fakes; the API client is a fake
too (the real client is covered by the Telegram bot's tests, including against the real API).
"""

from __future__ import annotations

import asyncio
from types import SimpleNamespace
from unittest.mock import AsyncMock

import discord
import pytest

from mml_bot.client import ApiError
from mml_bot.limits import UserLimiter
from mml_discord import bot, format
from mml_discord.config import DiscordSettings

AID = "a" * 32
FAKE = {
    "analysis_id": AID, "media_type": "image", "verdict": "likely_fake", "fake_probability": 0.92,
    "scores": [{"task": "ai_generated_image", "model": "Organika/sdxl-detector", "fake_probability": 0.92}],
    "evidence": [{"kind": "known_match", "strength": "strong", "direction": "fake", "summary": "Matches *it*"}],
    "summary": [{"text": "The image check scored **92%**."}], "disclaimer": "Probabilistic estimate.",
}  # fmt: skip


# ------------------------------------------------------------------ formatting
@pytest.mark.parametrize(
    ("content_type", "name", "kind"),
    [("image/png", "x", "image"), (None, "voice.M4A", "audio"), ("application/octet-stream", "clip.mov", "video"),
     ("text/plain", "notes.txt", None), (None, None, None)],
)  # fmt: skip
def test_kind_of(content_type, name, kind):
    assert format.kind_of(content_type, name) == kind


def test_result_embed_uses_colour_shape_and_text():
    e = format.result_embed(FAKE, forwarded_from="Asha")
    assert e.title == "🔴 Likely AI-generated or manipulated" and e.colour.value == 0x9B4434
    assert "92%" in e.description and "🟥" in e.description
    names = [f.name for f in e.fields]
    assert names[0] == "🧬 Known fake" and "AI-generated image" in names
    assert e.author.name == "Message from Asha" and e.footer.text == "Probabilistic estimate."


def test_explain_markdown_escapes_server_text_and_fits_discord():
    text = format.explain_markdown(FAKE)
    assert r"\*\*92%\*\*" in text and r"Matches \*it\*" in text
    assert len(format.explain_markdown({**FAKE, "summary": [{"text": "x" * 5000}]})) <= 2000
    assert "No single finding" in format.explain_markdown({"summary": [], "evidence": []})


# ------------------------------------------------------------------ the /check flow
class FakeClient:
    def __init__(self, result=None, error: ApiError | None = None):  # noqa: ANN001
        self.result, self.error, self.calls = result or FAKE, error, []

    async def analyze(self, kind, data):  # noqa: ANN001, ANN201
        self.calls.append(("analyze", kind, data))
        if self.error:
            raise self.error
        return self.result

    async def start_video(self, data):  # noqa: ANN001, ANN201
        self.calls.append(("video", data))
        return {"job_id": "j1"}

    async def wait_for_video(self, job_id, timeout_s):  # noqa: ANN001, ANN201
        return {**self.result, "media_type": "video", "details": {"frames_sampled": 24, "frames_with_face": 20}}

    async def get_analysis(self, analysis_id):  # noqa: ANN001, ANN201
        if analysis_id != AID:
            raise ApiError("Analysis not found.", 404)
        return FAKE


def interaction():  # noqa: ANN201
    return SimpleNamespace(
        user=SimpleNamespace(id=42),
        response=SimpleNamespace(defer=AsyncMock(), send_message=AsyncMock()),
        followup=SimpleNamespace(send=AsyncMock()),
    )


def attachment(content_type="image/png", size=1000, filename="holiday.png"):  # noqa: ANN001, ANN201
    return SimpleNamespace(content_type=content_type, size=size, filename=filename, read=AsyncMock(return_value=b"PNG"))


SETTINGS = DiscordSettings(token="t", web_app_url="https://mml.example")


def check(inter, att, client, private=True, forwarded=None, limiter=None):  # noqa: ANN001, ANN201
    return asyncio.run(bot.run_check(inter, att, client, SETTINGS, limiter or UserLimiter(60), private, forwarded))


def test_check_defers_then_sends_the_embed_with_buttons():
    inter, client = interaction(), FakeClient()
    check(inter, attachment(), client, private=True)
    inter.response.defer.assert_awaited_once_with(thinking=True, ephemeral=True)
    assert client.calls == [("analyze", "image", b"PNG")]
    kwargs = inter.followup.send.call_args.kwargs
    assert kwargs["ephemeral"] is True and kwargs["embed"].title.startswith("🔴")
    labels = sorted(item.label for item in kwargs["view"].children)
    assert labels == ["Explain", "Full report"]
    link = next(i for i in kwargs["view"].children if i.label == "Full report")
    assert link.url == f"https://mml.example/#/result/{AID}"


def test_failed_defer_releases_video_slot():
    inter, limiter = interaction(), UserLimiter(60)
    inter.response.defer.side_effect = RuntimeError("interaction expired")
    with pytest.raises(RuntimeError, match="interaction expired"):
        check(inter, attachment("video/mp4", filename="clip.mp4"), FakeClient(), limiter=limiter)
    assert limiter.begin_video(inter.user.id)


def test_video_goes_through_the_job():
    inter, client = interaction(), FakeClient()
    check(inter, attachment("video/mp4", filename="clip.mp4"), client)
    assert client.calls == [("video", b"PNG")]
    fields = {f.name: f.value for f in inter.followup.send.call_args.kwargs["embed"].fields}
    assert fields["Frames"] == "20/24 with a face"


@pytest.mark.parametrize(
    ("att", "text"),
    [(None, "Attach"), (attachment("text/plain", filename="a.txt"), "can't be analysed"),
     (attachment(size=11 * 1024 * 1024), "largest image the server accepts is 10 MB")],
)  # fmt: skip
def test_refusals_are_private_and_nothing_is_downloaded(att, text):
    inter, client = interaction(), FakeClient()
    check(inter, att, client)
    assert text in inter.response.send_message.call_args.args[0]
    assert inter.response.send_message.call_args.kwargs == {"ephemeral": True}
    assert client.calls == [] and inter.response.defer.await_count == 0


def test_api_errors_come_back_in_the_servers_words():
    inter = interaction()
    check(inter, attachment(), FakeClient(error=ApiError("Too many requests.", 429, 30)))
    assert inter.followup.send.call_args.args[0] == "⚠️ Too many requests.\nTry again in 30 s."


def test_rate_limit_and_one_video_at_a_time():
    limiter = UserLimiter(1)
    inter = interaction()
    check(inter, attachment(), FakeClient(), limiter=limiter)
    second = interaction()
    check(second, attachment(), FakeClient(), limiter=limiter)
    assert "sending files quickly" in second.response.send_message.call_args.args[0]


def test_explain_button_and_expired_results():
    inter = interaction()
    asyncio.run(bot.explain(inter, FakeClient(), AID))
    inter.response.defer.assert_awaited_once_with(thinking=True, ephemeral=True)
    assert "Why this verdict" in inter.followup.send.call_args.args[0]
    gone = interaction()
    asyncio.run(bot.explain(gone, FakeClient(), "b" * 32))
    assert gone.followup.send.call_args.args[0] == "⚠️ Analysis not found."


def test_commands_are_registered():
    async def build():  # noqa: ANN202
        b = bot.MoodyLensBot(SETTINGS)
        names = sorted(c.name for c in b.tree.get_commands())
        menu = b.tree.get_commands(type=discord.AppCommandType.message)
        await b.api.aclose()
        return names, [m.name for m in menu]

    names, menus = asyncio.run(build())
    assert "check" in names and menus == ["Check with Moody Lens"]


@pytest.mark.parametrize("api_error", [False, True])
@pytest.mark.parametrize("entry", ["direct_default", "slash_default", "slash_public", "context_menu"])
def test_command_privacy_defaults_and_explicit_public_results(entry, api_error):
    async def run():
        inter = interaction()
        client = FakeClient(error=ApiError("Service unavailable.", 503) if api_error else None)
        b = bot.MoodyLensBot(SETTINGS)
        await b.api.aclose()
        b.api = client
        if entry == "direct_default":
            await bot.run_check(inter, attachment(), client, SETTINGS, b.limiter)
        elif entry == "context_menu":
            command = b.tree.get_command("Check with Moody Lens", type=discord.AppCommandType.message)
            await command.callback(inter, SimpleNamespace(
                attachments=[attachment()], author=SimpleNamespace(display_name="Forwarded author"),
            ))
        else:
            command = b.tree.get_command("check")
            private_option = next(p for p in command.parameters if p.name == "private")
            assert private_option.default is True and not private_option.required
            if entry == "slash_public":
                await command.callback(inter, attachment(), private=False)
            else:
                await command.callback(inter, attachment())
        private = entry != "slash_public"
        inter.response.defer.assert_awaited_once_with(thinking=True, ephemeral=private)
        assert client.calls == [("analyze", "image", b"PNG")]
        inter.followup.send.assert_awaited_once()
        reply = inter.followup.send.call_args
        assert reply.kwargs["ephemeral"] is private
        if api_error:
            assert "Service unavailable" in reply.args[0]
        else:
            assert reply.kwargs["embed"].title.startswith("🔴")
            if entry == "context_menu":
                assert reply.kwargs["embed"].author.name == "Message from Forwarded author"

    asyncio.run(run())


def test_the_view_without_an_analysis_id_has_no_buttons():
    async def build():  # noqa: ANN202
        return bot.ResultView(FakeClient(), None, "")  # type: ignore[arg-type]

    assert asyncio.run(build()).children == []


def test_the_image_never_needs_python_telegram_bot():
    """The Dockerfile copies mml_bot but doesn't install python-telegram-bot: keep it that way."""
    import subprocess
    import sys

    code = "import sys, mml_discord.bot; print(any(m.split('.')[0] == 'telegram' for m in sys.modules))"
    import os
    import pathlib

    root = pathlib.Path(__file__).resolve().parents[1]
    env = {**os.environ, "PYTHONPATH": os.pathsep.join([str(root), str(root.parent / "telegram-bot")])}
    out = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True, check=True, env=env)
    assert out.stdout.strip() == "False"
