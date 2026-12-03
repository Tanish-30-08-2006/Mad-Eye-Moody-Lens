# macOS Procedures: Live and Manual Non-Functional Tests

Primary environment **E3**: the tester's MacBook Air, Chrome, and the backend run with **real models** using the four-terminal setup from `functional-ui-models-backend/README.md` (`./dev.sh redis | worker | api`).

Record every run in `results/<date>-macos/` (a template is at the end of this file). Never commit personal photos, voice recordings or videos. Commit only the generated reports and screenshots that show no personal content.

---

## 0. Record the environment once

```bash
sw_vers                                    # macOS version
sysctl -n machdep.cpu.brand_string         # chip (e.g. Apple M2)
sysctl -n hw.memsize | awk '{print $1/1073741824 " GB"}'
python3 --version; node --version
/Applications/Google\ Chrome.app/Contents/MacOS/Google\ Chrome --version
cd functional-ui-models-backend/backend && .venv/bin/python -c "import torch, transformers; print(torch.__version__, transformers.__version__)"
git rev-parse --short HEAD
```

---

## 1. Progress already recorded by the tester

These were done by the tester on macOS before this test plan was written. No screenshots are in the repository yet. Attach them to `results/<date>-macos/` to turn "tester-reported" into documented evidence.

| Step | Outcome | Maps to |
| --- | --- | --- |
| Loaded the unpacked extension from `Browser_Extension/` | Loaded | NFR-MAN-09 (record the Chrome version) |
| Inspected popup and settings | Displayed | none |
| Started Redis, Celery worker and the API | Started | none |
| `GET /api/v1/ready` | HTTP 200; database, storage, Redis and inference workers ready | **NFR-MAN-01: Passed (tester-reported)** |
| Connected the extension to the local backend | Connected | **NFR-MAN-02: Passed (tester-reported)** |
| Model discovery | `Organika/sdxl-detector`, `Xicor9/efficientnet-b0-ffpp-c23`, `MelodyMachine/Deepfake-audio-detection-V2`, `Xicor9/efficientnet-b0-ffpp-c23` | NFR-MAN-02 |

Why one model appears twice: `GET /models` returns one entry per registry key (`image`, `face`, `audio`, `video`). The `video` key is a composite over the face model, so it reports the same name (`app/services/heartbeat.py`, `models_view`). This is expected, not a duplication bug.

### Preliminary detector observations (functional, not NFR evidence)

| Input | Result | Note |
| --- | --- | --- |
| First AI-generated image | Excluded | Input error, so the analysis did not run. Re-test and record the exact error text: it exercises NFR-ERR-02 (plain-language message) |
| Second AI-generated image | `likely_fake`, 100% | |
| Genuine photo taken by the tester | `likely_real`, 100% | |

Three images cannot show accuracy. Detector accuracy (AUC, EER, false-alarm rate on real photos with faces) is measured with `python -m scripts.benchmark` on the held-out Sprint 1 split. That is a quality task outside these non-functional tests.

---

## 2. Automated suites on the Mac (run first, about 1 minute)

```bash
cd functional-ui-models-backend/backend && source .venv/bin/activate
pip install pytest fakeredis psutil        # dev tools if not yet installed (requirements-dev.txt has pytest, fakeredis)
MML_NFR_RESULTS=../../docs/non-functional-testing/results/$(date +%F)-macos/nfr-metrics.json \
  pytest -m nfr -o addopts="" -v -rxX | tee ../../docs/non-functional-testing/results/$(date +%F)-macos/pytest-nonfunctional.txt

cd ../../Browser_Extension/backend
node --test tests/nfr-extension.test.mjs | tee ../../docs/non-functional-testing/results/$(date +%F)-macos/node-nfr-extension.txt
```

Expected: 52 passed and 7 xfailed (the four open findings), plus 10/10 extension tests. Record any difference. Timing budgets are generous, so a failure on the Mac is a real result worth reporting.

---

## 3. Live stack with real models (NFR-LIVE-01 to 08)

**Prerequisites:** the stack is running (`./dev.sh redis`, `./dev.sh worker` until it logs `models_loaded`, `./dev.sh api`), and `curl -s localhost:8000/api/v1/ready` returns `"status":"ready"`.

**Test media** (keep it outside the repository, e.g. `~/nfr-media/`): one JPEG photo (2–5 MB), one 10–20 s speech WAV or MP3, one 10–20 s MP4 with a visible face and speech. Use media you are allowed to use and that shows no private people.

```bash
cd functional-ui-models-backend/backend && source .venv/bin/activate
OUT=../../docs/non-functional-testing/results/$(date +%F)-macos
python -m scripts.nfr_live_check --base-url http://127.0.0.1:8000 \
  --image ~/nfr-media/photo.jpg --audio ~/nfr-media/speech.wav --video ~/nfr-media/clip.mp4 \
  --repeat 8 --concurrency 3 --sample-processes --out-dir "$OUT"
```

Rate limits: 8 images + 8 audio + 3 concurrent = 19 fast requests, which stays under the anonymous 30/min limit. If you see 429s, wait a minute or lower `--repeat`.

Soak (NFR-LIVE-06), after the first run and a one-minute pause:

```bash
python -m scripts.nfr_live_check --image ~/nfr-media/photo.jpg --skip-video --repeat 1 --concurrency 0 \
  --soak-minutes 10 --soak-every-s 4 --sample-processes --out-dir "$OUT"
```

**Expected results and how to judge them**

