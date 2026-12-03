"""Mad-Eye Moody Lens Telegram bot with local, stub and shared-backend modes.

Backend mode forwards media to /analyze/image, /analyze/audio or /analyze/video.
Local and stub modes keep their existing in-process scoring paths.

Run: python -m mml_bot.bot (TELEGRAM_BOT_TOKEN required; backend mode also needs MML_API_BASE_URL)

Privacy (CLAUDE.md): files are downloaded into memory, forwarded under a generic name and
dropped; the bot stores nothing and logs no content, file names, chat ids or user names.
"""

from __future__ import annotations

import asyncio
import logging
import time
from html import escape
from typing import Any

from telegram import BotCommand, InlineKeyboardButton, InlineKeyboardMarkup, InputFile, Message, Update
from telegram.constants import ChatAction, ChatMemberStatus, ChatType, ParseMode
from telegram.error import BadRequest, TelegramError
from telegram.ext import (
    Application,
    ApplicationBuilder,
    CallbackQueryHandler,
    CommandHandler,
    ContextTypes,
    MessageHandler,
    filters,
)

from mml_bot.client import ApiError, MoodyLensClient
from mml_bot.config import BotSettings, load_settings
from mml_bot.format import format_progress, format_result, format_status
from mml_bot.groups import (
    PRIVATE,
    AlbumCollector,
    album_should_speak,
    explain_text,
    format_album,
    format_short,
    forward_note,
    prefs,
    should_analyse,
    should_speak,
)
from mml_bot.limits import UserLimiter
from mml_bot.reports import (
    EXPLAIN_PREFIX,
    REPORT_FILENAME,
    REPORT_PREFIX,
    report_analysis_id,
    report_button_data,
    scan_report_json,
)
from mml_bot.scorer import LightweightForensicScorer, StubScorer

log = logging.getLogger("mml.telegram")

EDIT_EVERY_S = 4.0  # progress edits: well under Telegram's per-chat flood limits

HELP = (
    "🔍 <b>Mad-Eye Moody Lens</b> estimates whether media is AI-generated or manipulated.\n\n"
    "Send me:\n"
    "• a <b>photo</b> or image file: AI-generated image check, plus a face check if a face is found\n"
    "• a <b>voice note</b> or audio file: synthetic speech check, in 4-second windows\n"
    "• a <b>video</b>: face check on 24 sampled frames, plus the soundtrack\n\n"
    "Tip: send photos <i>as a file</i> to skip Telegram's compression.\n"
    "Telegram lets bots download files up to {max_mb} MB.\n\n"
    "In shared-backend mode, tap <b>Download scan report</b> in a direct chat to save the evidence as JSON.\n\n"
    "/status: is the detection service ready?\n"
    "/privacy: what happens to your files\n"
    "/verbose on|off: show all checks or a short summary. In groups, reply to media with /check.\n"
    "Automatic group checks are off by default and after every restart. "
    "Group admins can enable them with /groupmode on.\n\n"
    "<i>Results are probabilistic estimates from pretrained models, not forensic proof.</i>"
)

PRIVACY = (
    "🔒 <b>Privacy</b>\n\n"
    "• Local and stub modes process media in this bot. Shared-backend mode sends it to the "
    "Mad-Eye Moody Lens server under a generic name.\n"
    "• The bot does not retain your files or scan results. The shared server deletes uploads "
    "after analysis and normally keeps results for 7 days.\n"
    "• Download buttons are offered only for results saved on the shared backend. "
    "Your name and original file names are not sent to that server.\n"
    "• Group media is ignored unless someone requests /check or an admin enables /groupmode on. "
    "Automatic scanning is off by default and resets to off after every restart. "
    "Group and verbosity settings are kept in memory only."
)


GROUP_ON = (
    "🛡️ <b>Group mode is on.</b> I'll check every photo, voice note and video posted here and only "
    "reply about likely fakes or known fakes. Automatic checks reset to off when I restart. "
    "Files are deleted after analysis. See /privacy."
)
GROUP_OFF = "Group mode is off. Reply to a file with /check to have it analysed."


# --------------------------------------------------------------------- helpers
def pick_media(message: Message) -> tuple[str, Any] | None:
    """(kind, telegram media object) for the largest usable attachment, or None."""
    if message.photo:
        return "image", message.photo[-1]  # last = highest resolution
    if message.voice:
        return "audio", message.voice
    if message.audio:
        return "audio", message.audio
    if message.video:
        return "video", message.video
    if message.video_note:
        return "video", message.video_note
    if message.animation:  # GIFs arrive as silent MP4 animations (also set .document)
        return "video", message.animation
    doc = message.document
    if doc is not None:
        mime = (doc.mime_type or "").lower()
        for prefix, kind in (("image/", "image"), ("audio/", "audio"), ("video/", "video")):
            if mime.startswith(prefix):
                return kind, doc
    return None


