"""Fail CI when backend settings and the frontend contract drift apart (design doc Section 12).

    python -m scripts.check_parity ../frontend

Checks
  * model IDs, upload limits, video frames, audio window and verdict bands in
    frontend/src/config/models.ts equal the backend Settings defaults;
  * every field of the backend AnalysisResult / JobStatus / Explanation schemas
    appears in frontend/src/api/client.ts (the frontend types the contract);
  * API 1.2: the Evidence / SummaryItem / ForensicLayer / ForensicsView fields, and the
    EvidenceKind / Strength / Direction enums, match their client.ts unions exactly;
  * API 1.3: FaceTrack / TrackPoint (A7 ``details.tracks``) and Receipt / ReceiptCheck (B4),
    and AnalysisDetails types ``tracks``;
  * API 1.4: BatchItem / BatchStatus / UrlRequest / Features (E4), and the A5 details keys
    ``aggregation`` (the Aggregation union equals the config's strategies) and ``models_agree``;
  * API 1.5: WebhookSecret and Features.webhooks (E2);
  * API 1.8: BrowserModel and Features.browser_model (F3);
  * C4: every served model has a generated model card, and the cards plus
    ``src/config/measured.generated.ts`` are up to date (``python -m scripts.model_cards``).
"""

from __future__ import annotations

import pathlib
import re
import sys
from typing import Any, get_args


def main(frontend_dir: str) -> int:
    from app.core.config import Settings
    from app.schemas import (
        Aggregation,
        AnalysisResult,
        AudioExplanation,
        AudioSaliencyWindow,
        BatchItem,
        BatchStatus,
        BrowserModel,
        Direction,
        Evidence,
        EvidenceKind,
        ExplainMethod,
        ExplainTarget,
        Explanation,
        ExplanationRef,
        FaceHeatmap,
        FaceTrack,
        Faithfulness,
        Features,
        ForensicLayer,
        ForensicsView,
        JobStatus,
        MethodName,
        ModelInfo,
        Receipt,
        ReceiptCheck,
        Strength,
        SummaryItem,
        TrackPoint,
        UrlRequest,
        WebhookSecret,
    )

    s = Settings()
    root = pathlib.Path(frontend_dir)
    models_ts = (root / "src/config/models.ts").read_text(encoding="utf-8")
    client_ts = (root / "src/api/client.ts").read_text(encoding="utf-8")
    errors: list[str] = []

    def expect(pattern: str, value: object, what: str) -> None:
        m = re.search(pattern, models_ts, re.S)
        if not m:
            errors.append(f"{what}: not found in models.ts")
            return
        found = m.group(1)
        if isinstance(value, (int, float)):
            same = float(found) == float(value)  # "4" and "4.0" are the same number
        else:
            same = found == value
        if not same:
            errors.append(f"{what}: frontend {found} != backend {value}")

    expect(r'image:\s*\{\s*key: "image",\s*id: "([^"]+)"', s.image_model_id, "image model id")
    expect(r'face:\s*\{\s*key: "face",\s*id: "([^"]+)"', s.face_model_id, "face model id")
    expect(r'audio:\s*\{\s*key: "audio",\s*id: "([^"]+)"', s.audio_model_id, "audio model id")
    expect(r'image:\s*\{\s*type: "image",.*?maxMb: (\d+)', s.max_image_mb, "image max MB")
    expect(r'audio:\s*\{\s*type: "audio",.*?maxMb: (\d+)', s.max_audio_mb, "audio max MB")
    expect(r'video:\s*\{\s*type: "video",.*?maxMb: (\d+)', s.max_video_mb, "video max MB")
    expect(r"VIDEO_FRAMES = (\d+)", s.video_frames, "video frames")
    expect(r"AUDIO_WINDOW_S = ([\d.]+)", s.audio_window_s, "audio window")
    expect(r"FRAME_FLAG_THRESHOLD = ([\d.]+)", s.video_flag_threshold, "frame flag threshold")
    expect(r"VITE_BAND_LOW, ([\d.]+)\)", s.band_low, "band low")
    expect(r"VITE_BAND_HIGH, ([\d.]+)\)", s.band_high, "band high")

    for model in (
        AnalysisResult,
        JobStatus,
        Explanation,
        FaceHeatmap,
        Evidence,
        SummaryItem,
        ForensicLayer,
        ForensicsView,
        Faithfulness,
        ExplanationRef,
        AudioSaliencyWindow,
        AudioExplanation,
        FaceTrack,
        TrackPoint,
        Receipt,
        ReceiptCheck,
        BatchItem,
        BatchStatus,
        UrlRequest,
        Features,
        ModelInfo,
        WebhookSecret,
        BrowserModel,
    ):
        body = _interface(client_ts, model.__name__)
        if body is None:
            errors.append(f"client.ts has no interface {model.__name__}")
            continue
        for field in model.model_fields:
            if not re.search(rf"\b{field}\??:", body):
                errors.append(f"client.ts is missing {model.__name__}.{field}")

    details = _interface(client_ts, "AnalysisDetails") or ""
    if not re.search(r"\btracks\?: FaceTrack\[\]", details):
        errors.append("client.ts AnalysisDetails must type tracks?: FaceTrack[] (API 1.3)")
    for key, typed in (("aggregation", "Aggregation"), ("models_agree", "boolean")):
        if not re.search(rf"\b{key}\?: {typed}\b", details):
            errors.append(f"client.ts AnalysisDetails must type {key}?: {typed} (API 1.4)")

    for name, literal in (
        ("EvidenceKind", EvidenceKind),
        ("Strength", Strength),
        ("Direction", Direction),
        ("ExplainMethod", ExplainMethod),
        ("ExplainTarget", ExplainTarget),
        ("MethodName", MethodName),
        ("Aggregation", Aggregation),
    ):
        errors.extend(_check_union(client_ts, name, literal))

    errors.extend(_check_model_cards(root, (s.image_model_id, s.face_model_id, s.audio_model_id)))

    if errors:
        print("Contract drift between backend and frontend:")
        for e in errors:
            print(f"  - {e}")
        return 1
    print("Backend and frontend agree on models, limits, bands and schemas.")
    return 0


