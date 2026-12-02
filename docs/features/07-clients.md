# Area G: Clients (extensions, bots, SDK)

The integrated backend now serves the web app, two Chrome extensions and a Telegram bot. Two clients are **incomplete**:
- the browser extension has no UI;
- the Reddit extension's frontend was not in its zip.

Finishing them is the most valuable client work in and it isn't optional for a working demo.

---

## G1. Browser extension UI (required)

| | |
|---|---|
| Priority | **Must** |
| Effort | L (4 person-weeks) |
| Estimated lines | UI 6,000 · tests 2,000 → **~8k** |

**Scope.** The worker's contract is in `Browser_Extension/backend/`.

- `manifest.json` with `"type": "module"` and the documented permissions.
- **Side panel**:
  - image result view, rendering the provider-normalised shape `provider-engine.js` returns;
  - video result view with the per-frame breakdown and `VIDEO_GET_HISTORY`;
  - audio live view (the local WebSocket model) and the deep-analysis report.
- **Popup:** active provider per modality, quick scan of the current tab, link to the side panel.
- **Settings page:**
  - providers BitMind, Custom and **Mad-Eye Moody Lens server**;
  - the server address, with `chrome.permissions.request` in the click handler;
  - API keys (write-only fields);
  - the audio engine mode;
  - hover-scan settings.
- **Content scripts:** hover-to-scan for `<video>` (frame capture to `SCAN_VIDEO`); the right-click image flow already exists in the worker.
- `frontend/audio/offscreen.html` for tab capture.

**Engineering**
- Build with Vite (the CRXJS plugin or a plain multi-entry build) and TypeScript types for every message (a `messages.ts` union type shared with the worker).
- **Tests:**
  - component tests;
  - Playwright with `--load-extension` for a real-Chrome smoke test (load, open the side panel, scan a fixture page served by the test).

**Status: permission rule only.** `MESSAGE_ACCESS` in `Browser_Extension/backend/background.js` says who may send each message, and extension pages are recognised by URL. The extension's UI and audio capture are the team's own.

## G2. Reddit extension frontend

| | |
|---|---|
| Priority | **Must** if the Reddit extension is part of the demo |
| Effort | depends on the existing source (ask its owner); a rebuild is ~3–4 person-weeks |
| Estimated lines | **~4k** for a rebuild (content script for posts, verdict badges, explanation popover, options) |

**Scope.** The backend contract is in `reddit_extension/backend`, which has since been removed from `main`.
- The zod schema parity test (`tests/test_brain_api.py`, currently skipped) needs `frontend/src/schema.ts`. Restoring it re-enables 3 skipped tests.
- Reuse the shared message types from G1 where possible.

---

## G3. Telegram bot: advanced features

| | |
|---|---|
| Priority | **Could** |
| Effort | M (2 weeks) |
| Estimated lines | bot 1,200 · tests 900 → **~2.1k** |

**What it does**
- **Group moderation mode** (opt-in per group, by an admin command): the bot checks media posted in the group and replies only when the verdict is `likely_fake` or a known match (E5), to avoid noise.
- **Forwarded-message context:** shows "forwarded from …" in the reply. The bot never stores it.
- **Inline buttons:** "Explain" (B3 summary), "Full report" (a link to the web app with the analysis id; the report is generated in the browser, B4).
- **Per-chat settings** in memory or Redis: language (F4 catalogue) and verbosity.
- **Album support** (media groups) through the batch API (E4).

**Privacy.** Group mode processes other people's media, so it needs a clear `/privacy` text, an admin opt-in, and no storage beyond the backend's retention.

**Status: built.**
- **Code.** `telegram-bot/mml_bot/groups.py` holds the logic as plain functions; `bot.py` holds thin handlers.
- **Groups:**
  - Without group mode, group media is ignored unless someone replies `/check`. Before this, the bot analysed every file in any group it joined.
  - `/groupmode on|off` is limited to chat admins (`getChatMember`). It checks everything quietly: no progress messages and no error replies, and it speaks only for `likely_fake` or a strong `known_match`.
- **Buttons:**
  - Explain uses `GET /analyses/{id}` and replies with the B3 summary and the strongest findings.
  - Full report links to the new web route `#/result/<id>`, which shows the stored result and its browser-generated report.
- **Other features:**
  - "Forwarded from" is shown and never stored.
  - Albums are collected for 1.5 s, then sent as one E4 batch with one reply.
  - `/verbose on|off`.
  - The `/privacy` text now covers group mode.
