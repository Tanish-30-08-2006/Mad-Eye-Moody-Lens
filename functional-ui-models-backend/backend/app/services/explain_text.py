"""B3. Evidence summary: "why this verdict" (docs/features/02-explainability.md).

Builds an ordered list of short, plain-language statements from ``scores[]``,
``evidence[]`` and ``details``, strongest first, each with its source.

* **Deliberately no LLM.** Deterministic templates are reproducible, testable and
  cannot hallucinate. Every line has a stable template ``id`` (the frontend can
  translate by id, F4); the English text is the fallback.
* **Shown verbatim in the UI**, so CLAUDE.md applies: plain language, <= 140
  characters, no internals (``tests/test_summary.py`` enforces both).
* **Absence is not reassurance.** "Not found" lines (no watermark, no Content
  Credentials) are kept only when there is room, and always say so.
* Pure Python on result data: safe to import in the API process.
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

from app.core.config import settings
from app.schemas import Evidence, ModelScore, Strength, SummaryItem, Verdict
from app.services.aggregate import models_agree

MAX_CHARS = 140
STRENGTH_RANK: dict[str, int] = {"strong": 0, "moderate": 1, "weak": 2, "none": 3}

TASK_TEMPLATES: dict[str, tuple[str, str]] = {
    "ai_generated_image": ("model.image", "The AI-image model rates it {p} likely AI-generated."),
    "face_manipulation": ("model.face", "The face model rates the most suspicious face {p} likely manipulated."),
    "synthetic_speech": ("model.speech", "The voice model rates it {p} likely synthetic speech."),
}
# How the overall score treats disagreeing checks, per MML_AGGREGATION (shown in "models.disagree").
AGGREGATION_TEXT = {
    "max": "the overall score uses the highest",
    "weighted": "the overall score is their weighted average",
    "mean_logit": "the overall score pools them, so the more confident one counts more",
}
VIDEO_FACE_TEMPLATE = ("model.video_face", "The face model rates the most suspicious frame {p} likely manipulated.")


def _pct(p: float) -> str:
    return f"{round(p * 100)}%"


def _short(text: str | None, limit: int = 40) -> str:
    """Issuer and tool names come from files: cap them so a line stays short."""
    if not text:
        return "an unknown signer"
    text = " ".join(str(text).split())
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


# ------------------------------------------------------- evidence templates
# Each returns (template id, text) or None to leave the finding out of the summary.
Line = tuple[str, str] | None


def _c2pa(ev: Evidence) -> Line:
    d = ev.details
    issuer = _short(d.get("issuer"))
    if ev.strength == "none":
        return "c2pa.absent", "No Content Credentials. Most apps remove them, so this says nothing either way."
    if ev.direction == "fake" and ev.strength == "strong":
        return "c2pa.ai_claim", f"Content Credentials say a generative AI tool made this (signed by {issuer})."
    if ev.direction == "fake" and ev.strength == "weak":
        return "c2pa.broken", "Content Credentials don't match the file: it was changed after it was signed."
    if ev.direction == "fake":
        return "c2pa.synthetic", f"Content Credentials say this is computer-generated (signed by {issuer})."
    if ev.direction == "real":
        return "c2pa.capture", f"Content Credentials say a camera or recorder captured this (signed by {issuer})."
    return "c2pa.edits", "Content Credentials record edits, but not how the original was made."


def _watermark(ev: Evidence) -> Line:
    scheme = ev.details.get("scheme")
    if ev.strength == "none":
        return "watermark.absent", "No known watermark was found. This does not mean it is real."
    if scheme == "sdxl_dwtdct":
        return "watermark.sdxl", "It carries the invisible watermark Stable Diffusion XL adds to its images."
    if ev.strength == "moderate":
        seconds = ev.details.get("marked_seconds", 0)
        return "watermark.audioseal_partial", f"{seconds:g} s of the audio carry an AudioSeal watermark."
    return "watermark.audioseal", "It carries an AudioSeal watermark, used by some AI voice tools."


def _metadata(ev: Evidence) -> Line:
    d = ev.details
    if ev.strength == "none":
        return None  # "no metadata" is the normal case after any upload
    if ev.strength == "strong" and "tool" in d:
        return "metadata.generation_params", f"The file holds image-generation settings written by {_short(d['tool'])}."
    if d.get("field") == "DigitalSourceType":
        return "metadata.iptc_ai", "The file's metadata labels it as made by generative AI."
    category = d.get("category")
    if category == "generator":
        return "metadata.generator", f"The metadata names an AI image generator: {_short(d.get('tool'))}."
    if category == "ai_editor":
        return "metadata.ai_editor", f"The metadata names an AI-assisted editor: {_short(d.get('tool'))}."
    if category == "editor":
        return (
            "metadata.editor",
            f"Saved by an editing app ({_short(d.get('tool'))}); editing alone isn't a sign of AI.",
        )
    check = d.get("check")
    if check == "timestamps":
        return "metadata.timestamps", "The capture date is later than the last-modified date."
    if check == "exif_thumbnail":
        return "metadata.thumbnail", "The preview stored in the file shows a different picture: it was edited."
    if check == "camera":
        return "metadata.camera", "Camera make and model are recorded (easy to copy, so a weak hint)."
    return None


def _container(ev: Evidence) -> Line:
    d = ev.details
    if "audio_sample_rate" in d:
        return (
            "container.tts_rate",
            f"Mono audio at {d['audio_sample_rate'] / 1000:g} kHz, a rate common in text-to-speech.",
        )
    if d.get("check") == "capture_tags":
        return "container.capture", "The container has tags a phone camera writes (they can be copied)."
    if ev.direction == "fake":
        return (
            "container.generator",
            f"The encoder tag names an AI generation tool ({_short(d.get('encoder_family'))}).",
        )
    if ev.strength != "none":
        return "container.ffmpeg", "It was re-encoded with ffmpeg, as most generated media and re-uploads are."
    return None


def _indicator(template_id: str, text: str) -> Callable[[Evidence], Line]:
    def build(ev: Evidence) -> Line:
        return (template_id, text) if ev.strength != "none" else None

    return build


def _jpeg(ev: Evidence) -> Line:
    if ev.strength == "none":
        return None
    if ev.direction == "real":
        return "jpeg.custom", "Saved with custom JPEG tables, as cameras and some apps do."
    return "jpeg.double", "Saved as JPEG more than once, so it isn't straight from a camera."


def _temporal(ev: Evidence) -> Line:
    d = ev.details
    if ev.strength == "none":
        return None  # "steady" or "too few frames" is not reassurance; the evidence list says it
    if d.get("check") == "flicker":
        return (
            "temporal.flicker",
            f"Face {d.get('track_id')}'s score jumps between sampled frames, as frame-by-frame face swaps can cause.",
        )
    if d.get("check") == "track_gap":
        return (
            "temporal.one_face",
            f"One face scores far above the others ({_pct(float(d.get('track_mean', 0)))} vs "
            f"{_pct(float(d.get('next_mean', 0)))}): maybe only that face was swapped.",
        )
    return _generic(ev)


def _generic(ev: Evidence) -> Line:
    """Kinds added later (lip_sync, rppg, ...) until they get their own template."""
    if ev.strength == "none" or len(ev.summary) > MAX_CHARS:
        return None
    return f"{ev.kind}.finding", ev.summary


TEMPLATES: dict[str, Callable[[Evidence], Line]] = {
    "c2pa": _c2pa,
    "watermark": _watermark,
    "metadata": _metadata,
    "container": _container,
    "ela": _indicator(
        "forensics.ela", "One area re-compresses differently from the rest (highlighted): check it by eye."
    ),
    "noise_residual": _indicator("forensics.noise", "Sensor noise is inconsistent in one region (highlighted)."),
    "spectrum": _indicator(
        "forensics.spectrum", "The frequency spectrum has regular peaks, as up-sampling by generators leaves."
    ),
    "jpeg": _jpeg,
    "temporal": _temporal,
}

# "Not found" lines worth keeping when there is room; other absences are noise.
INFORMATIVE_ABSENCE = {"c2pa.absent", "watermark.absent"}


# ---------------------------------------------------------------- builder
def _score_item(s: ModelScore, media_type: str) -> SummaryItem:
    template_id, text = TASK_TEMPLATES.get(s.task, ("model.other", "A model rates it {p} likely manipulated."))
    if media_type == "video" and s.task == "face_manipulation":
        template_id, text = VIDEO_FACE_TEMPLATE
    p = s.fake_probability
    strength: Strength = "moderate" if p >= settings.band_high or p <= settings.band_low else "weak"
    return SummaryItem(id=template_id, text=text.format(p=_pct(p)), strength=strength, source=s.model)


def _disagreement(scores: list[ModelScore]) -> SummaryItem | None:
    if models_agree(scores) is not False:
        return None
    hi = max(scores, key=lambda s: s.fake_probability)
    lo = min(scores, key=lambda s: s.fake_probability)
    return SummaryItem(
        id="models.disagree",
        text=f"The checks disagree ({_pct(hi.fake_probability)} vs {_pct(lo.fake_probability)}); "
        f"{AGGREGATION_TEXT.get(settings.aggregation, 'treat this as uncertain')}.",
        strength="weak",
        source="aggregate",
    )


def override_item(reason: Evidence) -> SummaryItem:
    return SummaryItem(
        id="policy.provenance_override",
        text="Verdict set to likely manipulated because of the provenance finding below.",
        strength="strong",
        source=f"MML_EVIDENCE_POLICY={settings.evidence_policy}",
    )


def build_summary(
    media_type: str,
    verdict: Verdict,
    scores: list[ModelScore],
    evidence: list[Evidence],
    override: Evidence | None = None,
    limit: int | None = None,
    extra: list[SummaryItem] | None = None,
) -> list[SummaryItem]:
    """Ordered "why this verdict" lines (strong -> weak, absences last), capped at ``limit``."""
    limit = settings.summary_max_items if limit is None else limit
    findings: list[SummaryItem] = []
    absences: list[SummaryItem] = []
    seen: set[str] = set()
    for ev in evidence:
        line = TEMPLATES.get(ev.kind, _generic)(ev)
        if line is None or line[0] in seen:
            continue
        seen.add(line[0])
        item = SummaryItem(id=line[0], text=line[1], strength=ev.strength, source=ev.source)
        (absences if line[0] in INFORMATIVE_ABSENCE else findings).append(item)

    items: list[SummaryItem] = [override_item(override)] if override else []
    items += findings + [_score_item(s, media_type) for s in scores] + list(extra or [])
    gap = _disagreement(scores)
    if gap:
        items.append(gap)
    # Stable sort: within a strength, provenance (extracted first) precedes the models.
    items.sort(key=lambda i: STRENGTH_RANK[i.strength])
    room = max(0, limit - len(items))
    return (items + absences[:room])[:limit]


def summary_from_result(result: Any) -> list[SummaryItem]:
    """Convenience for callers holding an ``AnalysisResult`` (benchmark, re-render)."""
    return build_summary(result.media_type, result.verdict, result.scores, result.evidence)
