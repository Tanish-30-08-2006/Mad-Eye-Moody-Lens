# Web app backend on Render

This deploys the FastAPI API, the two Celery workers, PostgreSQL and Redis from the Blueprint [`render.yaml`](../../render.yaml) at the repository root.

| Render service | Type | Plan in `render.yaml` | Runs |
|---|---|---|---|
| `mml-api` | Web service (public HTTPS) | `0.5c-512mb` | `gunicorn` with **one** worker; migrations run before each deploy |
| `mml-worker-fast` | Background worker | `2c-4g` | `inference.fast`: image, audio. Loads image + face + audio models (~2.5 GB) |
| `mml-worker-video` | Background worker | `1c-2g` | `inference.video` + `maintenance` + the hourly retention schedule (`-B`) |
| `mml-postgres` | Postgres | `free` | Analyses and jobs |
| `mml-redis` | Key Value (Redis-compatible) | `free` | Celery broker, heartbeats, rate limits |
| `mml-telegram-bot` | Background worker | `0.5c-512mb` | Optional, see [telegram-bot-render.md](telegram-bot-render.md) |

## How this differs from the laptop setup

| Laptop (`docker-compose.prod.yml`) | Render | Why |
|---|---|---|
| Uploads on a shared Docker volume | **S3-compatible bucket** (`MML_STORAGE_BACKEND=s3`) | Render services can't share a disk, and the API saves files the workers read |
| `download_models` fills a volume once | Workers **download the weights while the image builds** (`MML_BAKE_MODELS=1`) | Workers run offline (`HF_HUB_OFFLINE=1`) and have no shared volume |
| `backend/Dockerfile` with a named build context | `backend/Dockerfile.render`, built from the repo root | Render has no named build contexts. A test keeps both Dockerfiles' installs identical |
| nginx proxy in front | No proxy: the API is public | So `MML_METRICS_ENABLED=false`, and rate limits read `MML_CLIENT_IP_HEADER=true-client-ip` |
| Separate `migrate` and `beat` containers | `preDeployCommand: alembic upgrade head`; beat runs inside `mml-worker-video` | Fewer services |

## 1. Create the upload bucket (Cloudflare R2)

Any S3-compatible store works. R2 has a free tier and no egress fees.

1. Cloudflare dashboard → **R2** → **Create bucket**, e.g. `mml-uploads`. Choose the location closest to your Render region (`render.yaml` uses `singapore`).
2. In the bucket, **Settings → Object lifecycle rules** → add a rule that deletes objects after **8 days**. The app already deletes uploads when a task ends and sweeps heatmaps after 7 days; this rule is the safety net.
3. **R2 → Manage API tokens → Create API token**: permission *Object Read & Write*, restricted to this bucket. Keep:
   - Access key ID → `MML_S3_ACCESS_KEY`
   - Secret access key → `MML_S3_SECRET_KEY`
   - Endpoint `https://<account-id>.r2.cloudflarestorage.com` → `MML_S3_ENDPOINT_URL`
4. Keep the bucket **private**: no public access, no custom domain. Only the backend reads it.

With AWS S3 instead, leave `MML_S3_ENDPOINT_URL` blank and set `MML_S3_REGION` to the bucket's region (e.g. `ap-south-1`) in the `mml-shared` environment group.

## 2. Push the repository

Render deploys from GitHub or GitLab. The Blueprint needs, in the branch you deploy:

- `render.yaml` (repository root)
- `functional-ui-models-backend/backend/` (including `Dockerfile.render`)
- `telegram-bot/` (only for the bot)

## 3. Create the Blueprint

1. Render dashboard → **New → Blueprint** → pick the repository and branch.
2. Render reads `render.yaml` and asks for every `sync: false` value:

