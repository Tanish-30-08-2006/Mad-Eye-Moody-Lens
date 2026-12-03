# Platform Features — Equivalence Class Analysis (EQA)

**Scope:** the features added by pull request #170 (batch and link analysis, webhooks, signed receipts, explanation variants, the second audio model, lip-sync, cross-origin sign-in).
**Run:** 3 Dec 2026 on a local stack (`dev.sh`, real models, macOS). API at `http://localhost:8000`; the link-analysis and webhook cases used a second API on `:8001` with `MML_URL_FETCH_ENABLED=true`, `MML_WEBHOOKS_ENABLED=true` and a test key in `MML_API_KEYS`.
**Rule:** one representative input per class; invalid classes tested separately. ☑ = run and matched the expected result.

## 1. Batch analysis — `POST /api/v1/analyze/batch`

| EC ID | Equivalence class | Type | Representative input | Expected result | Actual result | Verified |
|---|---|---|---|---|---|---|
| BAT-N1 | No files | Invalid | Empty POST | 422 | 422 "Check file: field required." | ☑ |
| BAT-N2 | 1 … `MML_BATCH_MAX` (10) files | Valid | 10 PNGs | 202, 10 items | 202, 10 items, all done | ☑ |
| BAT-N3 | More than 10 files | Invalid | 11 PNGs | 422 | 422 "Send at most 10 files at once." | ☑ |
| BAT-K1 | Media item | Valid | PNG | Item runs as a job | queued → done | ☑ |
| BAT-K2 | Non-media item | Invalid | Text file | Item fails alone, not stored | "Unsupported file format. Use an image, audio or video file." | ☑ |
| BAT-K3 | Empty item | Invalid | 0-byte file | Item fails alone | "The uploaded file is empty." | ☑ |
| BAT-K4 | Item over its kind's cap | Invalid | 11.4 MB PNG next to a small PNG | That item fails; the other runs | "File is larger than 10 MB."; second item queued | ☑ |
| BAT-P1 | Known batch id | Valid | id from BAT-N2 | Live status | done, progress 1.0 | ☑ |
| BAT-P2 | Unknown batch id | Invalid | `not-a-batch` | 404 | 404 "Batch not found." | ☑ |

## 2. Link analysis — `POST /api/v1/analyze/url`

| EC ID | Equivalence class | Type | Representative input | Expected result | Actual result | Verified |
|---|---|---|---|---|---|---|
| URL-1 | Public https media link | Valid | Wikimedia Commons `Example.jpg` | 202, job done | 202 → done, image, likely_real | ☑ |
| URL-2 | Not https | Invalid | `http://…` | 422 | 422 "Only https:// links can be analysed." | ☑ |
| URL-3 | Loopback | Invalid | `https://127.0.0.1/…`, `https://localhost/…` | 403 | 403 "That link points to a private or local network…" | ☑ |
| URL-4 | Private network | Invalid | `https://192.168.1.1/…` | 403 | 403 (same message) | ☑ |
| URL-5 | Cloud metadata address | Invalid | `https://169.254.169.254/…` | 403 | 403 (same message) | ☑ |
| URL-6 | Credentials in the link | Invalid | `https://user:pw@…` | 422 | 422 "Links with a user name or password can't be analysed." | ☑ |
| URL-7 | Privacy | — | After URL-1 | The link is in no log or database | 0 matches in API log, worker log and database | ☑ |

## 3. Webhooks — `callback_url` on `POST /api/v1/analyze/video`

| EC ID | Equivalence class | Type | Representative input | Expected result | Actual result | Verified |
|---|---|---|---|---|---|---|
| WH-1 | No API key | Invalid | `callback_url` only | 403 | 403 "Webhooks need an API key (X-API-Key header)." | ☑ |
| WH-2 | Wrong API key | Invalid | `X-API-Key: wrong` | 401 | 401 "This API key is not valid or has been revoked." | ☑ |
| WH-3 | Private callback address | Invalid | `https://10.0.0.5/hook` | 403 | 403 "The callback URL must be a public https:// address." | ☑ |
| WH-4 | Callback not https | Invalid | `http://example.org/hook` | 422 | 422 (same message) | ☑ |
| WH-5 | Signing secret | Valid | `GET /webhooks/secret` with a key | Secret + header names | secret, `X-MML-…` headers, `sha256` scheme, 300 s tolerance | ☑ |

