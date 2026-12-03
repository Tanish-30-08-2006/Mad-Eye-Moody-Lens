"""C3 white-box attacks (report only): FGSM/PGD maths, budgets, and the real face-model path.

The EfficientNet-B0 here has random weights (as in ``tests/test_real_face_model.py``), so
success *rates* are meaningless; what is tested is that the attack respects its L∞ budget,
stays in valid pixel range, moves the score the intended way, never touches the weights,
and reports the right rows. Real numbers come from manual runs with the pinned weights.
"""

from __future__ import annotations

import hashlib
import os

import numpy as np
import pytest
from PIL import Image

torch = pytest.importorskip("torch")
pytest.importorskip("torchvision")

from app.detectors.base import FaceScore  # noqa: E402
from bench import adversarial, datasets  # noqa: E402

URL = "https://huggingface.co/Xicor9/efficientnet-b0-ffpp-c23/resolve/main/efficientnet_b0_ffpp_c23.pth"


class Linear2(torch.nn.Module):
    """logits = [0, w·x]: P(fake) rises with w·x, so the optimal L∞ step is known exactly."""

    def __init__(self, w: torch.Tensor):
        super().__init__()
        self.w = torch.nn.Parameter(w)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        z = (x.flatten(1) * self.w.flatten()).sum(1)
        return torch.stack([torch.zeros_like(z), z], dim=1)


@pytest.fixture
def linear():
    torch.manual_seed(0)
    w = torch.randn(1, 3, 4, 4)
    x = torch.rand(5, 3, 4, 4) * 0.8 + 0.1  # away from 0/1 so clipping doesn't bind
    return Linear2(w), w, x


def test_fgsm_is_the_exact_optimal_linf_step(linear):
    model, w, x = linear
    eps = 2 / 255
    to_fake = torch.ones(5, dtype=torch.long)
    adv = adversarial.fgsm(model, x, to_fake, eps)
    # For a linear score, maximising w·x under ||δ||∞ <= ε gives δ = ε·sign(w).
    assert torch.allclose(adv - x, eps * w.sign().expand_as(x), atol=1e-6)
    to_real = torch.zeros(5, dtype=torch.long)
    assert torch.allclose(adversarial.fgsm(model, x, to_real, eps) - x, -eps * w.sign().expand_as(x), atol=1e-6)
    assert model.w.grad is None  # autograd.grad: the attack never accumulates weight gradients


def test_pgd_stays_in_the_ball_and_beats_the_clean_score(linear):
    model, _, x = linear
    eps = 4 / 255
    target = torch.ones(5, dtype=torch.long)
    adv = adversarial.pgd(model, x, target, eps, steps=7, seed=3)
    assert float((adv - x).abs().max()) <= eps + 1e-6
    assert float(adv.min()) >= 0.0 and float(adv.max()) <= 1.0
    p = lambda t: torch.softmax(model(t), 1)[:, 1]  # noqa: E731
    assert bool((p(adv) > p(x)).all())
    assert torch.equal(adv, adversarial.pgd(model, x, target, eps, steps=7, seed=3))  # seeded start


def test_attacks_clip_to_valid_pixels():
    model = Linear2(torch.ones(1, 3, 2, 2))
    x = torch.ones(1, 3, 2, 2)  # already at the top of the range: pushing up must clip
    adv = adversarial.fgsm(model, x, torch.ones(1, dtype=torch.long), 0.1)
    assert torch.equal(adv, x)


# ------------------------------------------------------------------ real face model
@pytest.fixture
def face_det(tmp_path, monkeypatch):
    pytest.importorskip("cv2")
    from torchvision import models

    from app.detectors.face import EfficientNetFaceDetector

    monkeypatch.setenv("TORCH_HOME", str(tmp_path))
    torch.hub.set_dir(str(tmp_path / "hub"))
    ckpt = tmp_path / "hub" / "checkpoints"
    ckpt.mkdir(parents=True)
    torch.manual_seed(0)
    m = models.efficientnet_b0(weights=None)
    m.classifier[1] = torch.nn.Linear(m.classifier[1].in_features, 2)
    path = ckpt / os.path.basename(URL)
    torch.save(m.state_dict(), path)
    det = EfficientNetFaceDetector(
        "Xicor9/efficientnet-b0-ffpp-c23", URL, sha256=hashlib.sha256(path.read_bytes()).hexdigest()
    )
    det.ensure_loaded()
    return det


