"""B2 audio explanations: time-frequency occlusion saliency + template hints.

1. Known answer: a scorer whose "synthetic" log-odds come from energy in the 4-6 kHz band;
   a 5 kHz burst in one known second must light up exactly that band and slot.
2. Saturation guard (bug found on the real model): when nothing moves the score, the map
   is blank, not normalised noise; hints say so.
3. The real HFAudioDetector code path with a tiny wav2vec2 built from a config.
4. API: /audio-explanation, summary hints, the off switch, purge.
"""

from __future__ import annotations

import numpy as np
import pytest

torch = pytest.importorskip("torch")

from app.core.config import settings  # noqa: E402
from app.explain.audio import (  # noqa: E402
    BANDS_HZ,
    SR,
    TIME_SLOTS,
    AudioSaliency,
    BudgetExceeded,
    _masked_copies,
    hints,
    occlusion,
)
from tests.conftest import png_bytes, wav_bytes  # noqa: E402


def band_energy_scorer(lo: float = 4000, hi: float = 6000):  # type: ignore[no-untyped-def]
    """Log-odds = energy in [lo, hi) Hz: a stand-in model with a known answer."""

    def score(waves):  # type: ignore[no-untyped-def]
        out = []
        for w in waves:
            spec = np.abs(np.fft.rfft(w)) ** 2
            freqs = np.fft.rfftfreq(len(w), 1 / SR)
            out.append(float(np.log1p(spec[(freqs >= lo) & (freqs < hi)].sum())))
        return out

    return score


def burst(freq: float, slot: int, seconds: float = 4.0, slots: int = TIME_SLOTS) -> np.ndarray:
    t = np.arange(int(seconds * SR)) / SR
    w = 0.01 * np.random.default_rng(0).standard_normal(t.size)
    a, b = slot * seconds / slots, (slot + 1) * seconds / slots
    on = (t >= a) & (t < b)
    w[on] += 0.5 * np.sin(2 * np.pi * freq * t[on])
    return w.astype(np.float32)


# ------------------------------------------------------------- 1. known answer
def test_occlusion_finds_the_band_and_the_second():
    sal = occlusion(band_energy_scorer(), burst(5000, slot=2), start=10.0)
    assert (sal.rows, sal.cols) == (len(BANDS_HZ) - 1, TIME_SLOTS)
    peak = int(np.argmax(sal.values))
    band, slot = divmod(peak, sal.cols)
    assert (BANDS_HZ[band], BANDS_HZ[band + 1]) == (4000.0, 6000.0) and slot == 2
    assert sal.values[peak] == 1.0 and sal.time_edges == [10.0, 11.0, 12.0, 13.0, 14.0]
    assert [h["id"] for h in sal.hints] == ["audio.high_band", "audio.moment"]
    assert "12.0 s and 13.0 s" in sal.hints[1]["text"]


def test_masking_keeps_length_and_leaves_other_patches_intact():
    wav = burst(5000, slot=1)
    copies = _masked_copies(wav, TIME_SLOTS, BANDS_HZ)
    assert len(copies) == (len(BANDS_HZ) - 1) * TIME_SLOTS
    assert all(c.shape == wav.shape for c in copies)
    # Masking 0-300 Hz in slot 3 barely touches a 5 kHz burst in slot 1.
    assert np.abs(copies[0 * TIME_SLOTS + 3] - wav).max() < 0.05


# ------------------------------------------------- 2. saturation guard + hints
def test_flat_scorer_gives_a_blank_map_and_says_so():
    sal = occlusion(lambda waves: [9.0] * len(waves), burst(5000, slot=0), start=0.0)
    assert sal.values == [0.0] * (sal.rows * sal.cols)
    assert sal.fake_probability > 0.999
    assert [h["id"] for h in sal.hints] == ["audio.diffuse"]


def _sal(drops: list[float], edges: list[float] | None = None) -> AudioSaliency:
    rows = len(BANDS_HZ) - 1
    cols = len(drops) // rows
    return AudioSaliency(0.0, 4.0, 0.9, list(BANDS_HZ), edges or [0.0, 1.0, 2.0, 3.0, 4.0][: cols + 1],
                         [0.0] * len(drops), drops)  # fmt: skip


@pytest.mark.parametrize(
    ("band", "expected"),
    [(0, "audio.low_band"), (2, "audio.voice_band"), (5, "audio.high_band")],
)
def test_band_hints(band, expected):
    drops = [0.0] * 24
    for slot in range(4):
        drops[band * 4 + slot] = 1.0  # spread over time: no "moment" hint
    assert [h["id"] for h in hints(_sal(drops))] == [expected]


def test_low_band_hint_does_not_claim_it_is_outside_the_voice():
    text = hints(_sal([1.0, 1.0, 1.0, 1.0] + [0.0] * 20))[0]["text"]
    assert "pitch" in text and "not in the voice" not in text


def test_moment_hint_uses_decimals_for_short_windows():
    drops = [0.0] * 24
    drops[3 * 4 + 2] = 2.0
    sal = _sal(drops, edges=[8.0, 8.25, 8.5, 8.75, 9.0])
    texts = [h["text"] for h in hints(sal)]
    assert any("8.5 s and 8.8 s" in t for t in texts)  # was "8 s and 8 s"


