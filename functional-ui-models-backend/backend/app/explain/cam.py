"""Class-activation maps for the "fake" class, several methods from one forward/backward.

Different CAM methods disagree; showing two side by side, each with a faithfulness
score, is more honest than one heatmap (docs/features/02-explainability.md, B1 "Why").

Methods (``A`` = layer activations [N, C, h, w], ``g`` = d target / d A):

* ``gradcam``   weights = spatial mean of g;           map = ReLU(sum_c w_c A_c)
* ``gradcampp`` weights = sum ReLU(g) * alpha, alpha = g^2 / (2 g^2 + sum(A) g^3)
                (Chattopadhyay et al. 2018, closed form for an exponential score)
* ``eigencam``  first principal component of A over positions; no gradients at all,
                so it shows what the layer responds to, not why the class won
* ``scorecam``  weights = P(fake) of the input masked by each channel's map. Exact
                Score-CAM needs one forward pass per channel (1,280 for EfficientNet-B0);
                on CPU only the ``top_k`` most active channels are used.

Grad-CAM and Grad-CAM++ share one backward pass; EigenCAM reuses the forward. The
target score is the sum of the fake-class logits (one class for both models here).
"""

from __future__ import annotations

from collections.abc import Callable, Sequence
from dataclasses import dataclass
from typing import Any

METHODS: tuple[str, ...] = ("gradcam", "gradcampp", "eigencam", "scorecam")
GRADIENT_METHODS = frozenset({"gradcam", "gradcampp"})
# Names shown in the API (Explanation.method) and the UI.
DISPLAY: dict[str, str] = {
    "gradcam": "grad-cam",
    "gradcampp": "grad-cam++",
    "eigencam": "eigen-cam",
    "scorecam": "score-cam",
}
EPS = 1e-7


@dataclass
class CamModel:
    """How to run one model for CAMs.

    ``forward(x) -> logits``; ``layer`` is the module whose output is explained;
    ``reshape`` turns that output into [N, C, h, w] (token layers are [N, L, C]).
    """

    forward: Callable[[Any], Any]
    layer: Any
    fake_indices: Sequence[int]
    reshape: Callable[[Any], Any] | None = None

    def target(self, logits: Any) -> Any:
        """Score whose gradient is explained: the fake-class logit(s), summed."""
        return logits[:, list(self.fake_indices)].sum(dim=1)

    def fake_probability(self, logits: Any) -> Any:
        import torch  # noqa: PLC0415

        return torch.softmax(logits, dim=1)[:, list(self.fake_indices)].sum(dim=1)


def _normalise(cam: Any) -> Any:
    """Per-map min-max to [0, 1]; a flat map (no evidence) stays all zeros."""
    flat = cam.flatten(1)
    lo, hi = flat.min(dim=1).values, flat.max(dim=1).values
    span = (hi - lo).clamp_min(1e-8)
    out = (cam - lo[:, None, None]) / span[:, None, None]
    return out * (hi - lo > 1e-8)[:, None, None]


def _upsample(cam: Any, size: tuple[int, int]) -> Any:
    import torch.nn.functional as F  # noqa: PLC0415

    return F.interpolate(cam[:, None], size=size, mode="bilinear", align_corners=False)[:, 0]


def _gradcam(acts: Any, grads: Any) -> Any:
    import torch.nn.functional as F  # noqa: PLC0415

    weights = grads.mean(dim=(2, 3), keepdim=True)
    return F.relu((weights * acts).sum(dim=1))


def _gradcampp(acts: Any, grads: Any) -> Any:
    import torch.nn.functional as F  # noqa: PLC0415

    g2, g3 = grads.pow(2), grads.pow(3)
    sum_a = acts.sum(dim=(2, 3), keepdim=True)
    denom = 2 * g2 + sum_a * g3
    alpha = g2 / denom.where(denom.abs() > EPS, denom.new_full((), EPS))
    weights = (alpha * F.relu(grads)).sum(dim=(2, 3), keepdim=True)
    return F.relu((weights * acts).sum(dim=1))


def _eigencam(acts: Any) -> Any:
    import torch  # noqa: PLC0415

    n, c, h, w = acts.shape
    maps = []
    for a in acts:
        flat = a.reshape(c, h * w).T  # positions x channels
        flat = flat - flat.mean(dim=0, keepdim=True)
        _, _, vh = torch.linalg.svd(flat, full_matrices=False)
        proj = (flat @ vh[0]).reshape(h, w)
        # The principal direction's sign is arbitrary: orient it along the mean activation.
        if (proj * a.mean(dim=0)).sum() < 0:
            proj = -proj
        maps.append(proj.clamp_min(0))
    return torch.stack(maps)


