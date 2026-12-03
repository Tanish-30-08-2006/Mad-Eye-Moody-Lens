"""C1 harness end to end on tiny synthetic datasets (stub detectors + real extractors).

Checks the plumbing CI can afford: adapters, runners on the production classes,
slices, skip accounting, the report files, and the --baseline regression gate.
Real accuracy numbers come from manual runs on real datasets (docs/benchmarks/).
"""

from __future__ import annotations

import csv
import json
import pathlib

import pytest

from bench import datasets, runners
from bench.__main__ import main
from tests.media_fixtures import jpeg_bytes, spliced, texture


@pytest.fixture
def splice_set(tmp_path):
    """real = clean q50 JPEG photos, fake = the same with a pasted patch, in two 'generator' subsets."""
    for i in range(12):
        clean, splice = spliced(seed=i)
        sub = "gen-a" if i % 2 else "gen-b"
        for label, img in (("real", clean), ("fake", splice)):
            d = tmp_path / "data" / label / sub
            d.mkdir(parents=True, exist_ok=True)
            # PNG keeps the splice's compression history intact (re-saving as JPEG would hide it).
            img.save(d / f"{i}.png")
    return tmp_path / "data"


def test_folder_adapter_labels_groups_and_limit(splice_set):
    samples = list(datasets.folder(str(splice_set)))
    assert len(samples) == 24 and sum(s.label for s in samples) == 12
    assert {s.group["subset"] for s in samples} == {"gen-a", "gen-b"}
    limited = list(datasets.folder(str(splice_set), limit=3))
    assert [s.label for s in limited] == [0, 0, 0, 1, 1, 1]


def test_manifest_and_label_parsing(tmp_path):
    (tmp_path / "a.png").write_bytes(b"x")
    (tmp_path / "m.csv").write_text("path,label,generator\na.png,spoof,sdxl\na.png,bonafide,\n")
    samples = list(datasets.manifest(str(tmp_path / "m.csv")))
    assert [(s.label, s.group) for s in samples] == [(0, {}), (1, {"generator": "sdxl"})]
    with pytest.raises(ValueError):
        datasets.parse_label("maybe")


def test_asvspoof_protocol(tmp_path):
    proto = tmp_path / "ASVspoof2019_LA_cm_protocols"
    proto.mkdir()
    (proto / "ASVspoof2019.LA.cm.eval.trl.txt").write_text(
        "LA_0039 LA_E_2834763 - A11 spoof\nLA_0014 LA_E_8877452 - - bonafide\n"
    )
    samples = list(datasets.asvspoof(str(tmp_path)))
    assert [(s.label, s.group["attack"]) for s in samples] == [(0, "-"), (1, "A11")]
    assert pathlib.PurePath(samples[1].path).parts[-3:] == ("ASVspoof2019_LA_eval", "flac", "LA_E_2834763.flac")


def test_indicator_target_separates_splices(splice_set, tmp_path):
    out = tmp_path / "out"
    assert main(["--target", "ela", "--data", str(splice_set), "--out", str(out)]) == 0
    summary = json.loads((out / "ela.summary.json").read_text())
    assert summary["banded"] is False and "uncertain_rate" not in summary["overall"]
    assert summary["overall"]["auc"] > 0.9  # synthetic splices are easy; real data won't be
    assert {"subset", "format", "resolution"} <= set(summary["slices"])
    rows = list(csv.DictReader((out / "ela.scores.csv").open()))
    assert len(rows) == 24 and "/" not in rows[0]["file"]  # file names only, no local paths
    html = (out / "ela.html").read_text()
    assert "<svg" in html and "ROC" in html and "raw indicator" in html


def test_detector_target_with_bands_and_baseline_gate(splice_set, tmp_path, capsys):
    out = tmp_path / "out"
    # Stub image detector scores everything 0.9 -> AUC 0.5: the gate must trip.
    assert main(["--target", "image", "--data", str(splice_set), "--out", str(out), "--baseline", "0.9"]) == 1
    assert "REGRESSION" in capsys.readouterr().out
    summary = json.loads((out / "image.summary.json").read_text())
    assert summary["banded"] is True and summary["overall"]["auc"] == pytest.approx(0.5)
    assert summary["overall"]["bands"]["confusion"]["real"]["likely_fake"] == 12  # every real flagged
    assert summary["reliability"]["ece"] == pytest.approx(0.4)  # 0.9 predicted, 50 % fake
    assert "Confusion at the production bands" in (out / "image.html").read_text()


def test_runner_counts_skips_without_failing():
    def scorer(path: str) -> float:
        if path.endswith("noface"):
            raise runners.Skip("no face")
        if path.endswith("broken"):
            raise OSError("unreadable")
        return 0.5

    samples = [datasets.Sample(p, 0) for p in ("a", "noface", "broken", "b")]
    scored, stats = runners.run("face", samples, scorer=scorer)
    assert len(scored) == 2 and stats.skipped == 2
    assert stats.skip_reasons == {"no face": 1, "OSError": 1}
    assert stats.peak_rss_mb > 0


def test_ordinal_for_provenance_extractors():
    from app.schemas import Evidence

    def ev(strength, direction):
        return Evidence(kind="c2pa", source="t", summary="s", strength=strength, direction=direction)

    assert runners.ordinal([ev("none", "neutral")]) == 0.0
    assert runners.ordinal([ev("weak", "real"), ev("strong", "fake")]) == 3.0
    assert runners.ordinal([ev("moderate", "real")]) == -2.0


def test_unknown_target_is_a_clear_error():
    with pytest.raises(ValueError, match="unknown target"):
        runners.scorer_for("not-a-thing")


def test_texture_fixture_is_jpeg_compatible():
    assert jpeg_bytes(texture(64))[:2] == b"\xff\xd8"


def test_peak_rss_works_without_the_unix_resource_module(monkeypatch):
    """Windows has no ``resource`` module: the harness must still import and report a number."""
    import sys

    monkeypatch.setitem(sys.modules, "resource", None)  # makes ``import resource`` raise ImportError
    value = runners.peak_rss_mb()
    assert isinstance(value, float) and value >= 0.0
