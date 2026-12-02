"""A6 AASIST as a second synthetic-speech model: loading, pins, labels, padding, the ensemble path.

CI needs no download: a randomly initialised AASIST is saved and loaded through the production
loader. When the real pinned weights are present (``data/weights/aasist``), they are checked too.
"""

from __future__ import annotations

import hashlib
import pathlib

import numpy as np
import pytest

torch = pytest.importorskip("torch")

from app.core.config import settings  # noqa: E402
from app.detectors import aasist  # noqa: E402
from app.detectors.base import DetectionResult, SegmentScore  # noqa: E402
from tests.conftest import wav_bytes  # noqa: E402

REAL = pathlib.Path(__file__).resolve().parents[2] / "data" / "weights" / "aasist"


@pytest.fixture
def random_weights(tmp_path):
    from app.detectors.aasist_net import Model

    torch.manual_seed(0)
    path = tmp_path / "AASIST.pth"
    torch.save(Model(aasist.MODEL_CONFIG).state_dict(), path)
    return path, hashlib.sha256(path.read_bytes()).hexdigest()


def _det(path: pathlib.Path, sha: str | None) -> aasist.AasistDetector:
    return aasist.AasistDetector(str(path), sha)


def test_embedded_config_matches_upstream_conf():
    conf = REAL / "AASIST.conf"
    if not conf.exists():
        pytest.skip("upstream AASIST.conf not downloaded")
    import json

    assert json.loads(conf.read_text())["model_config"] == aasist.MODEL_CONFIG


def test_padding_follows_upstream_eval():
    short = np.arange(10, dtype=np.float32)
    out = aasist.pad_repeat(short)
    assert out.shape == (aasist.NB_SAMP,) and out[10] == 0 and out[11] == 1  # repeated, not zero-padded
    long = np.ones(100_000, dtype=np.float32)
    assert aasist.pad_repeat(long).shape == (aasist.NB_SAMP,)


def test_windows_are_whole_and_end_aligned():
    n = aasist.NB_SAMP
    assert aasist.windows(16_000) == [(0, 16_000)]  # short clip: one window, repeat-padded later
    assert aasist.windows(n) == [(0, n)]
    assert aasist.windows(2 * n) == [(0, n), (n, 2 * n)]
    tail = aasist.windows(2 * n + 11_000)  # a 0.7 s tail is never scored on its own
    assert tail == [(0, n), (n, 2 * n), (n + 11_000, 2 * n + 11_000)]
    assert all(e - s == n for s, e in tail)


def test_loads_scores_and_explains_in_log_odds(random_weights):
    path, sha = random_weights
    det = _det(path, sha)
    rng = np.random.default_rng(0)
    waves = [rng.normal(0, 0.1, 64_000).astype(np.float32), rng.normal(0, 0.1, 16_000).astype(np.float32)]
    p = det._score_chunk(waves[0])
    assert 0.0 <= p <= 1.0 and det.revision == f"sha256:{sha[:12]}"
    log_odds = det.score_waveforms(waves)
    assert 1 / (1 + np.exp(-log_odds[0])) == pytest.approx(p, abs=1e-5)  # softmax over 2 = sigmoid of the gap
    assert det.explain_audio("x.wav", []) is None


def test_refuses_tampered_or_missing_weights(random_weights, tmp_path):
    path, _ = random_weights
    with pytest.raises(RuntimeError, match="SHA-256"):
        _det(path, "0" * 64).ensure_loaded()
    with pytest.raises(RuntimeError, match="download_models --aasist"):
        _det(tmp_path / "missing" / "AASIST.pth", None).ensure_loaded()


@pytest.mark.skipif(not (REAL / "AASIST.pth").exists(), reason="real AASIST weights not downloaded")
def test_real_pinned_weights_load():
    det = _det(REAL / "AASIST.pth", settings.aasist_sha256)
    t = np.arange(4 * 16_000) / 16_000
    p = det._score_chunk((0.2 * np.sin(2 * np.pi * 180 * t)).astype(np.float32))
    assert 0.0 <= p <= 1.0


