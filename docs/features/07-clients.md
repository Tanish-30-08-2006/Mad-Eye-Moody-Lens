# Area G: Clients (extensions, bots, SDK)

The backend serves the web app, the Chrome extension (`Browser_Extension/`) and the Telegram bot (`telegram-bot/`). Those two clients are the team's own work and this pull request does not change them.

**Status of this area: design only.** Nothing below is built in this pull request. What the backend adds for clients (API keys with higher limits, batch and link analysis, Server-Sent Events, receipts, `GET /features`) is described in [05-platform.md](05-platform.md) and works for any client today.

---

## G1. Browser extension: server permission rules

| | |
|---|---|
| Priority | **Should** |
| Effort | S (1 week) |

**Idea.** A table in the extension's service worker that says which extension page or content script may send each message type, so a web page can never drive the worker. The extension UI itself already exists and is the team's.

**Status: not built.**

---

## G2. Reddit extension frontend

**Status: dropped.** The Reddit extension and its backend were removed from `main` in the team's clean-up, so there is nothing to build against.

---

## G3. Telegram bot: advanced features

| | |
|---|---|
| Priority | **Could** |
| Effort | M (2 weeks) |

**Idea**
- **Group moderation mode** (opt-in per group, by an admin command): check media posted in the group and reply only when the verdict is `likely_fake` or a strong known match (E5).
- **Inline buttons:** "Explain" (the B3 summary from `GET /analyses/{id}`).
- **Album support** through the batch API (E4).
- **Privacy:** group mode processes other people's media, so it needs an admin opt-in, a `/privacy` text that covers it, and no storage beyond the backend's retention.

**Status: not built.** The bot today checks media sent to it directly, with optional `BOT_ALLOWED_CHAT_IDS` and `MML_API_KEY` (`telegram-bot/mml_bot/config.py`).

---

## G4. Discord bot

**Idea.** A `/check` slash command with an attachment, reusing the Telegram bot's API client (`mml_bot.client`).

**Status: not built.** There is no `discord-bot/` folder in the repository, and the deployment files (`render.yaml`, `docker-compose.prod.yml`) have no Discord service.

---

## G5. Python SDK and CLI

**Idea.** A small typed client and an `mml` command (`mml check photo.jpg`, `mml batch ./folder --csv out.csv`) that retries 429/503 using `Retry-After`, for scripted testing and demos.

**Status: not built.** There is no `sdk/` folder in the repository. Until there is, use `curl` or the API docs page (`/docs`) against the endpoints in [05-platform.md](05-platform.md).