def _crop(seed: int) -> Image.Image:
    rng = np.random.default_rng(seed)
    return Image.fromarray(rng.integers(0, 255, (160, 160, 3), dtype=np.uint8))


def test_model_input_matches_the_served_scores(face_det):
    """The attacked function is exactly the served one (same resize, same normalisation)."""
    to_pixels, forward = adversarial.model_input(face_det)
    crops = [_crop(1), _crop(2)]
    with torch.inference_mode():
        mine = torch.softmax(forward(torch.stack([to_pixels(c) for c in crops])), 1)[:, 1].tolist()
    assert mine == pytest.approx(face_det.score_crops(crops), abs=1e-5)
    face_det.normalize = True  # the benchmark may enable ImageNet normalisation
    face_det.load()
    to_pixels, forward = adversarial.model_input(face_det)
    with torch.inference_mode():
        mine = torch.softmax(forward(torch.stack([to_pixels(c) for c in crops])), 1)[:, 1].tolist()
    assert mine == pytest.approx(face_det.score_crops(crops), abs=1e-5)


def test_attack_crops_rows_budgets_and_weights_untouched(face_det):
    before = {k: v.clone() for k, v in face_det.model.state_dict().items()}
    rows = adversarial.attack_crops(face_det, [_crop(1), _crop(2), _crop(3)], [1, 0, 1], [1, 4], high=0.5, pgd_steps=3)
    assert [(r.direction, r.eps_255, r.method) for r in rows] == [
        ("evade", 1.0, "fgsm"), ("evade", 1.0, "pgd"), ("evade", 4.0, "fgsm"), ("evade", 4.0, "pgd"),
        ("frame", 1.0, "fgsm"), ("frame", 1.0, "pgd"), ("frame", 4.0, "fgsm"), ("frame", 4.0, "pgd"),
    ]  # fmt: skip
    for r in rows:
        assert r.n == (2 if r.direction == "evade" else 1)
        assert r.max_linf_255 <= r.eps_255 + 1e-3
        assert 0 <= r.success <= r.n_eligible <= r.n
        assert r.steps == (1 if r.method == "fgsm" else 3)
    for k, v in face_det.model.state_dict().items():
        assert torch.equal(v, before[k]), k
    assert all(p.grad is None for p in face_det.model.parameters())
    # A bigger budget never makes the targeted attack worse on the mean score.
    evade = {(r.method, r.eps_255): r.mean_attacked for r in rows if r.direction == "evade"}
    assert evade[("pgd", 4.0)] <= evade[("pgd", 1.0)] + 1e-6


def test_attack_crops_validation(face_det):
    with pytest.raises(ValueError, match="one label per crop"):
        adversarial.attack_crops(face_det, [_crop(1)], [], [1], 0.65)
    assert adversarial.attack_crops(face_det, [], [], [1], 0.65) == []


def test_run_collects_face_crops_and_skips_images_without_faces(face_det, tmp_path, monkeypatch):
    _crop(1).save(tmp_path / "a.png")
    _crop(2).save(tmp_path / "b.png")
    _crop(3).resize((100, 100)).save(tmp_path / "noface.png")
    (tmp_path / "clip.mp4").write_bytes(b"\x00")  # video: not attacked here, not counted
    samples = [
        datasets.Sample(str(tmp_path / "a.png"), 1),
        datasets.Sample(str(tmp_path / "b.png"), 0),
        datasets.Sample(str(tmp_path / "noface.png"), 1),
        datasets.Sample(str(tmp_path / "clip.mp4"), 1),
    ]

    def detect(img):  # Haar finds no face in noise: the 160 px images stand in for face photos
        return [FaceScore(box=(0, 0, 160, 160), fake_probability=0.5, crop=img)] if img.size == (160, 160) else []

    monkeypatch.setattr(face_det, "detect", detect)
    out = adversarial.run(samples, [2], high=0.65, pgd_steps=2, det=face_det)
    assert (out["n_samples"], out["skipped"], out["n_crops"]) == (3, 1, 2)
    assert {r["direction"] for r in out["rows"]} == {"evade", "frame"}
    assert all("success_rate" in r for r in out["rows"])
