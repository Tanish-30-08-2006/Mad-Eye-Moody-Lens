"""Analysis pipelines (design doc Section 5). Run inside workers only.

Each pipeline takes a local file path and a pre-allocated ``analysis_id`` and
returns a :class:`PipelineOutput`: the ``AnalysisResult`` exactly as the
frontend expects it, plus Grad-CAM heatmaps (attention values only, never
pixels) for the face crops it scored. Heatmaps are produced here, in the same
task, because the upload is deleted as soon as the task ends.

area A: after the model scores, the evidence extractors
(``app/forensics``) add ``evidence[]`` and forensic layers (block statistics,
never pixels); for video, A7 links the scored faces into tracks
(``details.tracks``) and judges their consistency over time. B3 turns scores +
evidence into ``summary[]``. Evidence is
shown next to the verdict; it changes the verdict only under
``MML_EVIDENCE_POLICY=provenance_override`` (``services/verdict.py``).
"""

from __future__ import annotations

import io
import os
import shutil
import time
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

from app.core import tracing
from app.core.config import settings
from app.core.errors import AnalysisError
from app.core.logging import get_logger
from app.core.metrics import ANALYSIS_SECONDS
from app.detectors.base import FaceScore
from app.detectors.registry import get_registry
from app.forensics import temporal
from app.forensics.base import EvidenceContext
from app.forensics.registry import EvidenceBundle, run_extractors
from app.preprocessing.media import extract_audio
from app.schemas import DISCLAIMER, AnalysisResult, ForensicLayer, MediaType, ModelScore, Segment, SummaryItem
from app.services.aggregate import models_agree
from app.services.explain_text import build_summary
from app.services.verdict import aggregate, checked_probability, provenance_override, verdict_for

log = get_logger(__name__)

StageFn = Callable[[str], None]


@dataclass
class HeatmapItem:
    """One explained face (or, for the Swin model, the whole image): meta + greyscale PNG bytes."""

    source: str  # "image" | "frame"
    time_s: float | None
    face_index: int
    box: tuple[int, int, int, int]
    fake_probability: float
    png: bytes
    # B1. Defaults keep the original single face Grad-CAM map unchanged.
    target: str = "face"  # "face" | "image"
    method: str = "gradcam"
    faithfulness: dict[str, Any] | None = None


@dataclass
class PipelineOutput:
    result: AnalysisResult
    heatmaps: list[HeatmapItem] = field(default_factory=list)
    layers: list[ForensicLayer] = field(default_factory=list)  # served by GET /analyses/{id}/forensics
    audio_saliency: Any = None  # B2 AudioSaliency, served by GET /analyses/{id}/audio-explanation


# --------------------------------------------------------------------- helpers
def heatmap_to_png(cam: Any) -> bytes:
    """[0, 1] float array -> 8-bit greyscale PNG (0 = no attention, 255 = most)."""
    import numpy as np  # noqa: PLC0415
    from PIL import Image  # noqa: PLC0415

    arr = (np.clip(np.asarray(cam, dtype="float32"), 0.0, 1.0) * 255.0).round().astype("uint8")
    buf = io.BytesIO()
    Image.fromarray(arr, mode="L").save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def _versions(*keys: str) -> dict[str, str]:
    reg = get_registry()
    return {reg[k].name: reg[k].revision for k in keys}


def _build(
    analysis_id: str,
    media_type: MediaType,
    scores: list[ModelScore],
    t0: float,
    segments: list[Any] = (),  # type: ignore[assignment]
    details: dict[str, Any] | None = None,
    versions: dict[str, str] | None = None,
    explanation_available: bool = False,
    bundle: EvidenceBundle | None = None,
    extra_summary: list[SummaryItem] | None = None,
) -> AnalysisResult:
    # Every score and segment must be a probability before anything is decided or stored.
    scores = [
        s.model_copy(update={"fake_probability": checked_probability(s.fake_probability, s.model)}) for s in scores
    ]
    overall = aggregate(scores)
    verdict = verdict_for(overall)
    bundle = bundle or EvidenceBundle()
    details = dict(details or {})
    # The verdict policy may override the band, never the score: fake_probability stays the
    # models' number, and summary[0] says why the verdict differs from it.
    override = provenance_override(bundle.evidence)
    if override is not None:
        verdict = "likely_fake"
        details["verdict_override"] = override.kind
    if bundle.skipped:
        details["evidence_skipped"] = sorted(set(bundle.skipped))
    # A5 (additive): how the checks were combined, and whether they roughly agree.
    details["aggregation"] = settings.aggregation
    agree = models_agree(scores)
    if agree is not None:
        details["models_agree"] = agree
    rounded = [s.model_copy(update={"fake_probability": round(s.fake_probability, 4)}) for s in scores]
    return AnalysisResult(
        analysis_id=analysis_id,
        media_type=media_type,
        verdict=verdict,
        fake_probability=overall,
        scores=rounded,
        segments=[
            Segment(
                start=round(s.start, 3),
                end=round(s.end, 3),
                fake_probability=round(checked_probability(s.fake_probability, "segment"), 4),
            )
            for s in segments
        ],
        details=details,
        processing_ms=int((time.perf_counter() - t0) * 1000),
        disclaimer=DISCLAIMER,
        model_versions=versions or {},
        explanation_available=explanation_available,
        evidence=bundle.evidence,
        summary=build_summary(media_type, verdict, rounded, bundle.evidence, override, extra=extra_summary),
        forensics_available=bool(bundle.layers),
    )


