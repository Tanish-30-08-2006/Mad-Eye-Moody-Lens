"""SSL detector checks use a tiny local TorchScript model, never real weights."""
import hashlib

import numpy as np
import pytest
import soundfile as sf
import torch

from app.core.config import settings
from app.core.errors import AnalysisError
from app.detectors.registry import get_registry, load_for_queues
from app.detectors.ssl_audio import SSL_AUDIO_QUEUE, WINDOW_SAMPLES, SSLAudioDetector
from app.services import dispatch


class TinyModel(torch.nn.Module):
    def forward(self, x):
        mean = x.mean(dim=1)
        return torch.stack((mean, -mean), dim=1)


@pytest.fixture
def archive(tmp_path):
    path = tmp_path / "model.pt"
    torch.jit.trace(TinyModel(), torch.zeros(1, WINDOW_SAMPLES)).save(str(path))
    return path


def test_synthetic_model_and_duration_weighting(archive, tmp_path):
    model = SSLAudioDetector(archive, hashlib.sha256(archive.read_bytes()).hexdigest())
    audio = np.concatenate((np.zeros(WINDOW_SAMPLES), np.ones(8000) * 0.5)).astype("float32")
    path = tmp_path / "sample.wav"
    sf.write(path, audio, 16000, subtype="FLOAT")
    result = model.predict(str(path))
    assert model.loaded
    assert len(result.segments) == 2
    a, b = result.segments
    assert result.fake_probability == pytest.approx((a.fake_probability * WINDOW_SAMPLES + b.fake_probability * 8000) / len(audio))
    assert b.fake_probability > a.fake_probability


def test_minimum_and_invalid_audio(archive, tmp_path):
    detector = SSLAudioDetector(archive)
    path = tmp_path / "short.wav"
    sf.write(path, np.zeros(7999), 16000)
    with pytest.raises(AnalysisError, match="shorter"):
        detector.predict(str(path))
    sf.write(path, np.zeros(8000), 16000)
    assert len(detector.predict(str(path)).segments) == 1
    with pytest.raises(AnalysisError, match="decode"):
        detector.predict(str(tmp_path / "missing.wav"))


def test_checksum_failure_and_missing_model(archive, tmp_path, monkeypatch):
    called = []
    monkeypatch.setattr(torch.jit, "load", lambda *args, **kwargs: called.append(True))
    with pytest.raises(ValueError, match="checksum"):
        SSLAudioDetector(archive, "0" * 64).load()
    assert not called
    with pytest.raises(FileNotFoundError):
        SSLAudioDetector(tmp_path / "missing", "0" * 64).load()


def test_queue_optional(monkeypatch):
    monkeypatch.setattr(settings, "detector_backend", "stub")
    monkeypatch.setattr(settings, "ssl_audio_enabled", False)
    get_registry.cache_clear()
    assert load_for_queues([SSL_AUDIO_QUEUE]) == []
    assert "audio_ssl" not in get_registry()
    monkeypatch.setattr(settings, "ssl_audio_enabled", True)
    get_registry.cache_clear()
    assert load_for_queues([SSL_AUDIO_QUEUE]) == ["audio_ssl"]
    get_registry.cache_clear()


@pytest.mark.parametrize(("enabled", "workers", "status", "message"), [
    (False, [], 404, "disabled"),
    (True, [], 503, "unavailable"),
    (True, [{"queues": [SSL_AUDIO_QUEUE], "models": {}}], 503, "loading"),
])
def test_ssl_capacity_errors(monkeypatch, enabled, workers, status, message):
    monkeypatch.setattr(settings, "ssl_audio_enabled", enabled)
    monkeypatch.setattr(dispatch.heartbeat, "live_workers", lambda: workers)
    with pytest.raises(AnalysisError, match=message) as exc:
        dispatch.ensure_capacity(SSL_AUDIO_QUEUE)
    assert exc.value.status_code == status


def test_export_from_outside_source(tmp_path):
    import os
    import subprocess
    import sys
    from pathlib import Path

    source = tmp_path / "source"
    source.mkdir()
    (source / "xlsr2_300m.pt").touch()
    (source / "helper.py").write_text("VALUE = 1.0\n")
    (source / "model.py").write_text(
        "import torch\nfrom helper import VALUE\n"
        "class Model(torch.nn.Module):\n"
        " def __init__(self, args, device):\n"
        "  super().__init__(); open('xlsr2_300m.pt', 'rb').close()\n"
        " def forward(self, x):\n"
        "  m = x.mean(dim=1) * VALUE\n"
        "  return torch.stack((m, -m), dim=1)\n"
    )
    package = tmp_path / "fairseq" / "models" / "wav2vec"
    package.mkdir(parents=True)
    for directory in (tmp_path / "fairseq", tmp_path / "fairseq" / "models", package):
        (directory / "__init__.py").touch()
    (package / "wav2vec2.py").write_text("def pad_to_multiple(*args): pass\n")
    checkpoint = tmp_path / "checkpoint.pt"
    torch.save({}, checkpoint)
    output = tmp_path / "output" / "model.pt"
    script = Path(__file__).resolve().parents[1] / "scripts" / "export_ssl_audio.py"
    env = dict(os.environ)
    env["PYTHONPATH"] = str(tmp_path) + os.pathsep + env.get("PYTHONPATH", "")
    result = subprocess.run(
        [sys.executable, str(script), str(source), str(checkpoint), str(output)],
        cwd=tmp_path, env=env, capture_output=True, text=True, timeout=90, check=False,
    )
    assert result.returncode == 0, result.stderr
    assert torch.jit.load(str(output))(torch.zeros(1, WINDOW_SAMPLES)).shape == (1, 2)


def test_ssl_queue_does_not_load_other_audio_model(monkeypatch):
    from app.detectors import registry

    class FakeDetector:
        def __init__(self):
            self.calls = 0

        def ensure_loaded(self):
            self.calls += 1

    ssl_detector, other_detector = FakeDetector(), FakeDetector()
    monkeypatch.setattr(settings, "ssl_audio_enabled", True)
    monkeypatch.setattr(registry, "get_registry", lambda: {"audio_ssl": ssl_detector, "aasist": other_detector})
    assert registry.load_for_queues([SSL_AUDIO_QUEUE]) == ["audio_ssl"]
    assert ssl_detector.calls == 1
    assert other_detector.calls == 0
