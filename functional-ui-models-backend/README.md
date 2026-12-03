# Mad-Eye Moody Lens

This is the Sprint 2 build of Mad-Eye Moody Lens: the production backend, the frontend integration and the local dev setup around three pretrained detectors. It gives a probabilistic estimate of whether an image, a voice clip or a video is AI-generated or manipulated.

| Media | Model | What it checks |
| --- | --- | --- |
| Image | `Organika/sdxl-detector` (Swin) | Whole image synthesised by a diffusion model |
| Faces (images + video frames) | `Xicor9/efficientnet-b0-ffpp-c23` (EfficientNet-B0 CNN) | Face swap / re-enactment, with Grad-CAM |
| Audio (clips + video soundtracks) | `MelodyMachine/Deepfake-audio-detection-V2` (wav2vec2) | Synthetic speech, in 4 s windows |

## Run it on a laptop (8 GB RAM, CPU only)

Give Docker Desktop at least 6 GB of memory. The images and model weights need about 8 GB of disk.

```bash
cp .env.example .env            # set POSTGRES_PASSWORD (also in MML_DATABASE_URL) and MML_CLIENT_HASH_SECRET

# 1. Download the models once (needs internet), then paste the printed pins into .env
docker compose -f docker-compose.prod.yml run --rm -e HF_HUB_OFFLINE=0 -e TRANSFORMERS_OFFLINE=0 \
  worker-fast python -m scripts.download_models

# 2. Start everything
docker compose -f docker-compose.prod.yml up -d

# 3. Wait for the workers to load their models, then open the app
curl http://localhost:8080/api/v1/ready
open http://localhost:8080
```

To try the whole stack without downloading weights, set `MML_DETECTOR_BACKEND=stub` in `.env`. Fixed scores flow through every screen, including the heatmaps.

### SSL Anti-Spoofing for audio uploads

