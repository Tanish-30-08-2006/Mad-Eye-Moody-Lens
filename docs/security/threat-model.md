# Threat model: Mad-Eye Moody Lens

H2 deliverable 1 (`docs/features/08-quality-security.md`). STRIDE per component, as built on 2026-11-18. Every control names the code that implements it and the test that holds it in place. Residual risks are listed openly: this is a coursework deployment on one laptop (optionally Render/Vercel), not a hardened service.

**STRIDE:**
- **S**poofing
- **T**ampering
- **R**epudiation
- **I**nformation disclosure
- **D**enial of service
- **E**levation of privilege

## 1. System and trust boundaries

```
 user's browser / extension / Telegram ──(1)──▶ nginx :8080 ──▶ API (FastAPI, 1 process, no models)
                                                                   │   upload validation, rate limits,
                                                                   │   result cache lookup, SSE
                                                                   ▼
                                                    Redis (queues, job state, rate windows, cache keys)
                                                                   │
                                     ┌─────────────────────────────┴───────────────┐
                              (2) worker-fast                                 worker-video
                     image/audio models, forensics,                      face + audio models,
                     CAMs, AudioSeal, C2PA                                ffmpeg frames, CAMs
                                     └──────────────┬──────────────────────────────┘
                                                    ▼
                                  PostgreSQL (results, 7 days) + storage (uploads ≤ task, maps 7 days)
```

**Boundaries:**
1. Internet → API: everything a client sends is untrusted (file bytes, names, MIME type, headers, IDs).
2. API → worker: uploads cross as files under random keys. Workers **parse untrusted media**: Pillow, ffmpeg/ffprobe, libsndfile, c2pa-rs, OpenCV.
3. Web page → browser extension: content scripts run inside pages the user visits.
4. Model files → workers: weights are code-adjacent (pickle), loaded once at start.

**Assets:**
- the user's media (never kept beyond the task);
- results (7 days);
- the user's identity, which must stay unlinkable (no IPs, no file names);
- API keys;
- model integrity (a swapped model silently flips verdicts);
- availability of the single laptop.

## 2. Upload path (API)