Delivery to a real public receiver is covered by `tests/test_webhooks.py` (21 tests); it was not run against an external service.

## 4. Signed receipts

| EC ID | Equivalence class | Type | Representative input | Expected result | Actual result | Verified |
|---|---|---|---|---|---|---|
| RC-1 | Genuine receipt | Valid | Receipt from `GET /analyses/{id}/receipt` (also via the web app's button) | `valid: true` | valid: true | ☑ |
| RC-2 | Edited receipt | Invalid | Verdict changed | `valid: false` | "This receipt doesn't match its signature: something in it was changed." | ☑ |
| RC-3 | Not a receipt | Invalid | `{"hello":1}` | `valid: false` | "This is not a receipt from this service." | ☑ |
| RC-4 | Body over 64 KB | Invalid | 70 KB JSON | 413 | 413 "This is too large to be a receipt." | ☑ |
| RC-5 | Unknown analysis | Invalid | All-zero id | 404 | 404 "Analysis not found." | ☑ |

## 5. Explanations — `GET /analyses/{id}/explanation`

| EC ID | Equivalence class | Type | Representative input | Expected result | Actual result | Verified |
|---|---|---|---|---|---|---|
| EX-1 | Stored method | Valid | `?method=gradcam`, `gradcampp`, `eigencam` | 200 | 200 each | ☑ |
| EX-2 | Valid but not computed (Score-CAM is opt-in) | Valid | `?method=scorecam` | 404 | 404 | ☑ |
| EX-3 | Unknown method | Invalid | `?method=bogus` | 422 | 422 "Unknown explanation method. Use one of: gradcam, gradcampp, eigencam, scorecam." | ☑ |
| EX-4 | Whole-image target on an image | Valid | `?target=image` | 200 | 200 | ☑ |
| EX-5 | Whole-image target on a video | Invalid | `?target=image` on a video analysis | 404 | 404 "No explanation is available for this analysis." | ☑ |
| EX-6 | Unknown target | Invalid | `?target=bogus` | 422 | 422 "Unknown explanation target. Use face or image." | ☑ |

## 6. Optional models and video faces

| EC ID | Equivalence class | Type | Representative input | Expected result | Actual result | Verified |
|---|---|---|---|---|---|---|
| OPT-1 | Second audio model on | Valid | Speech clip, `MML_AASIST_ENABLED=true` (API and worker) | Two speech scores; overall = higher | wav2vec2 0 %, AASIST 3.7 %, overall 4 %, models agree | ☑ |
| OPT-2 | Lip-sync on, talking head | Valid | SyncNet's `example.avi`, `MML_SYNCNET_ENABLED=true` | `lip_sync` evidence | "Lip movements match the speech (offset +120 ms)" (upstream: 3 frames at 25 fps) | ☑ |
| VID-1 | Face large enough | Valid | 3 s clip of a portrait at 1280 px wide | Frames with a face, heatmaps | 24/24 frames with a face, audio checked, heatmaps per frame | ☑ |
| VID-2 | Face below the detector's minimum | Valid input, no face | Same portrait at 640 px wide | Job fails with a plain message | "No face was detected, so the face-manipulation check could not run." | ☑ |
| VID-3 | No face at all | Valid input, no face | ffmpeg test pattern | Same message | Same message | ☑ |

## 7. Cross-origin access (CORS)

| EC ID | Equivalence class | Type | Representative input | Expected result | Actual result | Verified |
|---|---|---|---|---|---|---|
| CO-1 | Listed origin sends `Authorization` | Valid | Preflight from `https://example.org` (listed) | Allowed, `Authorization` in allowed headers | 200; `authorization` allowed; origin echoed | ☑ |
| CO-2 | Unlisted origin | Invalid | Preflight from `https://evil.example` | Not allowed | 400, no `Access-Control-Allow-Origin` | ☑ |

## Note found while testing

The result cache key is computed in the **API** process. When an optional model was enabled only on the worker, the API served the earlier cached result (without the second model). With the same setting on both (as `docker-compose.prod.yml` does through one `.env`), the cache missed and the new result had both scores. Keep API and worker settings identical; this is already listed as a residual risk in `docs/security/threat-model.md` §4.
