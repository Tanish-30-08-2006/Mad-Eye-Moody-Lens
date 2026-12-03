"""D1 parity: torch vs ONNX detectors on the same inputs (docs/features/04-performance.md).

    python -m scripts.onnx_parity --onnx-dir data/onnx            # after scripts.export_onnx
    python -m scripts.onnx_parity --onnx-dir data/onnx --only image --precision fp32

Fails (exit 1) when any fixture's P(fake) moves by more than ``--tolerance`` (0.02) or crosses a
verdict band. Fixtures are synthetic (textures, tones, noise; no people), so this checks the
*conversion*, not accuracy: accuracy needs the C1 benchmark on both runtimes.
Also prints median latency per call for each runtime, measured in this process.
"""

from __future__ import annotations

import argparse
import statistics
import sys
import tempfile
import time
from collections.abc import Callable
from typing import Any

import numpy as np

KINDS = ("image", "audio", "face")


def image_fixtures() -> list[Any]:
    from PIL import Image  # noqa: PLC0415

    rng = np.random.default_rng(0)
    out = []
    for i, size in enumerate((96, 224, 320, 512)):
        base = rng.normal(128, 40, (size // 8, size // 8, 3)).clip(0, 255).astype(np.uint8)
        smooth = Image.fromarray(base).resize((size, size), Image.Resampling.BICUBIC)
        noisy = np.asarray(smooth, dtype=np.float32) + rng.normal(0, 4 + 6 * i, (size, size, 3))
        out.append(Image.fromarray(noisy.clip(0, 255).astype(np.uint8)))
        out.append(Image.fromarray(rng.integers(0, 255, (size, size + 37, 3), dtype=np.uint8)))
    return out


def audio_fixtures() -> list[np.ndarray]:
    rng = np.random.default_rng(1)
    t = np.arange(4 * 16_000) / 16_000
    voice = 0.2 * np.sin(2 * np.pi * 180 * t) * (1 + np.sin(2 * np.pi * 3 * t))
    return [
        (voice + 0.02 * rng.normal(size=t.size)).astype(np.float32),
        (0.05 * rng.normal(size=t.size)).astype(np.float32),
        (0.3 * np.sin(2 * np.pi * 440 * t)).astype(np.float32),
        (voice[: 16_000 * 2] + 0.01 * rng.normal(size=16_000 * 2)).astype(np.float32),
    ]


def face_fixtures() -> list[list[Any]]:
    from PIL import Image  # noqa: PLC0415

    rng = np.random.default_rng(2)
    crops = [Image.fromarray(rng.integers(0, 255, (s, s, 3), dtype=np.uint8)) for s in (120, 160, 240, 300)]
    return [crops[:1], crops[1:3], crops]


def band(p: float, low: float, high: float) -> str:
    return "likely_fake" if p >= high else "likely_real" if p <= low else "uncertain"


def _timed(fn: Callable[[], Any]) -> tuple[Any, float]:
    t0 = time.perf_counter()
    out = fn()
    return out, time.perf_counter() - t0


def compare(kind: str, torch_det: Any, onnx_det: Any) -> dict[str, Any]:
    torch_det.ensure_loaded()
    onnx_det.ensure_loaded()
    pairs: list[tuple[float, float]] = []
    t_torch: list[float] = []
    t_onnx: list[float] = []
    if kind == "image":
        for img in image_fixtures():
            a, ta = _timed(lambda img=img: torch_det.predict_pil(img))
            b, tb = _timed(lambda img=img: onnx_det.predict_pil(img))
            pairs.append((a, b))
            t_torch.append(ta)
            t_onnx.append(tb)
    elif kind == "audio":
        for wav in audio_fixtures():
            a, ta = _timed(lambda wav=wav: torch_det._score_chunk(wav))
            b, tb = _timed(lambda wav=wav: onnx_det._score_chunk(wav))
            pairs.append((a, b))
            t_torch.append(ta)
            t_onnx.append(tb)
    else:
        for crops in face_fixtures():
            a, ta = _timed(lambda crops=crops: torch_det.score_crops(crops))
            b, tb = _timed(lambda crops=crops: onnx_det.score_crops(crops))
            pairs += list(zip(a, b, strict=True))
            t_torch.append(ta)
            t_onnx.append(tb)
    return {
        "kind": kind,
        "n": len(pairs),
        "pairs": pairs,
        "max_abs_delta": max(abs(a - b) for a, b in pairs),
        "torch_ms": 1000 * statistics.median(t_torch),
        "onnx_ms": 1000 * statistics.median(t_onnx),
    }


def detectors(kind: str) -> tuple[Any, Any]:
    from app.core.config import settings  # noqa: PLC0415
    from app.detectors import onnx  # noqa: PLC0415
    from app.detectors.audio import HFAudioDetector  # noqa: PLC0415
    from app.detectors.face import EfficientNetFaceDetector  # noqa: PLC0415
    from app.detectors.image import HFImageDetector  # noqa: PLC0415

    if kind == "image":
        args = (settings.image_model_id, settings.image_model_revision)
        return HFImageDetector(*args), onnx.OnnxImageDetector(*args)
    if kind == "audio":
        args = (settings.audio_model_id, settings.audio_model_revision)
        return HFAudioDetector(*args), onnx.OnnxAudioDetector(*args)
    kwargs = {"sha256": settings.face_model_sha256, "normalize": settings.face_model_normalize}
    return (
        EfficientNetFaceDetector(settings.face_model_id, settings.face_model_url, **kwargs),
        onnx.OnnxFaceDetector(settings.face_model_id, settings.face_model_url, **kwargs),
    )


def report(onnx_dir: Any, kinds: list[str], tolerance: float = 0.02, precision: str | None = None) -> int:
    import torch  # noqa: PLC0415

    from app.core.config import settings  # noqa: PLC0415

    torch.set_num_threads(settings.torch_threads)  # as the workers do: a fair latency comparison
    settings.onnx_dir = str(onnx_dir)
    if precision:
        settings.onnx_precision = precision  # type: ignore[assignment]
    failed = False
    print(f"{'model':<6} {'n':>3} {'max |dp|':>9} {'band flips':>10} {'torch ms':>9} {'onnx ms':>8}")
    for kind in kinds:
        r = compare(kind, *detectors(kind))
        flips = sum(band(a, settings.band_low, settings.band_high) != band(b, settings.band_low, settings.band_high)
                    for a, b in r["pairs"])  # fmt: skip
        bad = r["max_abs_delta"] > tolerance or flips > 0
        failed |= bad
        print(
            f"{kind:<6} {r['n']:>3} {r['max_abs_delta']:>9.4f} {flips:>10} {r['torch_ms']:>9.1f} {r['onnx_ms']:>8.1f}"
            + ("  FAIL" if bad else "")
        )
    return 1 if failed else 0


def main(argv: list[str] | None = None) -> int:
    import os  # noqa: PLC0415

    ap = argparse.ArgumentParser(prog="python -m scripts.onnx_parity", description=__doc__.splitlines()[0])
    ap.add_argument("--onnx-dir", required=True)
    ap.add_argument("--only", action="append", choices=KINDS)
    ap.add_argument("--precision", choices=("int8", "fp32"), default=None)
    ap.add_argument("--tolerance", type=float, default=0.02)
    a = ap.parse_args(argv)
    os.environ.setdefault("HF_HUB_OFFLINE", "1")
    os.environ.setdefault("TRANSFORMERS_OFFLINE", "1")
    tempfile.tempdir = tempfile.gettempdir()
    return report(a.onnx_dir, a.only or list(KINDS), a.tolerance, a.precision)


if __name__ == "__main__":
    sys.exit(main())