| | Threat | Controls (code · test) | Residual |
|---|---|---|---|
| S | A client claims a higher-limit identity | API keys compared in constant time with `hmac.compare_digest`, no early exit (`core/ratelimit.py: valid_api_key` · `test_bugfixes.py::test_api_keys_are_compared_in_constant_time`). The client IP comes from a trusted proxy header only (`MML_CLIENT_IP_HEADER`). | Static key list; no rotation or revocation API until E3 |
| T | A file disguised as another type; malformed containers | Order: size cap streamed (413) → magic-byte sniff, name and MIME ignored (415) → deep check with Pillow `verify` + pixel cap and ffprobe caps (422) (`core/uploads.py`) | `verify()` doesn't decode pixels; corrupt data is caught in the worker (next row) |
| T | Corrupt pixel data passes validation and crashes the worker | The worker maps decode errors to 422 "Could not decode the image." (`services/pipelines.py: run_image` · `test_bugfixes.py::test_jpeg_with_corrupt_image_data_is_422_not_500`, `test_fuzz_uploads.py`) | |
| R | No audit of who analysed what | **By design** (privacy): only an HMAC of the IP for the rate window and an anonymous request id | None |
| I | Media, file names, EXIF or IPs leak into storage or logs | Random storage keys; the upload is deleted when the task ends; EXIF reduced to flags in worker memory; the D2 cache stores `HMAC(secret, file hash)` → id only (`services/cache.py` · `test_evidence_api.py::test_no_prompt_exif_or_file_name_is_stored`, `test_cache.py::test_redis_holds_only_an_hmac_and_an_id`) | Model ids, scores and timestamps are kept for 7 days |
| I | Traces leak media details (E7) | Tracing is off unless `MML_OTEL_ENDPOINT` is set. Span attributes pass an allow-list of keys and scalar types, so a file name, IP or URL is dropped, never sent; routes are templates (`core/tracing.py` · `test_tracing.py`: an attribute scan for the file name and IP, plus a real OTLP payload check) | |
| I | Error messages expose internals | Expected errors are `{"error": plain text}`; unexpected → "Internal error during analysis." (`main.py` · `test_route_fuzz.py`, `test_fuzz_uploads.py`: no tracebacks, contract bodies) | |
| D | Upload bombs | Streamed size caps; pixel cap; **decompression ratio** > 2000:1 on decodes ≥ 32 MB refused; video > 240 fps refused; duration and 4K caps in either orientation (`core/uploads.py` · `test_abuse.py`, `test_bugfixes.py`) | |
| D | Request floods; queue exhaustion | Per-bucket rate limits (fast, video, poll; HMAC-keyed); queue-depth admission (503); **anonymous video shed** at 60 % depth (`services/dispatch.py` · `test_abuse.py`) | One API process (rule 7): a flood of slow uploads still ties up the event loop. nginx timeouts are the backstop |
| D | Server-Sent Event streams exhaust pool threads | Soft cap `MML_SSE_MAX_STREAMS` (503 → client polls); 900 s cap; the stream owns its slot, so an early disconnect can't leak it (`services/events.py` · `test_events.py`, `test_bugfixes.py::test_unstarted_event_stream_does_not_leak_a_slot`) | Soft cap: a burst can overshoot by a stream or two |
| S/I/E | **SSRF through `POST /analyze/url` (E4):** a "link" makes the server read Redis, PostgreSQL, a cloud metadata address or a machine on the local network | Off unless `MML_URL_FETCH_ENABLED`. HTTPS on port 443 only; no credentials in the URL. Every address the host resolves to must be globally routable (loopback, private, link-local, CGNAT, IPv4-mapped IPv6 and multicast refused), and the socket connects to that checked address (no second DNS answer, so no rebinding) while TLS verifies the host name. Redirects are followed by hand, at most 2, each re-checked. Connect and overall timeouts, a streamed size cap, then the same 415/422 checks as uploads. Errors never echo the URL, and it is never logged or stored (`core/fetch.py` · `test_fetch.py`, 44 cases; `test_batch_url.py`) | A public host can still serve hostile media: it meets the same parser hardening as uploads (§3). The `url` rate bucket (10 per 10 min) limits the server being used as a download proxy |
| D | Batches multiply work (E4) | At most `MML_BATCH_MAX` files; each item costs one slot in its own rate-limit bucket and must pass its queue's admission check before anything is stored; nginx caps the request body (`api/routes.py: analyze_batch` · `test_batch_url.py`) | |
| E | Path traversal through IDs or storage keys | IDs parsed as UUIDs (404 otherwise); storage keys are server-generated and resolved under the root (`core/storage.py: LocalStorage._path`) · `test_route_fuzz.py` sends `../../etc/passwd` and `%2e%2e%2f` to every route | |

## 3. Workers parsing untrusted media

