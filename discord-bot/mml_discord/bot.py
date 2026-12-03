"""Mad-Eye Moody Lens Discord bot (Sprint 3, G4; docs/features/07-clients.md).

    /check file:<attachment> [private:false]     private by default; false opts into a public result
    "Check with Moody Lens"                      right-click a message (Apps menu)

Reuses the Telegram bot's API client and limiter (``mml_bot.client``, ``mml_bot.limits``), so
both bots talk to /api/v1 identically: generic upload names, the API's own plain-language
errors, video by 202 + polling. No model runs here.

Privacy: attachments are read into memory, sent under a generic name and dropped. Nothing is
stored or logged: no content, file names, user, channel or server ids. Buttons live in memory
(a restart disables old ones; the analysis itself stays readable for 7 days via the web app).

Run:  python -m mml_discord.bot   (needs DISCORD_BOT_TOKEN and a reachable MML_API_BASE_URL)
"""

from __future__ import annotations

import logging
from typing import Any

import discord
from discord import app_commands

from mml_bot.client import ApiError, MoodyLensClient
from mml_bot.groups import report_url
from mml_bot.limits import UserLimiter
from mml_discord.config import DiscordSettings, load_settings
from mml_discord.format import error_text, explain_markdown, kind_of, result_embed

log = logging.getLogger("mml.discord")


class ResultView(discord.ui.View):
    """Explain (fetches the stored analysis) + Full report (the web app's result page)."""

    def __init__(self, client: MoodyLensClient, analysis_id: str | None, web_app_url: str) -> None:
        super().__init__(timeout=None)
        self.client, self.analysis_id = client, analysis_id
        url = report_url(web_app_url, analysis_id or "")
        if url:
            self.add_item(discord.ui.Button(label="Full report", style=discord.ButtonStyle.link, url=url, emoji="📄"))
        if not analysis_id:
            self.remove_item(self.explain)

    @discord.ui.button(label="Explain", style=discord.ButtonStyle.secondary, emoji="💬")
    async def explain(self, interaction: discord.Interaction, _button: discord.ui.Button) -> None:
        await explain(interaction, self.client, self.analysis_id or "")


async def explain(interaction: Any, client: MoodyLensClient, analysis_id: str) -> None:
    await interaction.response.defer(thinking=True, ephemeral=True)
    try:
        result = await client.get_analysis(analysis_id)
    except ApiError as exc:
        await interaction.followup.send(error_text(exc.message), ephemeral=True)
        return
    await interaction.followup.send(explain_markdown(result), ephemeral=True)


async def run_check(
    interaction: Any,
    attachment: Any,
    client: MoodyLensClient,
    settings: DiscordSettings,
    limiter: UserLimiter,
    private: bool = True,
    forwarded_from: str | None = None,
) -> None:
    """The whole flow for one attachment; ``interaction``/``attachment`` are duck-typed for tests."""
    if attachment is None:
        await interaction.response.send_message(
            "Attach (or pick a message with) a photo, an audio clip or a video.", ephemeral=True
        )
        return
    kind = kind_of(getattr(attachment, "content_type", None), getattr(attachment, "filename", None))
    if kind is None:
        await interaction.response.send_message(
            "That file type can't be analysed. Send a JPG, PNG or WEBP image, an audio clip or a video.",
            ephemeral=True,
        )
        return
    limit_mb = dict(settings.max_mb)[kind]
    if attachment.size > limit_mb * 1024 * 1024:
        await interaction.response.send_message(
            f"⚠️ The largest {kind} the server accepts is {limit_mb} MB.", ephemeral=True
        )
        return
    user_id = interaction.user.id
    if not limiter.allow(user_id):
        await interaction.response.send_message(
            "⏳ You are sending files quickly. Please wait a minute.", ephemeral=True
        )
        return
    if kind == "video" and not limiter.begin_video(user_id):
        await interaction.response.send_message("⏳ Your previous video is still being analysed.", ephemeral=True)
        return
    # Discord wants an answer within 3 s; analyses take longer. "Thinking…" now, the result later.
    try:
        await interaction.response.defer(thinking=True, ephemeral=private)
        log.info("analysis_requested kind=%s", kind)
        data = await attachment.read()
        if kind == "video":
            job = await client.start_video(data)
            result = await client.wait_for_video(job["job_id"], timeout_s=settings.video_timeout_s)
        else:
            result = await client.analyze(kind, data)
    except ApiError as exc:
        log.info("analysis_refused kind=%s status=%s", kind, exc.status)
        await interaction.followup.send(error_text(exc.message, exc.retry_after), ephemeral=private)
        return
    finally:
        if kind == "video":
            limiter.end_video(user_id)
        limiter.prune()
    await interaction.followup.send(
        embed=result_embed(result, forwarded_from),
        view=ResultView(client, result.get("analysis_id"), settings.web_app_url),
        ephemeral=private,
    )
    log.info("analysis_done kind=%s", kind)


class MoodyLensBot(discord.Client):
    def __init__(self, settings: DiscordSettings) -> None:
        super().__init__(intents=discord.Intents.none())  # slash commands need no message-content intent
        self.settings = settings
        self.tree = app_commands.CommandTree(self)
        self.api = MoodyLensClient(settings.api_base_url, settings.api_key)
        self.limiter = UserLimiter(settings.requests_per_min)
        register(self)

    async def setup_hook(self) -> None:
        if self.settings.dev_guild_id:
            guild = discord.Object(id=self.settings.dev_guild_id)
            self.tree.copy_global_to(guild=guild)
            await self.tree.sync(guild=guild)  # instant in one server while developing
        else:
            await self.tree.sync()  # global: can take up to an hour to appear

    async def close(self) -> None:
        await self.api.aclose()
        await super().close()


def register(bot: MoodyLensBot) -> None:
    @bot.tree.command(name="check", description="Is this image, audio clip or video AI-generated or manipulated?")
    @app_commands.describe(file="Photo, audio clip or video", private="Only you see the result (default); set false to post publicly")
    async def check(interaction: discord.Interaction, file: discord.Attachment, private: bool = True) -> None:
        await run_check(interaction, file, bot.api, bot.settings, bot.limiter, private)

    @bot.tree.context_menu(name="Check with Moody Lens")
    async def check_message(interaction: discord.Interaction, message: discord.Message) -> None:
        attachment = message.attachments[0] if message.attachments else None
        author = message.author.display_name if message.author else None
        await run_check(interaction, attachment, bot.api, bot.settings, bot.limiter, private=True, forwarded_from=author)


def main() -> None:
    logging.basicConfig(format="%(asctime)s %(levelname)s %(name)s %(message)s", level=logging.INFO)
    logging.getLogger("httpx").setLevel(logging.WARNING)
    settings = load_settings()
    log.info("bot_start api=%s", settings.api_base_url)
    MoodyLensBot(settings).run(settings.token, log_handler=None)


if __name__ == "__main__":
    main()
