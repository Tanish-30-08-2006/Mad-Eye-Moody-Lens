# Telegram bot on Render

The bot (`telegram-bot/`, package `mml_bot`) is a client of the API: it loads no model. It has no frontend of its own, because the Telegram chat is its interface. It runs on Render as a **background worker** that long-polls Telegram, so it needs no public URL or webhook.

## 1. Create the bot and an API key

1. In Telegram, talk to **@BotFather** → `/newbot` → copy the token.
2. Generate an API key for the bot: `openssl rand -hex 32`.
3. On Render → `mml-api` → **Environment**, put that key in `MML_API_KEYS`, e.g. `["<the key>"]`, and save. All bot users share the bot's one address, so the key gives it the higher per-key rate limits.

## 2. Deploy

The bot is the `mml-telegram-bot` block in [`render.yaml`](../../render.yaml) (Docker, `telegram-bot/Dockerfile`, plan `0.5c-512mb`). Created with the Blueprint, it asks for:

| Variable | Value |
|---|---|
| `TELEGRAM_BOT_TOKEN` | From BotFather |
| `MML_API_BASE_URL` | `https://mml-api.onrender.com/api/v1`. Includes `/api/v1` |
| `MML_API_KEY` | The key from step 1 |
| `BOT_ALLOWED_CHAT_IDS` | Optional: comma-separated chat ids for a private demo bot. Blank = everyone |

Optional tuning: `BOT_REQUESTS_PER_MIN` (6), `BOT_VIDEO_TIMEOUT_S` (360), `BOT_MAX_DOWNLOAD_MB` (20, Telegram's cap for bots).

The bot gets only these variables: no database, Redis or storage secrets.

## 3. Check it

1. Render → `mml-telegram-bot` → **Logs**: the bot starts polling.
2. In Telegram: `/start`, then `/status`. It should list the API as ready with the loaded models.
3. Send a photo, a voice message and a short video. Video replies update their progress every few seconds.

## Notes

- **Run one instance.** Telegram allows one long-polling client per token. A second instance gets `Conflict` errors.
- **Logs** never contain the token: `httpx` request logging is turned down, because the token is part of Telegram's URLs.
- **Privacy.** The bot downloads the file from Telegram, sends it to the API under a generic name and forgets it. Telegram itself keeps chat media under its own policy. Say so in `/privacy`.
- **Stopping it.** Suspend the service on Render, or remove its block from `render.yaml`.