def _evidence(ctx: EvidenceContext) -> EvidenceBundle:
    """Run the extractors; timed as one stage. Never raises (the registry isolates each one)."""
    t = time.perf_counter()
    with tracing.span("evidence", **{"mml.media_type": ctx.media_type}) as sp:
        bundle = run_extractors(ctx)
        sp.set(**{"mml.items": len(bundle.evidence)})
    ANALYSIS_SECONDS.labels(ctx.media_type, "evidence").observe(time.perf_counter() - t)
    return bundle


def _methods(video: bool) -> list[str]:
    """Configured CAM methods; Score-CAM (one forward pass per channel) is for images only."""
    methods = list(settings.explain_methods)
    return [m for m in methods if m != "scorecam"] if video else methods


def _explain(faces: list[FaceScore], source: str, time_s: float | None, start_index: int = 0) -> list[HeatmapItem]:
    """Face-model maps (every configured method) for these faces; failures never fail the analysis."""
    if not faces or not settings.explain_enabled:
        return []
    try:
        with tracing.span("explain", **{"mml.target": "face", "mml.items": len(faces)}):
            res = get_registry()["face"].explain_methods(
                faces, _methods(source == "frame"), settings.explain_faithfulness, settings.scorecam_top_k
            )
    except Exception:  # noqa: BLE001 – the verdict must survive an explanation failure
        log.exception("gradcam_failed")
        return []
    items = []
    for method, cams in res.maps.items():
        for i, (f, cam) in enumerate(zip(faces, cams, strict=True)):
            items.append(
                HeatmapItem(
                    source=source,
                    time_s=time_s,
                    face_index=start_index + i,
                    box=f.box,
                    fake_probability=round(f.fake_probability, 4),
                    png=heatmap_to_png(cam),
                    target="face",
                    method=method,
                    faithfulness=res.faithfulness[method][i],
                )
            )
    return items


def _explain_image(img: Any, fake_probability: float) -> list[HeatmapItem]:
    """B1: whole-image maps from the Swin image model; failures never fail the analysis."""
    if not (settings.explain_enabled and settings.explain_image_model):
        return []
    try:
        with tracing.span("explain", **{"mml.target": "image"}):
            res = get_registry()["image"].explain_methods(
                img, _methods(video=False), settings.explain_faithfulness, settings.scorecam_top_k
            )
    except Exception:  # noqa: BLE001
        log.exception("image_cam_failed")
        return []
    w, h = img.size
    return [
        HeatmapItem(
            source="image",
            time_s=None,
            face_index=0,
            box=(0, 0, w, h),
            fake_probability=round(fake_probability, 4),
            png=heatmap_to_png(cams[0]),
            target="image",
            method=method,
            faithfulness=res.faithfulness[method][0],
        )
        for method, cams in res.maps.items()
    ]


