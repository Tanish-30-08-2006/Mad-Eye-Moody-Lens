"""C3 robustness suite: perturbations, the paired runner, its metrics, the report and the CLI.

docs/features/03-evaluation.md (C3). CI checks the plumbing on synthetic media; the real
robustness tables come from manual runs on the benchmark datasets (docs/benchmarks/).
"""

from __future__ import annotations

import csv
import hashlib
import json
import pathlib
import re
import shutil
import wave

import numpy as np
import pytest
from PIL import Image

from bench import datasets, perturb, robustness, runners
from bench.__main__ import main
from bench.robustness import Pair, perturbation_row
from tests.media_fixtures import ffmpeg_mp4, speechlike, texture

needs_ffmpeg = pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="ffmpeg not installed")
BACKEND = pathlib.Path(__file__).resolve().parents[2]


def _sha(path: pathlib.Path | str) -> str:
    return hashlib.sha256(pathlib.Path(path).read_bytes()).hexdigest()


def _wav(path: pathlib.Path, samples: np.ndarray, sr: int = 16_000) -> pathlib.Path:
    pcm = (np.clip(samples, -1, 1) * 32767).astype("<i2")
    with wave.open(str(path), "wb") as fh:
        fh.setnchannels(1)
        fh.setsampwidth(2)
        fh.setframerate(sr)
        fh.writeframes(pcm.tobytes())
    return path


def _read_wav(path: str) -> tuple[np.ndarray, int, int]:
    with wave.open(path, "rb") as fh:
        rate, channels = fh.getframerate(), fh.getnchannels()
        data = np.frombuffer(fh.readframes(fh.getnframes()), dtype="<i2").astype(np.float32) / 32768
    return data, rate, channels


@pytest.fixture
def photo(tmp_path) -> pathlib.Path:
    path = tmp_path / "src" / "photo.png"
    path.parent.mkdir()
    texture(200, seed=4).resize((200, 120)).save(path)
    return path


# ------------------------------------------------------------------ catalogue
def test_catalogue_selection_and_errors():
    names = list(perturb.CATALOGUE)
    assert len(names) == len(set(names))
    assert {p.modality for p in perturb.CATALOGUE.values()} == {"image", "audio", "video"}
    default = perturb.select("default")
    assert default and all(p.default for p in default)
    assert len(perturb.select("all")) == len(names) > len(default)
    assert [p.name for p in perturb.select(" jpeg50, phone-band ")] == ["jpeg50", "phone-band"]
    for bad in ("nope", "jpeg50,nope", " , "):
        with pytest.raises(ValueError, match="unknown perturbation"):
            perturb.select(bad)


def test_modality_and_seed_are_name_based():
    assert perturb.modality_of("a/b.JPG") == "image"
    assert perturb.modality_of("x.flac") == "audio" and perturb.modality_of("x.mov") == "video"
    assert perturb.modality_of("x.txt") is None
    # Same file name in another folder -> same noise: runs on a moved dataset stay comparable.
    assert perturb.seed_for("noise5", "/a/x.png") == perturb.seed_for("noise5", "/b/x.png")
    assert perturb.seed_for("noise5", "/a/x.png") != perturb.seed_for("noise10", "/a/x.png")


# ------------------------------------------------------------------ images
@pytest.mark.parametrize("name", [p.name for p in perturb.CATALOGUE.values() if p.modality == "image"])
def test_every_image_perturbation_decodes_and_leaves_the_source_alone(name, photo, tmp_path):
    before = _sha(photo)
    out = perturb.CATALOGUE[name].apply(str(photo), str(tmp_path))
    assert _sha(photo) == before
    assert "photo" not in pathlib.Path(out).name  # temp names never echo dataset file names
    with Image.open(out) as im:
        im.load()
        assert im.mode == "RGB" and min(im.size) >= 1


def test_image_perturbations_do_what_they_say(photo, tmp_path):
    def size(name: str) -> tuple[int, int]:
        with Image.open(perturb.CATALOGUE[name].apply(str(photo), str(tmp_path))) as im:
            return im.size

    assert size("resize0.5") == (100, 60)
    assert size("resize0.25") == (50, 30)
    assert size("crop0.8") == (160, 96)
    assert size("screenshot") == (160, 96)
    assert size("jpeg50") == (200, 120)
    assert pathlib.Path(perturb.CATALOGUE["jpeg50"].apply(str(photo), str(tmp_path))).read_bytes()[:2] == b"\xff\xd8"


