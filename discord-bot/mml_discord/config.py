"""Discord bot settings from environment variables (a local .env is loaded in development)."""

from __future__ import annotations

import os
from dataclasses import dataclass


@dataclass(frozen=True)
class DiscordSettings:
    token: str
    api_base_url: str = "http://api:8000/api/v1"
    api_key: str | None = None
    web_app_url: str = ""  # "Full report" button target (<url>/#/result/<id>); empty = no button
    requests_per_min: int = 6
    video_timeout_s: int = 360
    # Per kind, the API's own limits (an over-size file is refused here, before any download).
    max_mb: tuple[tuple[str, int], ...] = (("image", 10), ("audio", 25), ("video", 100))
    dev_guild_id: int | None = None  # sync commands to one server instantly while developing


def load_settings() -> DiscordSettings:
    try:
        from dotenv import load_dotenv  # optional, development only

        load_dotenv()
    except ImportError:
        pass
    token = os.getenv("DISCORD_BOT_TOKEN", "").strip()
    if not token or token.startswith("YOUR_"):
        raise SystemExit("DISCORD_BOT_TOKEN is not set. Create an application at discord.com/developers.")
    guild = os.getenv("DISCORD_DEV_GUILD_ID", "").strip()
    return DiscordSettings(
        token=token,
        api_base_url=os.getenv("MML_API_BASE_URL", DiscordSettings.api_base_url),
        api_key=os.getenv("MML_API_KEY") or None,
        web_app_url=os.getenv("BOT_WEB_APP_URL", "").rstrip("/"),
        requests_per_min=int(os.getenv("BOT_REQUESTS_PER_MIN", str(DiscordSettings.requests_per_min))),
        video_timeout_s=int(os.getenv("BOT_VIDEO_TIMEOUT_S", str(DiscordSettings.video_timeout_s))),
        dev_guild_id=int(guild) if guild.isdigit() else None,
    )
