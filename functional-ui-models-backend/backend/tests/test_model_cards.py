"""C4 generated model cards: parsing, measured weaknesses, determinism and the CI staleness gate."""

from __future__ import annotations

import json
import shutil
from pathlib import Path

import pytest

from app.core.config import Settings
from scripts import model_cards
from scripts.check_parity import main as check_parity
from tests.media_fixtures import texture

FRONTEND = Path(__file__).resolve().parents[1].parent / "frontend"
pytestmark = pytest.mark.skipif(not (FRONTEND / "src/config/models.ts").exists(), reason="frontend not checked out")


def _frontend_copy(tmp_path: Path) -> Path:
    root = tmp_path / "frontend"
    for rel in ("src/api/client.ts", "src/config/models.ts", "src/config/measured.generated.ts"):
        (root / rel).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(FRONTEND / rel, root / rel)
    return root


def _run(path: Path, data: dict) -> Path:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data))
    return path


def _c1(model: str, target: str, generated: str, auc: float = 0.9, **overall) -> dict:
    return {
        "target": target,
        "meta": {"model": model, "dataset": "faces-v1", "adapter": "folder", "generated": generated, "revision": "sha256:abc"},
        "overall": {"n": 40, "n_real": 20, "n_fake": 20, "auc": auc, "eer": 0.1, **overall},
        "slices": {},
    }


# ------------------------------------------------------------------ inputs
def test_parses_the_real_models_ts_and_matches_the_backend():
    specs = model_cards.parse_models_ts((FRONTEND / "src/config/models.ts").read_text(encoding="utf-8"))
    s = Settings()
    assert set(specs) == {"image", "face", "audio"}
    assert (specs["image"].id, specs["face"].id, specs["audio"].id) == (s.image_model_id, s.face_model_id, s.audio_model_id)
    assert specs["face"].slug == "xicor9--efficientnet-b0-ffpp-c23"
    assert "—" in specs["face"].trainedOn  # unicode survives the string-literal parse


def test_models_ts_parse_errors():
    with pytest.raises(ValueError, match="no MODELS"):
        model_cards.parse_models_ts("export const OTHER = {};")
    broken = 'export const MODELS: X = {\n  image: {\n    key: "image",\n    id: "a/b",\n  },\n};'
    with pytest.raises(ValueError, match="missing"):
        model_cards.parse_models_ts(broken)


def test_latest_run_is_per_model_and_target(tmp_path):
    face = "Xicor9/efficientnet-b0-ffpp-c23"
    _run(tmp_path / "2026-11-01" / "face.summary.json", _c1(face, "face", "2026-11-01T10:00:00+00:00", auc=0.8))
    _run(tmp_path / "2026-11-20" / "face.summary.json", _c1(face, "face", "2026-11-20T10:00:00+00:00", auc=0.85))
    # A video run names the face model too, and is newer; it is not the face model's own number.
    _run(tmp_path / "2026-11-21" / "video.summary.json", _c1(face, "video", "2026-11-21T10:00:00+00:00", auc=0.6))
    _run(tmp_path / "2026-11-22" / "old.summary.json", _c1("someone/else", "face", "2026-11-22T10:00:00+00:00"))
    (tmp_path / "2026-11-23").mkdir()
    (tmp_path / "2026-11-23" / "half.summary.json").write_text("{not json")
    specs = model_cards.parse_models_ts((FRONTEND / "src/config/models.ts").read_text(encoding="utf-8"))
    path, data = model_cards.latest(model_cards._load_runs(tmp_path, ".summary.json"), specs["face"])
    assert data["overall"]["auc"] == 0.85 and path.parent.name == "2026-11-20"
    assert model_cards.latest([], specs["face"]) is None


def test_dataset_terms_come_from_the_adapter_docstrings():
    assert model_cards.dataset_terms("asvspoof") == "ODC-By 1.0 (attribution required)."
    assert "Stable Diffusion" in model_cards.dataset_terms("cifake")
    assert model_cards.dataset_terms("nope") is None and model_cards.dataset_terms(None) is None


# ------------------------------------------------------------------ measured weaknesses
def test_measured_weaknesses_thresholds():
    assert model_cards.measured_weaknesses(None, None) == []
    under = _c1("m", "face", "t", false_alarm_rate=0.09, miss_rate=0.09, uncertain_rate=0.29)
    assert model_cards.measured_weaknesses(under, None) == []
    over = _c1("m", "face", "t", auc=0.9, false_alarm_rate=0.12, miss_rate=0.5, uncertain_rate=0.31)
    over["slices"] = {
        "generator": [
            {"value": "sdxl", "n": 30, "auc": 0.95},
            {"value": "gan", "n": 30, "auc": 0.62},
            {"value": "tiny", "n": 4, "auc": 0.1},  # too small to be a finding
        ]
    }
    got = model_cards.measured_weaknesses(over, None)
    assert got == [
        "Called 12 % of real files “likely fake” on faces-v1.",
        "Called 50 % of fake files “likely real” on faces-v1.",
        "Left 31 % of files “uncertain” on faces-v1.",
        "Weaker on generator = gan: AUC 0.62 against 0.90 overall (n = 30).",
    ]