def test_platform_profile_caps_the_long_side_without_upscaling(tmp_path):
    big = tmp_path / "big.png"
    texture(64).resize((3200, 1600)).save(big)
    with Image.open(perturb.CATALOGUE["whatsapp-like"].apply(str(big), str(tmp_path))) as im:
        assert im.size == (1600, 800) and im.format == "JPEG"
    small = tmp_path / "small.png"
    texture(64).save(small)
    with Image.open(perturb.CATALOGUE["telegram-like"].apply(str(small), str(tmp_path))) as im:
        assert im.size == (64, 64)


def test_noise_is_deterministic_and_has_the_requested_sigma(photo, tmp_path):
    (tmp_path / "a").mkdir()
    (tmp_path / "b").mkdir()
    a = perturb.CATALOGUE["noise10"].apply(str(photo), str(tmp_path / "a"))
    b = perturb.CATALOGUE["noise10"].apply(str(photo), str(tmp_path / "b"))
    assert _sha(a) == _sha(b)
    clean = np.asarray(Image.open(photo).convert("RGB"), dtype=np.float32)
    noisy = np.asarray(Image.open(a), dtype=np.float32)
    assert 8.5 < float((noisy - clean).std()) < 10.5  # clipping at 0/255 shaves a little off


# ------------------------------------------------------------------ audio / video
@needs_ffmpeg
@pytest.mark.parametrize("name", [p.name for p in perturb.CATALOGUE.values() if p.modality == "audio"])
def test_every_audio_perturbation_ends_as_16k_mono_wav(name, tmp_path):
    src = _wav(tmp_path / "speech.wav", speechlike(2.0))
    out = perturb.CATALOGUE[name].apply(str(src), str(tmp_path))
    data, rate, channels = _read_wav(out)
    assert (rate, channels) == (16_000, 1)
    assert abs(data.size / rate - 2.0) < 0.1  # codecs may pad a frame, never more
    leftovers = [p.name for p in tmp_path.iterdir() if p.suffix in {".mp3", ".ogg"} or ".mid." in p.name]
    assert leftovers == []  # intermediate encodes are removed


@needs_ffmpeg
def test_audio_noise_hits_the_target_snr_and_rejects_silence(tmp_path):
    clean = speechlike(2.0)
    src = _wav(tmp_path / "s.wav", clean)
    noisy, _, _ = _read_wav(perturb.CATALOGUE["noise-snr20"].apply(str(src), str(tmp_path)))
    ref, _, _ = _read_wav(str(src))
    snr = 10 * np.log10(np.mean(ref**2) / np.mean((noisy - ref) ** 2))
    assert 19.0 < snr < 21.0
    silent = _wav(tmp_path / "silent.wav", np.zeros(16_000, dtype=np.float32))
    with pytest.raises(ValueError, match="silent"):
        perturb.CATALOGUE["noise-snr20"].apply(str(silent), str(tmp_path))


@needs_ffmpeg
def test_phone_band_removes_high_frequencies(tmp_path):
    t = np.arange(16_000) / 16_000
    src = _wav(tmp_path / "tone.wav", 0.4 * np.sin(2 * np.pi * 6000 * t) + 0.4 * np.sin(2 * np.pi * 1000 * t))
    out, _, _ = _read_wav(perturb.CATALOGUE["phone-band"].apply(str(src), str(tmp_path)))
    spectrum = np.abs(np.fft.rfft(out[2000:-2000]))
    freqs = np.fft.rfftfreq(out[2000:-2000].size, 1 / 16_000)
    at = lambda f: spectrum[np.argmin(np.abs(freqs - f))]  # noqa: E731
    assert at(6000) < 0.01 * at(1000)


@needs_ffmpeg
def test_video_perturbations(tmp_path):
    from app.preprocessing.media import probe

    src = ffmpeg_mp4(str(tmp_path / "clip.mp4"), seconds=1.0)
    half = probe(perturb.CATALOGUE["downscale0.5"].apply(src, str(tmp_path)))
    assert half is not None and (half.width, half.height) == (80, 60)
    for name in ("whatsapp-like-video", "telegram-like-video", "crf35"):
        info = probe(perturb.CATALOGUE[name].apply(src, str(tmp_path)))
        assert info is not None and info.width == 160  # never upscaled past the source


# ------------------------------------------------------------------ runner
def _sharpness(path: str) -> float:
    """A toy 'detector': high-frequency energy in [0, 1]. Noise looks fake, smooth looks real."""
    arr = np.asarray(Image.open(path).convert("L"), dtype=np.float32)
    lap = np.abs(np.diff(arr, axis=0)).mean() + np.abs(np.diff(arr, axis=1)).mean()
    return float(min(1.0, lap / 40.0))