# ---------------------------------------------------------------------- image
def run_image(path: str, analysis_id: str) -> PipelineOutput:
    from PIL import Image  # noqa: PLC0415

    t0, reg = time.perf_counter(), get_registry()
    try:
        with Image.open(path) as raw:
            # Decoded pixels only. Metadata is read solely by the A4 extractor, in this worker's
            # memory, and reduced to flags: raw EXIF is never stored or logged.
            img = raw.convert("RGB")
    except (OSError, SyntaxError, ValueError) as exc:
        # The API's Image.verify() checks structure without decoding pixels, so a JPEG with
        # corrupt image data passes upload validation and only fails here. Before this was fixed
        # round 4 that surfaced as a 500 "Internal error"; it is the user's file: 422.
        raise AnalysisError("Could not decode the image.", 422) from exc

    with tracing.span("model", **{"mml.model": reg["image"].name, "mml.media_type": "image"}):
        image_p = reg["image"].predict_pil(img)
    scores = [ModelScore(model=reg["image"].name, task="ai_generated_image", fake_probability=image_p)]
    with tracing.span("model", **{"mml.model": reg["face"].name, "mml.media_type": "image"}):
        faces = reg["face"].detect(img)
    if faces:
        scores.append(
            ModelScore(
                model=reg["face"].name,
                task="face_manipulation",
                fake_probability=max(f.fake_probability for f in faces),
            )
        )
    ANALYSIS_SECONDS.labels("image", "detect").observe(time.perf_counter() - t0)

    t1 = time.perf_counter()
    heatmaps = _explain(faces, "image", None) + _explain_image(img, image_p)
    ANALYSIS_SECONDS.labels("image", "explain").observe(time.perf_counter() - t1)

    bundle = _evidence(EvidenceContext(path=path, media_type="image", image=img))

    keys = ("image", "face") if faces else ("image",)
    return PipelineOutput(
        result=_build(
            analysis_id,
            "image",
            scores,
            t0,
            details={"faces_found": len(faces)},
            versions=_versions(*keys),
            explanation_available=bool(heatmaps),
            bundle=bundle,
        ),
        heatmaps=heatmaps,
        layers=bundle.layers,
    )


# ---------------------------------------------------------------------- audio
def run_audio(path: str, analysis_id: str, *, ssl_audio: bool = False) -> PipelineOutput:
    key = "audio_ssl" if ssl_audio else "audio"
    t0, det = time.perf_counter(), get_registry()[key]
    with tracing.span("model", **{"mml.model": det.name, "mml.media_type": "audio"}):
        r = det.predict(path)
    ANALYSIS_SECONDS.labels("audio", "detect").observe(time.perf_counter() - t0)
    scores = [ModelScore(model=r.model_name, task="synthetic_speech", fake_probability=r.fake_probability)]
    if not ssl_audio:
        scores += _second_audio(path)  # A6: AASIST supplements the default detector
    bundle = _evidence(EvidenceContext(path=path, media_type="audio"))
    t1 = time.perf_counter()
    saliency = None if ssl_audio else _explain_audio(path, r.segments)
    ANALYSIS_SECONDS.labels("audio", "explain").observe(time.perf_counter() - t1)
    hints = [
        SummaryItem(id=h["id"], text=h["text"], strength="weak", source=f"{r.model_name} (occlusion)")
        for h in (saliency.hints if saliency else [])
    ]
    return PipelineOutput(
        result=_build(
            analysis_id,
            "audio",
            scores,
            t0,
            r.segments,
            r.extra,
            versions=_versions(key),
            explanation_available=saliency is not None,
            bundle=bundle,
            extra_summary=hints,
        ),
        layers=bundle.layers,
        audio_saliency=saliency,
    )


def _second_audio(path: str) -> list[ModelScore]:
    """A6: AASIST's score as a second ``synthetic_speech`` check (A5 aggregation combines them).

    Optional by design: not enabled, not loaded, or failing -> no second score, and the primary
    audio model's result stands alone (logged, never an error for the user).
    """
    det = get_registry().get("aasist")
    if det is None or det.load_failed:
        return []
    try:
        with tracing.span("model", **{"mml.model": det.name, "mml.media_type": "audio"}):
            r = det.predict(path)
    except AnalysisError:
        return []  # same input problems as the primary model, which already reported them
    except Exception:  # noqa: BLE001 - the primary result must survive the second model
        log.warning("second_audio_model_failed", exc_info=True)
        return []
    return [ModelScore(model=r.model_name, task="synthetic_speech", fake_probability=r.fake_probability)]


def _explain_audio(path: str, segments: list[Any]) -> Any:
    """B2 saliency for the most suspicious window; None when off, too short or over budget."""
    if not (settings.explain_enabled and settings.audio_saliency):
        return None
    from app.explain.audio import BudgetExceeded  # noqa: PLC0415

    try:
        with tracing.span("explain", **{"mml.target": "audio", "mml.method": "occlusion"}):
            return get_registry()["audio"].explain_audio(path, segments, settings.audio_saliency_budget_s)
    except BudgetExceeded:
        log.warning("audio_saliency_over_budget")
    except Exception:  # noqa: BLE001 - the verdict must survive an explanation failure
        log.exception("audio_saliency_failed")
    return None