def test_budget_stops_early():
    with pytest.raises(BudgetExceeded):
        occlusion(band_energy_scorer(), burst(5000, slot=0), start=0.0, budget_s=-1.0)


# ------------------------------------------------ 3. real detector code path
@pytest.fixture
def tiny_audio_detector():
    transformers = pytest.importorskip("transformers")
    from types import SimpleNamespace

    from app.detectors.audio import HFAudioDetector

    cfg = transformers.Wav2Vec2Config(
        hidden_size=16, num_hidden_layers=1, num_attention_heads=1, intermediate_size=32,
        conv_dim=(8, 8), conv_stride=(5, 4), conv_kernel=(10, 4), num_conv_pos_embeddings=8,
        num_conv_pos_embedding_groups=1, num_labels=2, id2label={0: "fake", 1: "real"},
        label2id={"fake": 0, "real": 1}, classifier_proj_size=8,
    )  # fmt: skip
    torch.manual_seed(0)
    model = transformers.Wav2Vec2ForSequenceClassification(cfg).eval()
    fe = transformers.Wav2Vec2FeatureExtractor(sampling_rate=SR)
    det = HFAudioDetector("MelodyMachine/Deepfake-audio-detection-V2", window_s=4.0)
    det.pipe, det._loaded = SimpleNamespace(model=model, feature_extractor=fe), True
    return det


def test_score_waveforms_is_log_odds(tiny_audio_detector):
    w = burst(1000, slot=0)
    lo = tiny_audio_detector.score_waveforms([w, w * 0.5])
    inputs = tiny_audio_detector.pipe.feature_extractor([w], sampling_rate=SR, return_tensors="pt")
    with torch.inference_mode():
        logits = tiny_audio_detector.pipe.model(**inputs).logits[0]
    assert lo[0] == pytest.approx(float(logits[0] - logits[1]), abs=1e-4)  # fake - real
    assert len(lo) == 2


def test_explain_audio_picks_the_most_suspicious_window(tiny_audio_detector, tmp_path):
    import soundfile as sf

    from app.detectors.base import SegmentScore

    path = tmp_path / "a.wav"
    sf.write(path, np.concatenate([burst(300, 0), burst(5000, 1)]), SR)
    segs = [SegmentScore(0.0, 4.0, 0.2), SegmentScore(4.0, 8.0, 0.9)]
    sal = tiny_audio_detector.explain_audio(str(path), segs)
    assert (sal.start, sal.end) == (4.0, 8.0) and len(sal.values) == sal.rows * sal.cols
    assert tiny_audio_detector.explain_audio(str(path), []) is None
    assert tiny_audio_detector.explain_audio(str(path), [SegmentScore(7.5, 8.0, 0.9)]) is None  # < 1 s


# ------------------------------------------------------------------- 4. API
def _post_audio(client) -> dict:
    r = client.post("/api/v1/analyze/audio", files={"file": ("a.wav", wav_bytes(9.0), "audio/wav")})
    assert r.status_code == 200, r.text
    return r.json()


def test_audio_explanation_endpoint_and_hints(client):
    body = _post_audio(client)
    assert body["explanation_available"] is True
    assert "audio.high_band" in {s["id"] for s in body["summary"]}  # stub evidence sits at 4-6 kHz
    ex = client.get(f"/api/v1/analyses/{body['analysis_id']}/audio-explanation").json()
    assert ex["method"] == "occlusion" and ex["model"] == settings.audio_model_id
    w = ex["windows"][0]
    assert (w["rows"], w["cols"]) == (6, 4) and len(w["values"]) == 24 and len(w["bands_hz"]) == 7
    assert w["max_drop"] > 0 and all(0 <= v <= 1 for v in w["values"])
    # Image-map endpoint: nothing for audio (an empty index, not a guess at older file names).
    assert client.get(f"/api/v1/analyses/{body['analysis_id']}/explanation").status_code == 404


def test_audio_explanation_off_switch(client, monkeypatch):
    monkeypatch.setattr(settings, "audio_saliency", False)
    body = _post_audio(client)
    assert body["explanation_available"] is False
    r = client.get(f"/api/v1/analyses/{body['analysis_id']}/audio-explanation")
    assert r.status_code == 404 and r.json() == {"error": "No explanation is available for this analysis."}


def test_image_analyses_have_no_audio_explanation(client):
    aid = client.post("/api/v1/analyze/image", files={"file": ("a.png", png_bytes(), "image/png")}).json()[
        "analysis_id"
    ]
    assert client.get(f"/api/v1/analyses/{aid}/audio-explanation").status_code == 404


def test_audio_explanation_purged_with_the_analysis(client, store_root):
    import uuid
    from datetime import UTC, datetime, timedelta

    from app.db.models import Analysis
    from app.db.session import session_scope
    from app.services.results import purge_expired

    aid = _post_audio(client)["analysis_id"]
    assert (store_root / "explanations" / aid / "audio.json").exists()
    with session_scope() as s:
        s.get(Analysis, uuid.UUID(hex=aid)).expires_at = datetime.now(UTC) - timedelta(seconds=1)
    purge_expired()
    assert not (store_root / "explanations" / aid).exists()
