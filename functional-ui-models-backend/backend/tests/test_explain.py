"""B1 multi-method CAMs, Swin explanations and the faithfulness check.

1. Known answer: a toy model whose "fake" score comes from a bright square at a known
   place. Every method must point at the square, and the deletion check must call that
   map faithful while calling a random map unfaithful.
2. Real architectures with random weights (as tests/test_real_face_model.py does):
   EfficientNet-B0 and a tiny Swin built from a config, so shapes, the token reshape,
   the target-layer lookup and determinism are exercised without downloads.
3. API (stub detectors): ?method= / ?target=, `available`, faithfulness in the payload,
   whole-image maps when there is no face, Score-CAM never on video, older analyses
   (no index.json) still served, plain-language 422s.
"""

from __future__ import annotations

import base64
import io
import json

import numpy as np
import pytest
from PIL import Image

torch = pytest.importorskip("torch")

from app.core.config import settings  # noqa: E402
from app.detectors.registry import get_registry  # noqa: E402
from app.explain.cam import METHODS, CamModel, compute_cams, explain_batch, token_reshape  # noqa: E402
from app.explain.faithfulness import deletion_check  # noqa: E402
from tests.conftest import png_bytes  # noqa: E402


# ------------------------------------------------------------- 1. known answer
class Toy(torch.nn.Module):
    """conv(1x1, positive weights) -> logits [0, mean activation]: 'fake' = brightness."""

    def __init__(self) -> None:
        super().__init__()
        self.conv = torch.nn.Conv2d(3, 8, 1)
        with torch.no_grad():
            self.conv.weight.copy_(torch.rand(8, 3, 1, 1) + 0.1)
            self.conv.bias.zero_()

    def forward(self, x):  # type: ignore[no-untyped-def]
        a = self.conv(x)
        score = a.mean(dim=(1, 2, 3))
        # Calibrated so the bright square gives P(fake) ~ 0.96 and a dark image stays < 0.5.
        return torch.stack([torch.zeros_like(score), (score - 0.1) * 20], dim=1)


@pytest.fixture
def toy():
    torch.manual_seed(0)
    model = Toy().eval()
    return CamModel(forward=model, layer=model.conv, fake_indices=[1])


def bright_square(top_left: bool = True) -> torch.Tensor:
    x = torch.full((1, 3, 64, 64), 0.05)
    if top_left:
        x[:, :, 4:24, 6:26] = 1.0
    return x


@pytest.mark.parametrize("method", METHODS)
def test_every_method_points_at_the_evidence(toy, method):
    cam = compute_cams(toy, bright_square(), [method], out_size=(64, 64))[method][0]
    y, x = np.unravel_index(int(np.argmax(cam)), cam.shape)
    assert 4 <= y < 24 and 6 <= x < 26, (method, y, x)
    inside, outside = cam[4:24, 6:26].mean(), cam[32:, 32:].mean()
    assert inside > outside + 0.3
    assert cam.dtype == np.float32 and 0.0 <= cam.min() and cam.max() <= 1.0


def test_faithfulness_separates_a_true_map_from_a_random_one(toy):
    x = bright_square()
    true_map = compute_cams(toy, x, ["gradcam"], out_size=(64, 64))["gradcam"]
    random_map = np.random.default_rng(3).random((1, 64, 64)).astype("float32")
    good = deletion_check(toy, x, true_map)[0]
    bad = deletion_check(toy, x, random_map)[0]
    assert good.applicable and bad.applicable  # the toy leans fake on this input
    assert good.deletion_drop > good.random_drop + 0.05 and good.low is False
    assert bad.low is True
    assert set(good.as_dict()) == {"fraction", "original", "deletion_drop", "random_drop", "applicable", "low"}


def test_faithfulness_is_not_judged_when_the_model_leans_real(toy):
    dark = torch.full((1, 3, 64, 64), 0.05)  # P(fake) well under 0.5
    cam = compute_cams(toy, dark, ["gradcam"], out_size=(64, 64))["gradcam"]
    f = deletion_check(toy, dark, cam)[0]
    assert f.original < 0.5 and f.applicable is False and f.low is False


def test_flat_map_stays_zero_and_results_are_deterministic(toy):
    flat = torch.full((1, 3, 64, 64), 0.5)  # no spatial evidence anywhere
    a = compute_cams(toy, flat, ["gradcam", "gradcampp"], out_size=(64, 64))
    b = compute_cams(toy, flat, ["gradcam", "gradcampp"], out_size=(64, 64))
    for m in a:
        assert np.allclose(a[m], 0.0) and np.array_equal(a[m], b[m])


def test_unknown_method_and_bad_token_grid(toy):
    with pytest.raises(ValueError, match="unknown CAM methods"):
        compute_cams(toy, bright_square(), ["lime"])
    with pytest.raises(ValueError, match="square grid"):
        token_reshape(torch.zeros(1, 50, 4))
    assert token_reshape(torch.arange(2 * 49 * 3).float().reshape(2, 49, 3)).shape == (2, 3, 7, 7)


