# Area E: Backend platform features

These turn a single-user demo API into a multi-client service. Every endpoint below is **additive** under `/api/v1` (CLAUDE.md contract rules). Each needs `check_parity` to pass, plus a test per new status code.

---

## E1. Live progress over Server-Sent Events

| | |
|---|---|
| Priority | **Should** |
| Effort | S (1 week) |
| Estimated lines | backend 400 · frontend 400 · tests 500 → **~1.3k** |

**What it does.** `GET /api/v1/jobs/{id}/events` (`text/event-stream`) pushes `progress`, `stage` and finally `result` events, so clients stop polling every 2 s.

**Design**
- Workers already write job state. They also `PUBLISH job:<id>` on Redis, and the API subscribes per stream.
- Polling `/jobs/{id}` stays the contract and the fallback. The Chrome extension's service worker keeps polling, because Manifest V3 workers can't hold long connections reliably.
- Uses the same `poll` rate-limit bucket, counted once per connection.
- Nginx (laptop): `proxy_buffering off` on this location. Render supports streaming responses.

**Tests**
- With fakeredis pub/sub: event order is `queued → running(progress…) → done`.
- A client disconnect frees the subscription.
- Progress semantics (CLAUDE.md rule 6) hold in the stream.

---

## E2. Webhooks for job completion

| | |
|---|---|
| Priority | **Could** |
| Effort | S (1 week) |
| Estimated lines | backend 700 · tests 600 → **~1.3k** |

**What it does.** `POST /analyze/video` accepts an optional `callback_url`, for API-key clients only. On completion a worker POSTs the job result to that URL with an `X-MML-Signature: sha256=<HMAC>` header, using a per-key secret.

**Security**
- **SSRF-safe delivery** (shared with E4):
  - HTTPS only;
  - resolve DNS once and refuse private, loopback and link-local ranges;
  - no redirects;
  - 5 s timeout;
  - 3 retries with backoff, on the `maintenance` queue.
- The payload is the result JSON, which never contains media.

**Status: built** (API 1.5).
- **Contract.** `POST /analyze/video` takes an optional `callback_url` form field. Refusals:
  - 403 without a valid `X-API-Key`;
  - 422 when `MML_WEBHOOKS_ENABLED` is off (the default);
  - 422/403 for a non-https or non-public address, checked by DNS before the upload is stored.

  `GET /webhooks/secret` returns the caller's signing secret; `GET /features` reports `webhooks`.
- **Delivery.** `mml.deliver_webhook` runs on `maintenance` once the job is final (`done` or `failed`), including a cached result. It POSTs the `JobStatus` JSON with four headers:
  - `X-MML-Event` (`job.done` | `job.failed`);
  - `X-MML-Delivery` (the same on every retry);
  - `X-MML-Timestamp`;
  - `X-MML-Signature: sha256=HMAC(secret, timestamp + "." + body)`.

  `app/core/fetch.post` uses the same connection rules as E4: HTTPS, every address public, pinned connection. It also adds two of its own:
  - **no redirects** (a 3xx is a failure);
  - one 5 s timeout, and the reply is read up to 64 KB and dropped.

  DNS is checked again at delivery. A private answer then is refused and not retried. Other failures retry after `MML_WEBHOOK_RETRY_COUNTDOWNS` (10, 60, 300 s).
- **Keys.** Secret = `HMAC(master, "mml-webhook|" + key_id)`. `key_id` is the rate limiter's HMAC of the key, so the raw key never leaves the API. The master is `MML_WEBHOOK_SECRET`, or else it is derived from `MML_CLIENT_HASH_SECRET` under its own label.
- **Privacy.** The URL lives only in Celery task messages: never in PostgreSQL, a log, a metric label or a trace (tested by scanning the DB and Redis).
- **Deviations, and why:**
  - The timestamp is signed with the body, so receivers can refuse replays (`tolerance_s`, 300 s).
  - Webhooks are for video jobs only, as designed; batch and link jobs don't take a callback.
- **Clients.** The SDK has `start_video(..., callback_url=)`, `webhook_secret()` and `mml_sdk.webhooks.parse_webhook`. The SDK contract test checks that it verifies exactly what the server signs.
- **Tests.** `tests/test_webhooks.py` (21 tests) and `sdk/tests/test_webhooks.py`.

---

## E3. Accounts, API-key management and quotas

**Status: not included.** Sign-in, roles and sessions come from the team's OAuth / RBAC work (`app/api/auth_routes.py`, `app/core/auth.py`). API keys are the static `MML_API_KEYS`; a wrong key gets 401, never anonymous service.

## E4. Batch analysis and URL analysis

| | |
|---|---|
| Priority | **Should** |
| Effort | M–L (2–3 person-weeks) |
| Estimated lines | backend 1,500 · frontend 1,200 · tests 1,300 → **~4k** |