# ---------------------------------------------------------------------- video
def run_video(
    path: str,
    analysis_id: str,
    progress: Callable[[float], None] | None = None,
    stage: StageFn | None = None,
    cancelled: Callable[[], bool] | None = None,
) -> PipelineOutput:
    """Frames (progress 0 -> 1), then audio track and Grad-CAM with progress held at 1.0."""
    t0, reg = time.perf_counter(), get_registry()
    if stage:
        stage("frames")
    with tracing.span("model", **{"mml.model": reg["video"].name, "mml.media_type": "video", "mml.stage": "frames"}):
        va = reg["video"].analyse(path, progress=progress, cancelled=cancelled)
    ANALYSIS_SECONDS.labels("video", "frames").observe(time.perf_counter() - t0)

    scores = [
        ModelScore(model=va.result.model_name, task="face_manipulation", fake_probability=va.result.fake_probability)
    ]
    details: dict[str, Any] = dict(va.result.extra)
    keys = ["face"]

    # Audio track: absent key = no usable track (none, or digital silence);
    # False = check failed (visual result still valid).
    if settings.video_check_audio:
        if stage:
            stage("audio")
        t1 = time.perf_counter()
        wav = path + ".wav"
        try:
            if settings.detector_backend == "stub" and not shutil.which("ffmpeg"):
                has_audio = True  # CI without ffmpeg: keep the stub audio score flowing
            else:
                has_audio = extract_audio(path, wav, settings.video_silence_dbfs)
            if has_audio:
                track = wav if os.path.exists(wav) else path
                a = reg["audio"].predict(track)
                scores.append(
                    ModelScore(model=a.model_name, task="synthetic_speech", fake_probability=a.fake_probability)
                )
                scores += _second_audio(track)
                details["audio_checked"] = True
                keys.append("audio")
        except Exception:  # noqa: BLE001
            log.warning("video_audio_check_failed", exc_info=True)
            details["audio_checked"] = False
        finally:
            if os.path.exists(wav):
                os.remove(wav)
        ANALYSIS_SECONDS.labels("video", "audio").observe(time.perf_counter() - t1)

    # Grad-CAM on the most suspicious frames only (CPU budget, design doc Section 5).
    if stage:
        stage("finalising")
    t2 = time.perf_counter()
    heatmaps: list[HeatmapItem] = []
    top = sorted(va.frames, key=lambda f: f.max_probability, reverse=True)[: settings.explain_max_frames]
    for frame in sorted(top, key=lambda f: f.time_s):
        heatmaps.extend(_explain(frame.faces, "frame", round(frame.time_s, 3)))
    ANALYSIS_SECONDS.labels("video", "explain").observe(time.perf_counter() - t2)

    # Provenance + container flags, still in "finalising": progress stays at 1.0 (rule 6).
    bundle = _evidence(EvidenceContext(path=path, media_type="video"))
    _add_temporal(va.frames, reg["face"].name, details, bundle)

    return PipelineOutput(
        result=_build(
            analysis_id,
            "video",
            scores,
            t0,
            va.result.segments,
            details,
            versions=_versions(*keys),
            explanation_available=bool(heatmaps),
            bundle=bundle,
        ),
        heatmaps=heatmaps,
        layers=bundle.layers,
    )


def _add_temporal(frames: list[Any], model_name: str, details: dict[str, Any], bundle: EvidenceBundle) -> None:
    """A7: face tracks into ``details.tracks`` and temporal findings into the evidence.

    Uses the frame scores already computed, so it costs microseconds. Like every evidence
    source, a failure is logged and recorded in ``evidence_skipped``, never fatal.
    """
    if not settings.temporal_enabled:
        return
    try:
        with tracing.span("evidence.extractor", **{"mml.extractor": "temporal", "mml.media_type": "video"}):
            report = temporal.analyse(frames, model_name)
    except Exception:  # noqa: BLE001 - the verdict must survive an evidence failure
        log.warning("temporal_failed", exc_info=True)
        bundle.skipped.append("temporal")
        return
    details["tracks"] = [t.model_dump() for t in report.tracks]
    bundle.evidence.extend(report.evidence)


RUNNERS: dict[str, Callable[..., PipelineOutput]] = {"image": run_image, "audio": run_audio, "video": run_video}