| | Threat | Controls (code · test) | Residual |
|---|---|---|---|
| T/E | Memory-corruption bugs in native parsers (Pillow, ffmpeg, libsndfile, c2pa-rs, OpenCV) | Containers run as non-root (`uid 10001`), `read_only` root filesystem, tmpfs scratch, `no-new-privileges`, `cap_drop: [ALL]`, memory limits per worker (`docker-compose.prod.yml`); dependencies pinned; `pip-audit` + `trivy` scans (`security.yml`) | **No seccomp profile or sandbox around parsers** (`cap_drop: [ALL]` since round 5). A parser RCE gets the worker's privileges (model files, Redis, DB credentials). Main residual risk; see §8 |
| D | ffmpeg/ffprobe asked to allocate gigabytes or spin forever | Hard timeouts on every call; **`-max_alloc 256 MB`** per allocation and a decoder thread cap on every ffmpeg/ffprobe run; fails closed (`preprocessing/media.py: hardening_args` · `test_security_hardening.py`) | `-max_alloc` caps single allocations, not the total; the container memory limit is the total cap |
| D | A slow or huge analysis blocks the fast queue | Celery soft/hard time limits; forensics time budget (8 s); audio saliency budget (6 s); Score-CAM opt-in and never on video (`config.py`) | |
| I | Metadata with personal data (GPS, serials, prompts, signer names) reaches results | Extractors return derived flags only; the C2PA title and signer common name are dropped (`forensics/metadata.py`, `c2pa_check.py` · `test_forensics.py`, `test_c2pa.py`) | The C2PA *organisation* name is shown (needed to judge trust) |
| T | A swapped or poisoned model flips verdicts | `trust_remote_code=False`; pinned HF revisions; SHA-256 on the face weights and the AudioSeal detector (both are pickle); label-map self-check refuses unmappable or inverted models; workers run `HF_HUB_OFFLINE=1` (`detectors/*`, `forensics/watermark_audio.py` · `test_real_face_model.py`, `test_watermark.py::test_sha256_mismatch_refuses_to_load`) | Pins are optional settings: an unpinned production deployment still loads whatever is cached |
| S | Forged provenance (C2PA) or watermarks | C2PA is validated cryptographically; issuer trust only via the configured trust list; a broken manifest is reported as tampering. Evidence changes the verdict **only** under `provenance_override` (`forensics/c2pa_check.py`, `services/verdict.py` · `test_c2pa.py`, `test_summary.py`) | Watermarks can be stripped (documented as "absence means nothing") |

## 4. Results, explanations and storage

| | Threat | Controls | Residual |
|---|---|---|---|
| I | Explanations or forensic layers reconstruct the image | Maps are 224×224 greyscale attention or ≤ 32×32 grids of block statistics; audio saliency is a 6×4 grid; never pixels or samples (`test_evidence_api.py::test_layers_hold_no_pixels`, `test_explain.py`) | |
| I | Guessing analysis IDs | 128-bit random UUIDs; 7-day expiry; purge job | Anyone holding an ID can read its result for 7 days (no auth until E3) |
| T | Stale cache serves a result computed with other models | The cache fingerprint covers model pins, backend, pipeline version, bands, policy and extractors (`services/cache.py` · `test_cache.py::test_config_changes_invalidate`) | API and worker settings must match (deploy them together) |
| T/S | A shared report (B4) is edited, e.g. its verdict flipped, or a receipt is forged | Receipts are HMAC-SHA256 over canonical JSON of every field, including `algorithm` and `key_id`; constant-time comparison; unknown fields refused; the receipt key is separate from the rate-limit secret. The browser and `mml verify` also compare the report's visible result with its receipt, which catches a genuine receipt next to an edited verdict (`services/receipts.py` · `test_receipts.py`, `lib/report.test.ts`, `sdk/tests/test_cli.py`) | Only this server can verify (HMAC, not a public-key signature). The file's SHA-256 is not signed: the server never learns it (privacy) |
| D | Huge or malformed bodies sent to `POST /receipts/verify` | Body read as a stream and refused past 64 KB (413) before parsing; anything else answers `valid: false`; the poll rate-limit bucket applies (`api/routes.py: verify_receipt` · `test_receipts.py`) | |
| I | Face tracks (A7) reveal who is in a video | Tracks hold boxes, times and scores only, like the Grad-CAM metadata; no crops or identity embeddings (`forensics/temporal.py` · `test_temporal.py`) | |

## 5. Browser extension (MV3 service worker)