def _settings(context: ContextTypes.DEFAULT_TYPE) -> BotSettings:
    return context.application.bot_data["settings"]


def _client(context: ContextTypes.DEFAULT_TYPE) -> MoodyLensClient | None:
    return context.application.bot_data.get("client")


def _scorer(context: ContextTypes.DEFAULT_TYPE) -> LightweightForensicScorer | StubScorer | None:
    return context.application.bot_data.get("scorer")


def _limiter(context: ContextTypes.DEFAULT_TYPE) -> UserLimiter:
    return context.application.bot_data["limiter"]


def _allowed(update: Update, settings: BotSettings) -> bool:
    chat = update.effective_chat
    return not settings.allowed_chat_ids or (chat is not None and chat.id in settings.allowed_chat_ids)


async def _reply(message: Message, text: str, *, reply_markup: InlineKeyboardMarkup | None = None) -> Message:
    return await message.reply_text(
        text, parse_mode=ParseMode.HTML, disable_web_page_preview=True, reply_markup=reply_markup
    )


def _api_error_text(exc: ApiError) -> str:
    text = f"⚠️ {escape(exc.message)}"  # the API's plain-language message, shown verbatim
    if exc.retry_after:
        text += f"\nTry again in <code>{exc.retry_after} s</code>."
    return text


def _report_markup(
    result: dict[str, Any], message: Message, settings: BotSettings, user_id: int
) -> InlineKeyboardMarkup | None:
    # The API uses the analysis ID to retrieve stored evidence. Keep that ID
    # out of Telegram group markup, where it would be visible to other members.
    if settings.model_mode != "backend" or message.chat.type != ChatType.PRIVATE:
        return None
    buttons = []
    for label, prefix in (("Download scan report", REPORT_PREFIX), ("Explain", EXPLAIN_PREFIX)):
        data = report_button_data(result.get("analysis_id"), token=settings.token, chat_id=message.chat_id,
                                  user_id=user_id, prefix=prefix)
        if data:
            buttons.append(InlineKeyboardButton(label, callback_data=data))
    return InlineKeyboardMarkup([buttons]) if buttons else None


