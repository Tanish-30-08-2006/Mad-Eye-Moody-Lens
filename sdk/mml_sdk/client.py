"""Synchronous client for the Mad-Eye Moody Lens API (/api/v1), Sprint 3 G5.

Written by hand on the pattern of the Telegram bot's client (``telegram-bot/mml_bot/client.py``),
but synchronous, because scripts and the ``mml`` command don't need an event loop.

Behaviour worth knowing:

* **Errors keep the server's words.** Every refusal becomes :class:`ApiError` whose
  ``message`` is the API's plain-language ``{"error"}`` text, safe to show to people.
* **Polite retries.** 429 (rate limit) and 503 (busy, not ready) are retried up to
  ``max_retries`` times, waiting the server's ``Retry-After`` (capped by
  ``max_retry_wait_s``). Both are refused before any work starts, so a retry never runs
  an analysis twice. 504 is not retried: the analysis may still be finishing.
* **Privacy.** Uploads go under a generic name per kind, never the local file name. The
  server ignores names anyway and sniffs magic bytes, as :mod:`mml_sdk.media` does.
* **Testable.** Pass ``http=`` (any ``httpx.Client``, e.g. FastAPI's ``TestClient``) to
  talk to an in-process app, and ``sleep=`` / ``clock=`` to drive retries and timeouts.
"""

from __future__ import annotations

import json
import time
from collections.abc import Callable, Iterable, Iterator, Mapping
from contextlib import ExitStack
from pathlib import Path
from typing import Any, cast

import httpx

from mml_sdk.media import Kind, detect_kind
from mml_sdk.types import (
    AnalysisResult,
    BatchStatus,
    Features,
    JobEvent,
    JobStatus,
    MediaType,
    ModelInfo,
    Receipt,
    ReceiptCheck,
    WebhookSecret,
)

DEFAULT_SERVER = "http://localhost:8080"  # the laptop demo (docker-compose.prod.yml)
API = "/api/v1"
RETRY_STATUSES = frozenset({429, 503})
DEFAULT_RETRY_WAIT_S = 2.0  # when a 503 carries no Retry-After (detectors still loading)
TERMINAL = frozenset({"done", "failed"})

# Generic upload names per kind; the API sniffs magic bytes and ignores names and MIME types.
_UPLOAD_NAME = {"image": "upload.img", "audio": "upload.audio", "video": "upload.video"}

ProgressFn = Callable[[JobStatus], None]


class ApiError(Exception):
    """The server refused or failed a request. ``message`` is plain language, safe to show."""

    def __init__(self, message: str, status: int = 0, retry_after: int | None = None) -> None:
        super().__init__(message)
        self.message = message
        self.status = status
        self.retry_after = retry_after


_FALLBACK = {
    404: "Not found.",
    413: "The file is too large.",
    415: "This file type is not supported.",
    429: "Too many requests. Please wait a moment and try again.",
    503: "The server is starting up or busy. Please try again shortly.",
    504: "The analysis took too long. Please try a shorter file.",
}


def _error_from(response: httpx.Response) -> ApiError:
    """Keep the API's ``{"error"}`` text verbatim; fall back to a short message per status."""
    try:
        body = response.json()
        message = str(body.get("error") or "") if isinstance(body, dict) else ""
    except ValueError:
        message = ""
    retry = response.headers.get("retry-after", "")
    retry_after = int(retry) if retry.isdigit() else None
    message = message or _FALLBACK.get(response.status_code, f"The server returned an error ({response.status_code}).")
    return ApiError(message, response.status_code, retry_after)


def server_root(server: str) -> str:
    """``http://host:8080``, ``http://host:8080/`` and ``http://host:8080/api/v1`` all mean the same."""
    root = server.strip().rstrip("/")
    return root[: -len(API)] if root.endswith(API) else root


def parse_sse(lines: Iterable[str]) -> Iterator[JobEvent]:
    """Server-Sent Events -> job events. Comments (keepalives) and ``retry:`` are skipped."""
    event, data = "message", list[str]()
    for line in lines:
        if line == "":
            if data:
                yield {"event": event, "job": cast(JobStatus, json.loads("\n".join(data)))}
                if event in TERMINAL:
                    return
            event, data = "message", []
        elif line.startswith(":"):
            continue
        else:
            name, _, value = line.partition(":")
            value = value[1:] if value.startswith(" ") else value
            if name == "event":
                event = value
            elif name == "data":
                data.append(value)


