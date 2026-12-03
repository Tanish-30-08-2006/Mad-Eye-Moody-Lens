"""Response shapes of /api/v1, as ``TypedDict``s (typing without a runtime dependency).

They mirror ``backend/app/schemas.py``; ``tests/test_against_host.py`` fails when a field
is added there and not here. Fields added after API 1.0 are optional (``NotRequired``),
because an older server leaves them out.
"""

from __future__ import annotations

from typing import Any, Literal, NotRequired, TypedDict

Verdict = Literal["likely_real", "uncertain", "likely_fake"]
MediaType = Literal["image", "audio", "video"]
JobState = Literal["queued", "running", "done", "failed"]


class Segment(TypedDict):
    start: float
    end: float
    fake_probability: float


class ModelScore(TypedDict):
    model: str
    task: str
    fake_probability: float


class Evidence(TypedDict):
    kind: str
    source: str
    summary: str
    strength: str
    direction: str
    score: float | None
    details: dict[str, Any]


class SummaryItem(TypedDict):
    id: str
    text: str
    strength: str
    source: str


class AnalysisResult(TypedDict):
    analysis_id: str
    media_type: MediaType
    verdict: Verdict
    fake_probability: float
    scores: list[ModelScore]
    segments: list[Segment]
    details: dict[str, Any]
    processing_ms: int
    disclaimer: str
    model_versions: NotRequired[dict[str, str]]
    explanation_available: NotRequired[bool]
    api_version: NotRequired[str]
    evidence: NotRequired[list[Evidence]]
    summary: NotRequired[list[SummaryItem]]
    forensics_available: NotRequired[bool]


class JobStatus(TypedDict):
    job_id: str
    status: JobState
    progress: float
    result: NotRequired[AnalysisResult | None]
    error: NotRequired[str | None]
    stage: NotRequired[str | None]


class JobEvent(TypedDict):
    """One Server-Sent Event from GET /jobs/{id}/events: ``progress``, ``done`` or ``failed``."""

    event: str
    job: JobStatus


class Receipt(TypedDict):
    receipt_version: int
    analysis_id: str
    media_type: MediaType
    verdict: Verdict
    fake_probability: float
    scores: list[ModelScore]
    model_versions: dict[str, str]
    created_at: str
    expires_at: str
    api_version: str
    algorithm: str
    key_id: str
    signature: str


class ReceiptCheck(TypedDict):
    valid: bool
    message: str


class ModelInfo(TypedDict):
    key: str
    name: str
    media_type: str
    loaded: bool  # a worker can serve it now (an idle lazy model loads on first use)
    max_duration_s: NotRequired[float | None]  # available for the SSL audio model
    revision: NotRequired[str | None]
    resident: NotRequired[bool | None]  # API 1.5 (D3): in memory right now
    lazy: NotRequired[bool]  # API 1.5 (D3)


class BatchItem(TypedDict):
    """One file of a batch, in request order (``index``); a refused file has ``error`` and no job."""

    index: int
    media_type: NotRequired[MediaType | None]
    job_id: NotRequired[str | None]
    status: JobState
    progress: float
    stage: NotRequired[str | None]
    error: NotRequired[str | None]
    result: NotRequired[AnalysisResult | None]


class BatchStatus(TypedDict):
    batch_id: str
    status: Literal["running", "done"]
    total: int
    done: int
    failed: int
    progress: float
    items: list[BatchItem]


class UrlRequest(TypedDict):
    url: str
    media_type: NotRequired[MediaType | None]


class Features(TypedDict):
    api_version: str
    url_analysis: bool
    batch_max: int
    aggregation: str
    max_mb: dict[str, int]
    webhooks: NotRequired[bool]  # API 1.5 (E2)
    browser_model: NotRequired[dict[str, Any] | None]  # API 1.8 (F3): in-browser model, if offered


class WebhookSecret(TypedDict):
    """GET /webhooks/secret (API 1.5, E2)."""

    secret: str
    signature_header: str
    timestamp_header: str
    scheme: str
    tolerance_s: int
