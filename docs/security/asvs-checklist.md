# OWASP ASVS 4.0.3, Level 2: status

H2 deliverable 2 (`docs/features/08-quality-security.md`). These are the requirements that apply to this system: an analysis API that also works anonymously, Celery workers parsing untrusted media, an MV3 browser extension and a Telegram bot. Sign-in (Google OAuth 2.0 + JWT) and roles are the team's own work on `main` (`app/api/auth_routes.py`, `app/core/auth.py`) and are reviewed in `functional-ui-models-backend/TESTING_REPORT_RBAC_OAUTH.txt`, not in this checklist; V2, V3 and most of V4 are therefore out of scope here.

The companion threat model is `threat-model.md`.

**Status values:**
- **Met:** implemented, with the evidence named.
- **Partial:** implemented with a stated gap.
- **Gap:** not done.
- **N/A:** doesn't apply yet.

## V1 Architecture

| ID | Requirement (short) | Status | Evidence |
|---|---|---|---|
| 1.1.6 | Centralised, reusable security controls | Met | One upload validator (`core/uploads.py`), one rate limiter (`core/ratelimit.py`), one error contract (`main.py`) |
| 1.4.1 | Trusted enforcement points for access control | Partial | Server-side rate limits and capacity are enforced; user roles come from the team's RBAC work (out of scope here) |
| 1.5.2 | Untrusted data is never deserialised unsafely | Met | Celery uses JSON; results are JSON; model checkpoints (pickle) load only after SHA-256 pins (face, AudioSeal) and with `HF_HUB_OFFLINE=1` |
| 1.14.1 | Components separated by trust level | Met | The API never imports torch or parsers' models; untrusted media is parsed only in worker containers (CLAUDE.md rule 1) |
| 1.14.6 | No unsupported or insecure client-side tech | Met | No Flash/Java; the extension is MV3 with no remote code |

## V5 Validation, sanitisation and encoding

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 5.1.1 | Defences against HTTP parameter pollution | Met | Typed FastAPI parameters; IDs parsed as UUIDs; `?method=`/`?target=` validated against allow-lists (422) · `test_explain.py` |
| 5.1.3 | All input validated (allow-lists) | Met | Upload type by magic bytes against allow-lists (415); deep checks (422) · `test_api.py`, `test_security_hardening.py` |
| 5.1.4 | Structured data strongly typed and validated | Met | Pydantic schemas for every response; `check_parity` keeps the frontend types in step |
| 5.2.6 | Protection against SSRF | Met | Link analysis (E4, off unless `MML_URL_FETCH_ENABLED`) and webhooks (E2) go through `core/fetch.py`: HTTPS on 443 only, every resolved address must be public, the connection is pinned to the checked address, redirects re-checked (none for webhooks), size and time caps · `test_fetch.py`, `test_webhooks.py` |
| 5.3.3 | Output encoding against XSS | Met | React escapes by default; no `dangerouslySetInnerHTML`; error and summary strings are plain text by design |
| 5.3.8 | Protection against OS command injection | Met | ffmpeg/ffprobe take fixed argv lists, no shell; paths are server-generated |
| 5.5.1–5.5.3 | Safe deserialisation | Met | JSON only between API, Redis and workers; no `pickle` of user data |

## V7 Error handling and logging

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 7.1.1 | No credentials or session data in logs | Met | No IPs (HMAC only), no file names, no EXIF/prompts · `test_evidence_api.py::test_no_prompt_exif_or_file_name_is_stored` (DB, storage and logs) |
| 7.1.2 | No other sensitive data in logs | Met | As above; the C2PA signer common name is dropped |
| 7.4.1 | Generic error message on unexpected errors, with an id for support | Met | "Internal error during analysis." plus `X-Request-ID`; no stack traces · `test_api.py`, `test_security_hardening.py` |
| 7.3.1 | Log injection prevented | Met | structlog key/value (JSON in production); user strings aren't interpolated into log messages |

## V8 Data protection

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 8.2.1 | Anti-caching headers for sensitive data | Partial | SSE sends `Cache-Control: no-cache`; JSON results don't set `no-store` (they hold no personal data) |
| 8.3.1 | Sensitive data not in URL parameters | Met | Uploads in the multipart body; IDs are random; no PII anywhere |
| 8.3.4 | Sensitive data identified and retention defined | Met | Media deleted when the task ends; results 7 days; jobs 24 h; purge job · `test_evidence_api.py::test_purge_removes_forensic_layers`, `test_explain.py` |
| 8.3.6 | Sensitive data cleared from memory/disk when no longer needed | Met | Temp WAVs and decoded files deleted at once (`load_audio_16k`); the upload is deleted in `finally` |