- **Deviations, and why:**
  - **No language setting:** the F4 translation catalogue isn't built, so there is nothing to select.
  - **Per-chat settings are in memory (PTB `chat_data`), not Redis:** the design allows either, and it keeps the bot stateless on disk.
- **Operational note.** Group mode needs the bot's Telegram **privacy mode disabled** (or admin rights) to receive every message; `/check` works regardless. Set it with @BotFather.
- **Tests.** `tests/test_groups.py` (19 tests) drives the handlers with fakes of PTB's objects; `test_against_host.py` runs the album batch and Explain against the real API. The web route has `sharedResult.test.tsx`.

---

## G4. Discord bot (reusing the bot client)

| | |
|---|---|
| Priority | **Could** |
| Effort | M (1.5 weeks) |
| Estimated lines | bot 1,200 · tests 900 → **~2.1k** |

**What it does.** A slash command `/check` with an attachment, plus a message context-menu command "Check with Moody Lens". It reuses `mml_bot.client.MoodyLensClient` and `format` (Markdown instead of HTML). Deploy it as another Render background worker.

**Status: built** in `discord-bot/` (`mml_discord`, discord.py 2.7).
- **Commands:**
  - `/check file:<attachment> [private]` defers ("thinking…") within Discord's 3 s, then follows up with an embed (colour + shape + text) and Explain / Full report buttons.
  - The message context menu "Check with Moody Lens" checks that message's first attachment.
  - Videos go 202 → poll.
  - Size limits are checked per media type before downloading anything.
- **Reuse:** `mml_bot.client`, `mml_bot.limits`, and the pure helpers in `mml_bot.format`/`groups`. A test asserts that importing the Discord bot never imports python-telegram-bot, so its image installs only discord.py and httpx.
- **No privileged intents:** slash commands and context menus don't need message content.
- **Deploy:** compose profile `discord`, a Render worker in `render.yaml`, and a CI job in `clients.yml`.
- **Tests:** `discord-bot/tests/test_discord.py` (18) covers formatting, the full `/check` flow with fake interactions, refusals, API errors, rate limits, buttons and command registration.

---

## G5. Python SDK and CLI

| | |
|---|---|
| Priority | **Should** (it makes the API easy to test and demo) |
| Effort | M (1.5 weeks) |
| Estimated lines | SDK + CLI 1,500 · tests 1,000 → **~2.5k** |

**What it does**
- `mml-sdk`: a typed client (`analyze_image(path)`, `analyze_video(path, wait=True, on_progress=...)`, `stream_events(job_id)` for E1, batch for E4). It handles `Retry-After` on 429/503.
- `mml` CLI:
  - `mml check photo.jpg`;
  - `mml check --json clip.mp4`;
  - `mml batch ./folder --csv out.csv`, which is also the easiest way to run quick evaluations.
- Write it by hand on top of the Telegram bot's client, not generated: generated code inflates line counts without adding review value. Contract tests against the real app via ASGITransport, as the bot already does.

**Status: built** in `sdk/` (package `mml_sdk`, command `mml`).
- **Client.** `analyze` (kind from the file's magic bytes), `analyze_image|audio|video`, `start_video`, `wait(on_progress=…)`, `stream_events` (E1), `cancel`, `analysis`, `explanation`, `forensics`, `audio_explanation`, `receipt` / `verify_receipt` (B4), `models`, `ready`, `health`.
  - 429/503 are retried with the server's `Retry-After`, capped. 504 is not retried.
  - Errors carry the server's own message.
  - Uploads use a generic name per kind.
- **CLI.** `mml check [--json] [--no-wait] [--report PATH]`, `mml batch DIR [--csv PATH] [--recursive]`, `mml verify REPORT [--file ORIGINAL]`, `mml models`, `mml ready`. Exit codes: 0 / 1 / 2.
- **Tests.** 65 tests, run by the new `sdk` job in `.github/workflows/clients.yml`: scripted-server tests for the client and CLI, plus `test_against_host.py`. The latter runs the SDK against the real host app and checks every TypedDict against `app/schemas.py`.
- **Deviations, and why:**
  - **Synchronous, not async.** Scripts and the CLI don't need an event loop, and the bot keeps its async client.
  - **The contract test uses FastAPI's `TestClient`, not `ASGITransport`.** `ASGITransport` is async-only, and `TestClient` is an `httpx.Client`, so the SDK takes it through `http=`.
  - **`mml batch` loops over single uploads.** E4's batch endpoint isn't built yet. When it is, `batch` can switch to it without changing its output.
  - **The API key comes only from `MML_API_KEY`.** A command-line flag would leak it into shell history and process lists.