# --------------------------------------------- 2. real architectures, random weights
def test_efficientnet_methods_and_faithfulness():
    from torchvision import models

    from app.explain.cam import CamModel as CM

    torch.manual_seed(0)
    m = models.efficientnet_b0(weights=None)
    m.classifier[1] = torch.nn.Linear(m.classifier[1].in_features, 2)
    m.eval()
    x = torch.rand(2, 3, 224, 224)
    res = explain_batch(CM(forward=m, layer=m.features[-1], fake_indices=[1]), x, list(METHODS), scorecam_top_k=4)
    for method in METHODS:
        assert len(res.maps[method]) == 2 and res.maps[method][0].shape == (224, 224)
        assert np.isfinite(res.maps[method][0]).all()
        assert len(res.faithfulness[method]) == 2 and res.faithfulness[method][0]["fraction"] == 0.2
    again = explain_batch(CM(forward=m, layer=m.features[-1], fake_indices=[1]), x, ["gradcam"], faithfulness=False)
    assert np.allclose(again.maps["gradcam"][0], res.maps["gradcam"][0], atol=1e-5)
    assert again.faithfulness["gradcam"] == [None, None]


@pytest.fixture
def tiny_swin():
    transformers = pytest.importorskip("transformers")
    cfg = transformers.SwinConfig(
        image_size=224, patch_size=4, embed_dim=16, depths=[1, 1], num_heads=[1, 2], window_size=7,
        num_labels=2, id2label={0: "artificial", 1: "human"}, label2id={"artificial": 0, "human": 1},
    )  # fmt: skip
    torch.manual_seed(0)
    return transformers.SwinForImageClassification(cfg).eval()


def test_swin_layer_lookup_reshape_and_maps(tiny_swin):
    from app.explain.swin import swin_cam_model, swin_target_layer

    assert swin_target_layer(tiny_swin) is tiny_swin.swin.encoder.layers[-1].blocks[-1].layernorm_before
    cm = swin_cam_model(tiny_swin)
    assert list(cm.fake_indices) == [0]  # "artificial" is the fake side, read from id2label
    res = explain_batch(cm, torch.rand(1, 3, 224, 224), ["gradcam", "gradcampp", "eigencam"])
    for maps in res.maps.values():
        assert maps[0].shape == (224, 224) and np.isfinite(maps[0]).all()


def test_swin_refuses_an_unmappable_label_map(tiny_swin):
    from app.explain.swin import swin_cam_model

    tiny_swin.config.id2label = {0: "cat", 1: "dog"}
    with pytest.raises(ValueError, match="Cannot map label 'cat'"):  # label_is_fake's own refusal
        swin_cam_model(tiny_swin)
    tiny_swin.config.id2label = {0: "fake", 1: "synthetic"}  # both sides "fake": inverted/unusable
    with pytest.raises(ValueError, match="fake side"):
        swin_cam_model(tiny_swin)
    with pytest.raises(ValueError, match="not a Swin"):
        from app.explain.swin import swin_target_layer

        swin_target_layer(torch.nn.Linear(2, 2))


def test_image_detector_explain_methods_uses_the_processor(tiny_swin):
    """HFImageDetector.explain_methods: processor -> Swin -> one whole-image map per method."""
    from types import SimpleNamespace

    from transformers import ViTImageProcessor

    from app.detectors.image import HFImageDetector

    det = HFImageDetector("Organika/sdxl-detector")
    det.pipe = SimpleNamespace(model=tiny_swin, image_processor=ViTImageProcessor(size={"height": 224, "width": 224}))
    det._loaded = True  # pipeline injected above; skip the real download
    res = det.explain_methods(Image.new("RGB", (640, 360), (90, 40, 200)), ["gradcam", "eigencam"])
    assert set(res.maps) == {"gradcam", "eigencam"} and res.maps["gradcam"][0].shape == (224, 224)


# ------------------------------------------------------------------- 3. API
def _post(client, data: bytes | None = None) -> dict:
    r = client.post("/api/v1/analyze/image", files={"file": ("a.png", data or png_bytes(), "image/png")})
    assert r.status_code == 200, r.text
    return r.json()


def _png_size(b64: str) -> tuple[str, tuple[int, int]]:
    im = Image.open(io.BytesIO(base64.b64decode(b64)))
    return im.mode, im.size


def test_default_request_is_unchanged(client):
    aid = _post(client)["analysis_id"]
    ex = client.get(f"/api/v1/analyses/{aid}/explanation").json()
    assert ex["method"] == "grad-cam" and ex["target"] == "face" and ex["layer"] == "features[-1]"
    assert ex["model"] == settings.face_model_id
    assert {(a["target"], a["method"]) for a in ex["available"]} == {
        (t, m) for t in ("face", "image") for m in settings.explain_methods
    }