## V9 Communications

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 9.1.1 | TLS for all client connections | Partial | Laptop demo binds to `127.0.0.1:8080` (no TLS needed on loopback); the hosted option relies on Render/Vercel TLS |
| 9.2.1 | TLS for server-side connections | N/A | Workers make no outbound calls (offline models) |

## V10 Malicious code

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 10.3.2 | No unauthorised code loading or updates | Met | `trust_remote_code=False`; pinned revisions; SHA-256 pins; the AudioSeal/torch `torch.compile` path is disabled in containers (no toolchain, `NO_TORCH_COMPILE=1`) |
| 10.2.x | No backdoors, time bombs or data collection | Met | Code review; nothing phones home (the SynthID link was deliberately left out) |

## V12 Files and resources

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 12.1.1 | Large files can't exhaust storage or a DoS | Met | Streamed per-type size caps (413) |
| 12.1.2 | Compressed files checked for decompression bombs | Met | Pillow pixel cap; RGB-equivalent decode ratio ≤ 2000:1 for decodes ≥ 32 MB; ffmpeg `-max_alloc`; fps and duration caps · `test_abuse.py`, `test_security_hardening.py` |
| 12.1.3 | Per-user size quota | Partial | Per-client rate limits; per-key quotas need E3 |
| 12.2.1 | Untrusted files validated by content | Met | Magic bytes, not name or MIME · `test_api.py`, `test_batch_url.py` |
| 12.3.1 | User file names not used for storage paths | Met | Random `uploads/<uuid>` keys; names never stored |
| 12.3.2 | Path traversal prevented | Met | `LocalStorage._path` resolves under the root; route ids are validated before any storage access |
| 12.4.1 | Untrusted files stored outside the web root | Met | Docker volume, never served by nginx |
| 12.5.2 | Untrusted files not executed | Met | Files are only decoded by parsers; nothing is executed |

## V13 API

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 13.1.3 | API URLs don't expose sensitive data | Met | Random IDs only |
| 13.1.4 | Authorisation decisions at both URI and resource level | Partial | Role checks are the team's RBAC work; `/metrics` and docs are hidden by nginx and settings |
| 13.2.1 | Only allowed HTTP methods enabled | Met | FastAPI route table; CORS allows only GET, POST and DELETE |
| 13.2.5 | Content type of requests validated | Met | Uploads are content-sniffed; JSON bodies are typed |
| 13.2.6 | Responses carry a correct content type | Met | JSON / `text/event-stream`; `X-Content-Type-Options: nosniff` (`test_health_and_headers`) |

## V14 Configuration

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 14.1.1 | Build and deploy processes are repeatable and secure | Met | One backend image, built and smoke-tested in CI (`ci.yml` `backend-image-verify`); pinned dependencies |
| 14.2.1 | Components up to date, no known vulnerabilities | Partial | `pip-audit` and `npm audit` run in the team's `security-audit.yml` as **advisory** jobs |
| 14.2.4 | SBOM / third-party component inventory | Gap | No SBOM is generated yet; `requirements*.txt` and `package-lock.json` are the inventory |
| 14.4.3 | Content-Security-Policy | Met | **Web app:** a strict CSP in `frontend/nginx.conf` (laptop) and the same headers in `frontend/vercel.json` (hosted): `default-src 'self'`, `script-src 'self'`, `frame-ancestors 'none'`. On Vercel `connect-src` also allows `https:`, because the external-provider feature calls an HTTPS endpoint the user enters. **Extension:** `manifest.json` sets `script-src 'self' 'wasm-unsafe-eval'; object-src 'self'` for extension pages |
| 14.5.3 | CORS allow-list, not `*` | Met | `MML_CORS_ORIGINS` lists exact origins and `MML_CORS_ORIGIN_REGEX` admits `chrome-extension://<id>`; `Authorization` is an allowed header so cross-origin sign-in works · `test_integration.py` |

## Scanner triage

No static scanners (`bandit`, `semgrep`) run in CI yet. A few `# nosec` / `# nosemgrep` notes in the code record reviewed false positives from manual runs, e.g. `forensics/watermark_audio.py` uses SHA-1 only to reproduce AudioSeal's cache file name (`usedforsecurity=False`); integrity comes from a SHA-256 pin.

## Open gaps, in priority order

1. **Seccomp/sandbox for media parsers** (threat model §3; `cap_drop: [ALL]` and `no-new-privileges` are set).
2. **Per-key quotas and key rotation** (E3): 12.1.3.
3. **Add `bandit`/`semgrep` and an SBOM to CI**, then turn the advisory audits into gates (14.2.1, 14.2.4).
4. **Branch protection** on `main` with the CI checks required (GitHub setting).
