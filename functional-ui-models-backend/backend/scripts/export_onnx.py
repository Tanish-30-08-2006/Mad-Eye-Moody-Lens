"""D1: export the pinned models to ONNX and quantise them to int8 (docs/features/04-performance.md).

    python -m scripts.export_onnx                 # all three, from the local model cache (offline)
    python -m scripts.export_onnx --only face --precision fp32
    python -m scripts.export_onnx --parity        # also compare torch vs ONNX on built-in fixtures
    python -m scripts.export_onnx --only image --web data/web-models   # F3: in-browser copy

Writes ``MML_ONNX_DIR/<image|audio|face>/``:
* ``model.onnx`` (fp32) and ``model_quantized.onnx`` (dynamic int8: weights int8, activations
  quantised on the fly, so no calibration data is needed);
* the processor / feature-extractor config (HF models) or ``face.json`` (normalisation, class order);
* ``manifest.json``: source model id + revision, SHA-256 of every file, the quantisation preset.
  Workers refuse a directory whose manifest names another model or whose hashes don't match.

Quantisation is a conversion of the pretrained weights, not training. Accuracy can move: run the
C1 benchmark on both runtimes before switching a model (``MML_ONNX_MODELS``). Parity and
latency: ``python -m scripts.onnx_parity --onnx-dir <dir>``.
"""

from __future__ import annotations

import argparse
import datetime
import hashlib
import json
import os
import pathlib
import platform
import sys
from typing import Any

KINDS = ("image", "audio", "face")
FILES = ("model.onnx", "model_quantized.onnx")


