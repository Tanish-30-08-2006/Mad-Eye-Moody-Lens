"""API contract (design doc Section 4).

These Pydantic models ARE the contract with ``frontend/src/api/client.ts``.
Field names, verdict strings, task strings and job statuses must never change
inside ``/api/v1``; only optional fields may be added (and ``API_VERSION`` bumped).
"""

from __future__ import annotations

import re
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

API_VERSION = "1.9"  # 1.5 E2/D3; 1.7 E5; 1.8 F3 browser model; 1.9 A6 aasist model key

Verdict = Literal["likely_real", "uncertain", "likely_fake"]
MediaType = Literal["image", "audio", "video"]
Task = Literal["ai_generated_image", "face_manipulation", "synthetic_speech"]
JobState = Literal["queued", "running", "done", "failed"]
JobStage = Literal["queued", "frames", "audio", "finalising"]
# A5: how the per-check scores become the overall score (details.aggregation, MML_AGGREGATION).
Aggregation = Literal["max", "weighted", "mean_logit"]

# --- additive in 1.2: independent evidence next to the model scores (area A) ---
EvidenceKind = Literal[
    "c2pa",
    "watermark",
    "ela",
    "noise_residual",
    "spectrum",
    "jpeg",
    "metadata",
    "container",
    "detector",
    "temporal",
    "lip_sync",
    "rppg",
    "known_match",
]
Strength = Literal["strong", "moderate", "weak", "none"]
Direction = Literal["fake", "real", "neutral"]

DISCLAIMER = (
    "This is a probabilistic estimate from pretrained models, not forensic proof. "
    "Results can be wrong, especially on content unlike the models' training data."
)


# Last line of defence (round 6): a probability field never holds NaN, infinity or > 1.
Probability = Annotated[float, Field(ge=0.0, le=1.0, allow_inf_nan=False)]


class Segment(BaseModel):
    start: float
    end: float
    fake_probability: Probability


class ModelScore(BaseModel):
    model: str
    task: Task
    fake_probability: Probability


class Evidence(BaseModel):
    """One finding from an evidence extractor (provenance, watermark, forensics, ...).

    Evidence is shown next to the model scores; it changes the verdict only under
    ``MML_EVIDENCE_POLICY=provenance_override`` and only for strong provenance
    findings (valid C2PA AI claim, decoded known watermark, known-fake match).
    ``details`` never holds pixels, prompts, raw EXIF or other personal data.
    """

    kind: EvidenceKind
    source: str = Field(description="tool or model id + version, for reproducibility")
    summary: str = Field(description="plain-language, shown verbatim in the UI")
    strength: Strength
    direction: Direction
    score: float | None = Field(default=None, description="only when the signal is a calibrated probability")
    details: dict = {}


class SummaryItem(BaseModel):
    """One line of the "why this verdict" list (template-based, never an LLM)."""

    id: str = Field(description="template id, stable across releases (frontend i18n key)")
    text: str
    strength: Strength
    source: str


class TrackPoint(BaseModel):
    time_s: float
    fake_probability: Probability


class FaceTrack(BaseModel):
    """A7: one face followed across a video's sampled frames (``details.tracks``, additive in 1.3).

    Boxes are linked by overlap only (no identity model). ``flicker`` is the mean change in
    P(fake) between consecutive observations, the indicator the temporal evidence judges;
    the other statistics are reported for the viewer and the benchmark.
    """

    track_id: int = Field(description="1..n in order of first appearance")
    frames: int = Field(description="sampled frames in which this face was found")
    start_s: float
    end_s: float
    mean: Probability
    max: Probability
    volatility: float = Field(description="standard deviation of the track's scores")
    flicker: float = Field(description="mean |change in P(fake)| between consecutive observations")
    max_jump: float = Field(description="largest single change between consecutive observations")
    box_jitter: float = Field(description="median centre shift between observations / box diagonal")
    points: list[TrackPoint]


