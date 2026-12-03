"""D1 ONNX runtime: export, manifest checks, torch/ONNX parity, lazy torch for gradients.

No downloads: the face model has random weights (as in test_real_face_model.py) and the image and
audio models are *tiny* Swin / wav2vec2 networks built from a config on the spot. Score values
mean nothing here; the conversion's fidelity does. Real-model parity and latency are measured
with ``python -m scripts.onnx_parity`` (numbers in docs/features/04-performance.md).
"""

from __future__ import annotations

import hashlib
import json
import os

import numpy as np
import pytest
from PIL import Image

torch = pytest.importorskip("torch")
pytest.importorskip("onnxruntime")
pytest.importorskip("optimum.onnxruntime")
transformers = pytest.importorskip("transformers")

from app.core.config import settings  # noqa: E402
from app.detectors import onnx  # noqa: E402
from app.detectors.audio import HFAudioDetector  # noqa: E402
from app.detectors.face import EfficientNetFaceDetector  # noqa: E402
from app.detectors.image import HFImageDetector  # noqa: E402
from scripts import export_onnx  # noqa: E402

FACE_URL = "https://huggingface.co/Xicor9/efficientnet-b0-ffpp-c23/resolve/main/efficientnet_b0_ffpp_c23.pth"


@pytest.fixture
def onnx_dir(tmp_path, monkeypatch):
    out = tmp_path / "onnx"
    monkeypatch.setattr(settings, "onnx_dir", str(out))
    monkeypatch.setattr(settings, "onnx_precision", "fp32")
    return out


# ------------------------------------------------------------------ face (random EfficientNet-B0)
@pytest.fixture
def face_sha(tmp_path, monkeypatch):
    from torchvision import models

    pytest.importorskip("cv2")
    monkeypatch.setenv("TORCH_HOME", str(tmp_path))
    torch.hub.set_dir(str(tmp_path / "hub"))
    (tmp_path / "hub" / "checkpoints").mkdir(parents=True)
    torch.manual_seed(0)
    m = models.efficientnet_b0(weights=None)
    m.classifier[1] = torch.nn.Linear(m.classifier[1].in_features, 2)
    path = tmp_path / "hub" / "checkpoints" / os.path.basename(FACE_URL)
    torch.save(m.state_dict(), path)
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _crops(n: int) -> list[Image.Image]:
    rng = np.random.default_rng(3)
    return [Image.fromarray(rng.integers(0, 255, (160 + 20 * i, 160, 3), dtype=np.uint8)) for i in range(n)]


def test_face_export_parity_manifest_and_lazy_torch(onnx_dir, face_sha, monkeypatch):
    det = EfficientNetFaceDetector("Xicor9/efficientnet-b0-ffpp-c23", FACE_URL, sha256=face_sha)
    manifest = export_onnx.export_face(det, onnx_dir / "face", quantize=True)
    assert set(manifest["files"]) == {"model.onnx", "model_quantized.onnx"}
    assert manifest["weights_sha256"] == face_sha and manifest["model_id"] == det.name

    monkeypatch.setattr(settings, "onnx_precision", "int8")  # the face model ignores it: fp32 only
    o = onnx.OnnxFaceDetector("Xicor9/efficientnet-b0-ffpp-c23", FACE_URL, sha256=face_sha)
    assert o.revision.endswith("+onnx-fp32")
    crops = _crops(3)
    assert o.score_crops(crops) == pytest.approx(det.score_crops(crops), abs=1e-3)
    assert o.model is None  # scoring never loaded torch

    from app.detectors.base import FaceScore

    faces = [FaceScore(box=(0, 0, 160, 160), fake_probability=0.5, crop=c) for c in crops[:2]]
    maps = o.explain(faces)  # Grad-CAM needs gradients: torch loads now, lazily
    assert len(maps) == 2 and o.model is not None
    o.release()
    assert o.model is None and o.session is None


def test_face_refuses_other_weights_or_normalisation(onnx_dir, face_sha):
    det = EfficientNetFaceDetector("Xicor9/efficientnet-b0-ffpp-c23", FACE_URL, sha256=face_sha)
    export_onnx.export_face(det, onnx_dir / "face", quantize=False)
    with pytest.raises(RuntimeError, match="other weights"):
        onnx.OnnxFaceDetector(det.name, FACE_URL, sha256="0" * 64).ensure_loaded()
    with pytest.raises(RuntimeError, match="normalisation"):
        onnx.OnnxFaceDetector(det.name, FACE_URL, sha256=face_sha, normalize=True).ensure_loaded()


def test_manifest_identity_and_integrity_checks(onnx_dir, face_sha):
    det = EfficientNetFaceDetector("Xicor9/efficientnet-b0-ffpp-c23", FACE_URL, sha256=face_sha)
    with pytest.raises(RuntimeError, match="No ONNX export"):
        onnx.open_export("face", det.name, None)
    export_onnx.export_face(det, onnx_dir / "face", quantize=False)
    with pytest.raises(RuntimeError, match="another model"):
        onnx.open_export("face", "someone/else", None)
    with open(onnx_dir / "face" / "model.onnx", "ab") as fh:
        fh.write(b"tampered")
    with pytest.raises(RuntimeError, match="SHA-256"):
        onnx.open_export("face", det.name, None)
    failing = onnx.OnnxFaceDetector(det.name, FACE_URL, sha256=face_sha)
    with pytest.raises(RuntimeError):
        failing.ensure_loaded()
    assert failing.load_failed and not failing.loaded  # heartbeats report it; /ready stays away


