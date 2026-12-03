# Non-Functional Testing: Findings

Defects and observations found during non-functional testing on 2026-12-02. Every **finding** has an automated test that reproduces it. Each test is marked `xfail(strict=True)`, so CI stays green while the defect exists. When someone fixes the defect, the test starts passing, `strict` turns that into a failure, and the fixer removes the marker. We confirmed this by applying each proposed fix to a scratch copy: all seven xfail tests flipped to XPASS. The application code in this branch is **unchanged**. The fixes below are proposals for the owners of the code.

| ID | Title | Category | Severity | Status | Test |
| --- | --- | --- | --- | --- | --- |
| NFR-F01 | Request-validation errors break the `{"error"}` contract | Error handling / usability | Medium | Open | `test_nfr_err_05_validation_errors_use_error_shape` (4 routes) |
| NFR-F02 | Rate limit can be bypassed by forging client-IP headers | Security | Medium | Open | `test_nfr_sec_08_rate_limit_not_bypassable_with_spoofed_headers` |
| NFR-F03 | Production accepts the default `MML_CLIENT_HASH_SECRET` | Security / privacy | Low–Medium | Open | `test_nfr_sec_09_production_rejects_default_hash_secret` |
| NFR-F04 | `/ready` reports storage down under concurrent probes | Reliability | Medium | Open | `test_nfr_rel_11_overlapping_storage_probes_both_healthy` (+ measured in `..._observed`) |
| NFR-F05 | Built-in PNG fixture in the extension e2e test is corrupt | Testability | Low | Open | `Browser_Extension/backend/tests/e2e-server.test.mjs` (fails without `MML_E2E_IMAGE`) |

---

## NFR-F01: Request-validation errors break the `{"error"}` contract

**Requirement:** CLAUDE.md, *API contract invariants*: "Expected errors are `{"error": "<plain-language message>"}` and the frontend shows that text verbatim."

**Observed:** a `POST` to `/analyze/image`, `/analyze/audio`, `/analyze/video` or `/duplicate-detection/compare` without the multipart file field returns:

```json
HTTP 422
{"detail":[{"type":"missing","loc":["body","file"],"msg":"Field required","input":null}]}
```

`app/main.py` maps `AnalysisError`, Starlette `HTTPException` and `Exception`, but not FastAPI's `RequestValidationError`, which FastAPI handles first with its own default handler. The teammate's JMeter run on the deployed API (branch `dev-jmeter-testing`) recorded the same 422 status for "Missing file" requests.

**Impact:** clients that render `error` verbatim (web app, extension, Telegram bot) receive no message and fall back to a generic text. The response also exposes framework internals (`loc`, `type`).

**Proposed fix** (`app/main.py`, inside `create_app`):

```python
from fastapi.exceptions import RequestValidationError

@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
    return JSONResponse({"error": "The request is missing the file to analyse."}, status_code=422)
```

---

## NFR-F02: Rate limit can be bypassed by forging client-IP headers

**Requirement:** design doc §8 / `app/core/ratelimit.py`: each client is limited (`fast` 30/min anonymous).

**Observed:** with `rl_fast_per_min = 2`, five image requests from one client, each with a different `CF-Connecting-IP`, all returned **200** (expected: 429 from the third request). `client_identity()` trusts `CF-Connecting-IP` and `True-Client-IP` from any caller, and on a directly exposed API (Render) also the first `X-Forwarded-For` entry.

**Impact:** behind the laptop's nginx, `X-Forwarded-For` is safe because nginx overwrites it with `$remote_addr`. nginx does **not** strip `CF-Connecting-IP` or `True-Client-IP`, so the bypass works there too. One client can exhaust the single CPU-bound worker. The 503 `QueueFull` back-pressure still caps the damage.

**Proposed fix:** trust these headers only when a setting says a trusted proxy adds them (for example `MML_TRUSTED_CLIENT_IP_HEADER=cf-connecting-ip` for a Cloudflare deployment, unset by default). In `frontend/nginx.conf`, clear them explicitly: `proxy_set_header CF-Connecting-IP ""; proxy_set_header True-Client-IP "";`.

---

