"""B1 faithfulness: the "deletion" check (docs/features/02-explainability.md).

A heatmap claims "these areas pushed the model towards fake". Test the claim: hide
the map's top ``fraction`` of pixels (replace them with the image's mean colour) and
score again. If P(fake) doesn't fall more than when hiding the *same number of random
pixels*, the map didn't show what the model used, and the UI says so ("this map may
not reflect what the model used").

The random control matters: hiding 20 % of any image changes the score a bit, so an
absolute drop alone would call almost every map faithful.

Only *applicable* when the model leaned fake (P(fake) >= 0.5): if it already rated the
input real, hiding the "fake evidence" can't lower the score much, and calling the map
unfaithful would be wrong (observed on the real Swin model at P(fake) = 0.16).

Cost: two extra forward passes per batch (deleted + random), no gradients.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any

from app.explain.cam import CamModel

DEFAULT_FRACTION = 0.2
MARGIN = 0.02  # the map must beat random deletion by at least this much P(fake)
APPLICABLE_FROM = 0.5


@dataclass
class Faithfulness:
    fraction: float  # share of pixels hidden
    original: float  # P(fake) before
    deletion_drop: float  # P(fake) fall when the map's top pixels are hidden
    random_drop: float  # ... when the same number of random pixels are hidden
    applicable: bool  # the model leaned fake, so deletion can be judged at all
    low: bool  # applicable and the map did no better than random

    def as_dict(self) -> dict[str, Any]:
        return {k: round(v, 4) if isinstance(v, float) else v for k, v in asdict(self).items()}


def deletion_check(
    model: CamModel, x: Any, cams: Any, fraction: float = DEFAULT_FRACTION, seed: int = 0
) -> list[Faithfulness]:
    """``x`` [N, 3, H, W] model input; ``cams`` [N, H, W] maps at input resolution (numpy or torch)."""
    import torch  # noqa: PLC0415

    cam = torch.as_tensor(cams, dtype=torch.float32, device=x.device)
    n, _, h, w = x.shape
    k = max(1, int(round(fraction * h * w)))
    top = torch.zeros(n, h * w, dtype=torch.bool, device=x.device)
    top.scatter_(1, cam.reshape(n, -1).topk(k, dim=1).indices, True)
    gen = torch.Generator(device="cpu").manual_seed(seed)  # deterministic: same input, same verdict
    rand = torch.zeros(n, h * w, dtype=torch.bool)
    rand.scatter_(1, torch.rand(n, h * w, generator=gen).topk(k, dim=1).indices, True)
    rand = rand.to(x.device)

    fill = x.mean(dim=(2, 3), keepdim=True).expand_as(x)

    def hide(mask: Any) -> Any:
        return torch.where(mask.reshape(n, 1, h, w), fill, x)

    with torch.inference_mode():
        probs = model.fake_probability(model.forward(torch.cat([x, hide(top), hide(rand)])))
    p0, p_del, p_rand = probs[:n], probs[n : 2 * n], probs[2 * n :]
    out = []
    for i in range(n):
        drop, rdrop = float(p0[i] - p_del[i]), float(p0[i] - p_rand[i])
        applicable = float(p0[i]) >= APPLICABLE_FROM
        out.append(
            Faithfulness(
                fraction=fraction,
                original=float(p0[i]),
                deletion_drop=drop,
                random_drop=rdrop,
                applicable=applicable,
                low=applicable and drop < rdrop + MARGIN,
            )
        )
    return out