@pytest.fixture
def toy_set(tmp_path) -> list[datasets.Sample]:
    rng = np.random.default_rng(0)
    out = []
    for i in range(8):
        real = tmp_path / "data" / f"real{i}.png"
        fake = tmp_path / "data" / f"fake{i}.png"
        real.parent.mkdir(exist_ok=True)
        Image.fromarray(np.full((64, 64, 3), 40 + 20 * i, np.uint8)).save(real)
        Image.fromarray(rng.integers(60, 200, (64, 64, 3), dtype=np.uint8)).save(fake)
        out += [datasets.Sample(str(real), 0), datasets.Sample(str(fake), 1)]
    return out


def test_runner_pairs_clean_and_perturbed_scores_and_cleans_up(toy_set, tmp_path):
    work = tmp_path / "work"
    work.mkdir()
    perts = perturb.select("blur2,noise10,mp3-64k")  # mp3 doesn't apply to images
    res = robustness.run("toy", toy_set, perts, scorer=_sharpness, workdir=str(work))
    assert len(res.clean) == 16 and res.stats.skipped == 0
    assert res.attempted == {"blur2": 16, "noise10": 16}
    assert len(res.pairs) == 32
    assert list(work.iterdir()) == []  # every degraded copy deleted, temp dir removed

    rep = robustness.compute("toy", res, perts, 0.35, 0.65, True, {"adapter": "t"})
    rows = {r["perturbation"]: r for r in rep["rows"]}
    assert set(rows) == {"blur2", "noise10"} and rep["not_applicable"] == ["mp3-64k"]
    assert rows["blur2"]["auc_clean"] == 1.0
    assert rows["blur2"]["mean_delta_fake"] < -0.3  # blur hides the "fake" noise ...
    assert rows["blur2"]["evasion_rate"] > 0.5  # ... so caught fakes slip through
    assert rows["noise10"]["mean_delta_real"] > 0  # noise makes smooth reals look sharper
    assert rep["worst_auc"] in rows and rep["least_stable"] == "blur2"


def test_lost_samples_are_counted_with_their_reason(toy_set):
    def needs_size(path: str) -> float:
        with Image.open(path) as im:
            if min(im.size) < 32:
                raise runners.Skip("no face")
        return _sharpness(path)

    res = robustness.run("toy", toy_set, perturb.select("resize0.25,crop0.8"), scorer=needs_size)
    assert res.lost == {"resize0.25": {"no face": 16}}
    rep = robustness.compute("toy", res, perturb.select("resize0.25,crop0.8"), 0.35, 0.65, True, {})
    by = {r["perturbation"]: r for r in rep["rows"]}
    assert by["resize0.25"]["n"] == 0 and by["resize0.25"]["lost"] == 16 and "auc" not in by["resize0.25"]
    assert by["crop0.8"]["lost"] == 0


def test_clean_failures_skip_the_sample_and_perturbation_failures_are_lost(toy_set):
    calls = {"n": 0}

    def flaky(path: str) -> float:
        calls["n"] += 1
        if "real0" in path:
            raise OSError("unreadable")
        return 0.5

    bad = perturb.Perturbation("boom", "image", "test", "always fails", lambda s, o: (_ for _ in ()).throw(OSError()))
    res = robustness.run("toy", toy_set, [bad], scorer=flaky)
    assert res.stats.skip_reasons == {"OSError": 1} and len(res.clean) == 15
    assert res.lost == {"boom": {"perturbation failed (OSError)": 15}}


def test_perturbation_row_hand_computed():
    pert = perturb.CATALOGUE["jpeg50"]
    s = [datasets.Sample(f"{i}", lbl) for i, lbl in enumerate([1, 1, 1, 0, 0, 0])]
    # fakes: caught 0.9 -> 0.5 (evaded), caught 0.8 -> 0.7 (still caught), uncertain 0.5 -> 0.3
    # reals: 0.1 -> 0.7 (new false alarm), 0.2 -> 0.2, already flagged 0.7 -> 0.7 (not "new")
    clean, after = [0.9, 0.8, 0.5, 0.1, 0.2, 0.7], [0.5, 0.7, 0.3, 0.7, 0.2, 0.7]
    pairs = [Pair(x, "jpeg50", c, p) for x, c, p in zip(s, clean, after, strict=True)]
    row = perturbation_row(pert, pairs, {}, 6, 0.35, 0.65, banded=True)
    assert row["n"] == 6 and row["n_fake_caught_clean"] == 2 and row["n_real_clear_clean"] == 2
    assert row["evasion_rate"] == pytest.approx(1 / 2)
    assert row["new_false_alarm_rate"] == pytest.approx(1 / 2)
    assert row["flip_rate"] == pytest.approx(3 / 6)  # 0.9->0.5, 0.5->0.3, 0.1->0.7
    assert row["mean_abs_delta"] == pytest.approx((0.4 + 0.1 + 0.2 + 0.6) / 6)
    assert row["mean_delta_fake"] == pytest.approx(-0.7 / 3)
    assert row["mean_delta_real"] == pytest.approx(0.6 / 3)
    unbanded = perturbation_row(pert, pairs, {}, 6, 0.35, 0.65, banded=False)
    assert "evasion_rate" not in unbanded and "mean_abs_delta" in unbanded


