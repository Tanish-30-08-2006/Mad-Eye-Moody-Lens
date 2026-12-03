# Mad-Eye Moody Lens: Telegram bot

The bot supports three execution modes. `MODEL_MODE=real` (the default; also accepts `local`) uses the lightweight Pillow/NumPy scorer. `stub` uses explicit placeholder scores. `backend` forwards media to the shared Mad-Eye Moody Lens API, with the pretrained detectors and limits used by the website and extensions.

The API workflow below applies to `MODEL_MODE=backend`.

| You send | API call | Checks |
| --- | --- | --- |
| Photo, or an image sent as a file | `POST /analyze/image` | AI-generated image (`Organika/sdxl-detector`), plus face manipulation when a face is found |
| Voice note, or an audio file | `POST /analyze/audio` | Synthetic speech (`MelodyMachine/Deepfake-audio-detection-V2`) in 4 s windows |
| Video, round video, GIF, or a video sent as a file | `POST /analyze/video`, then poll `/jobs/{id}` | Face manipulation on 24 frames, plus the soundtrack |

Use `/start`, `/help`, `/status` (API readiness and loaded models) or `/privacy`. Reply to a media message with `/check` for an explicit result. Automatic group scanning is **off by default**: media is not downloaded or analysed until someone requests `/check` or a group admin enables `/groupmode on`. Once enabled, automatic checks announce only likely fakes and strong known-fake matches. `/groupmode off` returns to explicit checks only. Use `/verbose off` for a one-line reply or `/verbose on` for details. Preferences are kept in memory; every restart resets automatic scanning to **off**, so an admin must opt in again. Private chats continue to check files sent directly to the bot.

In backend mode, a Telegram album is submitted as a single batch. The local scorers handle each attachment separately. Forwarding context appears only in the reply.

## Download a scan report

Send a photo, audio clip, or video in a direct chat with the bot. With `MODEL_MODE=backend`, when the scan completes, tap **Download scan report** on the result. The bot replies with a JSON file containing the verdict, scores by check, available audio windows or video segments, and coverage details such as sampled frame counts.

Local `real` and `stub` results are not saved on the shared backend, so they have no download button. A button from an earlier backend-mode session is refused safely if the bot is restarted in a local mode.

The **Explain** button shows the findings in the original direct chat. Both buttons use the saved result for the account and chat that submitted the scan. Reports are available while the result is stored by the server, typically for seven days. The file contains structured result fields only.

## Deploy to Render

The [blueprint](render.yaml) runs the polling bot as a web service with a health endpoint. It defaults to the local lightweight scorer (`MODEL_MODE=real`). Set `MODEL_MODE=backend` and a reachable `MML_API_BASE_URL` to use the shared API and stored-result downloads.

1. Create a bot with [@BotFather](https://t.me/BotFather) and copy its token.
2. Connect this repository as a Render Blueprint using `telegram-bot/render.yaml`.
3. Set `TELEGRAM_BOT_TOKEN`, select the execution mode, and supply the backend URL/key when using backend mode.
4. Deploy and test `/start`, `/status`, and media analysis. In backend mode, also test a direct-chat report download.

## Run it with the full stack (Docker)

The bot is an optional service in `functional-ui-models-backend/docker-compose.prod.yml`, under the `telegram` profile:

```bash
cd functional-ui-models-backend
# In .env: set MODEL_MODE=backend, TELEGRAM_BOT_TOKEN, and put the same random key in MML_BOT_API_KEY and in MML_API_KEYS.
docker compose -f docker-compose.prod.yml --profile telegram up -d
```

## Run it locally

For shared-backend mode, start the API and workers first (`./dev.sh redis | worker | api` in `functional-ui-models-backend`) and set `MODEL_MODE=backend`. Local and stub modes do not need the shared API. Then:

```bash
cd telegram-bot
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # set TELEGRAM_BOT_TOKEN; MML_API_BASE_URL=http://localhost:8000/api/v1
python -m mml_bot.bot
```

## Settings

| Variable | Default | Meaning |
| --- | --- | --- |
| `TELEGRAM_BOT_TOKEN` | (required) | Token from @BotFather (`BOT_TOKEN` alias also accepted) |
| `MODEL_MODE` | `real` | `real` (lightweight Pillow+NumPy forensic scorer, ~100 MB RAM), `backend` (forward to `MML_API_BASE_URL`), or `stub` (fixed placeholder scores) |
| `MML_API_BASE_URL` | `http://api:8000/api/v1` | Backend API base URL when `MODEL_MODE=backend` (`BACKEND_URL` alias also accepted) |
| `MML_API_KEY` | none | Sent as `X-API-Key`. If the key is in the API's `MML_API_KEYS`, the bot gets the higher rate limits. Recommended, because all users share the bot's one address. |
| `PORT` | unset | Optional HTTP port for `/health` check (set automatically by Render Web Services) |
| `BOT_REQUESTS_PER_MIN` | 6 | Files per user per minute |
| `BOT_VIDEO_TIMEOUT_S` | 360 | Give up and cancel a video job after this long |
| `BOT_MAX_DOWNLOAD_MB` | 20 | Telegram's download cap for bots |
| `BOT_ALLOWED_CHAT_IDS` | empty (everyone) | Comma-separated chat ids, for a private demo bot |

## Privacy

- In backend mode, files are downloaded into memory and sent to the API as `upload.img`, `upload.audio` or `upload.video`. The original file name never leaves Telegram.
- Local and stub modes do not retain completed results. In backend mode, the API deletes the upload when the analysis ends and keeps only the scores, for 7 days.
- Logs record only the media kind and the API status code. There are no chat ids, user names, file names or file contents. `httpx` request logging is turned down because Telegram URLs contain the bot token.

## What changed from the first version

The first bot shipped its own FastAPI service (`app/api.py`, `app/detector.py`), which loaded `Organika/sdxl-detector` in-process. That gave a second copy of the image model, with no upload validation and no rate limits. It also had a `custom_pt` mode for a team-trained CIFAKE ResNet-18. The project's fixed decisions say pretrained models only, so that mode was removed along with the in-process service. Backend mode uses the shared API for image, audio and video. The current local scorer uses signal heuristics without those pretrained weights; explicit stub mode remains available for testing. The package was renamed from `app` to `mml_bot` so it no longer clashes with the backend's `app` package.

## Tests

```bash
pytest   # unit tests; with the backend's venv, also a contract test against the real API in-process
```
