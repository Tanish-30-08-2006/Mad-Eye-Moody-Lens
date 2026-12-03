"""API results as Discord embeds and Markdown (G4). Pure functions: testable without Discord.

Every server string is Markdown-escaped. The verdict is shown with colour **and** shape **and**
text, like the web app and the Telegram bot (colour alone fails colour-blind readers).
"""

from __future__ import annotations

from typing import Any

import discord

from mml_bot.format import TASKS, pct  # one source of truth for task names and percentages
from mml_bot.groups import is_known_match

VERDICTS: dict[str, tuple[str, str, int]] = {
    "likely_real": ("🟢", "Likely real", 0x3D7068),
    "uncertain": ("🟡", "Uncertain", 0x86692F),
    "likely_fake": ("🔴", "Likely AI-generated or manipulated", 0x9B4434),
}
KINDS = {"image/": "image", "audio/": "audio", "video/": "video"}
EXTENSIONS = {
    "image": {"jpg", "jpeg", "png", "webp"},
    "audio": {"wav", "mp3", "flac", "ogg", "m4a"},
    "video": {"mp4", "webm", "mov", "mkv", "avi"},
}


def esc(value: Any) -> str:
    return discord.utils.escape_markdown(str(value))


def kind_of(content_type: str | None, filename: str | None) -> str | None:
    """Which API endpoint: the attachment's MIME type, else its extension (used locally only)."""
    ct = (content_type or "").lower()
    for prefix, kind in KINDS.items():
        if ct.startswith(prefix):
            return kind
    ext = (filename or "").rsplit(".", 1)[-1].lower() if "." in (filename or "") else ""
    return next((k for k, exts in EXTENSIONS.items() if ext in exts), None)


def gauge(p: float, blocks: int = 10) -> str:
    red = max(0, min(blocks, round(p * blocks)))
    return "🟥" * red + "⬜" * (blocks - red)


def result_embed(result: dict[str, Any], forwarded_from: str | None = None) -> discord.Embed:
    icon, label, colour = VERDICTS.get(result.get("verdict", ""), ("⚪", "No verdict", 0x6B6A66))
    p = float(result.get("fake_probability", 0.0))
    embed = discord.Embed(
        title=f"{icon} {label}", colour=colour, description=f"Fake probability: **{pct(p)}**\n{gauge(p)}"
    )
    if is_known_match(result):
        embed.add_field(name="🧬 Known fake", value="Matches media already confirmed as manipulated.", inline=False)
    for score in result.get("scores") or []:
        task = TASKS.get(score.get("task", ""), esc(score.get("task", "")))
        embed.add_field(name=task, value=f"`{pct(float(score['fake_probability']))}` · {esc(score.get('model', ''))}")
    details = result.get("details") or {}
    if result.get("media_type") == "video" and "frames_sampled" in details:
        embed.add_field(
            name="Frames",
            value=f"{int(details.get('frames_with_face', 0))}/{int(details['frames_sampled'])} with a face",
        )
    if forwarded_from:
        embed.set_author(name=f"Message from {forwarded_from}"[:256])
    embed.set_footer(text=str(result.get("disclaimer") or "Probabilistic estimate, not forensic proof.")[:2048])
    return embed


def explain_markdown(result: dict[str, Any]) -> str:
    out = ["**🔎 Why this verdict**"]
    for item in (result.get("summary") or [])[:6]:
        out.append(f"• {esc(item.get('text', ''))}")
    findings = [e for e in result.get("evidence") or [] if e.get("strength") in ("strong", "moderate", "weak")]
    if findings:
        out += ["", "**Findings**"]
        out += [f"• *{esc(e.get('strength'))}*: {esc(e.get('summary', ''))}" for e in findings[:5]]
    if len(out) == 1:
        out.append("• No single finding stood out; the score comes from the model checks.")
    return "\n".join(out)[:2000]  # Discord's message limit


def error_text(message: str, retry_after: int | None = None) -> str:
    text = f"⚠️ {esc(message)}"
    return f"{text}\nTry again in {retry_after} s." if retry_after else text