| | Threat | Controls | Residual |
|---|---|---|---|
| E | A content script (which processes page-controlled DOM) is abused to change settings, start tab capture or read history | **`MESSAGE_ACCESS`**: every handled message is classified, and web-page contexts may send only 9 read/scan messages. Everything else requires an extension-page sender. A test fails if a new handler is unclassified (`browser-extension/backend/background.js` · `tests/background.test.mjs`, 4 tests) | G1: a contract test fails if `content.js` sends anything but a "page" message, and `audio-alert.js` sends nothing (`browser-extension/tests/worker-integration.test.mjs`). The extension CSP is `script-src 'self'; object-src 'none'; base-uri 'none'` (`manifest.json`; no `connect-src`, which would also block the worker's provider fetches) |
| I | API keys leak to pages | Key and config messages are extension-only (`MESSAGE_ACCESS`) | G1 settings page: key fields are write-only (a saved key shows as "saved"; an empty field keeps it), and `GET_MOODYLENS_SERVER_CONFIG` returns `apiKeySet`, never the key (`tests/ui.test.mjs`, `tests/worker-integration.test.mjs`). The page still receives the ZeroTrue and custom keys from `GET_AUDIO_CONFIG` / `GET_CUSTOM_PROVIDER_CONFIG` (extension-only) without displaying them; dropping them from those answers is a worker change |
| I | Private video URLs sent to a third-party provider | Private and loopback URLs are never sent to BitMind (`test: private video URLs are never sent to BitMind`) | Third-party providers (BitMind, ZeroTrue) receive media by the user's choice; disclosed in settings |
| T | The live audio stream goes off-machine | The audio server URL must be loopback (`validateAudioServerUrl`) | |
| I | Captured tab audio is kept | G1 offscreen page: audio exists only in its memory (a 30 s ring and the current recording) and in messages to the worker; nothing is written to storage. A page cannot inject a "finished recording" (`PLAYBACK_CAPTURE_FINISHED` is extension-only; `tests/worker-integration.test.mjs`) | Deep analysis sends the clip to the engine the user chose (local model, ZeroTrue or the team server) |
| T | Page text (titles, URLs, provider explanations) injects markup into extension pages or overlays | All G1 UI builds DOM with `textContent` (`el()`), never `innerHTML`; tests render hostile titles, explanations and reasons and assert no element is created (`tests/ui.test.mjs`, `tests/content.test.mjs`) | |

## 6. Telegram bot and Reddit extension

| | Threat | Controls | Residual |
|---|---|---|---|
| S | Anyone uses the bot | Optional `BOT_ALLOWED_CHAT_IDS`; the bot uses its own API key for higher limits | Group mode (G3) would process other people's media: needs an opt-in and a `/privacy` notice |
| I | The Reddit extension retains scanned media for `explain` | Retained only while an explain-capable brain is active; `/jobs/{id}/explain` returns 410 after expiry and **501** when the brain can't explain (its documented contract) | |

## 7. Supply chain and CI

**Controls:**
- dependencies pinned (Python ranges plus exact pins for evidence libraries; exact npm dev tooling);
- weights pinned by revision or SHA-256;
- `requirements-evidence.txt` installed with `--no-deps`, so `opencv-python` 5.x can't slip back in;
- **blocking:** ruff, mypy (whole app, 0 errors), bandit (0 findings, reviewed exceptions annotated `# nosec <id> - <reason>`), 85 % coverage;
- **advisory:** pip-audit and npm audit (known CVEs), gitleaks (secrets), semgrep (rule packs), trivy (filesystem: CVEs, misconfigurations); an SPDX **SBOM** (syft via `anchore/sbom-action`) is produced on every run (`.github/workflows/security.yml`).

**Residual:** the advisory jobs become gates after the team triages their first results. Branch protection on `main` must be enabled in the GitHub settings; it is not in code.

## 8. Top residual risks, ranked

1. **Native parser exploits in workers** (§3). Next steps:
   - a seccomp profile on worker containers (`no-new-privileges` and, since round 5, `cap_drop: [ALL]` are set);
   - separate DB credentials for workers (insert-only);
   - consider running ffprobe in the worker only, not the API.
2. **No authentication** on results and explanations beyond unguessable IDs; static API keys (E3).
3. **One API process:** a slow-loris-style upload flood (nginx timeouts are the only backstop).
4. **Advisory scanners** are not yet gates.
5. **Extension UI (G1) tested without a real browser:** the pages, content scripts and offscreen audio are covered by unit, contract and integration tests against the real worker, and end to end against the stub API. No Playwright run in Chrome yet, so Chrome-only behaviour (side-panel gesture rules, tab capture, the worklet) is untested by automation.