| ID | Pass when |
| --- | --- |
| NFR-LIVE-01 | `/health` and `/ready` are 200, and all four models show `loaded=True` |
| NFR-LIVE-02/03 | All requests are 200. p95 is below the 30 s synchronous timeout. Record p50/p95 as the measured response time |
| NFR-LIVE-04 | `final_status` is `done` (or a plain *No face was detected…* for a clip without faces) within 240 s |
| NFR-LIVE-05 | All concurrent requests are 200 (they queue behind one worker, so latency grows, but none fail) |
| NFR-LIVE-06 | No failures. Last-quarter p50 is within about 25% of the first quarter |
| NFR-LIVE-07 | Worker peak RSS ≤ 2.5 GB (worker-fast budget) with all models loaded |
| NFR-LIVE-08 | `MML_E2E_URL=http://127.0.0.1:8000 MML_E2E_IMAGE=../assets/provider-test-image.png MML_E2E_VIDEO=~/nfr-media/clip.mp4 node --test tests/e2e-server.test.mjs` gives 5/5 |

---

## 4. Manual Chrome extension and web app checks

For each case, record the date, Chrome version, steps taken, expected result, actual result, status and a screenshot.

### NFR-MAN-03: perceived image response time (performance)
1. Open the side panel, choose provider **Mad-Eye Moody Lens server**.
2. Upload the same photo 5 times. Time from click to verdict with a stopwatch, or from the `durationMs` field in the exported JSON.
3. **Expected:** every run shows a verdict. Record the mean and maximum. Uploaded files (data URIs) are never cached (`cacheable()` in `background.js` caches only http(s) image URLs), so every run is a real server round trip. Web-page images, by contrast, come back with `cached: true` on a repeat scan within 24 h.

### NFR-MAN-04: Check this page (performance, usability)
1. Grant site access when asked. Open an image-heavy page (e.g. a news front page).
2. Popup, then **Check this page**.
3. **Expected:** badges appear on visible images progressively. Scrolling stays smooth. The popup shows `Scanner: active`. At most 2 images are analysed at a time (content script) and at most 3 provider calls run (service worker), so the backend queue never shows 503 *busy*.
4. Record: number of images badged, time until the first badge, any error badge text.

### NFR-MAN-05: server outage and recovery (error handling)
1. While the extension is connected, stop the API terminal (Ctrl-C).
2. Analyse an image. **Expected:** *Cannot reach the Mad-Eye Moody Lens server at http://127.0.0.1:8000. Is it running?*
3. Settings, then **Test connection**. **Expected:** state becomes *invalid* with a readable error.
4. Restart the API and test again. **Expected:** *verified*. Analysis works without reloading the extension.
5. Repeat with only the **worker** stopped. **Expected after about 30 s:** *The detectors are still loading. Try again shortly.* (HTTP 503).

### NFR-MAN-06: audio
1. Side panel, Audio, upload the speech clip. **Expected:** report with 4 s windows, overall verdict and disclaimer.
2. Play a YouTube or podcast tab and start tab capture. **Expected:** the capture runs up to its time limit and produces a report. Stopping early works.

### NFR-MAN-07: video
1. Side panel, Video, upload the MP4 with provider **Mad-Eye Moody Lens server**.
2. **Expected:** progress, then verdict, frame breakdown, and an *audio checked* or *no usable soundtrack* note.
3. Hover-scan a playing web video. **Expected:** whole-file analysis if the URL is public, otherwise captured frames.

### NFR-MAN-08: secrets not exposed to pages (security)
1. Save an API key for the moodylens provider. On any web page, open DevTools Console and run `chrome.storage` (expected: undefined in the page context).
2. **Expected:** the page cannot read extension storage. The options page shows *API key set* but never the key (`GET_MOODYLENS_SERVER_CONFIG` returns `apiKeySet` only).

### NFR-MAN-09 / 10 / 12: compatibility
- Record `chrome://version` and repeat MAN-03 in Chrome. Load the unpacked extension in **Edge** or **Brave** and repeat MAN-02 and MAN-03.
- Web app (`npm run dev`, http://localhost:5173): in Chrome, Safari and Firefox, upload an image, view the result card and heatmap, and run one video job.
- Firefox/Safari extension: **Blocked** by design (Chrome-only APIs: `sidePanel`, `offscreen`, `tabCapture`).

### NFR-MAN-13 / 14: accessibility
- Keyboard only (Tab, Shift-Tab, Enter, Space) in the popup and side panel: every control is reachable and focus is visible.
- Chrome DevTools, Lighthouse, Accessibility category, on the web app home and analyser pages. Record the scores and the top issues. See also GUI-20/21 in `docs/gui-testing/README.md`.

### NFR-MAN-15: resource use
- Activity Monitor during NFR-LIVE-06: the memory of the Celery worker process and of Chrome's *Extension: Mad Eye Moody Lens* entry (Chrome Task Manager: Window, Task Manager).

---

## 5. Result template (`results/<date>-macos/README.md`)

```markdown
# Non-functional test run, macOS, <date>

Environment: macOS <ver>, <chip>, <RAM> GB, Python <ver>, Node <ver>, Chrome <ver>, commit <sha>, detectors: real

| ID | Expected | Actual | Status | Evidence |
| --- | --- | --- | --- | --- |
| NFR-LIVE-02 | p95 < 30 s, all 200 | p50 … ms, p95 … ms, 8/8 200 | Passed | live-nfr-….md |
| NFR-MAN-05 | plain error, recovers | … | … | screenshot-…png |

Deviations / notes:
```
