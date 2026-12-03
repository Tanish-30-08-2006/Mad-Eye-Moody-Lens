# mml-sdk: Python client and `mml` command

A typed client and a command-line tool for the Mad-Eye Moody Lens API (`/api/v1`). Sprint 3 feature **G5** ([docs/features/07-clients.md](../docs/features/07-clients.md)).

The SDK never loads a model. Every analysis goes to a Moody Lens server, so results are the same as in the web app: same models, verdict bands, limits and privacy rules.

## Install

```bash
cd sdk
pip install .            # Python 3.11+, one dependency: httpx
mml --version
```

## Command line

```bash
export MML_SERVER=http://localhost:8080      # the laptop demo (default); Render: your backend URL
export MML_API_KEY=...                       # optional: a key listed in the server's MML_API_KEYS

mml check photo.jpg                          # verdict, "why this verdict", per-model scores
mml check --json clip.mp4                    # raw AnalysisResult (video waits for the job)
mml check clip.mp4 --no-wait                 # just start the video job and print it
mml check photo.jpg --report report.json     # also save a report: result + signed receipt + SHA-256
mml check https://example.com/photo.jpg      # the server downloads a public link (if it allows links)
mml batch ./samples --csv results.csv        # every supported file in a folder, one CSV row each
mml verify report.json --file photo.jpg      # was the report edited? is this the file it describes?
mml models                                   # which models the workers have loaded
mml ready                                    # exit 0 when the server can analyse
```

- **Exit codes:**
  - `0`: success;
  - `1`: the server refused a request, a file in a batch failed, or a report check failed;
  - `2`: wrong arguments.
- **Finding the kind.** The kind of each file (image, audio or video) comes from its first bytes, as on the server, so a renamed file still goes to the right endpoint. `--kind` overrides it.
- **No `--api-key` flag.** The key is read only from `MML_API_KEY`. A key on the command line would end up in shell history and in every user's process list.
- **`mml batch` uses the batch API** (API 1.4), in chunks of the server's `batch_max`, so each chunk's jobs run in parallel on the server. On an older server it falls back to one upload per file. Files are sent as `upload-0`, `upload-1` and so on; your file names stay on your machine.
- **`mml batch` for quick evaluations.** For example, on a folder of known fakes: the CSV has the verdict, the overall score and the highest score per task. The real benchmark is still `backend/bench` (C1).

## Python

```python
from mml_sdk import MoodyLensClient, ApiError

with MoodyLensClient("http://localhost:8080") as mml:
    result = mml.analyze("photo.jpg")  # kind from the file's bytes
    print(result["verdict"], result["fake_probability"])
    for line in result.get("summary", []):
        print(line["strength"], line["text"])

    video = mml.analyze_video("clip.mp4", on_progress=lambda job: print(job.get("stage"), job["progress"]))

    job = mml.start_video("clip.mp4")  # or follow the job live (E1)
    for event in mml.stream_events(job["job_id"]):
        print(event["event"], event["job"]["progress"])

    linked = mml.analyze_url("https://example.com/photo.jpg")  # E4: off unless the server allows links

    batch = mml.wait_batch(mml.start_batch(["a.jpg", "b.wav", "c.mp4"])["batch_id"])
    for item in sorted(batch["items"], key=lambda i: i["index"]):
        print(item["index"], item["status"], item.get("error") or item["result"]["verdict"])

    receipt = mml.receipt(result["analysis_id"])  # B4: HMAC-signed by the server
    assert mml.verify_receipt(receipt)["valid"]
```

Responses are plain `dict`s typed as `TypedDict`s (`mml_sdk.types`). A contract test keeps them field-for-field equal to the server's Pydantic schemas.

## Webhooks (API 1.5)

If the server sets `MML_WEBHOOKS_ENABLED=true`, a client with an API key can ask to be called back when a video job ends, instead of polling:

```python
from mml_sdk import MoodyLensClient, parse_webhook, InvalidWebhook

client = MoodyLensClient("https://mml.example.org", api_key="...")
secret = client.webhook_secret()["secret"]       # once; specific to your API key
client.start_video("clip.mp4", callback_url="https://hooks.example.org/mml")

# In your receiver (any web framework): raw body bytes + request headers.
try:
    job = parse_webhook(body, headers, secret)   # signature + 5-minute replay window
except InvalidWebhook:
    ...                                          # answer 400 and ignore it
```

Retries carry the same `X-MML-Delivery` id, so de-duplicate on it. The callback must be a public `https://` URL; the server refuses private addresses and doesn't follow redirects.

## Behaviour worth knowing

| | |
|---|---|
| Errors | Every refusal raises `ApiError`. `message` is the server's own plain-language text, safe to show users; `status` and `retry_after` come with it |
| Retries | `429` and `503` are retried (`max_retries=2`), waiting the server's `Retry-After`, capped at `max_retry_wait_s`. Both are refused before any work starts, so a retry never runs an analysis twice. `504` is not retried |
| Video | `analyze_video` / `wait` poll every 2 s. On `timeout_s` the job is cancelled. `stream_events` uses Server-Sent Events; on `503` (too many live streams) fall back to `wait` |
| Privacy | Uploads use a generic name per kind (`upload.img`, …), never the local file name. Reports never contain file names. The file's SHA-256 is computed locally and is not covered by the receipt |
| Testing | Pass `http=` (any `httpx.Client`, e.g. FastAPI's `TestClient`) to talk to an in-process app, and `sleep=` / `clock=` to drive retries and timeouts |

## Tests

```bash
cd sdk
pip install -r requirements-dev.txt
pip install -r ../functional-ui-models-backend/backend/requirements.txt \
            -r ../functional-ui-models-backend/backend/requirements-dev.txt   # for the contract test
ruff check . && mypy --strict mml_sdk
python -m pytest
```

- `tests/test_client.py` and `tests/test_cli.py` use a scripted server (`httpx.MockTransport`).
- `tests/test_against_host.py` runs the SDK against the real host app with stub detectors. It covers image, audio, video, SSE and receipts, and checks the TypedDicts against `app/schemas.py`. It is skipped when the host isn't importable.

CI runs all of it in the `sdk` job of `.github/workflows/clients.yml`.