| Variable | Services | Value |
|---|---|---|
| `MML_S3_ENDPOINT_URL`, `MML_S3_BUCKET`, `MML_S3_ACCESS_KEY`, `MML_S3_SECRET_KEY` | API and both workers (same values) | From step 1 |
| `MML_CORS_ORIGINS` | API | JSON list. Leave blank when the Vercel frontend uses the `/api` rewrite (same origin, the default). Only for a cross-origin frontend: e.g. `["https://mad-eye-moody-lens.vercel.app"]` |
| `MML_API_KEYS` | API | JSON list of keys for trusted clients, e.g. `["<64 random characters>"]` (generate with `openssl rand -hex 32`). Blank = no keys |
| `MML_IMAGE_MODEL_REVISION`, `MML_AUDIO_MODEL_REVISION`, `MML_FACE_MODEL_SHA256` | Both workers | **Leave blank on the first deploy** (step 4 fills them) |
| `TELEGRAM_BOT_TOKEN`, … | Bot | See the bot guide, or delete the bot block from `render.yaml` first |

A blank field means "use the default". The backend ignores empty variables.

3. **Apply**. The first worker builds take a while: they install CPU PyTorch and download about 2 GB of weights.

`MML_CLIENT_HASH_SECRET` is generated once in the `mml-shared` group, so every service shares the same rate-limit secret.

## 4. Pin the model versions

The first worker build downloads the latest model revisions and prints the pins in its **build log**:

```
All models cached and self-checked. Pin these in .env:
MML_IMAGE_MODEL_REVISION=<commit hash>
MML_AUDIO_MODEL_REVISION=<commit hash>
MML_FACE_MODEL_SHA256=<sha256>
```

Copy the three values into **both** workers' Environment tabs, then **Save, rebuild, and deploy**. From then on, every rebuild downloads exactly these versions and the face weights are checked against the SHA-256. That's the same rule as the laptop's `.env`.

## 5. Check it

```bash
API=https://mml-api.onrender.com          # your service URL (Dashboard → mml-api)
curl -s $API/api/v1/health                # {"status":"ok"} as soon as the API is up
curl -s $API/api/v1/ready                 # 200 once both workers send heartbeats (models loaded)
curl -s $API/api/v1/models                # loaded: true for image, face, audio
curl -s -F file=@photo.jpg $API/api/v1/analyze/image
curl -s -o /dev/null -w '%{http_code}\n' $API/api/v1/metrics   # must print 404 (hidden on Render)
```

`/ready` answers 503 with the failing check until each worker has loaded its models. Watch the worker logs while they start.

## Stub deployment (no models, smallest plans)

For a demo of the full flow without paying for the large workers:

1. Set `MML_DETECTOR_BACKEND=stub` in the `mml-shared` group. Remove `MML_BAKE_MODELS` from both workers and set their `plan` to `0.5c-512mb`.
2. Every result then carries fixed stub scores (image 0.9, face 0.8, audio 0.2). **Say so in the demo**: they are not real detections.

## Operating notes

- **One API instance.** Keep `numInstances: 1` and don't enable autoscaling (CLAUDE.md rule 7).
- **One video worker.** `mml-worker-video` runs the retention schedule (`-B`). Two copies would run it twice.
- **Free database.** Render's free Postgres expires after a fixed period. Move to the smallest paid plan for anything longer than a short demo. Changing the plan keeps the data.
- **Free Key Value** has no persistence. A restart drops queued (not yet started) tasks and rate-limit counters. Jobs themselves are in Postgres. Use a paid Key Value plan if that matters.
- **Rate limits** key on an HMAC of Cloudflare's `True-Client-IP` header (`MML_CLIENT_IP_HEADER`). Don't switch back to `X-Forwarded-For` on Render: Render only appends to it, so its first entry is whatever the client sent.
- **Logs.** The app logs request ids and outcomes, never media, file names or client IPs. Don't set uvicorn's `FORWARDED_ALLOW_IPS=*`: the access log would then show client IPs.
- **Timeouts.** Image and audio requests wait up to 30 s for a worker. Video returns 202 at once and the client polls `/jobs/{id}`.

## Updating

Push to the deploy branch: Render rebuilds and redeploys the services. The API runs `alembic upgrade head` before switching over. To change a model, follow "Changing a model" in `CLAUDE.md`, then update the pins in both workers.