def _check_model_cards(frontend: pathlib.Path, served: tuple[str, ...]) -> list[str]:
    """C4: a card per served model, and no generated file older than its inputs."""
    from scripts import model_cards  # noqa: PLC0415

    try:
        outputs = model_cards.build(
            frontend.resolve(), model_cards.DEFAULTS["benchmarks"], model_cards.DEFAULTS["cards"]
        )
    except (OSError, ValueError) as exc:
        return [f"model cards: {exc}"]
    titles = {text.split("\n", 1)[0] for path, text in outputs.items() if path.suffix == ".md"}
    out = [f"served model {mid} has no model card (models.ts lists other ids?)" for mid in served
           if f"# Model card: {mid}" not in titles]  # fmt: skip
    out += [f"{path.name} is stale: run `python -m scripts.model_cards`" for path in model_cards.stale(outputs)]
    return out


def _interface(ts: str, name: str) -> str | None:
    """Body of ``export interface <name> { ... }`` (fields are checked per interface, not file-wide)."""
    m = re.search(rf"export interface {name}\s*\{{(.*?)\n\}}", ts, re.S)
    return m.group(1) if m else None


def _check_union(ts: str, name: str, literal: Any) -> list[str]:
    m = re.search(rf"export type {name}\s*=([^;]+);", ts, re.S)
    if not m:
        return [f"client.ts has no type {name}"]
    frontend = set(re.findall(r'"([^"]+)"', m.group(1)))
    backend = set(get_args(literal))
    out = []
    if backend - frontend:
        out.append(f"{name}: client.ts is missing {sorted(backend - frontend)}")
    if frontend - backend:
        out.append(f"{name}: client.ts has extra {sorted(frontend - backend)}")
    return out


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "../frontend"))