# ------------------------------------------------------------------ ensemble path (stub stack)
class FakeAasist:
    name, revision, load_failed = "clovaai/aasist", "sha256:test", False

    def __init__(self, p: float = 0.9, fail: bool = False) -> None:
        self.p, self.fail = p, fail

    def predict(self, path: str) -> DetectionResult:
        if self.fail:
            raise RuntimeError("boom")
        return DetectionResult(self.p, self.name, [SegmentScore(0.0, 4.0, self.p)])


def _audio(client):  # noqa: ANN001, ANN202
    return client.post("/api/v1/analyze/audio", files={"file": ("a.wav", wav_bytes(5), "audio/wav")}).json()


def test_second_score_joins_the_ensemble(client):
    from app.detectors.registry import get_registry

    get_registry()["aasist"] = FakeAasist(0.9)
    body = _audio(client)
    speech = [s for s in body["scores"] if s["task"] == "synthetic_speech"]
    assert [s["model"] for s in speech] == [settings.audio_model_id, "clovaai/aasist"]
    assert body["details"]["models_agree"] is False  # stub audio 0.2 vs 0.9: they disagree
    assert body["fake_probability"] == pytest.approx(0.9)  # max aggregation


def test_a_failing_second_model_never_fails_the_analysis(client):
    from app.detectors.registry import get_registry

    get_registry()["aasist"] = FakeAasist(fail=True)
    body = _audio(client)
    assert len(body["scores"]) == 1 and "models_agree" not in body["details"]


def test_registry_and_loading_are_optional(monkeypatch, tmp_path):
    from app.detectors import registry

    monkeypatch.setattr(settings, "detector_backend", "real")
    monkeypatch.setattr(settings, "aasist_enabled", True)
    monkeypatch.setattr(settings, "weights_dir", str(tmp_path))  # no weights there
    reg = registry._build_registry()
    assert isinstance(reg["aasist"], aasist.AasistDetector)
    monkeypatch.setattr(settings, "aasist_enabled", False)
    assert "aasist" not in registry._build_registry()


def test_models_view_lists_aasist_only_when_reported(infra):
    from app.services import heartbeat

    base = {"image": {"name": "i", "loaded": True}, "face": {"name": "f", "loaded": True},
            "audio": {"name": "a", "loaded": True}, "video": {"name": "f", "loaded": True}}  # fmt: skip
    heartbeat.publish("w1", ["inference.fast"], base)
    assert "aasist" not in [m["key"] for m in heartbeat.models_view()]
    heartbeat.publish("w2", ["inference.fast"], {**base, "aasist": {"name": "clovaai/aasist", "loaded": True}})
    (entry,) = [m for m in heartbeat.models_view() if m["key"] == "aasist"]
    assert entry["media_type"] == "audio" and entry["loaded"] is True


def test_cache_fingerprint_follows_runtime_and_extra_models(monkeypatch):
    from app.services import cache

    base = cache.fingerprint("audio")
    monkeypatch.setattr(settings, "aasist_enabled", True)
    with_aasist = cache.fingerprint("audio")
    monkeypatch.setattr(settings, "onnx_models", ["audio"])
    with_onnx = cache.fingerprint("audio")
    assert len({base, with_aasist, with_onnx}) == 3  # never serve a result made another way


def test_a_failed_aasist_never_blocks_readiness(infra):
    from app.services import heartbeat

    ok = {"name": "m", "loaded": True}
    models = {
        "image": ok,
        "face": ok,
        "audio": ok,
        "video": ok,
        "aasist": {"name": "clovaai/aasist", "loaded": False, "failed": True},
    }
    heartbeat.publish("w1", ["inference.fast"], models)
    assert heartbeat.ready_queues()["inference.fast"] == 1