# ------------------------------------------------------------------ tiny HF models
@pytest.fixture
def tiny_swin(tmp_path):
    cfg = transformers.SwinConfig(
        image_size=32, patch_size=4, embed_dim=8, depths=[1, 1], num_heads=[1, 2], window_size=2,
        num_labels=2, id2label={0: "artificial", 1: "human"}, label2id={"artificial": 0, "human": 1},
    )  # fmt: skip
    torch.manual_seed(0)
    path = tmp_path / "tiny-swin"
    transformers.SwinForImageClassification(cfg).save_pretrained(path)
    transformers.ViTImageProcessor(size={"height": 32, "width": 32}).save_pretrained(path)
    return str(path)


@pytest.fixture
def tiny_w2v(tmp_path):
    cfg = transformers.Wav2Vec2Config(
        hidden_size=16, num_hidden_layers=1, num_attention_heads=2, intermediate_size=32,
        conv_dim=(16, 16), conv_kernel=(10, 3), conv_stride=(5, 2), num_conv_pos_embeddings=16,
        num_conv_pos_embedding_groups=2, num_labels=2, id2label={0: "fake", 1: "real"},
        label2id={"fake": 0, "real": 1}, classifier_proj_size=8,
    )  # fmt: skip
    torch.manual_seed(0)
    path = tmp_path / "tiny-w2v"
    transformers.Wav2Vec2ForSequenceClassification(cfg).save_pretrained(path)
    transformers.Wav2Vec2FeatureExtractor(sampling_rate=16_000).save_pretrained(path)
    return str(path)


def test_image_export_parity_and_lazy_torch_for_maps(onnx_dir, tiny_swin):
    manifest = export_onnx.export_hf("image", tiny_swin, None, onnx_dir / "image", quantize=True, preset_name="auto")
    assert manifest["quantization"]["mode"] == "dynamic" and manifest["quantization"]["per_channel"] is False
    torch_det, onnx_det = HFImageDetector(tiny_swin), onnx.OnnxImageDetector(tiny_swin)
    rng = np.random.default_rng(1)
    for size in (32, 50, 96):
        img = Image.fromarray(rng.integers(0, 255, (size, size + 7, 3), dtype=np.uint8))
        assert onnx_det.predict_pil(img) == pytest.approx(torch_det.predict_pil(img), abs=1e-4)
    assert onnx_det.pipe is None and onnx_det._twin is None  # no torch model for scoring


def test_int8_image_model_loads_and_scores(onnx_dir, tiny_swin, monkeypatch):
    export_onnx.export_hf("image", tiny_swin, None, onnx_dir / "image", quantize=True, preset_name="auto")
    monkeypatch.setattr(settings, "onnx_precision", "int8")
    det = onnx.OnnxImageDetector(tiny_swin)
    p = det.predict_pil(Image.new("RGB", (40, 40), (100, 150, 200)))
    assert 0.0 <= p <= 1.0 and det.revision.endswith("+onnx-int8")


def test_audio_export_parity_including_the_weight_norm_model(onnx_dir, tiny_w2v, monkeypatch):
    # quantize=True exercises the MatMul/Gemm-only path that wav2vec2's weight-norm conv needs.
    manifest = export_onnx.export_hf("audio", tiny_w2v, None, onnx_dir / "audio", quantize=True, preset_name="auto")
    assert manifest["quantization"]["operators"] == ["MatMul", "Gemm"]
    torch_det, onnx_det = HFAudioDetector(tiny_w2v), onnx.OnnxAudioDetector(tiny_w2v)
    torch_det.ensure_loaded()
    rng = np.random.default_rng(2)
    waves = [rng.normal(0, 0.1, 16_000).astype(np.float32), rng.normal(0, 0.1, 24_000).astype(np.float32)]
    for w in waves:
        assert onnx_det._score_chunk(w) == pytest.approx(torch_det._score_chunk(w), abs=1e-4)
    assert onnx_det.score_waveforms(waves) == pytest.approx(torch_det.score_waveforms(waves), abs=1e-3)

    monkeypatch.setattr(settings, "onnx_precision", "int8")
    q = onnx.OnnxAudioDetector(tiny_w2v)
    assert 0.0 <= q._score_chunk(waves[0]) <= 1.0


def test_label_map_is_self_checked(onnx_dir, tiny_swin):
    export_onnx.export_hf("image", tiny_swin, None, onnx_dir / "image", quantize=False, preset_name="auto")
    cfg_path = onnx_dir / "image" / "config.json"
    cfg = json.loads(cfg_path.read_text())
    cfg["id2label"] = {"0": "cat", "1": "dog"}
    cfg_path.write_text(json.dumps(cfg))
    with pytest.raises(ValueError, match="Cannot map label"):
        onnx.OnnxImageDetector(tiny_swin).ensure_loaded()


