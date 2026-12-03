"""AI-generated image detector: Organika/sdxl-detector (Swin Transformer).

Scores the whole image. The Hugging Face pipeline handles resize and
normalisation; we only convert to RGB and map labels to P(fake).

B1: whole-image class-activation maps from the last Swin block
(``app/explain/swin.py``), at the model's 224 x 224 input, which covers the whole
image (the processor resizes without cropping).
"""

from __future__ import annotations

import time
from typing import Any

from app.core.metrics import MODEL_SECONDS
from app.detectors.base import Detector, check_label_map, fake_prob_from_scores


class HFImageDetector(Detector):
    media_type = "image"

    def __init__(self, model_id: str, revision: str | None = None, device: str = "cpu"):
        super().__init__()
        self.name = model_id
        self.revision = revision or "unpinned"
        self._revision_arg = revision
        self.device = device
        self.pipe: Any = None
        self.num_labels = 2

    def release(self) -> None:
        """D3: drop the weights; ``ensure_loaded`` reloads them from the local cache (offline)."""
        self.pipe = None

    def load(self) -> None:
        from transformers import pipeline  # noqa: PLC0415 – worker-only

        self.pipe = pipeline(
            "image-classification",
            model=self.name,
            revision=self._revision_arg,
            device=0 if self.device == "cuda" else -1,
            trust_remote_code=False,  # never execute model-repo code
        )
        id2label = self.pipe.model.config.id2label
        check_label_map(id2label)  # refuse to serve an unmappable / inverted model
        self.num_labels = len(id2label)

    def predict_pil(self, img: Any) -> float:
        """P(AI-generated) for a PIL image."""
        self.ensure_loaded()
        t0 = time.perf_counter()
        p = self._score_rgb(img.convert("RGB"))
        MODEL_SECONDS.labels(self.name).observe(time.perf_counter() - t0)
        return p

    def _score_rgb(self, rgb: Any) -> float:
        """The runtime-specific step (D1: ``OnnxImageDetector`` overrides only this)."""
        return fake_prob_from_scores(self.pipe(rgb, top_k=self.num_labels))

    LAYER_NAME = "swin.encoder.layers[-1].blocks[-1].layernorm_before"

    def explain_methods(self, img: Any, methods: list[str], faithfulness: bool = True, scorecam_top_k: int = 32) -> Any:
        """``ExplainResult`` with one whole-image map per method (N = 1)."""
        from app.explain.cam import explain_batch  # noqa: PLC0415
        from app.explain.swin import swin_cam_model  # noqa: PLC0415

        self.ensure_loaded()
        x = self.pipe.image_processor(img.convert("RGB"), return_tensors="pt")["pixel_values"]
        return explain_batch(swin_cam_model(self.pipe.model), x, methods, faithfulness, scorecam_top_k)