Run the export once from this directory with the Python environment that can
run the [upstream SSL Anti-Spoofing project](https://github.com/TakHemlata/SSL_Anti-spoofing).
Pass its checkout (which contains `model.py` and `xlsr2_300m.pt`) and the
trusted `Best_LA_model_for_DF.pth` checkpoint:

```text
python backend/scripts/export_ssl_audio.py <upstream-checkout> <checkpoint> data/ssl-audio/ssl-aasist.pt
```

Set `MML_SSL_AUDIO_ENABLED=true` in `.env` and start Compose with
`docker compose -f docker-compose.prod.yml --profile ssl-audio up -d --build`.
Create `data/ssl-audio` before starting the profile and put the exported archive there.
The worker runs as UID 10001: the directory must be traversable and the model readable
by that user (for example, `chmod 755 data/ssl-audio` and `chmod 644 data/ssl-audio/ssl-aasist.pt` on Linux).
The extra worker mounts the directory read-only and has a 3 GiB limit, in addition to
the other services (fast worker 2.5 GiB, video worker 1.75 GiB, API 0.5 GiB,
plus infrastructure). Budget for their combined limits and the host. Starting the
profile while disabled starts an idle worker; the API keeps SSL unavailable.
Optional `MML_SSL_AUDIO_SHA256` verifies the exported archive before loading.
Once it loads, open **Audio** and choose **SSL Anti-Spoofing (local)** in the model picker.
Short clips use the same upload, results, and history flow as the existing audio detector.
SSL uses synchronous inference and accepts at most `MML_SSL_AUDIO_MAX_SECONDS`
(default 8 seconds) and 25 MB. Longer or unreadable durations are rejected before
dispatch. The actual limit is shown in the model picker and returned in `/models`.
Increase the limit only after measuring the target CPU and timeouts; even short clips
can time out under load. The local `solo` worker has no enforced Celery time limits,
so a hung task may require an operator restart. Scores use duration-weighted windows;
a trailing segment under 0.5 seconds is discarded. Review the upstream model, XLS-R
and checkpoint licences and terms before use; audio quality, channel conditions and
unseen synthesis methods may affect results.

## Run it locally without Docker (4 terminals, macOS)

Install the system tools once, then let the launcher set up everything else:

```bash
brew install python@3.12 redis ffmpeg node
cd Mad-Eye-Moody-Lens/functional-ui-models-backend
chmod +x dev.sh
./dev.sh setup        # backend/.venv, Python + npm packages, backend/.env, SQLite database
```

Start each piece in its own terminal. `dev.sh` works from any folder: it always moves into the right folder and uses `backend/.venv`'s Python.

| Terminal | Command | What it is |
| --- | --- | --- |
| 1 | `./dev.sh redis` | Queue and heartbeats |
| 2 | `./dev.sh worker` | Loads the models and runs every analysis (first start downloads them) |
| 3 | `./dev.sh api` | FastAPI on http://localhost:8000 (docs at `/docs`) |
| 4 | `./dev.sh web` | Frontend on http://localhost:5173 |

Open http://localhost:5173. `./dev.sh check` prints the readiness status; the page badge reads **Detectors online** once the worker has loaded the models.

- Set `MML_DETECTOR_BACKEND=stub` in `backend/.env` to skip the model download and get fixed scores, which is handy for UI work.
- The worker uses `--pool=solo`: one process and no `fork()`. That avoids macOS fork-safety crashes and saves memory. Celery's time limits don't apply in this mode.
- One worker serves every queue, so the models load once (~2.5 GB). While a video runs, image and audio requests wait their turn.

## How it fits together

`nginx` serves the React app and proxies `/api` to a FastAPI process. That process never loads a model: it validates uploads and enqueues Celery tasks on Redis.
- `worker-fast` handles images and audio. The API waits for these and replies within 30 s.
- `worker-video` handles videos. The browser polls the job until it is done.

Results and heatmaps stay in PostgreSQL and on the upload volume for 7 days. Uploads are deleted as soon as their task ends.

### Clients of this API

The same API, models and limits serve every client. Nothing else in the repository loads a model.

| Client | Folder | How it connects |
| --- | --- | --- |
| Web app | `frontend/` | Same origin through nginx on `127.0.0.1:8080` |
| Chrome extension (image + audio + video) | `../Browser_Extension/backend` | Provider "Mad-Eye Moody Lens server", `http://127.0.0.1:8080/api/v1/analyze/*` |
| Telegram bot | `../telegram-bot` | Optional compose service: `docker compose -f docker-compose.prod.yml --profile telegram up -d` |

Extensions are a different origin, so CORS allows `chrome-extension://` origins (`MML_CORS_ORIGIN_REGEX`; pin it to your extension id). The API runs with Gunicorn on Uvicorn workers. `./dev.sh api` starts the backend API, and `./dev.sh bot` starts the Telegram bot.

## External Multi-Provider, Multi-Model Registry (Web Frontend)

Users can register and manage multiple independent external REST detection models across **Image**, **Audio**, and **Video** directly from **Manage Models** in the web analyser:

- **Per-modality model profiles:** Save independent profiles (`id`, `name`, `providerName`, `modality`, `endpoint`, `authType`, `modelId`, transport/mapping settings), toggle profiles on/off, test connectivity with a modality-appropriate probe, and select an active model per tab. Duplicate display names and shared endpoints with distinct `modelId`s are supported.
- **Video external detection modes:** Choose between **Direct Video Upload** (sends the video file directly without frame fallback) and **Extracted Frames** (samples browser-decoded keyframes at timestamp intervals and aggregates per-frame verdicts).
- **Direct browser dispatch & credential isolation:** External API calls execute directly from the browser (`credentials: "omit"`, `redirect: "error"`). API keys remain in browser storage (session by default, optional local persistence), are never sent to the Mad-Eye Moody Lens backend, and are rejected from URL query parameters. If a third-party endpoint rejects browser CORS requests, an explicit actionable error is shown rather than proxying credentials through the server.
- **Previous Results preservation:** External analysis results (verdict, confidence, provider/model metadata, and per-frame breakdown) are stored in browser history alongside native scans without persisting API keys or raw blobs.

## Develop

Backend:

```bash
cd backend && pip install -r requirements.txt -r requirements-dev.txt
pytest -q && ruff check app tests scripts && mypy app
```

Frontend:

```bash
cd frontend && npm ci && npm run dev
```

## Reference Models

The repository root includes a `reference-models/` directory containing experimental and exploratory model weights (`best_vit_model.pth`, `final_model6.h5`, `resnet18 binary model.pth`) preserved from prior research iterations. These assets are reference weights only and are not loaded at runtime by the production inference pipeline (which pulls pinned HuggingFace and PyTorch weights on demand).

## Licences

The image detector is CC BY-NC 3.0 and the face model is published for research and education. This is non-commercial coursework and must not be offered as a commercial service.
