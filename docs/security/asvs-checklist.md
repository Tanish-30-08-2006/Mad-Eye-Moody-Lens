# OWASP ASVS 4.0.3, Level 2: status

H2 deliverable 2 (`docs/features/08-quality-security.md`). These are the requirements that apply to this system: a stateless analysis API with no user accounts yet, Celery workers parsing untrusted media, an MV3 browser extension and a Telegram bot. Chapters that only apply once accounts exist (V2 authentication, V3 session management, most of V4) are N/A until E3.

The companion threat model is `threat-model.md`.

**Status values:**
- **Met:** implemented, with the evidence named.
- **Partial:** implemented with a stated gap.
- **Gap:** not done.
- **N/A:** doesn't apply yet.

## V1 Architecture

| ID | Requirement (short) | Status | Evidence |
|---|---|---|---|
| 1.1.6 | Centralised, reusable security controls | Met | One upload validator (`core/uploads.py`), one rate limiter (`core/ratelimit.py`), one error contract (`main.py`), one extension message gate (`MESSAGE_ACCESS`) |
| 1.4.1 | Trusted enforcement points for access control | Partial | Server-side rate limits and capacity are enforced; no user-level access control until E3 |
| 1.5.2 | Untrusted data is never deserialised unsafely | Met | Celery uses JSON; results are JSON; model checkpoints (pickle) load only after SHA-256 pins (face, AudioSeal) and with `HF_HUB_OFFLINE=1` |
| 1.14.1 | Components separated by trust level | Met | The API never imports torch or parsers' models; untrusted media is parsed only in worker containers (CLAUDE.md rule 1) |
| 1.14.6 | No unsupported or insecure client-side tech | Met | No Flash/Java; the extension is MV3 with no remote code |

## V5 Validation, sanitisation and encoding

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 5.1.1 | Defences against HTTP parameter pollution | Met | Typed FastAPI parameters; IDs parsed as UUIDs; `?method=`/`?target=` validated against allow-lists (422) · `test_route_fuzz.py` |
| 5.1.3 | All input validated (allow-lists) | Met | Upload type by magic bytes against allow-lists (415); deep checks (422); the Reddit resolver accepts only reddit.com permalinks |
| 5.1.4 | Structured data strongly typed and validated | Met | Pydantic schemas for every response; `check_parity` keeps the frontend types in step |
| 5.2.6 | Protection against SSRF | Partial | No server-side fetch of user URLs in the host API. The Reddit resolver: https + reddit.com + port 443 + path regex, `--` before the URL, no shell. Generic URL analysis (E4) is not built |
| 5.3.3 | Output encoding against XSS | Met | React escapes by default; no `dangerouslySetInnerHTML`; error and summary strings are plain text by design |
| 5.3.8 | Protection against OS command injection | Met | ffmpeg/ffprobe/yt-dlp take fixed argv lists, no shell; paths are server-generated; bandit-clean with reviewed `# nosec` notes |
| 5.5.1–5.5.3 | Safe deserialisation | Met | JSON only between API, Redis and workers; no `pickle` of user data |

## V7 Error handling and logging

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 7.1.1 | No credentials or session data in logs | Met | No IPs (HMAC only), no file names, no EXIF/prompts · `test_evidence_api.py::test_no_prompt_exif_or_file_name_is_stored` (DB, storage and logs) |
| 7.1.2 | No other sensitive data in logs | Met | As above; the C2PA signer common name is dropped |
| 7.4.1 | Generic error message on unexpected errors, with an id for support | Met | "Internal error during analysis." plus `X-Request-ID`; no stack traces · `test_fuzz_uploads.py`, `test_route_fuzz.py` |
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
| 12.2.1 | Untrusted files validated by content | Met | Magic bytes, not name or MIME · `test_api.py`, `test_fuzz_uploads.py` |
| 12.3.1 | User file names not used for storage paths | Met | Random `uploads/<uuid>` keys; names never stored |
| 12.3.2 | Path traversal prevented | Met | `LocalStorage._path` resolves under the root · `test_route_fuzz.py` (traversal strings on every route) |
| 12.4.1 | Untrusted files stored outside the web root | Met | Docker volume, never served by nginx |
| 12.5.2 | Untrusted files not executed | Met | Files are only decoded by parsers; nothing is executed |

## V13 API

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 13.1.3 | API URLs don't expose sensitive data | Met | Random IDs only |
| 13.1.4 | Authorisation decisions at both URI and resource level | Partial | Admin-only routes don't exist yet; `/metrics` and docs are hidden by nginx and settings |
| 13.2.1 | Only allowed HTTP methods enabled | Met | FastAPI route table; the fuzz test exercises every GET/DELETE |
| 13.2.5 | Content type of requests validated | Met | Uploads are content-sniffed; JSON bodies are typed |
| 13.2.6 | Responses carry a correct content type | Met | JSON / `text/event-stream`; `X-Content-Type-Options: nosniff` (`test_health_and_headers`) |

## V14 Configuration

| ID | Requirement | Status | Evidence |
|---|---|---|---|
| 14.1.1 | Build and deploy processes are repeatable and secure | Met | One backend image; CI at the repository root; pinned dependencies |
| 14.2.1 | Components up to date, no known vulnerabilities | Partial | pip-audit, npm audit and trivy run in CI as **advisory** jobs until the first triage |
| 14.2.4 | SBOM / third-party component inventory | Met | SPDX SBOM artifact on every security run |
| 14.4.3 | Content-Security-Policy | Met | **Web app: Met.** A strict CSP in `frontend/nginx.conf` (`default-src 'self'`, `script-src 'self'`, `frame-ancestors 'none'`). The viewers fit it: `blob:` media, `data:` heatmap tiles, same-origin SSE. **Extension: Met (G1).** `manifest.json` sets `script-src 'self'; object-src 'none'; base-uri 'none'` for extension pages; no remote scripts or fonts. Deliberately no `default-src`/`connect-src`: the same policy governs the service worker's provider fetches (a test guards this) |
| 14.5.3 | CORS allow-list, not `*` | Met | The host pins the web origin plus `chrome-extension://<id>` by regex (pin to the published id in production). `standalone.py` uses `*` but is a dev-only app with the stub brain |

## Scanner triage (round 5)

| Tool | Finding | Verdict |
|---|---|---|
| bandit | 4 items: subprocess use, `/tmp` default | Reviewed false positives, annotated `# nosec <id> - <reason>`; bandit is a **blocking** CI job |
| semgrep `insecure-hash-algorithm-sha1` | `forensics/watermark_audio.py` | False positive: reproduces AudioSeal's cache file name (`usedforsecurity=False`); integrity is a SHA-256 pin. Annotated `# nosemgrep` |
| semgrep `dangerous-subprocess-use-tainted-env-args` | `reddit_extension/.../url_resolver.py:93` | False positive: strict reddit.com permalink validation, `--` before the URL, no shell, `--ignore-config`, timeout, feature off by default. Owner may add a `# nosemgrep` note |
| semgrep `wildcard-cors` | `reddit_extension/.../standalone.py:15` | Accepted: dev-only stand-alone app with the stub brain, documented in the file |

## Open gaps, in priority order

1. **Seccomp/sandbox for media parsers** (threat model §3; `cap_drop: [ALL]` and `no-new-privileges` are set).
2. **Accounts, roles, key rotation** (E3): V2, V3, V4, 12.1.3, 13.1.4.
3. **Turn the advisory scanners into gates** after the first triage (14.2.1).
4. ~~**Extension CSP** in the G1 manifest (14.4.3).~~ Done in G1 (round 7).
5. **Branch protection** on `main` with the CI checks required (GitHub setting).
