"""D1: ONNX Runtime versions of the three detectors (``MML_ONNX_MODELS``, per registry key).

Each subclasses its torch detector and overrides only the scoring step, so preprocessing,
windowing, face cropping, label mapping and every caller stay identical. What changes:

* **Inputs come from the export directory** (``MML_ONNX_DIR/<kind>``), never the network. Before a
  session opens, ``manifest.json`` must name the configured model (and revision, when pinned),
  and the chosen file must match its SHA-256. Otherwise ``load`` fails, the model reports
  ``loaded=false`` and ``/ready`` keeps traffic away (the same rule as the face weights' pin).
* **Label maps are self-checked** at load (``check_label_map``), as for torch.
* **Explanations that need gradients stay on torch.** Face Grad-CAM and the Swin maps load the
  torch model lazily on first use; the audio explanation (occlusion) needs only forward passes
  and runs on ONNX. For the memory saving on ``worker-fast``, set ``MML_EXPLAIN_IMAGE_MODEL=false``.
* The revision reported to heartbeats and stored with results gains ``+onnx-int8`` (or fp32),
  so a result says which runtime made it and the D2 cache never mixes the two.
"""

from __future__ import annotations

import hashlib
import json
import pathlib
import threading
from typing import Any

import numpy as np

from app.core.config import settings
from app.detectors.audio import SR, HFAudioDetector
from app.detectors.base import check_label_map, label_is_fake
from app.detectors.face import EfficientNetFaceDetector
from app.detectors.image import HFImageDetector

FILE = {"int8": "model_quantized.onnx", "fp32": "model.onnx"}
# The face CNN always runs fp32: int8 can't shrink its convs usefully on CPU (measured: 2.3x slower,
# |dp| up to 0.36) and int8 of its classifier alone moved P(fake) by 0.17 on the parity fixtures.
FP32_ONLY = frozenset({"face"})


