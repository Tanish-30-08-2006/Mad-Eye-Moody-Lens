# Verifying the feature work: what CI covers, and what to test by hand

This guide lists every check for the features in `docs/features/`: what runs automatically, what was already run locally, and the manual tests still needed before and after merging. Each block is independent, so the team can split them.

## 1. What CI runs on every pull request (no action needed)

`.github/workflows/ci.yml`:

| Job | What it proves |
|---|---|
| `backend-ci` | ruff, mypy, `check_parity` (frontend and backend contract), the full pytest suite **with the optional libraries installed** (C2PA, watermarks, PDQ, ONNX Runtime), and at least 85 % line coverage |
| `frontend-ci` | `npm test` (node unit tests), TypeScript check and production build |
| `extension-ci`, `telegram-bot-ci` | the extension's and the bot's own test suites |
| `docker-build-verify` | the root `Dockerfile` (the team's current Render image) builds |
| `backend-image-verify` | both backend images (`backend/Dockerfile` for compose, `Dockerfile.render` for `render.yaml`) build, and `/api/v1/health` answers in each |

Open the pull request's **Checks** tab: every job must be green before merging.

## 2. Already verified locally (macOS, Apple silicon, 2–3 Dec 2026)

| Check | Result |
|---|---|
| Backend suite with every optional library, real torch and ffmpeg | 697 passed, 4 skipped (AASIST config and SyncNet weights not downloaded), 91.5 % coverage |
| ruff, mypy, `check_parity` | clean |
| Frontend `npm test`, `tsc`, build (after merging current `main`) | 130 passed, build OK |
| Extension `npm test` / bot `pytest tests/test_units.py` | 186 passed, 5 skipped / 39 passed |
| Full stack with **real models** (`dev.sh`), in Chrome | image: verdict, "Why this verdict", evidence list, face and whole-image heatmaps with the method picker; audio: saliency grid shown and no empty face panel; video (1280 px portrait clip): 24/24 frames with a face, audio checked, face-track and pulse evidence |
| AASIST second audio model on a real clip | runs (weights fetched with `download_models --aasist`) |
| API started exactly as CI's image smoke test (stub models, no Redis) | `/health` ok |
| Locust load script against `scripts/stub_stack.py` (20 users, 30 s) | 493 requests, 0 failures; 429s counted separately |

**Not yet verified:** the Docker image builds themselves (CI does this), SyncNet lip-sync with real weights, Windows, and the hosted Render + Vercel deployment.

## 3. Manual tests still to do

### 3.1 Web app in a browser (about 30 min)

Start the full stack (`functional-ui-models-backend/dev.sh`: `setup` once, then `redis`, `worker`, `api`, `web` in four terminals) and open http://localhost:5173.

| # | Input | Expected |
|---|---|---|
| W1 | A photo with a face | Verdict; "Why this verdict" list; "Independent evidence" opens with 7 checks; heatmaps; **Model** picker switches face ↔ whole image, **Method** picker switches Grad-CAM / Grad-CAM++ / Eigen-CAM |
| W2 | A photo without a face | Note "No face was detected…"; only the whole-image heatmap is offered |
| W3 | A speech clip (WAV/MP3) | Audio saliency grid titled "Which sounds drove the speech score"; **no** face Grad-CAM panel |
| W4 | A video with a clearly visible face (≥ 1280 px wide works; 640 px may find no face) | Progress, then verdict; frames with a face; heatmaps per frame; evidence includes "Face over time" and "Pulse signal (experimental)" |
| W5 | Any result → **Download signed receipt** | A `mad-eye-receipt-<id>.json` file downloads. Check it: `curl -s -X POST localhost:8000/api/v1/receipts/verify -H 'Content-Type: application/json' -d @mad-eye-receipt-<id>.json` → `{"valid": true, …}`. Change `"verdict"` in the file and repeat → `valid: false` |
| W6 | The same file twice | Second result opens instantly; "Technical run details" shows "Reused: identical file, same models" |
| W7 | Keyboard only (Tab / Enter / arrows) | The pickers and the evidence disclosure work without a mouse; focus is visible |
| W8 | DevTools → Console | No errors while doing W1–W7 |

Record each as pass/fail with a screenshot in `docs/gui-testing/`, like the team's existing GUI tests.

### 3.2 API checks with curl (about 15 min)

With the stack running (`API=http://localhost:8000`):

```bash
# Batch: a non-media file fails alone and is never stored; the image still runs
curl -s -F "file=@photo.jpg" -F "file=@notes.txt" $API/api/v1/analyze/batch | python3 -m json.tool
#  → items[1].error = "Unsupported file format. Use an image, audio or video file."

# CORS: a cross-origin frontend may send Authorization (set MML_CORS_ORIGINS=["https://example.org"] first)
curl -s -i -X OPTIONS $API/api/v1/auth/me -H "Origin: https://example.org" \
  -H "Access-Control-Request-Method: GET" -H "Access-Control-Request-Headers: Authorization" | grep -i access-control-allow-headers
#  → contains "authorization"

# Features this server offers
curl -s $API/api/v1/features
```

Link analysis (`POST /analyze/url`) and webhooks are off by default. To test them, set `MML_URL_FETCH_ENABLED=true` / `MML_WEBHOOKS_ENABLED=true` in `backend/.env` and follow the examples in [05-platform.md](05-platform.md); a link to `https://localhost/...` or a private address must be refused.

### 3.3 Optional models (about 20 min, needs internet once)

```bash
cd functional-ui-models-backend/backend
.venv/bin/python -m scripts.download_models --aasist --syncnet --extras-only
# then in backend/.env:  MML_AASIST_ENABLED=true  and  MML_SYNCNET_ENABLED=true ; restart the worker
.venv/bin/python -m pytest tests/test_aasist.py tests/test_lip_sync.py -q -rs
# Remaining skips name the upstream file each still needs (AASIST.conf next to the weights in
# data/weights/aasist/; SyncNet's example.avi for the lip-sync accuracy check).
```

In the web app, an audio result then shows a second row, "Synthetic speech check (second model)", and a talking-head video gets a "Lip-sync" evidence item.

### 3.4 Docker stack on the demo laptop (about 30 min, about 6 GB disk)

Follow CLAUDE.md "Full stack on the laptop": `cp .env.example .env`, set the two secrets, run `download_models` once, then `docker compose -f docker-compose.prod.yml up -d`. Expected: `curl localhost:8080/api/v1/ready` returns 200, and W1–W5 pass on http://localhost:8080. Also run `docker compose -f docker-compose.prod.yml --profile telegram config` to confirm the compose file is valid with the bot profile (there is no Discord profile any more).

### 3.5 Hosted deployment (owner of the Render/Vercel accounts)

Follow [web-backend-render.md](../deployment/web-backend-render.md) and [web-frontend-vercel.md](../deployment/web-frontend-vercel.md). After deploying, on the Vercel URL:
- DevTools → Network: API calls go to the Vercel origin (`/api/v1/...`), not `onrender.com`;
- the page response has `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`;
- sign in, then reload: `/api/v1/auth/me` returns 200;
- analyse a large video (50–100 MB) to find Vercel's proxy limit; if it fails there, note it.

### 3.6 Windows (anyone with a Windows laptop, about 15 min)

```powershell
cd functional-ui-models-backend\backend
python -m venv .venv; .venv\Scripts\pip install -r requirements.txt -r requirements-dev.txt
.venv\Scripts\python -m pytest tests\bench tests\test_model_cards.py -q
```

Expected: no `ModuleNotFoundError: resource`, and all collected tests pass. ffmpeg-based tests skip if ffmpeg is not installed.

### 3.7 Measured accuracy (C1), the biggest open item

The model cards say "not benchmarked" until this is done. With a labelled dataset on disk (folders `real/` and `fake/`):

```bash
cd functional-ui-models-backend/backend
.venv/bin/python -m bench --target image --adapter folder --data ../data/<images> --limit 500 --out ../../docs/benchmarks/<date>-image
.venv/bin/python -m bench --target face  --adapter folder --data ../data/<faces>  --limit 500 --out ../../docs/benchmarks/<date>-face
.venv/bin/python -m bench --target audio --adapter folder --data ../data/<speech> --limit 500 --out ../../docs/benchmarks/<date>-audio
.venv/bin/python -m bench --target pipeline-image --compare-aggregations --data ../data/<faces>   # settles max vs weighted
.venv/bin/python -m scripts.model_cards        # regenerates docs/model-cards and measured.generated.ts
```

Record AUC, EER, latency and peak memory in the presentation's results slide; they replace its placeholders.

### 3.8 Load test (about 10 min)

```bash
cd functional-ui-models-backend/backend
.venv/bin/pip install locust
.venv/bin/python -m scripts.stub_stack --rate-limits --quiet          # terminal 1
.venv/bin/locust -f load/locustfile.py --host http://127.0.0.1:8000 \
  --headless -u 50 -r 10 -t 90s --csv ../../docs/benchmarks/<date>-load/run   # terminal 2
```

Expected: the failure column is 0; 429 and 503 appear as separate rows (rate limiting and queue protection working). Commit the CSVs with a short `report.md`.

### 3.9 EQA for the new endpoints

The team's EQA documents (`docs/eqa-analysis/`) cover the earlier features. Add classes for:
- **batch:** 0 files, 1, `MML_BATCH_MAX`, `MML_BATCH_MAX + 1` (422); mixed kinds; an empty file; a non-media file; an over-cap file;
- **receipts:** a valid receipt; one field edited; a body over 64 KB (413); something that is not a receipt;
- **heatmaps:** `?method=` each valid value plus an invalid one (422, "Unknown explanation method…"); `?target=image` on a video (404, "No explanation is available for this analysis.");
- **video faces:** face smaller than the detector's minimum (the 640 px case: "No face was detected"); one face; two faces.