class AnalysisResult(BaseModel):
    analysis_id: str
    media_type: MediaType
    verdict: Verdict
    fake_probability: float
    scores: list[ModelScore]
    segments: list[Segment] = []
    # Per-media keys: image faces_found; audio duration_s; video frames_sampled,
    # frames_with_face, max_frame_probability, fraction_flagged, audio_checked
    # (absent = the video has no audio track), tracks (1.3: list of FaceTrack).
    details: dict = {}
    processing_ms: int
    disclaimer: str = DISCLAIMER
    # --- additive in 1.1 (ignored by older clients) ---
    model_versions: dict[str, str] = {}
    explanation_available: bool = False
    api_version: str = API_VERSION
    # --- additive in 1.2 ---
    evidence: list[Evidence] = []
    summary: list[SummaryItem] = []
    forensics_available: bool = False  # GET /analyses/{id}/forensics has layers


class JobStatus(BaseModel):
    job_id: str
    status: JobState
    progress: float = 0.0  # video: 0-1 over sampled frames; holds at 1.0 during audio + finalising
    result: AnalysisResult | None = None
    error: str | None = None
    stage: JobStage | None = None  # additive in 1.1


class BitMindVideoJobStatus(BaseModel):
    job_id: str
    status: JobState
    stage: Literal["queued", "uploading", "analysing"] | None = None
    result: dict | None = None
    error: str | None = None
    status_code: int | None = None


class ModelInfo(BaseModel):
    key: Literal["image", "face", "audio", "video", "aasist", "audio_ssl"]  # "aasist": API 1.9 (A6), when enabled
    name: str
    media_type: str
    loaded: bool
    max_duration_s: float | None = None
    # additive in 1.4 (F1): the pinned revision a worker reports, so a browser can tell that a
    # stored result came from older models. None until a worker with the model is up.
    revision: str | None = None
    # additive in 1.5 (D3): ``loaded`` = a worker can serve it now; ``resident`` = it is in memory
    # now (false for an idle lazy model, which loads on the next request); ``lazy`` = MML_LAZY_MODELS.
    resident: bool | None = None
    lazy: bool = False


# --- additive in 1.2: B1 multi-method explanations ---
ExplainMethod = Literal["gradcam", "gradcampp", "eigencam", "scorecam"]  # ?method= values
ExplainTarget = Literal["face", "image"]  # face model on crops | Swin image model, whole image
MethodName = Literal["grad-cam", "grad-cam++", "eigen-cam", "score-cam"]  # Explanation.method


class Faithfulness(BaseModel):
    """Deletion check: hiding the map's top pixels must lower P(fake) more than hiding random ones."""

    fraction: float = Field(description="share of pixels hidden")
    original: float = Field(description="P(fake) on the unmodified input")
    deletion_drop: float = Field(description="fall in P(fake) when the map's top pixels are hidden")
    random_drop: float = Field(description="fall in P(fake) when as many random pixels are hidden")
    applicable: bool = Field(description="the model leaned fake (P >= 0.5), so the check means something")
    low: bool = Field(description="applicable, and the map did no better than random")


class FaceHeatmap(BaseModel):
    source: Literal["image", "frame"]
    time_s: float | None = None
    face_index: int
    box: tuple[int, int, int, int] = Field(description="x0, y0, x1, y1 in original pixels (crop incl. margin)")
    fake_probability: float
    heatmap_png: str = Field(description="base64 PNG, 224x224 8-bit greyscale attention; no image pixels")
    faithfulness: Faithfulness | None = None  # additive in 1.2


class ExplanationRef(BaseModel):
    target: ExplainTarget
    method: ExplainMethod


class Explanation(BaseModel):
    analysis_id: str
    model: str
    method: MethodName = "grad-cam"
    target_class: Literal["fake"] = "fake"
    layer: str = "features[-1]"
    items: list[FaceHeatmap]
    # --- additive in 1.2 ---
    target: ExplainTarget = "face"
    available: list[ExplanationRef] = []  # every (target, method) stored for this analysis


class AudioSaliencyWindow(BaseModel):
    """B2: occlusion saliency for one window: a bands x seconds grid of numbers, never audio."""

    start: float
    end: float
    fake_probability: float
    bands_hz: list[float] = Field(description="rows + 1 frequency edges, low to high")
    time_edges: list[float] = Field(description="cols + 1 edges in seconds, absolute in the file")
    rows: int
    cols: int
    values: list[float] = Field(description="rows x cols, row-major (lowest band first), in [0, 1]")
    max_drop: float = Field(description="largest fall in the log-odds of 'synthetic' when one patch is hidden")