def test_measured_weaknesses_from_robustness_and_attacks():
    c3 = {
        "rows": [
            {"description": "JPEG quality 50", "auc_clean": 0.9, "auc": 0.7, "delta_auc": -0.2, "attempted": 20, "lost": 0},
            {"description": "JPEG quality 95", "auc_clean": 0.9, "auc": 0.88, "delta_auc": -0.02, "attempted": 20, "lost": 0},
            {
                "description": "Downscale x0.25 (Lanczos)", "attempted": 20, "lost": 8,
                "lost_reasons": {"no face": 7, "OSError": 1},
                "evasion_rate": 0.4, "n_fake_caught_clean": 10,
            },
        ],
        "adversarial": {"rows": [
            {"method": "pgd", "direction": "evade", "eps_255": 4.0, "success_rate": 0.9},
            {"method": "pgd", "direction": "evade", "eps_255": 2.0, "success_rate": 0.6},
            {"method": "pgd", "direction": "evade", "eps_255": 1.0, "success_rate": 0.2},
            {"method": "fgsm", "direction": "evade", "eps_255": 1.0, "success_rate": 0.99},
        ]},
    }  # fmt: skip
    assert model_cards.measured_weaknesses(None, c3) == [
        "JPEG quality 50: AUC falls from 0.90 to 0.70.",
        "Downscale x0.25 (Lanczos): 40 % of caught fakes are no longer flagged.",
        "Downscale x0.25 (Lanczos): 40 % of files could no longer be scored (no face).",
        "White-box attack (PGD, ε = 2/255, report only): 60 % of caught fake faces evade.",
    ]


# ------------------------------------------------------------------ outputs
def test_cards_from_a_real_bench_run_are_deterministic_and_path_free(tmp_path):
    """End to end: the C1/C3 CLI writes the run, the generator turns it into a card and TS record."""
    from bench.__main__ import main as bench

    for i in range(6):
        for label in ("real", "fake"):
            d = tmp_path / "data" / label
            d.mkdir(parents=True, exist_ok=True)
            texture(64, seed=i).save(d / f"{i}.png")
    benchmarks = tmp_path / "docs" / "benchmarks"
    # Stub face detector: a face in every image, score 0.8 -> every real file is a false alarm.
    argv = ["--target", "face", "--data", str(tmp_path / "data"), "--dataset-name", "toy-faces"]
    assert bench([*argv, "--perturb", "jpeg50", "--out", str(benchmarks / "2026-11-21")]) == 0

    frontend, cards = _frontend_copy(tmp_path), tmp_path / "docs" / "model-cards"
    first = model_cards.build(frontend, benchmarks, cards)
    assert first == model_cards.build(frontend, benchmarks, cards)  # no timestamps: --check is exact
    face = first[cards / "xicor9--efficientnet-b0-ffpp-c23.md"]
    assert "Latest run: **toy-faces**" in face and "| 0.500 |" in face
    assert "[face.html](../benchmarks/2026-11-21/face.html)" in face
    assert "[face.robustness.html](../benchmarks/2026-11-21/face.robustness.html)" in face
    assert "Called 100 % of real files “likely fake” on toy-faces." in face
    assert "| JPEG quality 50 | 12 |" in face
    assert "Terms: whatever the source dataset's licence says" in face
    assert "not benchmarked yet" in first[cards / "organika--sdxl-detector.md"]
    for text in first.values():
        assert str(tmp_path) not in text  # dataset paths never reach a committed card

    ts = first[frontend / model_cards.TS_PATH]
    record = json.loads(ts.split("= ", 1)[1].rstrip().rstrip(";"))
    assert record["face"]["benchmark"]["auc"] == 0.5 and record["face"]["robustnessTested"] is True
    assert record["image"]["benchmark"] is None and record["image"]["weaknesses"] == []


def test_check_mode_flags_stale_files_then_passes_after_writing(tmp_path, capsys):
    frontend, cards, benchmarks = _frontend_copy(tmp_path), tmp_path / "cards", tmp_path / "benchmarks"
    args = ["--frontend", str(frontend), "--cards", str(cards), "--benchmarks", str(benchmarks)]
    assert model_cards.main([*args, "--check"]) == 1  # no cards written yet
    assert "out of date" in capsys.readouterr().out
    assert not cards.exists()  # --check writes nothing
    assert model_cards.main(args) == 0
    assert model_cards.main([*args, "--check"]) == 0
    next(cards.glob("*.md")).write_text("edited by hand")
    assert model_cards.main([*args, "--check"]) == 1


def test_repository_cards_are_current():
    """CI: the committed cards and measured.generated.ts match models.ts + docs/benchmarks/."""
    outputs = model_cards.build(FRONTEND, model_cards.DEFAULTS["benchmarks"], model_cards.DEFAULTS["cards"])
    assert model_cards.stale(outputs) == []


def test_check_parity_fails_on_a_stale_generated_file(tmp_path, capsys):
    frontend = _frontend_copy(tmp_path)
    assert check_parity(str(frontend)) == 0
    (frontend / model_cards.TS_PATH).write_text("// hand edit\n")
    assert check_parity(str(frontend)) == 1
    assert "measured.generated.ts is stale" in capsys.readouterr().out


def test_check_parity_fails_when_a_served_model_has_no_card(tmp_path, capsys, monkeypatch):
    frontend = _frontend_copy(tmp_path)
    monkeypatch.setenv("MML_AUDIO_MODEL_ID", "someone/new-audio-model")
    assert check_parity(str(frontend)) == 1
    out = capsys.readouterr().out
    assert "served model someone/new-audio-model has no model card" in out
