"""B3 evidence summary ("why this verdict"): table-driven templates and their rules.

Rules from docs/features/02-explainability.md and CLAUDE.md:
* ordered strong -> moderate -> weak, "not found" lines last and only if there is room;
* every line <= 140 characters, plain language, no stack traces or file paths;
* stable template ids (the frontend's i18n keys);
* the provenance override, when it fires, is explained first.
"""

from __future__ import annotations

import re

import pytest

from app.core.config import settings
from app.schemas import Evidence, ModelScore
from app.services.explain_text import MAX_CHARS, TEMPLATES, build_summary
from app.services.verdict import provenance_override

RANK = {"strong": 0, "moderate": 1, "weak": 2, "none": 3}


def ev(kind, strength, direction, **details) -> Evidence:
    return Evidence(kind=kind, source=f"{kind}-test 1.0", summary=f"{kind} finding", strength=strength,
                    direction=direction, details=details)  # fmt: skip


def score(task: str, p: float, model: str = "m") -> ModelScore:
    return ModelScore(model=model, task=task, fake_probability=p)


LONG = "X" * 300
# One example per template branch; every case must render within the rules.
CASES = [
    ev("c2pa", "strong", "fake", issuer=LONG),
    ev("c2pa", "weak", "fake"),
    ev("c2pa", "moderate", "fake", issuer="Org"),
    ev("c2pa", "moderate", "real", issuer="Org"),
    ev("c2pa", "moderate", "neutral"),
    ev("c2pa", "none", "neutral"),
    ev("watermark", "strong", "fake", scheme="sdxl_dwtdct"),
    ev("watermark", "strong", "fake", scheme="audioseal_16bits"),
    ev("watermark", "moderate", "fake", scheme="audioseal_16bits", marked_seconds=2.5),
    ev("watermark", "none", "neutral", scheme="sdxl_dwtdct"),
    ev("metadata", "strong", "fake", tool=LONG),
    ev("metadata", "strong", "fake", field="DigitalSourceType"),
    ev("metadata", "moderate", "fake", tool="Midjourney", category="generator"),
    ev("metadata", "weak", "fake", tool="Firefly", category="ai_editor"),
    ev("metadata", "weak", "neutral", tool="GIMP", category="editor"),
    ev("metadata", "weak", "fake", check="timestamps"),
    ev("metadata", "weak", "fake", check="exif_thumbnail"),
    ev("metadata", "weak", "real", check="camera"),
    ev("container", "moderate", "fake", encoder_family="Sora"),
    ev("container", "weak", "neutral", encoder_family="ffmpeg (libavformat)"),
    ev("container", "weak", "real", check="capture_tags"),
    ev("container", "weak", "fake", audio_sample_rate=22050),
    ev("ela", "weak", "fake"),
    ev("noise_residual", "weak", "fake"),
    ev("spectrum", "weak", "fake"),
    ev("jpeg", "weak", "neutral"),
    ev("jpeg", "weak", "real"),
]


@pytest.mark.parametrize("finding", CASES, ids=lambda e: f"{e.kind}-{e.strength}-{e.direction}")
def test_every_template_obeys_the_ui_rules(finding):
    items = build_summary("image", "uncertain", [score("ai_generated_image", 0.5)], [finding], limit=10)
    lines = [i for i in items if i.source == finding.source]
    assert lines, "a finding with a template must produce a line"
    for item in items:
        assert len(item.text) <= MAX_CHARS, item.text
        assert not re.search(r"Traceback|Error|/[a-z]+/|\\\\|\.py\b", item.text), item.text
        assert re.fullmatch(r"[a-z0-9_]+\.[a-z_]+", item.id), item.id


def test_order_is_strongest_first_and_absences_last():
    evidence = [
        ev("c2pa", "none", "neutral"),
        ev("ela", "weak", "fake"),
        ev("c2pa", "strong", "fake", issuer="Org"),
        ev("watermark", "none", "neutral", scheme="sdxl_dwtdct"),
    ]
    items = build_summary("image", "likely_fake", [score("ai_generated_image", 0.91)], evidence, limit=10)
    ids = [i.id for i in items]
    assert ids[0] == "c2pa.ai_claim"
    assert ids.index("model.image") < ids.index("forensics.ela")
    assert ids[-2:] == ["c2pa.absent", "watermark.absent"]
    ranks = [RANK[i.strength] for i in items]
    assert ranks == sorted(ranks)


