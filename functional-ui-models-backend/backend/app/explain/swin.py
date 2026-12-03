"""Explaining the Swin image model (Organika/sdxl-detector, ``SwinForImageClassification``).

Swin has no class token, so the map comes from the last block of the last stage:
its input tokens [N, 7*7, C] (for 224 x 224 input) are reshaped to a 7 x 7 grid
(``cam.token_reshape``). In Hugging Face naming that block's first layer norm is
``swin.encoder.layers[-1].blocks[-1].layernorm_before`` (timm calls it ``norm1``).

The image processor resizes to 224 x 224 without cropping, so the map covers the whole
image and the browser stretches it over the user's file.
"""

from __future__ import annotations

from typing import Any

from app.detectors.base import label_is_fake
from app.explain.cam import CamModel, token_reshape


def swin_target_layer(model: Any) -> Any:
    backbone = getattr(model, "swin", None)
    if backbone is None:
        raise ValueError(f"{type(model).__name__} is not a Swin classifier")
    block = backbone.encoder.layers[-1].blocks[-1]
    layer = getattr(block, "layernorm_before", None) or getattr(block, "norm1", None)
    if layer is None:
        raise ValueError("Swin block has no layernorm_before/norm1")
    return layer


def swin_cam_model(model: Any) -> CamModel:
    id2label = model.config.id2label
    fake = [int(i) for i, label in id2label.items() if label_is_fake(str(label))]
    if not fake or len(fake) == len(id2label):
        raise ValueError(f"cannot find a single fake side in {id2label}")
    return CamModel(
        forward=lambda x: model(pixel_values=x).logits,
        layer=swin_target_layer(model),
        fake_indices=fake,
        reshape=token_reshape,
    )