def test_registry_picks_onnx_per_model(monkeypatch):
    from app.detectors.registry import _build_registry

    monkeypatch.setattr(settings, "detector_backend", "real")
    monkeypatch.setattr(settings, "onnx_models", ["face"])
    reg = _build_registry()  # builds, doesn't load
    assert isinstance(reg["face"], onnx.OnnxFaceDetector) and reg["video"].face is reg["face"]
    assert type(reg["image"]) is HFImageDetector and type(reg["audio"]) is HFAudioDetector
    monkeypatch.setattr(settings, "onnx_models", [])
    assert type(_build_registry()["face"]) is EfficientNetFaceDetector


def test_parity_report_exit_codes(onnx_dir, tiny_swin, monkeypatch, capsys):
    from scripts import onnx_parity

    export_onnx.export_hf("image", tiny_swin, None, onnx_dir / "image", quantize=False, preset_name="auto")
    monkeypatch.setattr(settings, "image_model_id", tiny_swin)
    assert onnx_parity.report(onnx_dir, ["image"], precision="fp32") == 0
    assert "image" in capsys.readouterr().out
    assert onnx_parity.report(onnx_dir, ["image"], tolerance=-1.0, precision="fp32") == 1  # any delta fails


# ------------------------------------------------------------------ F3 in-browser model export + serving
def test_web_export_is_browser_compatible_and_versioned(onnx_dir, tiny_swin, tmp_path):
    import re

    import onnx as onnx_lib

    export_onnx.export_hf("image", tiny_swin, None, onnx_dir / "image", quantize=False, preset_name="auto")
    web = tmp_path / "web"
    meta = export_onnx.export_web(onnx_dir / "image", web, "Organika/sdxl-detector")
    model = web / meta["version"] / "Organika/sdxl-detector" / "onnx" / "model_quantized.onnx"
    assert model.is_file() and (model.parent.parent / "preprocessor_config.json").is_file()
    assert meta["version"] == meta["sha256"][:12] and json.loads((web / "web.json").read_text()) == meta
    # The browser build of ONNX Runtime has no ConvInteger kernel (found in the real browser check).
    ops = {n.op_type for n in onnx_lib.load(str(model)).graph.node}
    assert "ConvInteger" not in ops and "MatMulInteger" in ops
    # Transformers.js only prefixes its local path for names passing isValidHfModelId.
    assert re.fullmatch(r"[\w.-]+/[\w.-]+", meta["name"]) and "--" not in meta["name"] and ".." not in meta["name"]

    stale = web / "0123456789ab"
    stale.mkdir()
    again = export_onnx.export_web(onnx_dir / "image", web, "Organika/sdxl-detector")
    assert not stale.exists() and (web / again["version"]).is_dir()  # old versions are removed


def test_browser_model_is_offered_only_for_the_served_model(tmp_path, monkeypatch):
    from app.core import web_models

    monkeypatch.setattr(settings, "web_models_dir", None)
    assert web_models.browser_model() is None
    web = tmp_path / "web"
    web.mkdir()
    meta = {"model_id": settings.image_model_id, "name": settings.image_model_id, "version": "abc123def456",
            "size_mb": 95.4, "licence": "CC BY-NC 3.0"}  # fmt: skip
    (web / "web.json").write_text(json.dumps(meta))
    monkeypatch.setattr(settings, "web_models_dir", str(web))
    offered = web_models.browser_model()
    assert offered["path"] == "/api/v1/web-models/abc123def456/" and offered["precision"] == "int8"
    (web / "web.json").write_text(json.dumps({**meta, "model_id": "someone/else"}))
    assert web_models.browser_model() is None  # an export of another model is never offered
    (web / "web.json").write_text("{broken")
    assert web_models.browser_model() is None


def test_files_are_served_with_a_cache_header_and_features_announce_them(tmp_path, monkeypatch, infra):
    from fastapi.testclient import TestClient

    from app.main import create_app

    web = tmp_path / "web"
    files = web / "abc123def456" / settings.image_model_id
    files.mkdir(parents=True)
    (files / "config.json").write_text('{"model_type": "swin"}')
    (web / "web.json").write_text(json.dumps({"model_id": settings.image_model_id, "name": settings.image_model_id,
                                              "version": "abc123def456", "size_mb": 1.0}))  # fmt: skip
    monkeypatch.setattr(settings, "web_models_dir", str(web))
    client = TestClient(create_app())
    r = client.get(f"/api/v1/web-models/abc123def456/{settings.image_model_id}/config.json")
    assert r.status_code == 200 and r.headers["cache-control"] == "public, max-age=86400"
    assert client.get("/api/v1/web-models/../web.json").status_code == 404
    features = client.get("/api/v1/features").json()
    assert features["browser_model"]["path"] == "/api/v1/web-models/abc123def456/"
    assert features["api_version"] == "1.9"
