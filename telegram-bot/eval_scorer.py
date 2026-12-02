"""Evaluate LightweightForensicScorer on labeled real/fake images.

Usage:
    python eval_scorer.py path/to/dataset   # expects real/ and fake/ subdirectories
    python eval_scorer.py                   # runs built-in synthetic + repo fixture suite
"""

from __future__ import annotations

import io
import sys
from pathlib import Path

import numpy as np
from PIL import Image, PngImagePlugin

from mml_bot.scorer import LightweightForensicScorer

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}


def _synthetic_suite() -> list[tuple[str, str, bytes]]:
    """Deterministic labeled fixtures covering natural camera-like vs deepfake failure modes."""
    rng = np.random.default_rng(1234)
    cases: list[tuple[str, str, bytes]] = []
    yy, xx = np.mgrid[0:256, 0:256]

    def save_jpg(arr: np.ndarray, quality: int = 90, exif: Image.Exif | None = None) -> bytes:
        buf = io.BytesIO()
        kw = {"format": "JPEG", "quality": quality}
        if exif is not None:
            kw["exif"] = exif
        Image.fromarray(arr).save(buf, **kw)
        return buf.getvalue()

    def save_png(arr: np.ndarray, meta: PngImagePlugin.PngInfo | None = None) -> bytes:
        buf = io.BytesIO()
        kw = {"format": "PNG"}
        if meta is not None:
            kw["pnginfo"] = meta
        Image.fromarray(arr).save(buf, **kw)
        return buf.getvalue()

    cam_exif = Image.Exif()
    cam_exif[271] = "Canon"
    cam_exif[272] = "EOS R6"
    cam_exif[33434] = (1, 125)

    # --- Real-like camera photos (diverse textures + consistent sensor noise) ---
    for idx, (freq_x, freq_y, noise_std, qual, use_exif) in enumerate(
        [
            (13.0, 17.0, 9.0, 92, True),
            (9.0, 11.0, 11.0, 85, False),   # Telegram-compressed real photo (no EXIF)
            (21.0, 15.0, 8.0, 80, False),   # More compressed real photo
            (7.0, 19.0, 10.0, 95, True),
        ]
    ):
        base = 125.0 + 42.0 * np.sin(xx / freq_x) * np.cos(yy / freq_y) + 15.0 * np.sin((xx + yy) / 29.0)
        rgb = np.clip(
            np.stack([base, base * 0.96, base * 0.90], axis=-1) + rng.normal(0.0, noise_std, (256, 256, 3)),
            0,
            255,
        ).astype(np.uint8)
        cases.append(("real", f"real_camera_{idx}_q{qual}", save_jpg(rgb, qual, cam_exif if use_exif else None)))

    # --- Fake / Deepfake-like failure cases ---
    # 1. Smooth synthetic PNG without metadata
    smooth = np.clip(
        np.stack([128 + 30 * np.sin(xx / 40.0), 128 + 30 * np.cos(yy / 40.0), np.full_like(xx, 140)], axis=-1),
        0,
        255,
    ).astype(np.uint8)
    cases.append(("fake", "fake_smooth_png_nometa", save_png(smooth)))

    # 2. Telegram-recompressed AI image (diffusion-like grain + smooth chroma + JPEG q=80)
    grain_base = 130.0 + 40.0 * np.sin(xx / 18.0) * np.cos(yy / 22.0)
    grain_lum = np.clip(grain_base + rng.normal(0.0, 5.0, (256, 256)), 0, 255)
    ai_recomp = np.clip(
        np.stack([grain_lum, grain_lum * 0.99, grain_lum * 0.98], axis=-1),
        0,
        255,
    ).astype(np.uint8)
    cases.append(("fake", "fake_grainy_telegram_q80", save_jpg(ai_recomp, quality=80)))

    # 3. Localized face-swap / inpaint inside a real noisy camera photo WITH camera EXIF!
    bg_base = 120.0 + 40.0 * np.sin(xx / 12.0) * np.cos(yy / 14.0)
    swapped = np.clip(
        np.stack([bg_base, bg_base * 0.95, bg_base * 0.90], axis=-1) + rng.normal(0.0, 10.0, (256, 256, 3)),
        0,
        255,
    ).astype(np.uint8)
    # Center patch (64..192) is smoothed + slightly shifted compression/noise (face-swap region)
    patch_base = 135.0 + 25.0 * np.sin(xx[64:192, 64:192] / 25.0)
    swapped[64:192, 64:192] = np.clip(
        np.stack([patch_base * 1.04, patch_base * 0.96, patch_base * 0.91], axis=-1)
        + rng.normal(0.0, 1.8, (128, 128, 3)),
        0,
        255,
    ).astype(np.uint8)
    cases.append(("fake", "fake_faceswap_with_exif", save_jpg(swapped, quality=88, exif=cam_exif)))

    # 4. Periodic GAN/upsampling grid artifact recompressed at JPEG q=85
    grid = 128.0 + 24.0 * np.sin(xx / 14.0) + 14.0 * ((xx % 4 == 0) & (yy % 4 == 0)).astype(np.float32)
    grid_rgb = np.clip(np.stack([grid, grid * 0.97, grid * 0.94], axis=-1) + rng.normal(0.0, 3.0, (256, 256, 3)), 0, 255).astype(np.uint8)
    cases.append(("fake", "fake_upsample_grid_q85", save_jpg(grid_rgb, quality=85)))

    # 5. Repo Adobe Firefly fixture (if available locally)
    firefly = (
        Path(__file__).resolve().parents[1]
        / "Browser_Extension"
        / "backend"
        / "tests"
        / "fixtures"
        / "provenance"
        / "Firefly_tabby_cat.jpg"
    )
    if firefly.is_file():
        cases.append(("fake", "repo_Firefly_tabby_cat.jpg", firefly.read_bytes()))

    return cases


