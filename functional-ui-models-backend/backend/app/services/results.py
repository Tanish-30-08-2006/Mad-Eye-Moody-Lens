"""Stored results and Grad-CAM explanations (design doc Sections 4 and 7).

* ``analyses`` rows hold the full ``AnalysisResult`` minus media, for 7 days.
* Heatmap PNGs + ``meta.json`` live in storage under ``explanations/<id>/``
  and share the analysis's expiry.
* Features: ``evidence``/``summary`` are columns on the row; forensic layers
  (grids of numbers, never pixels) live under ``forensics/<id>/layers.json``
  and are purged with the row.
* B4: receipts are signed from the row on request and never stored.
* B1 explanation layout. The face model's Grad-CAM stays where the original version
  put it (``explanations/<id>/<n>.png`` + ``meta.json``), so older analyses keep
  working; every other (target, method) pair goes to
  ``explanations/<id>/<target>.<method>/``, and ``explanations/<id>/index.json``
  lists the pairs that exist. No index = an analysis stored before this index (face Grad-CAM only).
"""

from __future__ import annotations

import base64
import json
import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import delete, select

from app.core.config import settings
from app.core.errors import AnalysisError, NoExplanation, NoForensics, NotFound
from app.core.storage import explanation_prefix, forensics_prefix, get_storage
from app.db.models import Analysis
from app.db.session import session_scope
from app.schemas import (
    API_VERSION,
    AnalysisResult,
    AudioExplanation,
    AudioSaliencyWindow,
    Explanation,
    ExplanationRef,
    FaceHeatmap,
    ForensicLayer,
    ForensicsView,
    Receipt,
)
from app.services import receipts
from app.services.pipelines import HeatmapItem, PipelineOutput

DISPLAY = {"gradcam": "grad-cam", "gradcampp": "grad-cam++", "eigencam": "eigen-cam", "scorecam": "score-cam"}
TARGETS = ("face", "image")
LEGACY = ("face", "gradcam")  # original location


def _folder(analysis_id: str, target: str, method: str) -> str:
    prefix = explanation_prefix(analysis_id)
    return prefix if (target, method) == LEGACY else f"{prefix}{target}.{method}/"


def _save_heatmaps(analysis_id: str, heatmaps: list[HeatmapItem]) -> None:
    storage = get_storage()
    groups: dict[tuple[str, str], list[HeatmapItem]] = {}
    for h in heatmaps:
        groups.setdefault((h.target, h.method), []).append(h)
    for (target, method), items in groups.items():
        folder = _folder(analysis_id, target, method)
        meta = []
        for n, h in enumerate(items):
            storage.put_bytes(f"{folder}{n}.png", h.png)
            meta.append(
                {
                    "source": h.source,
                    "time_s": h.time_s,
                    "face_index": h.face_index,
                    "box": list(h.box),
                    "fake_probability": h.fake_probability,
                    "file": f"{n}.png",
                    "faithfulness": h.faithfulness,
                }
            )
        storage.put_bytes(f"{folder}meta.json", json.dumps(meta).encode())
    index = [{"target": t, "method": m} for (t, m) in sorted(groups)]
    storage.put_bytes(f"{explanation_prefix(analysis_id)}index.json", json.dumps(index).encode())


def _uuid(value: str) -> uuid.UUID:
    try:
        return uuid.UUID(hex=value)
    except ValueError as exc:
        raise NotFound("Analysis") from exc


def save_output(out: PipelineOutput) -> AnalysisResult:
    """Persist heatmaps first, then the row (so a visible row never lacks its files).

    Idempotent: a retried task with the same ``analysis_id`` overwrites both.
    """
    r = out.result
    storage = get_storage()
    if out.heatmaps:
        _save_heatmaps(r.analysis_id, out.heatmaps)
    if out.audio_saliency is not None:
        _save_audio(r.analysis_id, out.audio_saliency, bool(out.heatmaps))
    if out.layers:
        layers = [layer.model_dump(mode="json") for layer in out.layers]
        storage.put_bytes(f"{forensics_prefix(r.analysis_id)}layers.json", json.dumps(layers).encode())

    now = datetime.now(UTC)
    with session_scope() as s:
        row = s.get(Analysis, _uuid(r.analysis_id)) or Analysis(id=_uuid(r.analysis_id))
        row.media_type = r.media_type
        row.verdict = r.verdict
        row.fake_probability = r.fake_probability
        row.scores = [x.model_dump() for x in r.scores]
        row.segments = [x.model_dump() for x in r.segments]
        row.details = r.details
        row.model_versions = r.model_versions
        row.explanation_count = len(out.heatmaps) + (1 if out.audio_saliency is not None else 0)
        row.evidence = [e.model_dump(mode="json") for e in r.evidence]
        row.summary = [x.model_dump(mode="json") for x in r.summary]
        row.forensics_count = len(out.layers)
        row.processing_ms = r.processing_ms
        row.created_at = row.created_at or now
        row.expires_at = now + timedelta(days=settings.result_retention_days)
        s.add(row)
    return r


def _to_result(row: Analysis) -> AnalysisResult:
    return AnalysisResult(
        analysis_id=row.id.hex,
        media_type=row.media_type,  # type: ignore[arg-type]
        verdict=row.verdict,  # type: ignore[arg-type]
        fake_probability=row.fake_probability,
        scores=row.scores,
        segments=row.segments,
        details=row.details,
        processing_ms=row.processing_ms,
        model_versions=row.model_versions,
        explanation_available=row.explanation_count > 0,
        evidence=row.evidence or [],
        summary=row.summary or [],
        forensics_available=(row.forensics_count or 0) > 0,
    )