def _sha256(path: pathlib.Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for block in iter(lambda: fh.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def open_export(kind: str, model_id: str, revision: str | None) -> tuple[pathlib.Path, Any, dict]:
    """(directory, onnxruntime session, manifest) after the identity and integrity checks."""
    import onnxruntime as ort  # noqa: PLC0415 - worker-only

    root = pathlib.Path(settings.onnx_dir) / kind
    manifest_path = root / "manifest.json"
    if not manifest_path.exists():
        raise RuntimeError(f"No ONNX export for {kind}: run python -m scripts.export_onnx")
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    if manifest.get("model_id") != model_id:
        raise RuntimeError(f"The ONNX export for {kind} is of another model; re-run the export.")
    if revision and manifest.get("revision") and manifest["revision"] != revision:
        raise RuntimeError(f"The ONNX export for {kind} is of another revision; re-run the export.")
    precision = "fp32" if kind in FP32_ONLY else settings.onnx_precision
    name = FILE[precision]
    expected = (manifest.get("files") or {}).get(name)
    if expected is None or not (root / name).exists():
        raise RuntimeError(f"The ONNX export for {kind} has no {precision} model.")
    if _sha256(root / name) != expected:
        raise RuntimeError(f"The ONNX {kind} model failed the SHA-256 check; refusing to load.")
    options = ort.SessionOptions()
    options.intra_op_num_threads = settings.onnx_threads
    options.inter_op_num_threads = 1
    session = ort.InferenceSession(str(root / name), sess_options=options, providers=["CPUExecutionProvider"])
    return root, session, manifest


def _softmax(logits: np.ndarray) -> np.ndarray:
    z = logits - logits.max(axis=-1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(axis=-1, keepdims=True)


def _feed(session: Any, inputs: dict[str, Any]) -> dict[str, np.ndarray]:
    """Only the inputs the graph declares (processors may return extras, e.g. attention masks)."""
    wanted = {i.name for i in session.get_inputs()}
    return {k: np.asarray(v, dtype=np.int64 if "mask" in k else np.float32) for k, v in inputs.items() if k in wanted}


def _fake_indices(id2label: dict) -> list[int]:
    check_label_map(id2label)
    return [int(i) for i, label in id2label.items() if label_is_fake(str(label))]


def _tag(revision: str, kind: str) -> str:
    return f"{revision}+onnx-{'fp32' if kind in FP32_ONLY else settings.onnx_precision}"


# ------------------------------------------------------------------ image (Swin)
class OnnxImageDetector(HFImageDetector):
    def __init__(self, model_id: str, revision: str | None = None, device: str = "cpu"):
        super().__init__(model_id, revision, device)
        self.revision = _tag(self.revision, "image")
        self.session: Any = None
        self.processor: Any = None
        self.fake_idx: list[int] = []
        self._twin: HFImageDetector | None = None
        self._twin_lock = threading.Lock()

    def load(self) -> None:
        from transformers import AutoConfig, AutoImageProcessor  # noqa: PLC0415

        root, self.session, _ = open_export("image", self.name, self._revision_arg)
        self.processor = AutoImageProcessor.from_pretrained(root)  # nosec B615 - local, manifest-checked export directory
        config = AutoConfig.from_pretrained(root)  # nosec B615 - local, manifest-checked export directory
        self.fake_idx = _fake_indices(config.id2label)
        self.num_labels = len(config.id2label)

    def release(self) -> None:
        self.session = self.processor = self._twin = None

    def _score_rgb(self, rgb: Any) -> float:
        inputs = self.processor(rgb, return_tensors="np")
        logits = self.session.run(None, _feed(self.session, dict(inputs)))[0]
        return float(_softmax(logits)[0, self.fake_idx].sum())

    def _torch(self) -> HFImageDetector:
        """Swin maps need gradients: a torch twin, loaded on first use only."""
        with self._twin_lock:
            if self._twin is None:
                self._twin = HFImageDetector(self.name, self._revision_arg, self.device)
            return self._twin

    def explain_methods(self, img: Any, methods: list[str], faithfulness: bool = True, scorecam_top_k: int = 32) -> Any:
        return self._torch().explain_methods(img, methods, faithfulness, scorecam_top_k)


# ------------------------------------------------------------------ audio (wav2vec2)
class OnnxAudioDetector(HFAudioDetector):
    def __init__(self, model_id: str, revision: str | None = None, device: str = "cpu", window_s: float = 4.0):
        super().__init__(model_id, revision, device, window_s)
        self.revision = _tag(self.revision, "audio")
        self.session: Any = None
        self.extractor: Any = None
        self.fake_idx: list[int] = []
        self.real_idx: list[int] = []

    def load(self) -> None:
        from transformers import AutoConfig, AutoFeatureExtractor  # noqa: PLC0415

        root, self.session, _ = open_export("audio", self.name, self._revision_arg)
        self.extractor = AutoFeatureExtractor.from_pretrained(root)  # nosec B615 - local, manifest-checked export directory
        config = AutoConfig.from_pretrained(root)  # nosec B615 - local, manifest-checked export directory
        self.fake_idx = _fake_indices(config.id2label)
        self.real_idx = [i for i in range(len(config.id2label)) if i not in self.fake_idx]
        self.num_labels = len(config.id2label)

    def release(self) -> None:
        self.session = self.extractor = None

    def _logits(self, waves: list[Any]) -> np.ndarray:
        self.ensure_loaded()  # cheap once loaded; makes every entry point safe on its own
        inputs = self.extractor(list(waves), sampling_rate=SR, return_tensors="np", padding=True)
        return np.asarray(self.session.run(None, _feed(self.session, dict(inputs)))[0], dtype=np.float64)

    def _score_chunk(self, chunk: Any) -> float:
        return float(_softmax(self._logits([chunk]))[0, self.fake_idx].sum())

    def score_waveforms(self, waves: list[Any]) -> list[float]:
        """B2 occlusion needs forward passes only: log-odds of "synthetic", on ONNX."""
        self.ensure_loaded()
        logits = self._logits(waves)

        def lse(x: np.ndarray) -> np.ndarray:
            m = x.max(axis=1, keepdims=True)
            return (m + np.log(np.exp(x - m).sum(axis=1, keepdims=True)))[:, 0]

        return [float(v) for v in lse(logits[:, self.fake_idx]) - lse(logits[:, self.real_idx])]


# ------------------------------------------------------------------ face (EfficientNet-B0)
class OnnxFaceDetector(EfficientNetFaceDetector):
    def __init__(self, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.revision = _tag(self.revision, "face")
        self.session: Any = None
        self.fake_index = 1
        self._torch_ready = False
        self._torch_lock = threading.Lock()

    def load(self) -> None:
        from app.preprocessing.faces import ensure_face_cropper  # noqa: PLC0415

        root, self.session, manifest = open_export("face", self.name, None)
        if self.sha256 and manifest.get("weights_sha256") and manifest["weights_sha256"] != self.sha256:
            raise RuntimeError("The ONNX face export was made from other weights; re-run the export.")
        meta = json.loads((root / "face.json").read_text(encoding="utf-8"))
        if bool(meta.get("normalize")) != bool(self.normalize):
            raise RuntimeError("The ONNX face export uses another normalisation; re-run the export.")
        self.fake_index = int(meta.get("fake_index", 1))
        ensure_face_cropper()

    def release(self) -> None:
        self.session = None
        with self._torch_lock:
            self.model = self.tf = None
            self._torch_ready = False

    def _pixels(self, crop: Any) -> np.ndarray:
        """The torch path's Resize((224, 224)) + ToTensor (+ Normalize), in NumPy (PIL bilinear)."""
        from PIL import Image  # noqa: PLC0415

        from app.detectors.face import IMAGENET_MEAN, IMAGENET_STD  # noqa: PLC0415

        x: Any = np.asarray(crop.resize((224, 224), Image.Resampling.BILINEAR), dtype=np.float32) / 255.0
        if self.normalize:
            x = (x - np.array(IMAGENET_MEAN, dtype=np.float32)) / np.array(IMAGENET_STD, dtype=np.float32)
        return x.transpose(2, 0, 1)

    def _score_batch(self, rgb_crops: list[Any]) -> list[float]:
        batch = np.stack([self._pixels(c) for c in rgb_crops]).astype(np.float32)
        logits = self.session.run(None, {self.session.get_inputs()[0].name: batch})[0]
        return [float(p) for p in _softmax(logits)[:, self.fake_index]]

    def _ensure_torch(self) -> None:
        """Grad-CAM needs gradients: the torch weights, loaded (and checksummed) on first use."""
        with self._torch_lock:
            if not self._torch_ready:
                EfficientNetFaceDetector.load(self)
                self._torch_ready = True

    def cam_model(self) -> Any:
        self.ensure_loaded()
        self._ensure_torch()
        return super().cam_model()

    def explain_methods(
        self, faces: list[Any], methods: list[str], faithfulness: bool = True, scorecam_top_k: int = 32
    ) -> Any:
        self.ensure_loaded()
        self._ensure_torch()  # uses self.tf and self.model, both torch
        return super().explain_methods(faces, methods, faithfulness, scorecam_top_k)

    def explain(self, faces: list[Any]) -> list[Any]:
        self.ensure_loaded()
        self._ensure_torch()
        return super().explain(faces)
