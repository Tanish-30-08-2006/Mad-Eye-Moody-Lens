"""G3 bot features as plain functions (docs/features/07-clients.md): testable without Telegram.

* **Per-chat preferences** (group mode, verbosity) live in the bot's in-memory ``chat_data``:
  nothing is written to disk. A restart disables automatic scanning until an admin opts in again.
* **Group mode** is opt-in by a chat admin. It checks every media message in the group but
  only *speaks* when the verdict is ``likely_fake`` or a strong known-fake match (E5), so a
  group isn't flooded with "looks real" replies. When disabled, the bot ignores group media unless
  someone asks with ``/check`` (in reply to the message).
* **Forwarded-from context** is shown in the reply and never stored or logged.
* **Albums** (media groups) are collected for a moment and sent as one batch (E4).
"""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from html import escape
from typing import Any

from mml_bot.format import VERDICTS, pct

PRIVATE = "private"


@dataclass
class ChatPrefs:
    group_mode: bool | None = False
    verbose: bool = True


def prefs(chat_data: dict[str, Any] | None) -> ChatPrefs:
    if chat_data is None:
        return ChatPrefs()
    found = chat_data.get("prefs")
    if not isinstance(found, ChatPrefs):
        found = ChatPrefs()
        chat_data["prefs"] = found
    return found


# ------------------------------------------------------------------ when to analyse / speak
def should_analyse(chat_type: str, group_mode: bool | None, explicit: bool) -> bool:
    """Private chats: always. Groups: only in group mode, or when someone asked (/check)."""
    return chat_type == PRIVATE or explicit or group_mode is True


def is_known_match(result: dict[str, Any]) -> bool:
    return any(
        e.get("kind") == "known_match" and e.get("strength") == "strong" and e.get("direction") == "fake"
        for e in result.get("evidence") or []
    )


def should_speak(result: dict[str, Any], chat_type: str, group_mode: bool | None, explicit: bool) -> bool:
    """Group mode's quiet rule: reply only for likely fakes or known-fake matches."""
    if chat_type == PRIVATE or explicit:
        return True
    if group_mode is not True:
        return False
    return result.get("verdict") == "likely_fake" or is_known_match(result)


# ------------------------------------------------------------------ forwarded context
def forward_note(message: Any) -> str | None:
    """'Forwarded from …' for the reply only (Bot API 7 forward_origin); never stored."""
    origin = getattr(message, "forward_origin", None)
    if origin is None:
        return None
    kind = getattr(origin, "type", "")
    name = None
    if kind == "user" and getattr(origin, "sender_user", None) is not None:
        name = origin.sender_user.first_name
    elif kind == "hidden_user":
        name = getattr(origin, "sender_user_name", None)
    elif kind in ("chat", "channel"):
        chat = getattr(origin, "sender_chat", None) or getattr(origin, "chat", None)
        name = getattr(chat, "title", None)
    return f"↪️ Forwarded from <b>{escape(name)}</b>" if name else "↪️ Forwarded message"


# ------------------------------------------------------------------ formatting
def format_short(result: dict[str, Any]) -> str:
    icon, label = VERDICTS.get(result.get("verdict", ""), ("⚪", "No verdict"))
    line = f"{icon} <b>{escape(label)}</b> · <code>{pct(float(result.get('fake_probability', 0.0)))}</code>"
    if is_known_match(result):
        line += "\n🧬 Matches media already confirmed as manipulated."
    return line


def explain_text(result: dict[str, Any]) -> str:
    """Plain Telegram text keeps provider-supplied evidence out of the markup parser."""
    lines = [str(item["text"]) for item in (result.get("summary") or [])[:6] if item.get("text")]
    if not lines:
        lines = [str(item["summary"]) for item in (result.get("evidence") or [])[:5] if item.get("summary")]
    if not lines:
        lines = ["The score comes from the model checks. No further findings were reported."]
    return ("Why this verdict\n" + "\n".join(f"• {line}" for line in lines))[:2000]


def report_url(web_app_url: str, analysis_id: str) -> str | None:
    """The web app's result page; the PDF/JSON report is generated there, in the browser (B4)."""
    return f"{web_app_url}/#/result/{analysis_id}" if web_app_url and analysis_id else None


def format_album(status: dict[str, Any]) -> str:
    items = sorted(status.get("items") or [], key=lambda i: i.get("index", 0))
    out = [f"🗂️ <b>Album</b> · {len(items)} file{'s' if len(items) != 1 else ''}"]
    for item in items:
        n = int(item.get("index", 0)) + 1
        result = item.get("result")
        if item.get("status") == "done" and result:
            icon, label = VERDICTS.get(result.get("verdict", ""), ("⚪", "No verdict"))
            extra = " · 🧬 known fake" if is_known_match(result) else ""
            out.append(f"{n}. {icon} {escape(label)} <code>{pct(float(result['fake_probability']))}</code>{extra}")
        elif item.get("status") == "failed":
            out.append(f"{n}. ⚠️ {escape(str(item.get('error') or 'Could not be analysed.'))}")
        else:
            out.append(f"{n}. ⏳ still running (check again later)")
    return "\n".join(out)


def album_should_speak(status: dict[str, Any], chat_type: str, group_mode: bool | None, explicit: bool) -> bool:
    results = [i["result"] for i in status.get("items") or [] if i.get("result")]
    if chat_type == PRIVATE or explicit:
        return True
    return any(should_speak(r, chat_type, group_mode, explicit) for r in results)


# ------------------------------------------------------------------ albums
@dataclass
class _Pending:
    items: list[Any] = field(default_factory=list)
    task: asyncio.Task[None] | None = None


class AlbumCollector:
    """Groups an album's messages (same media_group_id) and flushes them once, after a pause."""

    def __init__(self, wait_s: float, flush: Callable[[tuple[int, str], list[Any]], Awaitable[None]]) -> None:
        self.wait_s, self._flush = wait_s, flush
        self._tasks: set[asyncio.Task[None]] = set()
        self._pending: dict[tuple[int, str], _Pending] = {}

    def add(self, key: tuple[int, str], item: Any) -> None:
        pending = self._pending.setdefault(key, _Pending())
        pending.items.append(item)
        if pending.task is not None:
            pending.task.cancel()  # another part arrived: wait a little longer
        pending.task = asyncio.create_task(self._later(key))
        self._tasks.add(pending.task)
        pending.task.add_done_callback(self._finished)

    def _finished(self, task: asyncio.Task[None]) -> None:
        self._tasks.discard(task)
        if not task.cancelled() and (error := task.exception()) is not None:
            logging.getLogger(__name__).warning("album_failed error_type=%s", type(error).__name__)

    async def close(self) -> None:
        tasks = list(self._tasks)
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        self._pending.clear()

    async def _later(self, key: tuple[int, str]) -> None:
        await asyncio.sleep(self.wait_s)
        pending = self._pending.pop(key, None)
        if pending is not None:
            await self._flush(key, pending.items)

    @property
    def waiting(self) -> int:
        return len(self._pending)