def sha256(path: pathlib.Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for block in iter(lambda: fh.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


# wav2vec2's positional convolution uses weight normalisation: its weight is computed in the graph
# (a Mul), not stored, and ORTQuantizer can only quantise stored weights. MatMul/Gemm hold nearly
# all of wav2vec2's parameters, so the audio model quantises those and keeps that conv in fp32.
OPERATORS = {"image": None, "audio": ["MatMul", "Gemm"]}


def preset(name: str = "auto", operators: list[str] | None = None, per_channel: bool = False) -> tuple[str, Any]:
    """Dynamic-quantisation config for this CPU (arm64 on Apple silicon, avx2 otherwise)."""
    # per_channel=False: measured on the parity fixtures, per-channel moved P(fake) MORE
    # (image 0.039 vs 0.028, audio 0.032 vs 0.024).
    from optimum.onnxruntime.configuration import AutoQuantizationConfig  # noqa: PLC0415

    if name == "auto":
        name = "arm64" if platform.machine().lower() in ("arm64", "aarch64") else "avx2"
    extra = {"operators_to_quantize": operators} if operators else {}
    return name, getattr(AutoQuantizationConfig, name)(is_static=False, per_channel=per_channel, **extra)


def write_manifest(out: pathlib.Path, kind: str, model_id: str, revision: str | None, extra: dict[str, Any]) -> dict:
    manifest = {
        "kind": kind,
        "model_id": model_id,
        "revision": revision,
        "created": datetime.datetime.now(datetime.UTC).isoformat(timespec="seconds"),
        "files": {p.name: sha256(p) for p in sorted(out.iterdir()) if p.suffix == ".onnx"},
        **extra,
    }
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return manifest


def export_hf(
    kind: str, model_id: str, revision: str | None, out: pathlib.Path, quantize: bool, preset_name: str
) -> dict:
    """Image (Swin) or audio (wav2vec2) through Optimum, then ORTQuantizer for int8."""
    from optimum.onnxruntime import (  # noqa: PLC0415
        ORTModelForAudioClassification,
        ORTModelForImageClassification,
        ORTQuantizer,
    )
    from transformers import AutoFeatureExtractor, AutoImageProcessor  # noqa: PLC0415

    out.mkdir(parents=True, exist_ok=True)
    cls = ORTModelForImageClassification if kind == "image" else ORTModelForAudioClassification
    model = cls.from_pretrained(model_id, revision=revision, export=True)
    model.save_pretrained(out)
    proc = AutoImageProcessor if kind == "image" else AutoFeatureExtractor
    proc.from_pretrained(model_id, revision=revision).save_pretrained(out)
    extra: dict[str, Any] = {"quantization": None}
    if quantize:
        used, qconfig = preset(preset_name, OPERATORS[kind])
        ORTQuantizer.from_pretrained(out, file_name="model.onnx").quantize(save_dir=out, quantization_config=qconfig)
        extra["quantization"] = {
            "mode": "dynamic", "preset": used, "per_channel": False, "operators": OPERATORS[kind] or "preset default",
        }  # fmt: skip
    return write_manifest(out, kind, model_id, revision, extra)


def export_face(det: Any, out: pathlib.Path, quantize: bool) -> dict:
    """EfficientNet-B0 via torch.onnx (dynamic batch), then onnxruntime's dynamic int8."""
    import torch  # noqa: PLC0415
    from onnxruntime.quantization import QuantType, quantize_dynamic  # noqa: PLC0415

    from app.detectors.face import FAKE_INDEX  # noqa: PLC0415

    det.ensure_loaded()  # the production loader: cached .pth, SHA-256 check
    out.mkdir(parents=True, exist_ok=True)
    torch.onnx.export(
        det.model.eval(),
        torch.zeros(1, 3, 224, 224),
        str(out / "model.onnx"),
        input_names=["pixel_values"],
        output_names=["logits"],
        dynamic_axes={"pixel_values": {0: "batch"}, "logits": {0: "batch"}},
        opset_version=17,
        dynamo=False,
    )
    (out / "face.json").write_text(
        json.dumps({"normalize": bool(det.normalize), "fake_index": FAKE_INDEX, "size": 224}) + "\n", encoding="utf-8"
    )
    extra: dict[str, Any] = {"quantization": None, "weights_sha256": det.sha256}
    if quantize:
        # Linear layers only, so the face model stays effectively fp32 (16 MB either way). Measured on
        # the laptop (Apple M-series, ORT 1.32): quantising the convs too gave 4.4 MB but was 2.3x
        # slower (112 vs 49 ms for 4 crops) and moved P(fake) by up to 0.36: far past the 0.02 parity.
        quantize_dynamic(
            str(out / "model.onnx"), str(out / "model_quantized.onnx"),
            weight_type=QuantType.QInt8, op_types_to_quantize=["MatMul", "Gemm"],
        )  # fmt: skip
        extra["quantization"] = {"mode": "dynamic", "ops": ["MatMul", "Gemm"], "weight_type": "int8"}
    return write_manifest(out, "face", det.name, det.revision, extra)


IMAGE_LICENCE = "CC BY-NC 3.0 (non-commercial; Organika/sdxl-detector)"


# F3: the browser build of ONNX Runtime has no ConvInteger kernel, and the server preset turns Swin's
# patch-embedding conv into one ("Could not find an implementation for ConvInteger", found in the
# browser check). So the browser gets its own MatMul/Gemm-only copy; the server keeps the preset,
# which tracks torch more closely (max |dp| 0.028 vs 0.053 for MatMul-only, measured).
WEB_OPERATORS = ["MatMul", "Gemm"]


def export_web(image_dir: pathlib.Path, out: pathlib.Path, model_id: str, preset_name: str = "auto") -> dict:
    """F3: a browser-compatible int8 image model in Transformers.js' local layout."""
    import shutil  # noqa: PLC0415
    import tempfile  # noqa: PLC0415

    from optimum.onnxruntime import ORTQuantizer  # noqa: PLC0415

    # The HF id itself, as nested folders: Transformers.js only prefixes env.localModelPath for names
    # that pass its isValidHfModelId check, which rejects "--" and "..". (A flattened
    # "organika--sdxl-detector" made it fetch from the site root: found in the browser check.)
    name = model_id
    staging = out / ".staging"
    shutil.rmtree(staging, ignore_errors=True)
    target = staging / name
    (target / "onnx").mkdir(parents=True, exist_ok=True)
    for f in ("config.json", "preprocessor_config.json"):
        shutil.copyfile(image_dir / f, target / f)
    with tempfile.TemporaryDirectory() as tmp:
        _, qconfig = preset(preset_name, WEB_OPERATORS)
        ORTQuantizer.from_pretrained(image_dir, file_name="model.onnx").quantize(
            save_dir=tmp, quantization_config=qconfig
        )
        shutil.copyfile(pathlib.Path(tmp) / "model_quantized.onnx", target / "onnx" / "model_quantized.onnx")
    digest = sha256(target / "onnx" / "model_quantized.onnx")
    # Versioned URL: Transformers.js caches files in the browser under their URL, so a re-export at
    # the same path would keep serving the old model to returning visitors. Old versions go.
    version = digest[:12]
    for old in out.iterdir() if out.exists() else []:
        if old.is_dir() and old.name not in (".staging", version):
            shutil.rmtree(old)
    shutil.rmtree(out / version, ignore_errors=True)
    staging.rename(out / version)
    size = (out / version / name / "onnx" / "model_quantized.onnx").stat().st_size
    meta = {
        "model_id": model_id,
        "name": name,
        "version": version,
        "size_mb": round(size / 1e6, 1),
        "sha256": digest,
        "licence": IMAGE_LICENCE,
        "quantization": {"mode": "dynamic", "operators": WEB_OPERATORS, "reason": "browser ORT has no ConvInteger"},
    }
    (out / "web.json").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8")
    return meta


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m scripts.export_onnx", description=__doc__.splitlines()[0])
    ap.add_argument("--only", action="append", choices=KINDS, help="repeatable; default: all three")
    ap.add_argument("--out", default=None, help="default: MML_ONNX_DIR")
    ap.add_argument("--precision", choices=("int8", "fp32"), default="int8", help="fp32 skips quantisation")
    ap.add_argument("--preset", default="auto", choices=("auto", "arm64", "avx2", "avx512", "avx512_vnni"))
    ap.add_argument("--parity", action="store_true", help="compare torch and ONNX on synthetic fixtures")
    ap.add_argument("--web", default=None, metavar="DIR", help="F3: also write the in-browser image model here")
    a = ap.parse_args(argv)
    os.environ.setdefault("HF_HUB_OFFLINE", "1")  # the cached, pinned weights only; never a download
    os.environ.setdefault("TRANSFORMERS_OFFLINE", "1")

    from app.core.config import settings  # noqa: PLC0415
    from app.detectors.face import EfficientNetFaceDetector  # noqa: PLC0415

    root = pathlib.Path(a.out or settings.onnx_dir)
    quantize = a.precision == "int8"
    for kind in a.only or KINDS:
        print(f"exporting {kind} ...", flush=True)
        if kind == "face":
            det = EfficientNetFaceDetector(
                settings.face_model_id, settings.face_model_url, sha256=settings.face_model_sha256,
                normalize=settings.face_model_normalize,
            )  # fmt: skip
            manifest = export_face(det, root / "face", quantize)
        else:
            model_id = settings.image_model_id if kind == "image" else settings.audio_model_id
            revision = settings.image_model_revision if kind == "image" else settings.audio_model_revision
            manifest = export_hf(kind, model_id, revision, root / kind, quantize, a.preset)
        sizes = {n: f"{(root / kind / n).stat().st_size / 1e6:.1f} MB" for n in manifest["files"]}
        print(f"  {manifest['model_id']}: {sizes}")
    if a.web:
        meta = export_web(root / "image", pathlib.Path(a.web), settings.image_model_id, a.preset)
        print(f"  web model: {meta['name']} ({meta['size_mb']} MB) -> {a.web}")
    if a.parity:
        from scripts.onnx_parity import report  # noqa: PLC0415

        return report(root, [k for k in (a.only or KINDS)])
    return 0


if __name__ == "__main__":
    sys.exit(main())
