"""Face-manipulation detector: Xicor9/efficientnet-b0-ffpp-c23 (EfficientNet-B0 CNN).

* Input: Haar-cascade face crops (25% margin), resized to 224x224, ``ToTensor()``;
  ImageNet normalisation only if the benchmark chose it (``MML_FACE_MODEL_NORMALIZE``).
* Output: softmax over 2 classes, index 1 = fake (per the model card).
* Grad-CAM: computed on ``model.features[-1]`` for the fake class (design doc Section 5).
  B1: Grad-CAM++, EigenCAM and Score-CAM on the same layer, each with a
  faithfulness check (``app/explain``).

The weights are a plain ``.pth`` state dict, loaded into torchvision's
EfficientNet-B0 with a 2-way classifier. ``download_models.py`` caches the file in
``TORCH_HOME`` so workers never touch the network at runtime.
"""

from __future__ import annotations

import hashlib
import os
import time
from typing import Any

from app.core.metrics import MODEL_SECONDS
from app.detectors.base import Detector, FaceScore
from app.preprocessing.faces import detect_faces, ensure_face_cropper

IMAGENET_MEAN = [0.485, 0.456, 0.406]
IMAGENET_STD = [0.229, 0.224, 0.225]
FAKE_INDEX = 1


def _sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for block in iter(lambda: fh.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


class EfficientNetFaceDetector(Detector):
    media_type = "face"

    def __init__(
        self,
        model_id: str,
        weights_url: str,
        sha256: str | None = None,
        device: str = "cpu",
        normalize: bool = False,
        margin: float = 0.25,
        max_faces: int = 4,
    ):
        super().__init__()
        self.name = model_id
        self.weights_url = weights_url
        self.sha256 = sha256
        self.revision = f"sha256:{sha256[:12]}" if sha256 else "unpinned"
        self.device = device
        self.normalize = normalize
        self.margin = margin
        self.max_faces = max_faces
        self.model: Any = None
        self.tf: Any = None

    # ------------------------------------------------------------------ load
    def release(self) -> None:
        """D3: drop the weights; ``ensure_loaded`` reloads them from the local cache (offline)."""
        self.model = None
        self.tf = None

    def load(self) -> None:
        import torch  # noqa: PLC0415
        import torch.nn as nn  # noqa: PLC0415
        from torch.hub import get_dir  # noqa: PLC0415
        from torchvision import models, transforms  # noqa: PLC0415

        # Resolve the cached weight file (download_models.py puts it here).
        cached = os.path.join(get_dir(), "checkpoints", os.path.basename(self.weights_url))
        if not os.path.exists(cached):
            # Development convenience only; production runs with the cache pre-filled.
            # torch.hub does not create the folder, and a fresh machine has no ~/.cache/torch yet.
            os.makedirs(os.path.dirname(cached), exist_ok=True)
            torch.hub.download_url_to_file(self.weights_url, cached, progress=False)
        if self.sha256 and _sha256(cached) != self.sha256:
            raise RuntimeError("Face model weights failed the SHA-256 check; refusing to load.")

        state = torch.load(cached, map_location=self.device, weights_only=True)
        # Accept a bare state dict or a training checkpoint wrapping one,
        # with or without the "module." prefix left by DataParallel.
        if isinstance(state, dict) and "state_dict" in state:
            state = state["state_dict"]
        state = {k.removeprefix("module."): v for k, v in state.items()}
        model = models.efficientnet_b0(weights=None)
        model.classifier[1] = nn.Linear(model.classifier[1].in_features, 2)
        model.load_state_dict(state)
        self.model = model.to(self.device).eval()  # eval(): dropout/batch-norm in inference mode

        ensure_face_cropper()  # fail now (loaded=false), not on the first request

        steps = [transforms.Resize((224, 224)), transforms.ToTensor()]
        if self.normalize:
            steps.append(transforms.Normalize(IMAGENET_MEAN, IMAGENET_STD))
        self.tf = transforms.Compose(steps)

    # --------------------------------------------------------------- scoring
    def score_crops(self, crops: list[Any]) -> list[float]:
        """Batched P(fake) for PIL face crops (one forward pass for all faces)."""
        self.ensure_loaded()
        if not crops:
            return []
        t0 = time.perf_counter()
        probs = self._score_batch([c.convert("RGB") for c in crops])
        MODEL_SECONDS.labels(self.name).observe(time.perf_counter() - t0)
        return probs

    def _score_batch(self, rgb_crops: list[Any]) -> list[float]:
        """The runtime-specific step (D1: ``OnnxFaceDetector`` overrides only this)."""
        import torch  # noqa: PLC0415

        with torch.inference_mode():
            batch = torch.stack([self.tf(c) for c in rgb_crops]).to(self.device)
            probs = torch.softmax(self.model(batch), dim=1)[:, FAKE_INDEX]
        return [float(p) for p in probs.cpu().tolist()]

    def detect(self, img: Any) -> list[FaceScore]:
        """Crop faces from a PIL image and score them; [] when no face is found."""
        found = detect_faces(img, margin=self.margin, max_faces=self.max_faces)
        if not found:
            return []
        probs = self.score_crops([crop for _, crop in found])
        return [FaceScore(box=box, fake_probability=p, crop=crop) for (box, crop), p in zip(found, probs)]

    # -------------------------------------------------------------- explanations
    LAYER_NAME = "features[-1]"

    def cam_model(self) -> Any:
        from app.explain.cam import CamModel  # noqa: PLC0415

        self.ensure_loaded()
        return CamModel(forward=self.model, layer=self.model.features[-1], fake_indices=[FAKE_INDEX])

    def explain_methods(
        self, faces: list[FaceScore], methods: list[str], faithfulness: bool = True, scorecam_top_k: int = 32
    ) -> Any:
        """``ExplainResult`` for the face crops: 224 x 224 maps per method (+ deletion check)."""
        import torch  # noqa: PLC0415

        from app.explain.cam import ExplainResult, explain_batch  # noqa: PLC0415

        if not faces:
            return ExplainResult(maps={m: [] for m in methods}, faithfulness={m: [] for m in methods})
        x = torch.stack([self.tf(f.crop.convert("RGB")) for f in faces]).to(self.device)
        return explain_batch(self.cam_model(), x, methods, faithfulness, scorecam_top_k)

    def explain(self, faces: list[FaceScore]) -> list[Any]:
        """Grad-CAM heatmaps (224x224 float arrays in [0, 1]) for the fake class (original API).

        Grad-CAM weights each channel of the last conv block by the mean gradient
        of the fake logit, sums them and keeps the positive part.
        """
        if not faces:
            return []
        return self.explain_methods(faces, ["gradcam"], faithfulness=False).maps["gradcam"]