# ------------------------------------------------------------------ CLI + report
@pytest.fixture
def image_set(tmp_path) -> pathlib.Path:
    for i in range(6):
        for label, noise in (("real", 2.0), ("fake", 20.0)):
            d = tmp_path / "data" / label
            d.mkdir(parents=True, exist_ok=True)
            texture(96, seed=i, noise=noise).save(d / f"{label}{i}.png")
    return tmp_path / "data"


def test_cli_writes_robustness_and_c1_reports(image_set, tmp_path, capsys):
    out = tmp_path / "out"
    argv = ["--target", "noise_residual", "--data", str(image_set), "--perturb", "jpeg75,blur1", "--out", str(out)]
    assert main(argv) == 0
    rep = json.loads((out / "noise_residual.robustness.json").read_text())
    assert rep["banded"] is False and [r["perturbation"] for r in rep["rows"]] == ["jpeg75", "blur1"]
    assert all(r["n"] == 12 for r in rep["rows"])
    rows = list(csv.DictReader((out / "noise_residual.robustness.csv").open()))
    assert len(rows) == 24 and all("/" not in r["file"] for r in rows)
    assert (out / "noise_residual.summary.json").exists()  # the clean scores also make a C1 report
    page = (out / "noise_residual.robustness.html").read_text()
    assert "Robustness table" in page and "<svg" in page and "evasion" not in page.split("<tbody>")[0]
    assert "jpeg75" in capsys.readouterr().out


def test_cli_banded_target_shows_band_columns_and_gates_on_clean_auc(image_set, tmp_path):
    out = tmp_path / "out"
    # The stub image detector scores 0.9 for everything: clean AUC 0.5 trips the baseline gate.
    argv = ["--target", "image", "--data", str(image_set), "--perturb", "jpeg50", "--out", str(out)]
    assert main([*argv, "--baseline", "0.9"]) == 1
    rep = json.loads((out / "image.robustness.json").read_text())
    row = rep["rows"][0]
    assert row["mean_abs_delta"] == 0.0 and row["flip_rate"] == 0.0
    assert row["n_fake_caught_clean"] == 6 and row["evasion_rate"] == 0.0  # every fake stays caught
    assert row["n_real_clear_clean"] == 0 and row["new_false_alarm_rate"] is None  # no clear real to flip
    page = (out / "image.robustness.html").read_text()
    assert "new false alarms" in page and "White-box" not in page


@pytest.mark.parametrize(
    "argv, message",
    [
        (["--target", "image", "--data", "x", "--adversarial"], "needs --target face"),
        (["--target", "image", "--data", "x", "--perturb", "nope"], "unknown perturbation"),
        (["--target", "face", "--data", "x", "--adversarial", "--eps", "0"], "--eps"),
        (["--target", "pipeline-image", "--data", "x", "--compare-aggregations", "--perturb", "jpeg50"], "combined"),
        (["--data", "x"], "required"),
    ],
)
def test_cli_rejects_bad_combinations(argv, message, capsys):
    with pytest.raises(SystemExit):
        main(argv)
    assert message in capsys.readouterr().err


def test_list_perturbations(capsys):
    assert main(["--list-perturbations"]) == 0
    listing = capsys.readouterr().out
    assert all(name in listing for name in perturb.CATALOGUE)


def test_auc_chart_escapes_and_flags_drops():
    svg = robustness.auc_svg(
        [{"perturbation": "<x>", "auc": 0.6, "delta_auc": -0.3}, {"perturbation": "ok", "auc": 0.88, "delta_auc": 0}],
        0.9,
    )
    assert "&lt;x&gt;" in svg and "<x>" not in svg
    assert svg.count('class="bar bad"') == 1 and "clean 0.900" in svg
    assert robustness.auc_svg([{"perturbation": "none", "n": 0}], None) == ""


# ------------------------------------------------------------------ architecture
def test_the_product_never_imports_the_benchmark_package():
    """Attack and perturbation code is for the report only (C3); it must never ship in app/."""
    pattern = re.compile(r"^\s*(from|import)\s+bench\b", re.MULTILINE)
    offenders = [str(p.relative_to(BACKEND)) for p in (BACKEND / "app").rglob("*.py") if pattern.search(p.read_text())]
    assert offenders == []