class AudioExplanation(BaseModel):
    """GET /analyses/{id}/audio-explanation (additive in 1.2)."""

    analysis_id: str
    model: str
    method: Literal["occlusion"] = "occlusion"
    windows: list[AudioSaliencyWindow]


class ForensicLayer(BaseModel):
    """A coarse grid of numbers in [0, 1] (row-major); the browser draws it over the local file.

    Grids are block statistics (e.g. 32 x 32), never pixels. ``spatial`` is False for
    layers that are not image positions (the frequency spectrum).
    """

    name: str
    kind: EvidenceKind
    rows: int
    cols: int
    values: list[float]
    spatial: bool = True
    description: str


class ForensicsView(BaseModel):
    analysis_id: str
    layers: list[ForensicLayer]


# --- additive in 1.3: B4 signed receipts ---
class Receipt(BaseModel):
    """GET /analyses/{id}/receipt: what this server concluded, HMAC-signed.

    A report built in the browser embeds it, so anyone can later ask this server
    (``POST /receipts/verify``) whether the verdict and scores in a report were edited.
    It never holds media, file names or a file hash: the report's SHA-256 is computed in
    the browser and is not covered by the signature.
    """

    # An unknown field is refused rather than ignored: a report must not carry unsigned claims.
    model_config = ConfigDict(extra="forbid")

    receipt_version: Literal[1] = 1
    analysis_id: str
    media_type: MediaType
    verdict: Verdict
    fake_probability: Probability
    scores: list[ModelScore]
    model_versions: dict[str, str] = {}
    created_at: str = Field(description="ISO 8601, UTC")
    expires_at: str = Field(description="ISO 8601, UTC: the result is deleted then; the receipt stays verifiable")
    api_version: str
    algorithm: Literal["HMAC-SHA256"] = "HMAC-SHA256"
    key_id: str = Field(description="identifies the signing key, so a rotated key is recognisable")
    signature: str = Field(description="hex HMAC over the other fields as canonical JSON")


class ReceiptCheck(BaseModel):
    valid: bool
    message: str = Field(description="plain language, shown verbatim")


# --- additive in 1.4: E4 batch + URL analysis, server features ---
class BatchItem(BaseModel):
    """One file of a batch, in request order. A refused file has an error and no job."""

    index: int = Field(description="position of the file in the request (file names are never kept)")
    media_type: MediaType | None = None
    job_id: str | None = None
    status: JobState
    progress: float = 0.0
    stage: JobStage | None = None
    error: str | None = None
    result: AnalysisResult | None = None


class BatchStatus(BaseModel):
    """POST /analyze/batch (202) and GET /batches/{id}: every item's job state in one answer."""

    batch_id: str
    status: Literal["running", "done"] = Field(description="done once every item is done or failed")
    total: int
    done: int
    failed: int
    progress: float = Field(description="mean over items; a finished item counts as 1")
    items: list[BatchItem]


class UrlRequest(BaseModel):
    """POST /analyze/url body. The URL is used for the download only: never stored or logged."""

    model_config = ConfigDict(extra="forbid")

    url: str = Field(max_length=2048)
    media_type: MediaType | None = Field(default=None, description="omit to detect it from the downloaded bytes")


class BrowserModel(BaseModel):
    """API 1.8 (F3): the image model a browser may run itself ("check on my device")."""

    model_id: str
    name: str = Field(description="directory under path, in Transformers.js layout")
    path: str = Field(description="URL prefix the files are served from")
    precision: Literal["int8"]
    size_mb: float
    licence: str


class Features(BaseModel):
    """GET /features: what this deployment allows, so clients only offer what will work."""

    api_version: str
    url_analysis: bool
    batch_max: int
    aggregation: Aggregation = Field(description="how this server combines the checks (MML_AGGREGATION)")
    max_mb: dict[str, int]
    # additive in 1.5 (E2): POST /analyze/video accepts callback_url (API-key clients only)
    webhooks: bool = False
    # additive in 1.8 (F3): present only when an in-browser model export is configured
    browser_model: BrowserModel | None = None


