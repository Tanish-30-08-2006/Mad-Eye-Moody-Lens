# Running the tests

The audit used Node 24, Python 3.14, FFmpeg, and Chromium. Install the Python runtime and development requirements in each Python component before running pytest. Install the backend requirements in the bot test environment as well to run the Telegram-to-API contract. Keep test services bound to localhost and use synthetic media and test credentials.

| Directory | Command |
| --- | --- |
| `Browser_Extension` | `node --test backend/tests/*.test.mjs tests/*.test.cjs` |
| `functional-ui-models-backend/frontend` | `npm ci`, then `npm test` |
| `functional-ui-models-backend/backend` | `python -m pytest -ra` |
| `telegram-bot` | `python -m pytest -ra` |

To run the five extension HTTP cases, start a local API with stub detectors and set `MML_E2E_URL`, `MML_E2E_IMAGE`, and `MML_E2E_VIDEO` to the local URL and synthetic fixture paths before running the extension command. The audit also ran Chromium separately against the unpacked extension and the built web app.

## What the tests cover

- **Extension**. Provider fallback, media downloads, audio alert rules, video polling, provenance, and the popup, side panel, C2PA worker, AudioWorklet, and offscreen document in Chromium.
- **Web**. SHA-256, EXIF, duplicate detection, file signatures, hex viewing, navigation, and provider error handling.
- **Backend**. Upload validation, authentication, request limits, job state, concurrent requests, storage cleanup, and broker failures.
- **Telegram**. Registered commands, quotas, report permissions, backend responses, and local video and audio handling.

The audio alert tests vary category, score, and acoustic evidence one at a time around alert thresholds. The upload tests check what happens to temporary files after success, timeout, and a simulated broker error.
