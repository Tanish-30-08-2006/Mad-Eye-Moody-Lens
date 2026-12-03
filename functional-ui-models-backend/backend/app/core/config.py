"""Runtime configuration.

Every behaviour of the backend is driven by ``MML_*`` environment variables
(design doc Section 11). Values marked *frontend parity* must equal the
constants in ``frontend/src/config/models.ts``; ``scripts/check_parity.py``
fails CI when they drift apart.
"""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Annotated, Any, Literal

from pydantic import AliasChoices, Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

from app.schemas import Aggregation


class Settings(BaseSettings):
    # env_ignore_empty: an empty MML_X= (a blank Render/.env field) means "use the default", so an
    # empty model pin stays None and an empty MML_API_KEYS is [] instead of a JSON error at start-up.
    model_config = SettingsConfigDict(env_file=".env", env_prefix="MML_", extra="ignore", env_ignore_empty=True)

    # ------------------------------------------------------------------ runtime
    env: Literal["development", "test", "production"] = "production"
    log_level: str = "INFO"

    # ------------------------------------------------------------------- models
    # "real" loads the pretrained weights; "stub" returns fixed scores so CI and
    # integration tests never download or import PyTorch.
    detector_backend: Literal["real", "stub"] = "real"
    image_model_id: str = "Organika/sdxl-detector"
    image_model_revision: str | None = None  # pin to a HF commit hash in production
    face_model_id: str = "Xicor9/efficientnet-b0-ffpp-c23"
    face_model_url: str = (
        "https://huggingface.co/Xicor9/efficientnet-b0-ffpp-c23/resolve/main/efficientnet_b0_ffpp_c23.pth"
    )
    face_model_sha256: str | None = None  # verified at load when set
    face_model_normalize: bool = False  # ImageNet normalisation; chosen by the benchmark
    audio_model_id: str = "MelodyMachine/Deepfake-audio-detection-V2"
    audio_model_revision: str | None = None
    ssl_audio_enabled: bool = False
    ssl_audio_model_path: Path = Path("/ssl-model/ssl-aasist.pt")
    ssl_audio_sha256: str | None = None
    ssl_audio_max_seconds: float = Field(default=8.0, gt=0, le=600)
    # A6/A8: extra pinned weights fetched by scripts.download_models (--aasist, --syncnet) into
    # this folder (git-ignored). Docker: mounted read-only at /data/weights.
    weights_dir: str = "../data/weights"
    # A6: AASIST as a second synthetic-speech model (A5 ensemble). Off by default: needs the weights.
    aasist_enabled: bool = False
    aasist_sha256: str = "51d2d9cf0738172f61e2a384ec50a54a55363240f67c971ed55a92435bc1a1c0"  # upstream AASIST.pth
    # A8: SyncNet lip-sync check on videos (evidence, display-only). Off by default: needs the weights.
    syncnet_enabled: bool = False
    syncnet_sha256: str = "961e8696f888fce4f3f3a6c3d5b3267cf5b343100b238e79b2659bff2c605442"  # syncnet_v2.model

    # No GPU is available for the demo or deployment (design doc Section 9).
    device: Literal["cpu", "cuda"] = "cpu"
    # D1: registry keys scored with ONNX Runtime from MML_ONNX_DIR (python -m scripts.export_onnx);
    # the rest stay on torch. Same Detector interface. Measured on the laptop (onnx_parity):
    #   face  fp32  |dp| 0.0003, ~6x faster  -> recommended: ["face"]
    #   image int8  |dp| 0.028 (> the 0.02 gate), 4x smaller, ~20 % faster -> only after C1 validates
    #   audio int8  |dp| 0.024, smaller but SLOWER than torch -> keep on torch
    # Explanations needing gradients (face Grad-CAM, Swin maps) stay on torch, loaded lazily.
    onnx_models: list[Literal["image", "face", "audio"]] = Field(default_factory=list)
    onnx_dir: str = "data/onnx"
    onnx_precision: Literal["int8", "fp32"] = "int8"
    onnx_threads: int = 2  # intra-op threads per session; keep (API + workers x threads) <= cores
    # F3: the int8 image model in Transformers.js layout (python -m scripts.export_onnx --web),
    # served to browsers that opt in to "check on my device". Unset or missing: the option is hidden.
    web_models_dir: str | None = None
    torch_threads: int = 2

    # ------------------------------------------------- verdicts (frontend parity)
    band_low: float = 0.35
    band_high: float = 0.65
    # A5: max | weighted | mean_logit (app/services/aggregate.py). Bands are the same for all.
    aggregation: Aggregation = "max"
    # Used by "weighted" and "mean_logit": task -> weight.
    aggregation_weights: dict[str, float] = Field(
        default_factory=lambda: {
            "ai_generated_image": 1.0,
            "face_manipulation": 1.0,
            "synthetic_speech": 1.0,
        }
    )

    # --------------------------------------------- limits (frontend parity: MB)
    max_image_mb: int = 10
    max_audio_mb: int = 25
    max_video_mb: int = 100
    max_audio_s: float = 600.0
    max_video_s: float = 600.0
    max_image_pixels: int = 40_000_000
    # 4K = 3840 x 2160 in EITHER orientation: the shorter side may be up to max_video_height and
    # the longer side up to max_video_long_side. (Earlier, only the height was checked, so a
    # phone's portrait 4K video, 2160 x 3840, was refused while the same video in landscape passed.)
    max_video_height: int = 2160  # name kept for .env compatibility (MML_MAX_VIDEO_HEIGHT): it is the SHORT side
    max_video_long_side: int = 3840

    # ------------------------------------------- pipelines (frontend parity)
    video_frames: int = 24
    video_flag_threshold: float = 0.5
    video_check_audio: bool = True
    # A soundtrack whose peak stays below this is digital silence: not scored as speech.
    video_silence_dbfs: float = -60.0
    audio_window_s: float = 4.0
    face_max: int = 4
    face_margin: float = 0.25

    # ----------------------------------------------------------- explanations
    explain_enabled: bool = True
    explain_max_frames: int = 3
    # B1: CAM methods computed in the task (the upload is gone afterwards). gradcam,
    # gradcampp and eigencam share one forward/backward (~0.2 s for 2 faces on CPU). scorecam costs
    # one forward per channel (top-k only: ~2.6 s per face), so it is opt-in and images only.
    explain_methods: list[str] = Field(default_factory=lambda: ["gradcam", "gradcampp", "eigencam"])
    explain_image_model: bool = True  # whole-image maps from the Swin image model
    explain_faithfulness: bool = True  # deletion check per map (2 extra forward passes)
    scorecam_top_k: int = 32
    # B2: time-frequency occlusion on the most suspicious 4 s window (24 masked copies, ~3 s on
    # CPU with the real wav2vec2 model); skipped, never failing the analysis, past the budget.
    audio_saliency: bool = True
    audio_saliency_budget_s: float = 6.0

    # ------------------------------------------- evidence (area A)
    # Extractors run in the workers after the model scores (app/forensics/). Each one is
    # optional: a missing library skips it and records the name in details.evidence_skipped.
    forensics_enabled: list[str] = Field(
        default_factory=lambda: [
            "known_match",  # E5 first: cheap (one PDQ hash) and, when it matches, decisive
            "c2pa",
            "metadata",
            "container",
            "watermark_image",
            "watermark_audio",
            "ela",
            "noise_residual",
            "spectrum",
            "jpeg",
            "lip_sync",  # A8, when MML_SYNCNET_ENABLED (else it doesn't apply and isn't listed)
            "rppg",  # A9, experimental and the costliest (reads ~15 s of frames): last, so the budget cuts it first
        ]
    )
    # "display": evidence is shown, the verdict stays max-over-scores. "provenance_override":
    # a strong provenance finding (C2PA AI claim, decoded watermark, known fake) sets likely_fake.
    evidence_policy: Literal["display", "provenance_override"] = "display"
    forensics_grid: int = 32  # rows = cols of every forensic layer (block statistics, not pixels)
    forensics_max_side: int = 4096  # larger images are analysed on a centre crop of this size
    forensics_time_budget_s: float = 8.0  # remaining extractors are skipped once exceeded
    # PEM bundle of trusted C2PA signing roots (e.g. the C2PA trust list). Unset: signatures
    # are still checked, but every issuer shows as "not on the trust list".
    c2pa_trust_anchors_path: str | None = None
    ela_quality: int = 90
    # E5 known-fake matching (PDQ). 31 of 256 bits is PDQ's usual match threshold; tune with C1.
    known_match_threshold: int = 31
    known_match_min_quality: int = 50  # PDQ quality below this = too little detail to compare
    known_match_video_frames: int = 16  # frames hashed per video (query and upload)
    known_match_video_min_frames: int = 3  # frames that must match one entry for a video match
    known_fakes_refresh_s: float = 60.0  # workers reload the hash list this often
    known_fakes_max_hashes: int = 64  # per entry (a video's distinct frames)
    # A8 lip sync (SyncNet; display-only). Thresholds: see app/forensics/lip_sync.py.
    lip_sync_min_seconds: float = 3.0
    lip_sync_window_s: float = 4.0  # scored from the middle of the video (CPU budget)
    lip_sync_conf_ok: float = 3.0  # SyncNet confidence (median - min distance) for "a clear match"
    lip_sync_max_offset: int = 6  # frames (240 ms): within this, "in sync"; upstream's own demo is at 3
    # A9 rPPG (experimental, display-only). Thresholds sit between synthetic cases; C1 decides keep/drop.
    rppg_min_seconds: float = 10.0  # contiguous video needed
    rppg_min_fps: float = 15.0
    rppg_window_s: float = 15.0  # analysed from the middle of the video
    rppg_detect_every: int = 15  # frames between face detections (the face must stay steady)
    rppg_snr_ok_db: float = 3.0  # a region "shows a clear pulse" at or above this SNR
    rppg_agree_bpm: float = 6.0  # regions (and POS vs CHROM) within this agree
    rppg_disagree_bpm: float = 12.0  # clear regions this far apart disagree
    # Indicator thresholds; above one, the indicator reports strength "weak". Set between the
    # clean and manipulated values of the synthetic cases in tests/test_forensics.py (clean
    # ELA ~3.8 vs splice ~11.7; noise ~3.2 vs ~8.7; spectrum z ~2.5 vs ~8.8; JPEG ~0.09
    # single vs ~0.27 double). The benchmark (C1) must re-set them on real data.
    ela_ratio_threshold: float = 6.0
    noise_ratio_threshold: float = 5.0
    spectrum_peak_threshold: float = 6.0
    jpeg_double_threshold: float = 0.18
    watermark_max_hamming: int = 4  # bits of 48 (SDXL) that may differ for a match
    audio_watermark_threshold: float = 0.5  # AudioSeal per-sample probability
    # AudioSeal loads its checkpoint with pickle: pin it like the face weights (download_models prints it).
    audioseal_detector_sha256: str | None = None
    audio_watermark_max_s: float = 60.0  # only the first minute is scanned (CPU budget on the fast queue)
    # Evidence summary (B3): at most this many "why this verdict" lines, strongest first.
    summary_max_items: int = 6

    # ------------------------------------- A7 face tracks + temporal consistency (video)
    # Runs on the face scores already computed (no model, no decoding) during stage=finalising.
    temporal_enabled: bool = True
    track_min_iou: float = 0.3  # a face joins the open track whose last box overlaps it at least this much
    temporal_min_frames: int = 4  # shorter tracks are listed in details.tracks but not judged
    temporal_max_tracks: int = 8  # the longest tracks are kept
    # Placeholders between the synthetic cases in tests/test_temporal.py (a smooth trend ~0.06,
    # an on/off swap ~0.6; two faces 0.8 vs 0.2). The benchmark (C1) must re-set them on FF++.
    temporal_flicker_threshold: float = 0.25
    temporal_track_gap: float = 0.3

    # ------------------------------------------------------------- queueing
    sync_timeout_s: float = 30.0
    max_queue_depth: int = 50
    job_ttl_h: int = 24
    result_retention_days: int = 7

    # ------------------------------------------- D2 result cache, E1 live progress
    # Same bytes + same models/pipeline/settings -> the stored result is returned without a task.
    # Redis holds only HMAC(file hash) -> analysis id, never results or media, for the retention period.
    result_cache_enabled: bool = True
    # Server-Sent Events for video jobs (GET /jobs/{id}/events). One API process (rule 7) holds
    # a thread per open stream, so the count is capped; past it the client keeps polling.
    sse_max_streams: int = 20
    sse_max_s: float = 900.0  # longest a stream stays open (video hard limit + margin)
    sse_keepalive_s: float = 15.0  # comment line so proxies don't time out an idle stream

    # ------------------------------------------------- E4 batch + URL analysis
    # POST /analyze/batch: at most this many files per request, each becoming a job. The whole
    # request is still capped by nginx (client_max_body_size), so batches are of small files.
    batch_max: int = 10
    # POST /analyze/url: the server downloads public media itself. Off by default: it makes the
    # API an outbound HTTP client, so a deployment opts in (the laptop .env.example does).
    url_fetch_enabled: bool = False
    url_allowed_ports: list[int] = Field(default_factory=lambda: [443])  # HTTPS only, no port scans
    url_max_redirects: int = 2  # every hop is re-checked (scheme, port, public address)
    url_connect_timeout_s: float = 5.0
    url_timeout_s: float = 30.0  # whole download, including redirects
    # E2: signed webhooks for video jobs (API-key clients only). Off by default: like links,
    # each delivery is a request from this server to an address a client chose.
    webhooks_enabled: bool = False
    webhook_timeout_s: float = 5.0  # connect + reply; a slow receiver must not hold a worker
    webhook_retry_countdowns: list[int] = Field(default_factory=lambda: [10, 60, 300])  # 3 retries, backoff
    webhook_timestamp_tolerance_s: int = 300  # what receivers are told to accept (replay window)

    # ------------------------------------------------- E8 abuse protection
    # Past this fraction of MML_MAX_QUEUE_DEPTH, anonymous video uploads get 503 first; clients
    # with an API key (bot, extensions) keep going up to the hard cap. 1.0 disables shedding.
    anon_video_shed_fraction: float = 0.6
    # Decompression bombs: decoded RGB bytes / file bytes above this ratio is refused (422), only
    # when the decode is big (>= MML_BOMB_MIN_RAW_MB). Deflate tops out near 1032:1, so a flat RGB
    # screenshot (~730:1) passes; 1-bit/palette bombs (8 pixels per byte) reach ~20,000:1.
    max_decompression_ratio: float = 2000.0
    bomb_min_raw_mb: int = 32
    max_video_fps: float = 240.0  # frame-rate bombs: thousands of tiny frames per second
    # H2 media-parser hardening: every ffprobe/ffmpeg run gets -max_alloc (largest single allocation;
    # a hostile header asking for gigabytes fails instead of exhausting memory) and a decoder thread
    # cap. Per-process flags, safe in the threaded API (setrlimit via preexec_fn is not).
    ffmpeg_max_alloc_mb: int = 256
    ffmpeg_threads: int = 2
    video_soft_time_limit_s: int = 240
    video_time_limit_s: int = 300
    fast_soft_time_limit_s: int = 25
    fast_time_limit_s: int = 30
    heartbeat_interval_s: float = 10.0
    heartbeat_ttl_s: int = 30
    # Comma-separated queues this worker container consumes; decides which models it loads.
    worker_queues: str = "inference.fast"
    worker_metrics_port: int | None = None  # Prometheus endpoint inside a worker container
    # D3 model memory manager. Registry keys listed here are not loaded at worker start: they load
    # on first use and are unloaded after MML_MODEL_IDLE_S idle while the worker's RSS is above
    # MML_WORKER_RSS_SOFT_MB (0 = whenever idle). Empty (default) = every model stays resident.
    lazy_models: list[Literal["image", "face", "audio"]] = Field(default_factory=list)
    model_idle_s: float = 600.0
    worker_rss_soft_mb: int = 0
    memory_check_interval_s: float = 30.0

    # ---------------------------------------------------------- rate limits
    rate_limit_enabled: bool = True
    rl_fast_per_min: int = 30
    rl_fast_per_min_key: int = 120
    rl_video_per_10min: int = 5
    rl_video_per_10min_key: int = 30
    rl_poll_per_min: int = 120
    rl_poll_per_min_key: int = 600
    rl_url_per_10min: int = 10  # E4: each link is a download by the server, so it has its own bucket
    rl_url_per_10min_key: int = 60
    api_keys: list[str] = Field(default_factory=list)
    # Header that carries the real client IP, set by a proxy you trust, e.g. "true-client-ip" on
    # Render (Cloudflare sets it; Render only APPENDS to X-Forwarded-For, so its first hop is
    # client-controlled there). Empty = first X-Forwarded-For hop, which is safe only behind the
    # laptop's nginx because nginx overwrites that header.
    client_ip_header: str = ""
    # Secret used to HMAC client IPs for rate limiting; IPs are never stored raw.
    client_hash_secret: str = "change-me-in-production"
    # B4: key for signed receipts (GET /analyses/{id}/receipt). Unset: derived from
    # MML_CLIENT_HASH_SECRET under a fixed label, so one secret still gives separate keys.
    # Changing the key (or that secret) makes every earlier receipt fail verification.
    receipt_secret: str | None = None
    # E2: master key for per-API-key webhook secrets. Unset: derived from MML_CLIENT_HASH_SECRET
    # under its own label (separate from the rate-limit and receipt keys). Rotating it changes
    # every client's webhook secret.
    webhook_secret: str | None = None

    # ----------------------------------------------------------------- security
    jwt_secret: str | None = None
    jwt_algorithm: str = "HS256"
    allow_mock_oauth: bool = False
    google_client_id: str = Field(
        default="",
        validation_alias=AliasChoices("GOOGLE_CLIENT_ID", "MML_GOOGLE_CLIENT_ID"),
    )
    google_client_secret: str = Field(
        default="",
        validation_alias=AliasChoices("GOOGLE_CLIENT_SECRET", "MML_GOOGLE_CLIENT_SECRET"),
    )
    google_allowed_redirect_uris: Annotated[list[str], NoDecode] = Field(
        default_factory=list,
        validation_alias=AliasChoices("GOOGLE_ALLOWED_REDIRECT_URIS", "MML_GOOGLE_ALLOWED_REDIRECT_URIS"),
    )
    govt_allowed_domains: list[str] = Field(default_factory=list)

    # ---------------------------------------------------------- infrastructure
    database_url: str = "postgresql+psycopg://mml:mml@postgres:5432/mml"
    redis_url: str = "redis://redis:6379/0"
    broker_url: str | None = None  # defaults to redis_url

    storage_backend: Literal["local", "s3"] = "local"
    storage_root: str = "/data/uploads"  # local backend: shared Docker volume
    s3_endpoint_url: str | None = None
    s3_bucket: str = "mml"
    s3_access_key: str | None = None
    s3_secret_key: str | None = None
    s3_region: str = "us-east-1"

    tmp_dir: str = "/tmp/mml"  # nosec B108 - default only; containers mount a private tmpfs, files get uuid names
    cors_origins: list[str] = Field(default_factory=list)
    # Browser extension calls the API from chrome-extension://<32 letters a-p>.
    # Pin this to your published extension id(s) in production, e.g. ^chrome-extension://abcd...$.
    # Empty string disables extension CORS entirely.
    cors_origin_regex: str = r"^chrome-extension://[a-p]{32}$"
    otel_endpoint: str | None = None
    # /api/v1/metrics. The laptop's nginx hides it; with no proxy in front (Render) turn it off.
    metrics_enabled: bool = True
    # C5 score monitoring: day-level score histograms in Redis (counts only, no per-request rows),
    # turned into drift (PSI) and uncertain-rate gauges at each /metrics scrape.
    monitoring_enabled: bool = True
    monitoring_retention_days: int = 35  # keys expire: the store can never become a log
    monitoring_window_days: int = 7  # "this week"
    monitoring_min_samples: int = 50  # below this a PSI is noise: the gauge reports NaN
    # Benchmark reference histograms (python -m scripts.score_monitor reference). Unset: the
    # 4 weeks before the window are the reference ("trailing").
    monitoring_reference_path: str | None = None
    # E6 daily analytics rows (PostgreSQL), rolled up hourly from the C5 day counters.
    analytics_retention_days: int = 400

    # ------------------------------------------------------------- helpers
    @field_validator("band_high")
    @classmethod
    def _bands_ordered(cls, v: float, info) -> float:  # type: ignore[no-untyped-def]
        low = info.data.get("band_low", 0.0)
        if not 0.0 <= low < v <= 1.0:
            raise ValueError("require 0 <= band_low < band_high <= 1")
        return v

    @field_validator("aggregation_weights")
    @classmethod
    def _positive_weights(cls, v: dict[str, float]) -> dict[str, float]:
        # A zero or negative weight made the weighted mean divide by zero or leave [0, 1].
        bad = {k: w for k, w in v.items() if not (isinstance(w, int | float) and w > 0 and w == w)}
        if bad:
            raise ValueError(f"aggregation weights must be positive numbers: {bad}")
        return v

    @field_validator("track_min_iou", "temporal_flicker_threshold", "temporal_track_gap")
    @classmethod
    def _unit_interval(cls, v: float) -> float:
        # All three compare against values in [0, 1]; 0 would flag (or link) everything.
        if not 0.0 < v <= 1.0:
            raise ValueError("must be in (0, 1]")
        return v

    @field_validator("batch_max")
    @classmethod
    def _batch_size(cls, v: int) -> int:
        if not 1 <= v <= 50:
            raise ValueError("batch_max must be between 1 and 50")
        return v

    @field_validator("temporal_min_frames")
    @classmethod
    def _at_least_two(cls, v: int) -> int:
        if v < 2:
            raise ValueError("a track needs at least 2 frames to show change over time")
        return v

    @field_validator("explain_methods")
    @classmethod
    def _known_methods(cls, v: list[str]) -> list[str]:
        known = ("gradcam", "gradcampp", "eigencam", "scorecam")  # app.explain.cam.METHODS (no torch here)
        unknown = [m for m in v if m not in known]
        if unknown:
            raise ValueError(f"unknown explanation methods {unknown}; use {list(known)}")
        if "gradcam" not in v:
            raise ValueError("explain_methods must include gradcam (the default the API serves)")
        return list(dict.fromkeys(v))

    @field_validator("google_allowed_redirect_uris", mode="before")
    @classmethod
    def _parse_google_redirect_uris(cls, v: Any) -> list[str]:
        if not v:
            return []
        if isinstance(v, list):
            return [str(item).strip() for item in v if str(item).strip()]
        if isinstance(v, str):
            raw = v.strip()
            if not raw:
                return []
            if raw.startswith("["):
                parsed = json.loads(raw)
                return [str(item).strip() for item in parsed if str(item).strip()]
            return [item.strip() for item in raw.split(",") if item.strip()]
        return []

    @field_validator("database_url")
    @classmethod
    def _psycopg3_driver(cls, v: str) -> str:
        # Hosted Postgres (Render, Heroku-style) hands out postgres:// or postgresql:// URLs,
        # which SQLAlchemy maps to psycopg2. Only psycopg 3 is installed (requirements.txt).
        for prefix in ("postgres://", "postgresql://"):
            if v.startswith(prefix):
                return "postgresql+psycopg://" + v[len(prefix) :]
        return v

    @property
    def effective_broker_url(self) -> str:
        return self.broker_url or self.redis_url

    def max_mb(self, kind: str) -> int:
        return {"image": self.max_image_mb, "audio": self.max_audio_mb, "video": self.max_video_mb}[kind]

    @property
    def is_production(self) -> bool:
        return self.env == "production"


@lru_cache
def get_settings() -> Settings:
    """Process-wide settings singleton (tests clear the cache to override)."""
    return Settings()


settings = get_settings()