class WebhookSecret(BaseModel):
    """GET /webhooks/secret (API 1.5, E2): how to verify this API key's webhook deliveries."""

    secret: str = Field(description="hex HMAC key for X-MML-Signature; specific to the calling API key")
    signature_header: str = "X-MML-Signature"
    timestamp_header: str = "X-MML-Timestamp"
    scheme: str = Field(description="what the signature is computed over")
    tolerance_s: int = Field(description="refuse deliveries whose timestamp is further than this from now")


class ErrorBody(BaseModel):
    error: str


# ------------------------------------------------ duplicate image detection
class DuplicateGroup(BaseModel):
    group_id: str
    sha256: str
    files: list[str]
    count: int


class SimilarMatch(BaseModel):
    file_a: str
    file_b: str
    hamming_distance: int
    similarity_percent: float
    classification: Literal["very_similar", "potentially_similar"]


class NoStrongMatch(BaseModel):
    file_a: str
    file_b: str
    hamming_distance: int
    similarity_percent: float


class FailedFile(BaseModel):
    filename: str
    error: str


class DuplicateSummary(BaseModel):
    total_images: int
    valid_images: int
    failed_images: int
    total_comparisons: int
    exact_duplicate_groups: int
    exact_duplicate_pairs: int
    very_similar_pairs: int
    potentially_similar_pairs: int
    no_match_pairs: int


class DuplicateCompareResponse(BaseModel):
    success: bool
    total_images: int
    valid_images: int
    failed_images: int
    total_comparisons: int
    exact_duplicate_groups: list[DuplicateGroup] = []
    similar_matches: list[SimilarMatch] = []
    no_strong_matches: list[NoStrongMatch] = []
    failed_files: list[FailedFile] = []
    summary: DuplicateSummary
    disclaimer: str = (
        "Perceptual hash similarity and SHA-256 byte fingerprints are mathematical "
        "comparisons, not forensic proof of common origin or image authenticity."
    )


# ------------------------------------------------ multi-stakeholder auth & RBAC
UserRoleType = Literal["public", "journalist", "enterprise_admin", "govt_officer"]
SubscriptionTierType = Literal["community", "journalist_pro", "enterprise_suite", "sovereign_govtech"]
RoleStatusType = Literal["active", "pending_approval", "rejected"]


class UserProfile(BaseModel):
    user_id: str | None = None
    email: str
    role: UserRoleType
    role_status: RoleStatusType = "active"
    requested_role: UserRoleType | None = None
    org_name: str | None = None
    subscription_tier: SubscriptionTierType
    permissions: list[str] = []
    is_anonymous: bool = False


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: int
    user: UserProfile


class LoginRequest(BaseModel):
    email: str
    password: str


class RegisterRequest(BaseModel):
    email: str
    password: str
    role: str = "public"
    org_name: str | None = None


class RefreshTokenRequest(BaseModel):
    refresh_token: str


class LogoutRequest(BaseModel):
    refresh_token: str | None = None


class DemoAccountInfo(BaseModel):
    stakeholder_name: str
    role: UserRoleType
    tier: SubscriptionTierType
    email: str
    password: str = ""
    description: str
    unlocked_features: list[str]


class OAuthProviderInfo(BaseModel):
    provider_id: str
    name: str
    auth_url: str
    enabled: bool = True
    client_id: str | None = None


class OAuthCallbackRequest(BaseModel):
    provider: str
    code: str
    role: UserRoleType | None = None
    redirect_uri: str | None = None
    code_verifier: str | None = None


PKCE_VERIFIER_PATTERN = re.compile(r"^[A-Za-z0-9\-._~]{43,128}$")


class GoogleOAuthRequest(BaseModel):
    code: str
    redirect_uri: str
    role: str = "public"
    code_verifier: str = Field(..., min_length=43, max_length=128)

    @field_validator("code_verifier")
    @classmethod
    def _validate_code_verifier(cls, value: str) -> str:
        clean = value.strip()
        if not PKCE_VERIFIER_PATTERN.fullmatch(clean):
            raise ValueError("Invalid PKCE code_verifier: must be 43-128 unreserved URL characters.")
        return clean


class AdminApproveJournalistRequest(BaseModel):
    email: str
    approved: bool = True
    org_name: str | None = None


class AdminRoleAssignRequest(BaseModel):
    email: str
    role: UserRoleType
    org_name: str | None = None


class AdminUserStatusRequest(BaseModel):
    email: str
    is_active: bool
