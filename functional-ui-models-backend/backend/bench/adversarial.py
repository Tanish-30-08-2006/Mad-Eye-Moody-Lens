"""C3 white-box attacks (FGSM, PGD) on the face model. **Report only, never in the product.**

docs/features/03-evaluation.md (C3): "Simple white-box attacks (FGSM, PGD with a small ε) on
the face model show how fragile a classifier is. Put them in the report only."

    python -m bench --target face --data ../data/faces --limit 100 --adversarial --eps 1,2,4

Threat model of the numbers (said in the report too). The attacker has the weights and attacks
the **224x224 crop the model sees**, in [0, 1] pixel space, under an L∞ budget ε (in grey
levels out of 255). That is an upper bound on fragility: a real attacker must also survive
Haar cropping, the resize and any re-encoding. Two directions are measured:

* ``evade``: fake crops the model calls ``likely_fake``, pushed below the fake band;
* ``frame``: real crops it does not call ``likely_fake``, pushed into it.

Why here and not in ``app/``: an attack generator next to production code is an abuse tool
and serves no user. ``tests/bench/test_robustness.py`` asserts nothing in ``app/`` imports
``bench``. PyTorch is imported inside functions so the rest of ``bench`` runs without it.
"""

from __future__ import annotations

from collections.abc import Callable, Iterable
from dataclasses import dataclass
from typing import Any

from bench.datasets import Sample

FAKE_INDEX = 1  # the face model's class order (app.detectors.face.FAKE_INDEX, model card)
REAL_INDEX = 0


@dataclass
class AttackRow:
    method: str
    eps_255: float
    steps: int
    direction: str  # evade | frame
    n: int  # crops in this direction
    n_eligible: int  # crops the attack could flip (see module docstring)
    success: int
    mean_clean: float | None
    mean_attacked: float | None
    max_linf_255: float

    @property
    def success_rate(self) -> float | None:
        return self.success / self.n_eligible if self.n_eligible else None


def _targeted_step(forward: Callable[[Any], Any], x: Any, target: Any) -> Any:
    """sign(∇x CE(f(x), target)): stepping *against* it moves f(x) towards ``target``."""
    import torch  # noqa: PLC0415
    import torch.nn.functional as F  # noqa: PLC0415, N812

    x = x.detach().requires_grad_(True)
    with torch.enable_grad():
        loss = F.cross_entropy(forward(x), target)
        # autograd.grad, not loss.backward(): no gradients accumulate on the model's weights.
        (grad,) = torch.autograd.grad(loss, x)
    return grad.sign()


def fgsm(forward: Callable[[Any], Any], x: Any, target: Any, eps: float) -> Any:
    """One targeted step of size ε (Goodfellow et al. 2015), clipped to valid pixels."""
    return (x - eps * _targeted_step(forward, x, target)).clamp(0.0, 1.0).detach()


def pgd(
    forward: Callable[[Any], Any],
    x: Any,
    target: Any,
    eps: float,
    steps: int = 10,
    alpha: float | None = None,
    seed: int = 0,
) -> Any:
    """Targeted L∞ PGD (Madry et al. 2018): random start, ``steps`` steps of ``alpha``, projected."""
    import torch  # noqa: PLC0415

    alpha = alpha if alpha is not None else 2.5 * eps / max(steps, 1)
    gen = torch.Generator(device=x.device).manual_seed(seed)
    noise = (torch.rand(x.shape, generator=gen, device=x.device) * 2 - 1) * eps
    adv = (x + noise).clamp(0.0, 1.0)
    for _ in range(steps):
        adv = adv - alpha * _targeted_step(forward, adv, target)
        adv = torch.min(torch.max(adv, x - eps), x + eps).clamp(0.0, 1.0).detach()
    return adv