def test_absences_dropped_when_no_room():
    evidence = [ev("c2pa", "none", "neutral"), ev("ela", "weak", "fake"), ev("noise_residual", "weak", "fake")]
    items = build_summary("image", "likely_fake", [score("ai_generated_image", 0.9)], evidence, limit=3)
    assert [i.id for i in items] == ["model.image", "forensics.ela", "forensics.noise"]


def test_uninformative_findings_are_left_out():
    items = build_summary("image", "likely_real", [score("ai_generated_image", 0.1)],
                          [ev("metadata", "none", "neutral"), ev("ela", "none", "neutral")])  # fmt: skip
    assert [i.id for i in items] == ["model.image"]


def test_scores_and_disagreement():
    scores = [score("ai_generated_image", 0.9, "swin"), score("face_manipulation", 0.2, "effnet")]
    items = build_summary("image", "likely_fake", scores, [])
    by_id = {i.id: i for i in items}
    assert by_id["model.image"].text == "The AI-image model rates it 90% likely AI-generated."
    assert by_id["model.image"].strength == "moderate" and by_id["model.image"].source == "swin"
    assert "90% vs 20%" in by_id["models.disagree"].text
    assert "models.disagree" not in {i.id for i in build_summary("image", "x", scores[:1], [])}


def test_video_uses_frame_wording():
    items = build_summary("video", "uncertain", [score("face_manipulation", 0.5)], [])
    assert items[0].id == "model.video_face" and items[0].strength == "weak"


def test_unknown_kind_falls_back_to_short_summary():
    lip = Evidence(kind="lip_sync", source="t", summary="Lips trail the voice.", strength="weak",
                   direction="fake")  # fmt: skip
    long_one = lip.model_copy(update={"summary": "y" * 200, "source": "t2"})
    items = build_summary("video", "uncertain", [], [lip, long_one])
    assert [(i.id, i.text) for i in items] == [("lip_sync.finding", "Lips trail the voice.")]


def test_duplicate_template_ids_collapse():
    items = build_summary("image", "x", [], [ev("ela", "weak", "fake"), ev("ela", "weak", "fake")])
    assert [i.id for i in items] == ["forensics.ela"]


def test_every_kind_in_the_contract_has_a_template_or_fallback():
    from typing import get_args

    from app.schemas import EvidenceKind

    templated = set(TEMPLATES)
    assert templated <= set(get_args(EvidenceKind))


# ----------------------------------------------------------- evidence policy
STRONG_C2PA = ev("c2pa", "strong", "fake", issuer="Org")


def test_policy_display_never_overrides(monkeypatch):
    monkeypatch.setattr(settings, "evidence_policy", "display")
    assert provenance_override([STRONG_C2PA]) is None


@pytest.mark.parametrize(
    ("finding", "fires"),
    [
        (STRONG_C2PA, True),
        (ev("watermark", "strong", "fake", scheme="sdxl_dwtdct"), True),
        (ev("known_match", "strong", "fake"), True),
        (ev("metadata", "strong", "fake", tool="SD"), False),  # metadata is easy to forge: display only
        (ev("c2pa", "weak", "fake"), False),  # broken manifest: a hint, not proof
        (ev("ela", "weak", "fake"), False),
    ],
)
def test_policy_provenance_override(monkeypatch, finding, fires):
    monkeypatch.setattr(settings, "evidence_policy", "provenance_override")
    assert (provenance_override([finding]) is finding) is fires


def test_override_line_comes_first(monkeypatch):
    monkeypatch.setattr(settings, "evidence_policy", "provenance_override")
    items = build_summary("image", "likely_fake", [score("ai_generated_image", 0.1)], [STRONG_C2PA], STRONG_C2PA)
    assert items[0].id == "policy.provenance_override" and items[1].id == "c2pa.ai_claim"