@pytest.mark.parametrize(("method", "name"), [("gradcampp", "grad-cam++"), ("eigencam", "eigen-cam")])
def test_other_methods_with_faithfulness(client, method, name):
    aid = _post(client)["analysis_id"]
    ex = client.get(f"/api/v1/analyses/{aid}/explanation", params={"method": method}).json()
    assert ex["method"] == name
    item = ex["items"][0]
    assert _png_size(item["heatmap_png"]) == ("L", (224, 224))  # attention only, never pixels
    f = item["faithfulness"]
    assert f["applicable"] is True and f["low"] is (method == "eigencam")  # stub marks EigenCAM low


def test_whole_image_target(client):
    body = _post(client, png_bytes((120, 80)))
    ex = client.get(f"/api/v1/analyses/{body['analysis_id']}/explanation", params={"target": "image"}).json()
    assert ex["target"] == "image" and ex["model"] == settings.image_model_id
    assert ex["layer"] == "swin.encoder.layers[-1].blocks[-1].layernorm_before"
    assert len(ex["items"]) == 1 and ex["items"][0]["box"] == [0, 0, 120, 80]


def test_no_face_defaults_to_the_whole_image(client, monkeypatch):
    monkeypatch.setattr(get_registry()["face"], "faces", False)
    body = _post(client)
    assert body["explanation_available"] is True
    ex = client.get(f"/api/v1/analyses/{body['analysis_id']}/explanation").json()
    assert ex["target"] == "image" and {a["target"] for a in ex["available"]} == {"image"}
    r = client.get(f"/api/v1/analyses/{body['analysis_id']}/explanation", params={"target": "face"})
    assert r.status_code == 404


def test_scorecam_is_opt_in_and_never_on_video(client, monkeypatch, mp4_bytes):
    aid = _post(client)["analysis_id"]
    r = client.get(f"/api/v1/analyses/{aid}/explanation", params={"method": "scorecam"})
    assert r.status_code == 404  # not configured by default

    monkeypatch.setattr(settings, "explain_methods", ["gradcam", "scorecam"])
    aid = _post(client, png_bytes((97, 97)))["analysis_id"]
    assert client.get(f"/api/v1/analyses/{aid}/explanation", params={"method": "scorecam"}).json()["method"] == (
        "score-cam"
    )
    job = client.post("/api/v1/analyze/video", files={"file": ("v.mp4", mp4_bytes, "video/mp4")}).json()
    vid = client.get(f"/api/v1/jobs/{job['job_id']}").json()["result"]["analysis_id"]
    ex = client.get(f"/api/v1/analyses/{vid}/explanation").json()
    assert {a["method"] for a in ex["available"]} == {"gradcam"}  # scorecam dropped for frames
    assert all(i["source"] == "frame" for i in ex["items"])


@pytest.mark.parametrize(
    ("params", "message"),
    [
        ({"method": "lime"}, "Unknown explanation method. Use one of: gradcam, gradcampp, eigencam, scorecam."),
        ({"target": "audio"}, "Unknown explanation target. Use face or image."),
    ],
)
def test_bad_parameters_are_plain_language_422(client, params, message):
    aid = _post(client)["analysis_id"]
    r = client.get(f"/api/v1/analyses/{aid}/explanation", params=params)
    assert r.status_code == 422 and r.json() == {"error": message}


def test_older_analyses_without_an_index_still_work(client, store_root):
    aid = _post(client)["analysis_id"]
    (store_root / "explanations" / aid / "index.json").unlink()  # as older versions stored it
    ex = client.get(f"/api/v1/analyses/{aid}/explanation").json()
    assert ex["method"] == "grad-cam" and ex["available"] == [{"target": "face", "method": "gradcam"}]
    assert client.get(f"/api/v1/analyses/{aid}/explanation", params={"method": "eigencam"}).status_code == 404


def test_storage_layout_and_purge(client, store_root):
    from datetime import UTC, datetime, timedelta

    from app.db.models import Analysis
    from app.db.session import session_scope
    from app.services.results import purge_expired

    aid = _post(client)["analysis_id"]
    root = store_root / "explanations" / aid
    assert (root / "meta.json").exists() and (root / "0.png").exists()  # original location kept
    assert (root / "face.gradcampp" / "meta.json").exists() and (root / "image.eigencam" / "0.png").exists()
    assert json.loads((root / "index.json").read_text())
    import uuid

    with session_scope() as s:
        s.get(Analysis, uuid.UUID(hex=aid)).expires_at = datetime.now(UTC) - timedelta(seconds=1)
    purge_expired()
    assert not root.exists()


def test_explanations_switched_off(client, monkeypatch):
    monkeypatch.setattr(settings, "explain_enabled", False)
    body = _post(client)
    assert body["explanation_available"] is False