**What it does**
- `POST /analyze/batch`:
  - up to N files (`MML_BATCH_MAX=10`);
  - returns `{batch_id, items: [{job_id}]}`;
  - `GET /batches/{id}` aggregates progress;
  - image and audio items run on the fast queue and video on the video queue;
  - queue-depth admission control (`ensure_capacity`) applies per item.
- `POST /analyze/url {url}`: the server fetches public media (a news image or a direct MP4 link) with the **SSRF-safe fetcher**:
  - HTTPS only;
  - DNS pinning and private-range refusal;
  - redirect limit 0–2, re-checked per hop;
  - size cap streamed (413);
  - content sniffing (415), as uploads.
- The Reddit extension already has `/detect-url`. Share the fetcher module with it.

**Privacy.** The URL is not stored, only its hash, for D2 caching. Fetched bytes follow the upload lifecycle (deleted when the task ends).

**Status: built.**
- **Batch.** `POST /analyze/batch` takes up to `MML_BATCH_MAX` (10) files, repeating the contract's `file` field, and returns `202 BatchStatus`. `GET /batches/{id}` reads every item's job live.
  - Kinds are sniffed from the bytes. Each item costs one slot in its own rate-limit bucket (`check_rate_limit(..., cost)`) and must pass its queue's admission check before anything is stored.
  - A file refused at upload fails alone, with its message.
  - Redis keeps `batch:<id>` → kinds, job ids and messages for 24 h; no file names (match by `index`).
- **Image and audio jobs.** The new task `mml.analyze_fast_job` runs the same pipeline on `inference.fast` and reports to the job row. `tasks._run_job` now holds the lifecycle shared with video. Fast jobs have `stage: null`; video progress semantics are unchanged.
- **URL.** `POST /analyze/url {url, media_type?}` returns `202 JobStatus` for any kind. It is off unless `MML_URL_FETCH_ENABLED` (on in the laptop `.env.example`), and has its own `url` rate bucket.
  - The fetcher (`app/core/fetch.py`, standard library only) accepts HTTPS on 443 only and no credentials in the URL.
  - Every address the host resolves to must be public, and the connection is pinned to the checked address, with TLS verifying the host name.
  - At most 2 redirects, each re-checked; connect and overall timeouts; a streamed size cap.
  - Then the same 415/422 checks as uploads.
  - The URL is never stored, logged or traced, and error messages never echo it.
- **Features.** `GET /features` reports `{api_version, url_analysis, batch_max, aggregation, max_mb}`. The web app shows "Analyse a link" only when `url_analysis` is true, and the CLI sizes its batches from `batch_max`.
- **Clients.** The web app has a link field. The SDK adds `start_url` / `analyze_url`, `start_batch` / `batch` / `wait_batch` and `features`. `mml check https://…` analyses a link, and `mml batch` uses the batch API (one by one on older servers).
- **Deviations, and why:**
  - **The URL isn't hashed either.** D2 already caches by the downloaded bytes' hash, so a URL hash adds nothing.
  - **Not shared with the Reddit extension's `/detect-url`.** That route downloads Reddit pages with yt-dlp, which is a different job. Switching its direct-media path to `core/fetch.py` is a change for its owner.
  - **A batch is a Redis record, not a table.** It is only a grouping of ordinary jobs, which keep their PostgreSQL rows. If Redis is flushed, the batch view goes, but every job stays pollable.

---

## E5. Known-fake matching with perceptual hashes (PDQ / vPDQ)