## NFR-F03: Production accepts the default `MML_CLIENT_HASH_SECRET`

**Requirement:** CLAUDE.md privacy rules: rate limiting keys on an **HMAC** of the IP, so Redis never holds a usable IP.

**Observed:** `Settings(env="production", client_hash_secret="change-me-in-production")` is accepted. The JWT secret has a production guard (`get_jwt_secret` refuses known defaults and short keys), but the client-hash secret has none, and its default is published in the repository.

**Impact:** with the public default, anyone who reads Redis can test candidate IPs against the stored `rl:*` keys, so the hashing protects nothing.

**Proposed fix:** a `field_validator("client_hash_secret")` that raises in production when the value is the default or shorter than 32 characters. This mirrors `get_jwt_secret`.

---

## NFR-F04: `/ready` reports storage down under concurrent probes

**Observed:** 200 concurrent `GET /ready` calls (16 threads) against the in-process stack returned **82 spurious 503s** (41%), all with `"storage": false`, while storage was healthy. Measurement: `results/2026-12-02-linux-stub/nfr-metrics.json` (`NFR-REL-11`).

**Cause:** `LocalStorage.healthy()` writes and then deletes one fixed file, `{root}/.probe`. When two checks overlap, the first one to finish deletes the file. The second one's `unlink()` then raises `FileNotFoundError` (an `OSError`), which is reported as unhealthy. `ready()` is a sync route, so FastAPI runs overlapping calls in its thread pool. The deterministic test reproduces the interleaving exactly: `[False, True]`.

**Impact:** the extension's *Test connection* button, the web app and monitoring can all call `/ready`. A spurious 503 marks the extension provider `invalid` and can make the service look down.

**Proposed fix** (`app/core/storage.py`): give each probe a unique name, for example `probe = self.root / f".probe-{uuid.uuid4().hex}"`, or use `unlink(missing_ok=True)`. Applying the first fix makes the test pass.

---

## NFR-F05: Built-in PNG fixture in the extension e2e test is corrupt

**Observed:** running `Browser_Extension/backend/tests/e2e-server.test.mjs` against a live API without `MML_E2E_IMAGE` fails *image through the service worker* with the server message *Could not decode the image.* Pillow reports `broken PNG file (bad header checksum in b'IDAT')` for the 16×16 base64 PNG embedded in the test. With `MML_E2E_IMAGE=../assets/provider-test-image.png`, all 5 e2e tests pass. Evidence: `results/2026-12-02-linux-stub/node-e2e-*.txt`.

**Impact:** test-only. The server's behaviour is correct: it rejected a malformed image with a plain 422. Anyone running the e2e suite with default settings sees a false failure.

**Proposed fix:** replace the inline data URI with a valid PNG, or default `MML_E2E_IMAGE` to `../assets/provider-test-image.png`.

---

## Observations (no defect claimed)

| ID | Observation | Evidence | Suggestion |
| --- | --- | --- | --- |
| NFR-O01 | The default `MML_CORS_ORIGIN_REGEX` grants CORS to **any** Chrome extension id, not just ours. | NFR-SEC-04 | Low risk, because the API uses no cookies or credentials. Pin the published extension id in production `.env` |
| NFR-O02 | `.env.example` documents 36 of the 71 settings, while CLAUDE.md says it lists "every runtime setting with its default". Undocumented settings include the rate limits, time limits and `MML_VIDEO_FRAMES`. | NFR-MAINT-03 metric | Add the missing settings or adjust the claim in CLAUDE.md |
| NFR-O03 | The API process uses about 250 MB RSS after importing `app.main` (Linux, Python 3.13), although it loads no model. Most of it comes from NumPy, Pillow, SQLAlchemy, Celery and Prometheus. | NFR-RES-01 | Acceptable on the 8 GB laptop. Re-measure on macOS |
| NFR-O04 | The teammate's JMeter run on Render got 503 for video because the video model reported `loaded=false`. On the local stub stack, 5/5 video jobs completed and the extension e2e video test passed. | `dev-jmeter-testing` branch report; NFR-REL-10 | Re-check on the deployed instance. The single Render worker may still be loading models |