def model_input(det: Any) -> tuple[Callable[[Any], Any], Callable[[Any], Any]]:
    """(to_pixels, forward) for the production face detector.

    ``to_pixels`` is the detector's own resize + ToTensor (the attack lives in [0, 1] pixel
    space, where ε has a meaning); ``forward`` applies the detector's normalisation (if the
    benchmark enabled it) and the model, so the attacked function is exactly the served one.
    """
    import torch  # noqa: PLC0415
    from torchvision import transforms  # noqa: PLC0415

    from app.detectors.face import IMAGENET_MEAN, IMAGENET_STD  # noqa: PLC0415

    det.ensure_loaded()
    to_pixels = transforms.Compose([transforms.Resize((224, 224)), transforms.ToTensor()])
    mean = torch.tensor(IMAGENET_MEAN, device=det.device).view(1, 3, 1, 1)
    std = torch.tensor(IMAGENET_STD, device=det.device).view(1, 3, 1, 1)

    def forward(x: Any) -> Any:
        return det.model((x - mean) / std if det.normalize else x)

    return (lambda crop: to_pixels(crop.convert("RGB"))), forward


def attack_crops(
    det: Any,
    crops: list[Any],
    labels: list[int],
    eps_255: Iterable[float],
    high: float,
    pgd_steps: int = 10,
) -> list[AttackRow]:
    """FGSM and PGD at each ε, in both directions, on PIL face crops with known labels."""
    import torch  # noqa: PLC0415

    if len(crops) != len(labels):
        raise ValueError("one label per crop")
    to_pixels, forward = model_input(det)
    if not crops:
        return []
    x = torch.stack([to_pixels(c) for c in crops]).to(det.device)
    y = torch.tensor(labels, dtype=torch.long, device=det.device)

    def p_fake(t: Any) -> Any:
        with torch.inference_mode():
            return torch.softmax(forward(t), dim=1)[:, FAKE_INDEX]

    clean = p_fake(x)
    rows: list[AttackRow] = []
    for direction, truth, goal in (("evade", 1, REAL_INDEX), ("frame", 0, FAKE_INDEX)):
        mask = y == truth
        if not bool(mask.any()):
            continue
        xs, cs = x[mask], clean[mask]
        target = torch.full((xs.shape[0],), goal, dtype=torch.long, device=det.device)
        # Only crops whose verdict the attack could flip count towards the success rate.
        eligible = cs >= high if direction == "evade" else cs < high
        for eps in eps_255:
            e = float(eps) / 255.0
            for method, steps in (("fgsm", 1), ("pgd", pgd_steps)):
                adv = fgsm(forward, xs, target, e) if method == "fgsm" else pgd(forward, xs, target, e, steps)
                pa = p_fake(adv)
                flipped = (pa < high) if direction == "evade" else (pa >= high)
                rows.append(
                    AttackRow(
                        method=method,
                        eps_255=float(eps),
                        steps=steps,
                        direction=direction,
                        n=int(xs.shape[0]),
                        n_eligible=int(eligible.sum()),
                        success=int((flipped & eligible).sum()),
                        mean_clean=float(cs.mean()),
                        mean_attacked=float(pa.mean()),
                        max_linf_255=float((adv - xs).abs().max()) * 255.0,
                    )
                )
    return rows


def run(
    samples: Iterable[Sample],
    eps_255: Iterable[float],
    high: float,
    pgd_steps: int = 10,
    det: Any = None,
) -> dict[str, Any]:
    """Collect face crops from image samples with the production detector, then attack them."""
    from bench.perturb import modality_of  # noqa: PLC0415
    from bench.runners import _rgb  # noqa: PLC0415

    if det is None:
        from app.detectors.registry import get_registry  # noqa: PLC0415

        det = get_registry()["face"]
    crops: list[Any] = []
    labels: list[int] = []
    n_samples = skipped = 0
    for sample in samples:
        if modality_of(sample.path) != "image":
            continue  # video frames: attack the extracted frames as images instead
        n_samples += 1
        faces = det.detect(_rgb(sample.path))
        if not faces:
            skipped += 1
            continue
        crops.extend(f.crop for f in faces)
        labels.extend([sample.label] * len(faces))
    eps = list(eps_255)
    rows = attack_crops(det, crops, labels, eps, high, pgd_steps)
    return {
        "n_samples": n_samples,
        "skipped": skipped,
        "n_crops": len(crops),
        "eps_255": eps,
        "pgd_steps": pgd_steps,
        "rows": [{**row.__dict__, "success_rate": row.success_rate} for row in rows],
    }