def _load_dataset(root: Path) -> list[tuple[str, str, bytes]]:
    cases: list[tuple[str, str, bytes]] = []
    for label in ("real", "fake"):
        sub = root / label
        if not sub.is_dir():
            raise SystemExit(f"Expected subdirectory {sub}")
        for p in sorted(sub.rglob("*")):
            if p.is_file() and p.suffix.lower() in IMAGE_EXTS:
                cases.append((label, p.name, p.read_bytes()))
    if not cases:
        raise SystemExit(f"No images found under {root}/real and {root}/fake")
    return cases


def main() -> None:
    scorer = LightweightForensicScorer()
    if len(sys.argv) > 1:
        root = Path(sys.argv[1])
        cases = _load_dataset(root)
        print(f"Dataset: {root} ({len(cases)} images)")
    else:
        cases = _synthetic_suite()
        print(f"Synthetic + repo fixture suite ({len(cases)} images; no external dataset path provided)")

    counts = {
        "real": {"likely_real": 0, "uncertain": 0, "likely_fake": 0},
        "fake": {"likely_real": 0, "uncertain": 0, "likely_fake": 0},
    }
    print(f"{'Label':<6} {'Sample':<30} {'Prob':>7}  {'Verdict'}")
    print("-" * 62)
    for label, name, data in cases:
        res = scorer.analyze_image_sync(data)
        verdict = res["verdict"]
        counts[label][verdict] += 1
        print(f"{label:<6} {name[:30]:<30} {res['fake_probability']:>7.4f}  {verdict}")

    n_real = sum(counts["real"].values())
    n_fake = sum(counts["fake"].values())
    # A fake scored as "likely_real" is a False Negative (missed fake).
    fn = counts["fake"]["likely_real"]
    tp_flagged = n_fake - fn  # uncertain or likely_fake
    # A real scored as "likely_fake" is a False Positive (false alarm); track "uncertain" separately.
    fp_strict = counts["real"]["likely_fake"]
    fp_flagged = n_real - counts["real"]["likely_real"]

    print("\n--- Breakdown by Verdict ---")
    print(f"Real ({n_real}): {counts['real']}")
    print(f"Fake ({n_fake}): {counts['fake']}")
    print("\n--- Confusion Matrix (Cleared='likely_real' vs Flagged='uncertain|likely_fake') ---")
    print(f"True Real (cleared): {counts['real']['likely_real']:>3}   | Flagged Real (uncertain+fake): {fp_flagged:>3} (strict likely_fake={fp_strict})")
    print(f"Missed Fake (FN):    {fn:>3}   | Caught Fake (TP):              {tp_flagged:>3} (strict likely_fake={counts['fake']['likely_fake']})")
    if n_fake:
        print(f"False Negative Rate (Fake -> likely_real): {fn / n_fake:.1%}")
    if n_real:
        print(f"False Positive Rate (Real -> likely_fake): {fp_strict / n_real:.1%}")


if __name__ == "__main__":
    main()