async def on_report_download(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    query = update.callback_query
    if query is None:
        return
    message = query.message
    settings = _settings(context)
    try:
        if not isinstance(message, Message) or message.chat.type != ChatType.PRIVATE or not _allowed(update, settings):
            await query.answer("Open the scan in its original direct chat to download the report.", show_alert=True)
            return
        explain = isinstance(query.data, str) and query.data.startswith(EXPLAIN_PREFIX)
        analysis_id = report_analysis_id(
            query.data, token=settings.token, chat_id=message.chat_id, user_id=query.from_user.id,
            prefix=EXPLAIN_PREFIX if explain else REPORT_PREFIX,
        )
        if analysis_id is None:
            await query.answer("This report button belongs to the original scan and sender.", show_alert=True)
            return
        client = _client(context)
        if settings.model_mode != "backend" or client is None:
            await query.answer("Report downloads require shared-backend mode. The scan summary is still available.", show_alert=True)
            return
        await query.answer()
    except TelegramError:
        return  # Telegram can expire an unanswered callback before it reaches the bot.

    try:
        result = await client.get_analysis(analysis_id)
        if explain:
            await message.reply_text(explain_text(result), parse_mode=None, do_quote=True)
        else:
            await message.reply_document(InputFile(scan_report_json(result), filename=REPORT_FILENAME), do_quote=True)
    except ApiError as exc:
        if exc.status == 404:
            text = "This scan report is unavailable. Send the media again to create a new report."
        elif exc.status == 429 and exc.retry_after:
            text = f"The report service is busy. Try again in {exc.retry_after} seconds."
        else:
            text = "The report service is temporarily unavailable. Tap Download scan report to try again."
    except TelegramError:
        text = "Telegram could not send the report. Tap Download scan report to try again."
    else:
        return
    await _reply(message, text)


# -------------------------------------------------------------------- commands
async def cmd_start(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    if update.effective_message is None:
        return
    name = escape(update.effective_user.first_name) if update.effective_user else "there"
    await _reply(
        update.effective_message,
        f"👋 Hello {name}!\n\n" + HELP.format(max_mb=_settings(context).max_download_mb),
    )


async def cmd_help(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    if update.effective_message is not None:
        await _reply(update.effective_message, HELP.format(max_mb=_settings(context).max_download_mb))


async def cmd_privacy(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    if update.effective_message is not None:
        await _reply(update.effective_message, PRIVACY)


async def cmd_status(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    message = update.effective_message
    if message is None:
        return
    scorer = _scorer(context)
    if scorer is not None:
        ready, body = await scorer.ready()
        models = await scorer.models()
        await _reply(message, format_status(ready, body, models))
        return
    client = _client(context)
    assert client is not None
    try:
        ready, body = await client.ready()
        models = await client.models()
    except ApiError as exc:
        await _reply(message, f"🔴 <b>Detection service unreachable</b>\n{escape(exc.message)}")
        return
    await _reply(message, format_status(ready, body, models))


# ----------------------------------------------------------------------- media
def _quiet(message: Message, context: ContextTypes.DEFAULT_TYPE, explicit: bool) -> bool:
    """Group mode, unasked: no progress messages and no error replies, only the rare warning."""
    return message.chat.type != PRIVATE and not explicit and prefs(context.chat_data).group_mode is True


async def on_media(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    message = update.effective_message
    if message is None or update.effective_user is None:
        return
    if not should_analyse(message.chat.type, prefs(context.chat_data).group_mode, explicit=False):
        return  # automatic group checks require an explicit admin opt-in
    if not _allowed(update, _settings(context)):
        if message.chat.type == PRIVATE:
            await _reply(message, "This bot is private.")
        return
    if message.media_group_id and _settings(context).model_mode == "backend":
        _albums(context).add((message.chat_id, str(message.media_group_id)), (message, context))
        return
    await _analyse(message, message, context, explicit=False)


async def cmd_check(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    """/check in reply to a media message: analyse it on request (any chat, group mode or not)."""
    message = update.effective_message
    if message is None or update.effective_user is None:
        return
    target = message.reply_to_message
    if target is None or pick_media(target) is None:
        await _reply(message, "Reply to a photo, voice note, audio file or video with /check.")
        return
    if not _allowed(update, _settings(context)):
        await _reply(message, "This bot is private.")
        return
    await _analyse(target, message, context, explicit=True)


async def _analyse(target: Message, reply_to: Message, context: ContextTypes.DEFAULT_TYPE, explicit: bool) -> None:
    """Analyse ``target``'s media; answer under ``reply_to`` (unless group mode keeps quiet)."""
    settings, limiter = _settings(context), _limiter(context)
    quiet = _quiet(reply_to, context, explicit)
    picked = pick_media(target)
    user = reply_to.from_user
    if picked is None or user is None:
        if not quiet:
            await _reply(reply_to, "Please send a photo, an image, a voice note, an audio file or a video.")
        return
    kind, media = picked

    size = getattr(media, "file_size", None)
    if size and size > settings.max_download_mb * 1024 * 1024:
        if not quiet:
            await _reply(reply_to, f"⚠️ Telegram only lets bots download files up to {settings.max_download_mb} MB.")
        return
    if not limiter.allow(user.id):
        if not quiet:
            await _reply(reply_to, "⏳ You are sending files quickly. Please wait a minute and try again.")
        return
    if kind == "video" and not limiter.begin_video(user.id):
        if not quiet:
            await _reply(reply_to, "⏳ Your previous video is still being analysed. Please wait for its result.")
        return

    log.info("analysis_requested kind=%s", kind)
    try:
        if not quiet:
            await context.bot.send_chat_action(reply_to.chat_id, ChatAction.TYPING)
        tg_file = await media.get_file()
        data = bytes(await tg_file.download_as_bytearray())
        if kind == "video":
            await _run_video(target, reply_to, context, data, quiet, explicit)
        else:
            scorer = _scorer(context)
            if scorer is None:
                client = _client(context)
                assert client is not None
                result = await client.analyze(kind, data)
                if _is_stub_result(result):
                    if not quiet:
                        await _reply(reply_to, STUB_BACKEND_TEXT)
                    return
            else:
                analyze = scorer.analyze_image_sync if kind == "image" else scorer.analyze_audio_sync
                result = await asyncio.to_thread(analyze, data)
            await _send_result(target, reply_to, context, result, explicit)
        log.info("analysis_done kind=%s mode=%s", kind, settings.model_mode)
    except ApiError as exc:
        log.info("analysis_refused kind=%s status=%s", kind, exc.status)
        if not quiet:
            await _reply(reply_to, _api_error_text(exc))
    except BadRequest as exc:
        if "too big" not in str(exc).lower():
            raise
        if not quiet:
            await _reply(reply_to, f"⚠️ Telegram only lets bots download files up to {settings.max_download_mb} MB.")
    finally:
        if kind == "video":
            limiter.end_video(user.id)
        limiter.prune()


def _result_text(target: Message, context: ContextTypes.DEFAULT_TYPE, result: dict[str, Any]) -> str:
    body = format_result(result) if prefs(context.chat_data).verbose else format_short(result)
    note = forward_note(target)  # shown, never stored or logged
    return f"{note}\n\n{body}" if note else body


STUB_BACKEND_TEXT = (
    "⚠️ <b>The detection service is running in test mode</b> (placeholder scores), "
    "so I can't give you a real verdict. Please tell the bot's owner to set "
    "<code>MML_DETECTOR_BACKEND=real</code> on the backend."
)


def _is_stub_result(result: dict[str, Any]) -> bool:
    """True when the backend answered with placeholder scores (MML_DETECTOR_BACKEND=stub)."""
    versions = result.get("model_versions") or {}
    stub = any(str(v).lower() == "stub" for v in versions.values())
    if stub:
        log.warning("backend_returned_stub_scores note='Remote backend is running in stub mode'")
    return stub


async def _send_result(
    target: Message, reply_to: Message, context: ContextTypes.DEFAULT_TYPE, result: dict[str, Any], explicit: bool
) -> None:
    if not should_speak(result, reply_to.chat.type, prefs(context.chat_data).group_mode, explicit):
        return  # group mode: "looks real" stays quiet
    await reply_to.reply_text(
        _result_text(target, context, result),
        parse_mode=ParseMode.HTML,
        disable_web_page_preview=True,
        reply_markup=_report_markup(result, reply_to, _settings(context), reply_to.from_user.id) if reply_to.from_user else None,
    )


async def _run_video(
    target: Message, reply_to: Message, context: ContextTypes.DEFAULT_TYPE, data: bytes, quiet: bool, explicit: bool
) -> None:
    client, settings = _client(context), _settings(context)
    scorer = _scorer(context)
    if scorer is not None:
        status = None if quiet else await _reply(reply_to, "🎞️ Analysing the video…")
        try:
            result = await asyncio.to_thread(scorer.analyze_video_sync, data)
        except ApiError as exc:
            if status:
                await status.edit_text(_api_error_text(exc), parse_mode=ParseMode.HTML)
            return
        if status:
            await status.edit_text(_result_text(target, context, result), parse_mode=ParseMode.HTML)
        else:
            await _send_result(target, reply_to, context, result, explicit)
        return
    assert client is not None
    job = await client.start_video(data)
    if quiet:  # group mode: no progress chatter, one reply at the end (only if it matters)
        result = await client.wait_for_video(job["job_id"], timeout_s=settings.video_timeout_s)
        if _is_stub_result(result):
            return
        await _send_result(target, reply_to, context, result, explicit)
        return
    status = await _reply(reply_to, "🎞️ Uploading the video…")
    shown_text, shown_at = "", 0.0

    async def on_progress(job: dict[str, Any]) -> None:
        nonlocal shown_text, shown_at
        text = format_progress(job)
        now = time.monotonic()
        if text != shown_text and now - shown_at >= EDIT_EVERY_S:
            shown_text, shown_at = text, now
            try:
                await status.edit_text(text, parse_mode=ParseMode.HTML)
            except TelegramError:
                pass  # a skipped progress edit is harmless

    try:
        result = await client.wait_for_video(job["job_id"], timeout_s=settings.video_timeout_s, on_progress=on_progress)
    except ApiError as exc:
        await status.edit_text(_api_error_text(exc), parse_mode=ParseMode.HTML)
        return
    if _is_stub_result(result):
        await status.edit_text(STUB_BACKEND_TEXT, parse_mode=ParseMode.HTML)
        return
    await status.edit_text(
        _result_text(target, context, result),
        parse_mode=ParseMode.HTML,
        reply_markup=_report_markup(result, reply_to, settings, reply_to.from_user.id) if reply_to.from_user else None,
    )


# ---------------------------------------------------------------------- albums
def _albums(context: ContextTypes.DEFAULT_TYPE) -> AlbumCollector:
    return context.application.bot_data["albums"]


async def _flush_album(_key: tuple[int, str], parts: list[tuple[Message, Any]]) -> None:
    """Every part of one album, as one batch request (E4) and one reply."""
    first, context = parts[0]
    if not should_analyse(first.chat.type, prefs(context.chat_data).group_mode, explicit=False):
        return  # group mode may have been disabled while the album was being collected
    settings, limiter, client = _settings(context), _limiter(context), _client(context)
    assert client is not None
    quiet = _quiet(first, context, explicit=False)
    user = first.from_user
    if user is None or not limiter.allow(user.id):
        if not quiet:
            await _reply(first, "⏳ You are sending files quickly. Please wait a minute and try again.")
        return
    items: list[tuple[str, bytes]] = []
    skipped = 0
    for message, _ in sorted(parts, key=lambda p: p[0].message_id):
        picked = pick_media(message)
        if picked is None:
            skipped += 1
            continue
        kind, media = picked
        limit = settings.max_download_mb * 1024 * 1024
        if (getattr(media, "file_size", None) or 0) > limit:
            skipped += 1
            continue
        try:
            tg_file = await media.get_file()
            data = await tg_file.download_as_bytearray()
        except TelegramError:
            skipped += 1
            continue
        if len(data) > limit:
            skipped += 1
            continue
        items.append((kind, bytes(data)))
    if not items:
        if not quiet:
            await _reply(first, "No album files could be downloaded within the size limit.")
        return
    log.info("album_requested items=%d", len(items))
    try:
        started = await client.start_batch(items)
        final = await client.wait_for_batch(started["batch_id"], timeout_s=settings.video_timeout_s)
    except ApiError as exc:
        if not quiet:
            await _reply(first, _api_error_text(exc))
        return
    if album_should_speak(final, first.chat.type, prefs(context.chat_data).group_mode, explicit=False):
        note = forward_note(first)
        text = format_album(final)
        if skipped:
            text += f"\nSkipped attachments: {skipped}."
        await _reply(first, f"{note}\n\n{text}" if note else text)


async def _is_chat_admin(update: Update, context: ContextTypes.DEFAULT_TYPE) -> bool:
    chat, user = update.effective_chat, update.effective_user
    if chat is None or user is None:
        return False
    member = await context.bot.get_chat_member(chat.id, user.id)
    return member.status in (ChatMemberStatus.ADMINISTRATOR, ChatMemberStatus.OWNER)


def _on_off(args: list[str] | None) -> bool | None:
    value = (args or [""])[0].lower()
    return True if value == "on" else False if value == "off" else None


async def cmd_groupmode(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    message = update.effective_message
    if message is None:
        return
    if message.chat.type == PRIVATE:
        await _reply(message, "Group mode is for groups. Here every file you send is checked anyway.")
        return
    wanted = _on_off(context.args)
    if not _allowed(update, _settings(context)):
        return
    current = prefs(context.chat_data)
    if wanted is None:
        state = "on" if current.group_mode is True else "off"
        await _reply(
            message, f"Group mode is <b>{state}</b>. An admin can use <code>/groupmode on</code> or <code>off</code>."
        )
        return
    if not await _is_chat_admin(update, context):
        await _reply(message, "Only a group admin can change group mode.")
        return
    current.group_mode = wanted
    await _reply(message, GROUP_ON if wanted else GROUP_OFF)


async def cmd_verbose(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    message = update.effective_message
    if message is None:
        return
    wanted = _on_off(context.args)
    if wanted is None:
        await _reply(message, "Use <code>/verbose on</code> (every check) or <code>/verbose off</code> (one line).")
        return
    if message.chat.type != PRIVATE and not await _is_chat_admin(update, context):
        await _reply(message, "Only a group admin can change this for the group.")
        return
    if not _allowed(update, _settings(context)):
        return
    prefs(context.chat_data).verbose = wanted
    await _reply(message, "Full results from now on." if wanted else "One-line results from now on.")


async def on_unsupported(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    message = update.effective_message
    if message is None:
        return
    if not _allowed(update, _settings(context)):
        await _reply(message, "This bot is private.")
        return
    await _reply(message, "Please send a photo, an image, a voice note, an audio file or a video.")


async def on_error(update: object, context: ContextTypes.DEFAULT_TYPE) -> None:
    # Type only: exception text can carry file ids or URLs.
    log.error("handler_error type=%s", type(context.error).__name__, exc_info=context.error)
    if isinstance(update, Update) and update.effective_message is not None:
        try:
            await _reply(update.effective_message, "⚠️ Something went wrong while analysing this file.")
        except TelegramError:
            pass


async def _handle_health(reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
    """Minimal HTTP/1.1 200 OK responder for PaaS health checks (e.g. Render Web Service)."""
    try:
        await asyncio.wait_for(reader.read(1024), timeout=2.0)
        body = b'{"status":"ok"}'
        writer.write(
            b"HTTP/1.1 200 OK\r\n"
            b"Content-Type: application/json\r\n"
            b"Connection: close\r\n"
            + f"Content-Length: {len(body)}\r\n\r\n".encode()
            + body
        )
        await writer.drain()
    except Exception:
        pass
    finally:
        writer.close()


# ------------------------------------------------------------------- lifecycle
async def _post_init(app: Application) -> None:
    settings: BotSettings = app.bot_data["settings"]
    if settings.model_mode == "real":
        app.bot_data["scorer"] = LightweightForensicScorer()
        app.bot_data["client"] = None
    elif settings.model_mode == "stub":
        app.bot_data["scorer"] = StubScorer()
        app.bot_data["client"] = None
    else:
        app.bot_data["scorer"] = None
        app.bot_data["client"] = MoodyLensClient(settings.api_base_url, settings.api_key)
    app.bot_data["albums"] = AlbumCollector(1.5, _flush_album)
    app.bot_data["limiter"] = UserLimiter(settings.requests_per_min)
    if settings.port is not None:
        app.bot_data["health_server"] = await asyncio.start_server(_handle_health, "0.0.0.0", settings.port)
        log.info("health_server_start port=%s", settings.port)
    await app.bot.set_my_commands(
        [
            BotCommand("start", "What this bot does"),
            BotCommand("help", "How to use it"),
            BotCommand("status", "Is the detection service ready?"),
            BotCommand("check", "Check the media in the message you reply to"),
            BotCommand("verbose", "Choose a short or detailed reply"),
            BotCommand("groupmode", "Manage automatic group checks"),
            BotCommand("privacy", "What happens to your files"),
        ]
    )


async def _post_shutdown(app: Application) -> None:
    albums: AlbumCollector | None = app.bot_data.get("albums")
    if albums is not None:
        await albums.close()
    server: asyncio.Server | None = app.bot_data.get("health_server")
    if server is not None:
        server.close()
        await server.wait_closed()
    scorer = app.bot_data.get("scorer")
    if scorer is not None:
        await scorer.aclose()
    client: MoodyLensClient | None = app.bot_data.get("client")
    if client is not None:
        await client.aclose()


def build_application(settings: BotSettings) -> Application:
    app = (
        ApplicationBuilder()
        .token(settings.token)
        .concurrent_updates(8)  # a long video poll must not block other users
        .post_init(_post_init)
        .post_shutdown(_post_shutdown)
        .build()
    )
    app.bot_data["settings"] = settings
    app.add_handler(CommandHandler("start", cmd_start))
    app.add_handler(CommandHandler("help", cmd_help))
    app.add_handler(CommandHandler("status", cmd_status))
    app.add_handler(CommandHandler("privacy", cmd_privacy))
    app.add_handler(CommandHandler("check", cmd_check))
    app.add_handler(CommandHandler("groupmode", cmd_groupmode))
    app.add_handler(CommandHandler("verbose", cmd_verbose))
    app.add_handler(CallbackQueryHandler(on_report_download, pattern=f"^({REPORT_PREFIX}|{EXPLAIN_PREFIX})"))
    media = (
        filters.PHOTO
        | filters.VOICE
        | filters.AUDIO
        | filters.VIDEO
        | filters.VIDEO_NOTE
        | filters.ANIMATION
        | filters.Document.ALL
    )
    app.add_handler(MessageHandler(media, on_media))
    app.add_handler(MessageHandler(filters.ALL & ~media, on_unsupported))
    app.add_error_handler(on_error)
    return app


def main() -> None:
    logging.basicConfig(format="%(asctime)s %(levelname)s %(name)s %(message)s", level=logging.INFO)
    # httpx logs every request URL at INFO, and Telegram URLs contain the bot token.
    logging.getLogger("httpx").setLevel(logging.WARNING)
    settings = load_settings()
    log.info("bot_start mode=%s api=%s", settings.model_mode, settings.api_base_url)
    build_application(settings).run_polling(allowed_updates=["message", "callback_query"])


if __name__ == "__main__":
    main()