def _scorecam(model: CamModel, x: Any, acts: Any, top_k: int, batch: int = 16) -> Any:
    import torch  # noqa: PLC0415
    import torch.nn.functional as F  # noqa: PLC0415

    n, c, h, w = acts.shape
    k = min(top_k, c)
    maps = []
    with torch.inference_mode():
        for i in range(n):
            a = acts[i]
            idx = a.mean(dim=(1, 2)).topk(k).indices
            up = F.interpolate(a[idx][:, None], size=x.shape[-2:], mode="bilinear", align_corners=False)[:, 0]
            up = _normalise(up)
            scores = []
            for s in range(0, k, batch):
                masked = x[i : i + 1] * up[s : s + batch, None]
                scores.append(model.fake_probability(model.forward(masked)))
            weights = torch.cat(scores)
            maps.append(F.relu((weights[:, None, None] * a[idx]).sum(dim=0)))
    return torch.stack(maps)


def compute_cams(
    model: CamModel,
    x: Any,
    methods: Sequence[str],
    out_size: tuple[int, int] = (224, 224),
    scorecam_top_k: int = 32,
) -> dict[str, Any]:
    """{method: float32 array [N, H, W] in [0, 1]} for the batch ``x`` (already preprocessed)."""
    import torch  # noqa: PLC0415

    unknown = [m for m in methods if m not in METHODS]
    if unknown:
        raise ValueError(f"unknown CAM methods {unknown}")
    captured: dict[str, Any] = {}
    handle = model.layer.register_forward_hook(lambda _m, _i, out: captured.__setitem__("out", out))
    try:
        needs_grad = any(m in GRADIENT_METHODS for m in methods)
        with torch.enable_grad() if needs_grad else torch.inference_mode():
            logits = model.forward(x)
            raw = captured["out"]
            raw = raw[0] if isinstance(raw, tuple) else raw
            grads_raw = torch.autograd.grad(model.target(logits).sum(), raw)[0] if needs_grad else None
        acts = model.reshape(raw) if model.reshape else raw
        grads = (model.reshape(grads_raw) if model.reshape else grads_raw) if grads_raw is not None else None
        acts = acts.detach()
    finally:
        handle.remove()

    out: dict[str, Any] = {}
    for method in methods:
        if method == "gradcam":
            cam = _gradcam(acts, grads)
        elif method == "gradcampp":
            cam = _gradcampp(acts, grads)
        elif method == "eigencam":
            cam = _eigencam(acts)
        else:
            cam = _scorecam(model, x, acts, scorecam_top_k)
        cam = _normalise(_upsample(cam.float(), out_size))
        out[method] = cam.detach().cpu().numpy().astype("float32")
    return out


def token_reshape(tokens: Any) -> Any:
    """[N, L, C] transformer tokens on a square grid -> [N, C, s, s] (Swin has no class token)."""
    n, length, c = tokens.shape
    side = int(round(length**0.5))
    if side * side != length:
        raise ValueError(f"{length} tokens are not a square grid")
    return tokens.reshape(n, side, side, c).permute(0, 3, 1, 2)


@dataclass
class ExplainResult:
    """Per method: one [H, W] float32 map in [0, 1] per input, plus its faithfulness (or None)."""

    maps: dict[str, list[Any]]
    faithfulness: dict[str, list[dict[str, Any] | None]]


def explain_batch(
    model: CamModel,
    x: Any,
    methods: Sequence[str],
    faithfulness: bool = True,
    scorecam_top_k: int = 32,
) -> ExplainResult:
    """CAMs for every method on batch ``x``, each with the deletion check when asked."""
    from app.explain.faithfulness import deletion_check  # noqa: PLC0415

    size = (int(x.shape[-2]), int(x.shape[-1]))
    cams = compute_cams(model, x, methods, out_size=size, scorecam_top_k=scorecam_top_k)
    maps = {m: list(cams[m]) for m in methods}
    checks: dict[str, list[dict[str, Any] | None]] = {}
    for m in methods:
        checks[m] = [f.as_dict() for f in deletion_check(model, x, cams[m])] if faithfulness else [None] * len(x)
    return ExplainResult(maps=maps, faithfulness=checks)