class MoodyLensClient:
    def __init__(
        self,
        server: str = DEFAULT_SERVER,
        api_key: str | None = None,
        *,
        timeout_s: float = 60.0,
        max_retries: int = 2,
        max_retry_wait_s: float = 60.0,
        http: httpx.Client | None = None,
        sleep: Callable[[float], None] = time.sleep,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        headers = {"X-Client": "mml-sdk"}
        if api_key:
            headers["X-API-Key"] = api_key  # listed in the server's MML_API_KEYS: higher limits
        if http is None:
            # The API waits up to 30 s for image/audio; leave headroom for a 25 MB upload.
            self._http = httpx.Client(
                base_url=server_root(server), headers=headers, timeout=httpx.Timeout(timeout_s, connect=5.0)
            )
            self._owns_http = True
        else:
            http.headers.update(headers)
            self._http, self._owns_http = http, False
        self.max_retries = max_retries
        self.max_retry_wait_s = max_retry_wait_s
        self._sleep, self._clock = sleep, clock

    # ----------------------------------------------------------- lifecycle
    def close(self) -> None:
        if self._owns_http:
            self._http.close()

    def __enter__(self) -> MoodyLensClient:
        return self

    def __exit__(self, *_exc: object) -> None:
        self.close()

    # ------------------------------------------------------------- plumbing
    def _request(self, method: str, path: str, *, expect: tuple[int, ...] = (200,), **kwargs: Any) -> httpx.Response:
        attempt = 0
        while True:
            try:
                response = self._http.request(method, API + path, **kwargs)
            except httpx.TimeoutException as exc:
                raise ApiError("The server did not answer in time. Please try again.", 504) from exc
            except httpx.HTTPError as exc:
                raise ApiError("The server can't be reached. Is it running?", 0) from exc
            if response.status_code in expect:
                return response
            error = _error_from(response)
            if response.status_code in RETRY_STATUSES and attempt < self.max_retries:
                attempt += 1
                self._sleep(min(float(error.retry_after or DEFAULT_RETRY_WAIT_S), self.max_retry_wait_s))
                continue
            raise error

    def _get(self, path: str, **params: str | None) -> Any:
        return self._request("GET", path, params={k: v for k, v in params.items() if v is not None}).json()

    def _upload(self, kind: Kind, path: str | Path, expect: int, form: dict[str, str] | None = None) -> Any:
        # httpx rewinds seekable files when building each multipart upload, including retries.
        with Path(path).open("rb") as stream:
            files = {"file": (_UPLOAD_NAME[kind], stream, "application/octet-stream")}
            return self._request("POST", f"/analyze/{kind}", files=files, data=form or None, expect=(expect,)).json()

    # ------------------------------------------------------------ analyses
    def analyze(
        self,
        path: str | Path,
        kind: Kind | None = None,
        *,
        on_progress: ProgressFn | None = None,
        timeout_s: float = 900.0,
    ) -> AnalysisResult:
        """Analyse any supported file; the kind is sniffed unless given. Video waits for its job."""
        kind = kind or detect_kind(path)
        if kind == "video":
            return self.analyze_video(path, on_progress=on_progress, timeout_s=timeout_s)
        return cast(AnalysisResult, self._upload(kind, path, 200))

    def analyze_image(self, path: str | Path) -> AnalysisResult:
        return cast(AnalysisResult, self._upload("image", path, 200))

    def analyze_audio(self, path: str | Path) -> AnalysisResult:
        return cast(AnalysisResult, self._upload("audio", path, 200))

    def start_video(self, path: str | Path, *, callback_url: str | None = None) -> JobStatus:
        """202 Accepted: a job to follow with :meth:`wait`, :meth:`job` or :meth:`stream_events`.

        API 1.5 (E2): with an API key, ``callback_url`` (public https://) also gets a signed POST
        of the final status; check it with :func:`mml_sdk.webhooks.parse_webhook`.
        """
        form = {"callback_url": callback_url} if callback_url else None
        return cast(JobStatus, self._upload("video", path, 202, form))

    def webhook_secret(self) -> WebhookSecret:
        """API 1.5 (E2): this API key's webhook signing secret (403 without a key)."""
        return cast(WebhookSecret, self._get("/webhooks/secret"))

    def analyze_video(
        self, path: str | Path, *, on_progress: ProgressFn | None = None, timeout_s: float = 900.0, poll_s: float = 2.0
    ) -> AnalysisResult:
        job = self.start_video(path)
        return self.wait(job["job_id"], on_progress=on_progress, timeout_s=timeout_s, poll_s=poll_s)

    # ---------------------------------------------------- links and batches (E4)
    def start_url(self, url: str, media_type: MediaType | None = None) -> JobStatus:
        """202: the server downloads ``url`` (https only, public hosts only) and analyses it as a job."""
        body: dict[str, Any] = {"url": url}
        if media_type:
            body["media_type"] = media_type
        return cast(JobStatus, self._request("POST", "/analyze/url", json=body, expect=(202,)).json())

    def analyze_url(
        self, url: str, media_type: MediaType | None = None, *, on_progress: ProgressFn | None = None,
        timeout_s: float = 900.0,
    ) -> AnalysisResult:  # fmt: skip
        job = self.start_url(url, media_type)
        return self.wait(job["job_id"], on_progress=on_progress, timeout_s=timeout_s)

    def start_batch(self, paths: Iterable[str | Path]) -> BatchStatus:
        """202: up to the server's ``batch_max`` files in one request; each becomes a job.

        Kinds come from the bytes on the server; items keep the order of ``paths`` (``index``).
        """
        # Generic names (upload-0, upload-1, ...): local file names never leave this machine.
        with ExitStack() as stack:
            files = [
                ("file", (f"upload-{i}", stack.enter_context(Path(p).open("rb")), "application/octet-stream"))
                for i, p in enumerate(paths)
            ]
            if not files:
                raise ValueError("start_batch needs at least one file")
            return cast(BatchStatus, self._request("POST", "/analyze/batch", files=files, expect=(202,)).json())

    def batch(self, batch_id: str) -> BatchStatus:
        return cast(BatchStatus, self._get(f"/batches/{batch_id}"))

    def wait_batch(
        self, batch_id: str, *, on_progress: Callable[[BatchStatus], None] | None = None, timeout_s: float = 1800.0,
        poll_s: float = 2.0,
    ) -> BatchStatus:  # fmt: skip
        """Poll until every item is done or failed. Item failures are data, not exceptions."""
        deadline = self._clock() + timeout_s
        while True:
            status = self.batch(batch_id)
            if status["status"] == "done":
                return status
            if on_progress is not None:
                on_progress(status)
            if self._clock() >= deadline:
                raise ApiError("The batch took too long. Its jobs keep running; check them later.", 504)
            self._sleep(poll_s)

    # ----------------------------------------------------------------- jobs
    def job(self, job_id: str) -> JobStatus:
        return cast(JobStatus, self._get(f"/jobs/{job_id}"))

    def cancel(self, job_id: str) -> None:
        self._request("DELETE", f"/jobs/{job_id}", expect=(204,))

    def wait(
        self, job_id: str, *, on_progress: ProgressFn | None = None, timeout_s: float = 900.0, poll_s: float = 2.0
    ) -> AnalysisResult:
        """Poll until done or failed. On timeout the job is cancelled and :class:`ApiError` raised."""
        deadline = self._clock() + timeout_s
        while True:
            job = self.job(job_id)
            if job["status"] == "done" and job.get("result"):
                return cast(AnalysisResult, job["result"])
            if job["status"] == "failed":
                raise ApiError(job.get("error") or "The video analysis failed.", 422)
            if on_progress is not None:
                on_progress(job)
            if self._clock() >= deadline:
                try:
                    self.cancel(job_id)
                except ApiError:
                    pass  # best effort: the job expires on its own
                raise ApiError("The video analysis took too long and was cancelled. Try a shorter clip.", 504)
            self._sleep(poll_s)

    def stream_events(self, job_id: str, *, read_timeout_s: float = 60.0) -> Iterator[JobEvent]:
        """Live job state (E1, GET /jobs/{id}/events) until ``done`` or ``failed``.

        The server sends a keepalive every 15 s, so ``read_timeout_s`` only trips on a dead
        connection. A 503 means too many live streams are open: fall back to :meth:`wait`.
        """
        timeout = httpx.Timeout(read_timeout_s, connect=5.0)
        with self._http.stream("GET", f"{API}/jobs/{job_id}/events", timeout=timeout) as response:
            if response.status_code != 200:
                response.read()
                raise _error_from(response)
            yield from parse_sse(response.iter_lines())

    # -------------------------------------------------------- stored results
    def analysis(self, analysis_id: str) -> AnalysisResult:
        return cast(AnalysisResult, self._get(f"/analyses/{analysis_id}"))

    def explanation(self, analysis_id: str, method: str | None = None, target: str | None = None) -> dict[str, Any]:
        return cast(dict[str, Any], self._get(f"/analyses/{analysis_id}/explanation", method=method, target=target))

    def forensics(self, analysis_id: str) -> dict[str, Any]:
        return cast(dict[str, Any], self._get(f"/analyses/{analysis_id}/forensics"))

    def audio_explanation(self, analysis_id: str) -> dict[str, Any]:
        return cast(dict[str, Any], self._get(f"/analyses/{analysis_id}/audio-explanation"))

    def receipt(self, analysis_id: str) -> Receipt:
        """B4: the signed verdict and scores of a stored result."""
        return cast(Receipt, self._get(f"/analyses/{analysis_id}/receipt"))

    def verify_receipt(self, receipt: Mapping[str, Any]) -> ReceiptCheck:
        response = self._request("POST", "/receipts/verify", json=dict(receipt))
        return cast(ReceiptCheck, response.json())

    # ------------------------------------------------------------------ ops
    def health(self) -> dict[str, Any]:
        return cast(dict[str, Any], self._get("/health"))

    def ready(self) -> tuple[bool, dict[str, Any]]:
        """(ready, body). Never retries: a 503 here is the answer, not a reason to wait."""
        try:
            response = self._http.get(f"{API}/ready")
        except httpx.HTTPError as exc:
            raise ApiError("The server can't be reached. Is it running?", 0) from exc
        try:
            body = response.json()
        except ValueError:
            body = {}
        return response.status_code == 200, body if isinstance(body, dict) else {}

    def models(self) -> list[ModelInfo]:
        return cast(list[ModelInfo], self._get("/models"))

    def features(self) -> Features | None:
        """What this server allows (API 1.4); None on an older server without the endpoint."""
        try:
            return cast(Features, self._get("/features"))
        except ApiError as exc:
            if exc.status == 404:
                return None
            raise