| | |
|---|---|
| Priority | **Could** (high "wow" value) |
| Effort | M (2 person-weeks) |
| Estimated lines | backend 1,400 · frontend 900 · tests 1,000 → **~3.3k** |
| New dependencies | `pdqhash` (Python bindings to Meta's PDQ; the bindings are MIT, the PDQ source has its own licence, so check it) [1]. Video: vPDQ (frame-level PDQ) from Meta's ThreatExchange [1] |

**What it does**
- Computes a 256-bit PDQ hash per image, and per sampled frame for video.
- Compares against a table of **hashes of media already confirmed fake** (Hamming distance ≤ 31 is the usual PDQ match threshold; tune it with C1).
- A match is an `evidence` entry with `kind="known_match"` and `strength=strong`: "This image matches media previously confirmed as manipulated."
- **Curation:** admins confirm candidates from user reports or from verdicts above 0.95 plus a human check.
- **Privacy:**
  - only the 256-bit hashes are stored, which cannot reconstruct the image;
  - only for media confirmed fake;
  - never hashes of arbitrary user uploads.
  Document this in the privacy policy.
- **Similarity search.** A brute-force Hamming scan is fine up to ~10⁵ hashes. Beyond that, use a BK-tree or multi-index hashing (pure Python, ~300 lines).

**Why.** Fakes go viral as near-duplicates (re-crops and re-encodes). Perceptual hashing catches the 2nd to 10,000th copy that a classifier might score inconsistently.

**Status: built** (API 1.7).
- **Code.**
  - `app/forensics/known_match.py`: the `known_match` extractor, first in `MML_FORENSICS_ENABLED`.
  - `app/services/known_fakes.py`: the list, the hex format, Hamming distance, and the worker index (reloaded every `MML_KNOWN_FAKES_REFRESH_S`).
  - Migration 0005 (`known_fakes`): hashes, an operator's note, source, `removed_at`.
- **Matching:**
  - Images: one PDQ hash, matched at distance ≤ `MML_KNOWN_MATCH_THRESHOLD` (31).
  - Videos (vPDQ-style): 16 sampled frames; a match needs ≥ 3 frames matching the same entry. Image and video entries can match each other.
  - PDQ quality < 50 gives "too little detail", never a match.
  - A match produces `known_match` / strong / fake, which `MML_EVIDENCE_POLICY=provenance_override` turns into `likely_fake`.
  - No match is neutral: "proves nothing on its own". An empty list adds no finding at all.
- **Curation:** `python -m scripts.known_fakes import | add-file | list | remove`, run by an operator. There are no HTTP routes for the list.
- **Privacy.** An upload's hash is computed, compared and discarded. A test scans every table and Redis for it. Hashes are never returned by the API. The About page says so.
- **Deviations, and why:**
  - **No user "report" queue or auto-candidates from verdicts above 0.95.** Either would mean keeping hashes of unconfirmed user uploads, which the privacy rule forbids. Admins add confirmed media themselves.
  - **Brute-force scan,** fine to ~10⁵ hashes, as the design allows.
- **Dependency.** `pdqhash==0.2.8` (MIT bindings) in `requirements-evidence.txt`. The PDQ C++ source it compiles comes from ThreatExchange, whose licence must be verified before redistributing an image.
- **Tests.** `tests/test_known_fakes.py` covers:
  - the format, and PDQ surviving resize + JPEG while telling different media apart;
  - flat media, and the extractor on images and real ffmpeg videos;
  - index refresh, the override policy, upload hashes never stored;
  - the operator script (import, file, list, remove).

---

## E6. Privacy-preserving daily analytics

| | |
|---|---|
| Priority | **Could** |
| Effort | S (1 week) |
| Estimated lines | backend 700 · frontend 300 · tests 500 → **~1.5k** |

**What it does**
- Daily aggregate analytics: counts per media type, verdict distribution and latency percentiles. **No per-user rows, no IPs.**

**Status: built.**
- **Analytics:**
  - Workers add latency buckets to C5's day counters.
  - The hourly maintenance sweep rolls yesterday and today into `daily_stats` (migration 0004): one row per (day, media type) holding counts, the verdict split and latency buckets. Re-runs overwrite rather than double-count.
  - Rows are kept `MML_ANALYTICS_RETENTION_DAYS` (400), so they outlive Redis's 35 days.
  - `analytics.daily()` reports p50/p95 as bucket upper edges, which is honest about the resolution.
- **Not included:** an audit log of administrative actions, because there are no administrative HTTP routes.
- **Tests:** `tests/test_analytics.py`.

---

## E7. Observability: tracing, dashboards, alerts

| | |
|---|---|
| Priority | **Should** |
| Effort | S–M (1.5 weeks) |
| Estimated lines | code 600 · tests 300 → **~0.9k** (dashboards are JSON config; don't count them as code) |

**What it does**
- OpenTelemetry traces API → Celery → worker (`MML_OTEL_ENDPOINT` already exists in config):
  - spans for upload validation, queue wait, model inference, extractors and explanation;
  - **attributes never include file names or IPs**.
- Grafana dashboards: latency per stage, queue depth, worker RSS against the memory limit, uncertain rate (C5).
- Alert rules: worker heartbeat missing more than 60 s; queue depth above 80 % of `MML_MAX_QUEUE_DEPTH`; 5xx rate.
- On the laptop: optional `--profile observability` in compose (Prometheus + Grafana + Tempo; check the RAM). On Render: send to a free hosted OTLP backend.

---

## E8. Abuse protection

| | |
|---|---|
| Priority | **Should** for a public deployment |
| Effort | S (1 week) |
| Estimated lines | backend 500 · frontend 100 · tests 400 → **~1k** |

**What it does**
- Tiered limits: anonymous < signed-in < API key.
- Global circuit breaker: when queue depth is high, anonymous video uploads get 503 first.
- Upload-bomb guards: decompression ratio limits for PNG, and frame-count caps in ffprobe (partly present).
- Optional privacy-friendly challenge (e.g. a proof-of-work token) **instead of** a third-party CAPTCHA, which would leak user data.

## Sources

1. PDQ / TMK+PDQF evaluation: https://ar5iv.labs.arxiv.org/html/1912.07745 · ThreatExchange: https://github.com/facebook/ThreatExchange · `pdqhash`: https://pypi.org/project/pdqhash/