def _live_row(analysis_id: str) -> Analysis:
    with session_scope() as s:
        row = s.get(Analysis, _uuid(analysis_id))
        if row is None or _aware(row.expires_at) <= datetime.now(UTC):
            raise NotFound("Analysis")
        s.expunge(row)
        return row


def _aware(dt: datetime) -> datetime:
    # SQLite returns naive datetimes; PostgreSQL returns aware ones.
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)


def get_result(analysis_id: str) -> AnalysisResult:
    return _to_result(_live_row(analysis_id))


def get_receipt(analysis_id: str) -> Receipt:
    """B4: the signed core of a stored result (verdict, scores, model revisions, times)."""
    row = _live_row(analysis_id)
    return receipts.sign(
        {
            "analysis_id": row.id.hex,
            "media_type": row.media_type,
            "verdict": row.verdict,
            "fake_probability": row.fake_probability,
            "scores": row.scores,
            "model_versions": row.model_versions or {},
            "created_at": _aware(row.created_at).isoformat(timespec="seconds"),
            "expires_at": _aware(row.expires_at).isoformat(timespec="seconds"),
            "api_version": API_VERSION,
        }
    )


def _save_audio(analysis_id: str, sal: Any, has_heatmaps: bool) -> None:
    storage = get_storage()
    prefix = explanation_prefix(analysis_id)
    window = {
        "start": sal.start,
        "end": sal.end,
        "fake_probability": sal.fake_probability,
        "bands_hz": sal.bands_hz,
        "time_edges": sal.time_edges,
        "rows": sal.rows,
        "cols": sal.cols,
        "values": sal.values,
        "max_drop": round(sal.max_drop, 4),
    }
    storage.put_bytes(f"{prefix}audio.json", json.dumps({"windows": [window]}).encode())
    if not has_heatmaps:
        # An index with no image maps: /explanation answers 404 instead of guessing the older file names.
        storage.put_bytes(f"{prefix}index.json", b"[]")


def get_audio_explanation(analysis_id: str, model_name: str) -> AudioExplanation:
    _live_row(analysis_id)
    try:
        raw = json.loads(get_storage().get_bytes(f"{explanation_prefix(analysis_id)}audio.json"))
    except FileNotFoundError as exc:
        raise NoExplanation() from exc
    return AudioExplanation(
        analysis_id=analysis_id, model=model_name, windows=[AudioSaliencyWindow(**w) for w in raw["windows"]]
    )


def available_explanations(analysis_id: str) -> list[ExplanationRef]:
    """Stored (target, method) pairs; an analysis stored before this index has no index: face Grad-CAM only."""
    storage = get_storage()
    try:
        raw = json.loads(storage.get_bytes(f"{explanation_prefix(analysis_id)}index.json"))
        return [ExplanationRef(**ref) for ref in raw]
    except FileNotFoundError:
        return [ExplanationRef(target="face", method="gradcam")]


def get_explanation(
    analysis_id: str,
    model_names: dict[str, str],
    method: str = "gradcam",
    target: str | None = None,
    layers: dict[str, str] | None = None,
) -> Explanation:
    """Maps for one (target, method). ``target=None``: faces if any, otherwise the whole image."""
    if method not in DISPLAY:
        raise AnalysisError(f"Unknown explanation method. Use one of: {', '.join(DISPLAY)}.", 422)
    if target is not None and target not in TARGETS:
        raise AnalysisError("Unknown explanation target. Use face or image.", 422)
    row = _live_row(analysis_id)
    if row.explanation_count == 0:
        raise NoExplanation()
    available = available_explanations(analysis_id)
    if target is None:
        targets = [ref.target for ref in available]
        target = "face" if "face" in targets else (targets[0] if targets else "face")
    if not any(ref.target == target and ref.method == method for ref in available):
        raise NoExplanation()
    storage = get_storage()
    folder = _folder(analysis_id, target, method)
    try:
        meta = json.loads(storage.get_bytes(f"{folder}meta.json"))
        items = [
            FaceHeatmap(
                source=m["source"],
                time_s=m["time_s"],
                face_index=m["face_index"],
                box=tuple(m["box"]),
                fake_probability=m["fake_probability"],
                heatmap_png=base64.b64encode(storage.get_bytes(folder + m["file"])).decode("ascii"),
                faithfulness=m.get("faithfulness"),
            )
            for m in meta
        ]
    except FileNotFoundError as exc:
        raise NoExplanation() from exc
    return Explanation(
        analysis_id=analysis_id,
        model=model_names[target],
        method=DISPLAY[method],  # type: ignore[arg-type]
        layer=(layers or {}).get(target, "features[-1]"),
        items=items,
        target=target,  # type: ignore[arg-type]
        available=available,
    )


def get_forensics(analysis_id: str) -> ForensicsView:
    row = _live_row(analysis_id)
    if not row.forensics_count:
        raise NoForensics()
    try:
        raw = json.loads(get_storage().get_bytes(f"{forensics_prefix(analysis_id)}layers.json"))
    except FileNotFoundError as exc:
        raise NoForensics() from exc
    return ForensicsView(analysis_id=analysis_id, layers=[ForensicLayer(**layer) for layer in raw])


def purge_expired() -> int:
    """Delete expired analyses and their explanation files; returns rows removed."""
    now = datetime.now(UTC)
    storage = get_storage()
    with session_scope() as s:
        ids = [r for (r,) in s.execute(select(Analysis.id).where(Analysis.expires_at <= now))]
        for aid in ids:
            storage.delete_prefix(explanation_prefix(aid.hex))
            storage.delete_prefix(forensics_prefix(aid.hex))
        if ids:
            s.execute(delete(Analysis).where(Analysis.id.in_(ids)))
    return len(ids)
