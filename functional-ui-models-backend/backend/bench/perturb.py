"""C3 perturbation catalogue: controlled, deterministic degradations of benchmark samples.

docs/features/03-evaluation.md (C3). A detector that only works on pristine files fails on
what users actually upload: screenshots, chat-app recompressions and phone recordings.
Each perturbation here turns one file into a degraded copy; ``bench.robustness`` scores
both with the *production* scorer and reports how much the score and the AUC move.

Constraints
* **Benchmark only.** Nothing under ``app/`` imports this package (tested): perturbing user
  uploads is never part of the product.
* **Offline and CPU-only.** Images use Pillow + NumPy; audio and video use the same ``ffmpeg``
  binary the workers already ship, with list arguments, no shell, and a timeout.
* **Deterministic.** Random noise is seeded from the perturbation name and the file's *name*
  (not its bytes or path), so two runs on the same dataset compare like for like.
* **Temporary.** Copies are written to a caller-owned temp directory and deleted by the runner
  as soon as they are scored; datasets on disk are never modified.

Platform profiles (``whatsapp-like``, ``telegram-like``) are **approximations** from public
observations (long-side caps and JPEG/x264 quality). The real pipelines are undocumented and
change without notice, so the names say "-like" and the report says so too.
"""

from __future__ import annotations

import hashlib
import os
import pathlib
import subprocess  # nosec B404 - ffmpeg only, list args, never a shell
import wave
from collections.abc import Callable
from dataclasses import dataclass
from typing import Literal

import numpy as np

from bench.datasets import AUDIO_EXT, IMAGE_EXT, VIDEO_EXT

Modality = Literal["image", "audio", "video"]
FFMPEG_TIMEOUT_S = 120
SR = 16_000  # the audio model's rate; every audio perturbation ends as 16 kHz mono WAV


@dataclass(frozen=True)
class Perturbation:
    name: str
    modality: Modality
    family: str  # compression | geometry | noise | blur | platform | channel
    description: str
    apply: Callable[[str, str], str]  # (source path, output dir) -> path of the degraded copy
    default: bool = True  # part of the modality's standard set (``--perturb default``)


def modality_of(path: str) -> Modality | None:
    suffix = pathlib.Path(path).suffix.lower()
    if suffix in IMAGE_EXT:
        return "image"
    if suffix in AUDIO_EXT:
        return "audio"
    if suffix in VIDEO_EXT:
        return "video"
    return None


def seed_for(name: str, path: str) -> int:
    """Stable per (perturbation, file name): same noise on every run, different across files."""
    digest = hashlib.sha256(f"{name}\0{pathlib.Path(path).name}".encode()).digest()
    return int.from_bytes(digest[:8], "big")


def _out(src: str, out_dir: str, name: str, suffix: str) -> str:
    # The stem is a hash, not the dataset file name: temp listings never echo dataset paths.
    stem = hashlib.sha256(f"{src}\0{name}".encode()).hexdigest()[:16]
    return os.path.join(out_dir, f"{stem}.{name}{suffix}")


# ------------------------------------------------------------------ images
def _rgb(path: str):  # type: ignore[no-untyped-def]
    from PIL import Image  # noqa: PLC0415

    with Image.open(path) as im:
        return im.convert("RGB")  # also drops EXIF/ICC, as every re-encoding platform does


def _save_png(img, src: str, out_dir: str, name: str) -> str:  # type: ignore[no-untyped-def]
    # PNG keeps the perturbation itself the only change (no extra JPEG generation on top).
    path = _out(src, out_dir, name, ".png")
    img.save(path, format="PNG")
    return path


def _save_jpeg(img, src: str, out_dir: str, name: str, quality: int) -> str:  # type: ignore[no-untyped-def]
    path = _out(src, out_dir, name, ".jpg")
    img.save(path, format="JPEG", quality=quality, subsampling="4:2:0", optimize=False)
    return path


def jpeg(quality: int) -> Callable[[str, str], str]:
    def apply(src: str, out_dir: str) -> str:
        return _save_jpeg(_rgb(src), src, out_dir, f"jpeg{quality}", quality)

    return apply


def resize(scale: float) -> Callable[[str, str], str]:
    def apply(src: str, out_dir: str) -> str:
        from PIL import Image  # noqa: PLC0415

        img = _rgb(src)
        w, h = img.size
        small = img.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.Resampling.LANCZOS)
        return _save_png(small, src, out_dir, f"resize{scale:g}")

    return apply


def center_crop(fraction: float) -> Callable[[str, str], str]:
    def apply(src: str, out_dir: str) -> str:
        img = _rgb(src)
        w, h = img.size
        cw, ch = max(1, round(w * fraction)), max(1, round(h * fraction))
        left, top = (w - cw) // 2, (h - ch) // 2
        return _save_png(img.crop((left, top, left + cw, top + ch)), src, out_dir, f"crop{fraction:g}")

    return apply


def gaussian_noise(sigma: float) -> Callable[[str, str], str]:
    """Additive white noise, sigma in 0-255 grey levels (sensor noise, low light)."""
    name = f"noise{sigma:g}"

    def apply(src: str, out_dir: str) -> str:
        from PIL import Image  # noqa: PLC0415

        arr = np.asarray(_rgb(src), dtype=np.float32)
        rng = np.random.default_rng(seed_for(name, src))
        noisy = np.clip(arr + rng.normal(0.0, sigma, arr.shape), 0, 255).round().astype(np.uint8)
        return _save_png(Image.fromarray(noisy), src, out_dir, name)

    return apply


def blur(radius: float) -> Callable[[str, str], str]:
    def apply(src: str, out_dir: str) -> str:
        from PIL import ImageFilter  # noqa: PLC0415

        return _save_png(_rgb(src).filter(ImageFilter.GaussianBlur(radius)), src, out_dir, f"blur{radius:g}")

    return apply


def screenshot(src: str, out_dir: str) -> str:
    """A screenshot of the image shown on a screen: display rescale (bilinear) + lossless PNG.

    The original pixels never survive: the browser resamples them to the display size, and
    the screenshot re-encodes the result, discarding every compression trace and all metadata.
    """
    from PIL import Image  # noqa: PLC0415

    img = _rgb(src)
    w, h = img.size
    shown = img.resize((max(1, round(w * 0.8)), max(1, round(h * 0.8))), Image.Resampling.BILINEAR)
    return _save_png(shown, src, out_dir, "screenshot")


def platform_jpeg(name: str, long_side: int, quality: int) -> Callable[[str, str], str]:
    """Chat-app recompression: cap the long side, re-encode as 4:2:0 JPEG, drop metadata."""

    def apply(src: str, out_dir: str) -> str:
        from PIL import Image  # noqa: PLC0415

        img = _rgb(src)
        w, h = img.size
        if max(w, h) > long_side:
            k = long_side / max(w, h)
            img = img.resize((max(1, round(w * k)), max(1, round(h * k))), Image.Resampling.LANCZOS)
        return _save_jpeg(img, src, out_dir, name, quality)

    return apply


# ------------------------------------------------------------------ ffmpeg
def _ffmpeg(args: list[str]) -> None:
    cmd = ["ffmpeg", "-nostdin", "-y", "-loglevel", "error", *args]
    try:
        result = subprocess.run(cmd, capture_output=True, timeout=FFMPEG_TIMEOUT_S, check=False)  # nosec B603
    except subprocess.TimeoutExpired as exc:
        raise RuntimeError("ffmpeg timed out") from exc
    if result.returncode != 0:
        # stderr can name the input path; keep only the first line, it's a local dev tool.
        first = result.stderr.decode(errors="replace").strip().splitlines()[:1]
        raise RuntimeError(f"ffmpeg failed: {first[0] if first else result.returncode}")


def _to_wav(src: str, dst: str, extra: list[str] | None = None) -> str:
    _ffmpeg(["-i", src, "-vn", *(extra or []), "-ac", "1", "-ar", str(SR), "-c:a", "pcm_s16le", dst])
    return dst


def _read_wav(path: str) -> np.ndarray:
    with wave.open(path, "rb") as fh:
        frames = fh.readframes(fh.getnframes())
    return np.frombuffer(frames, dtype="<i2").astype(np.float32) / 32768.0


def _write_wav(path: str, samples: np.ndarray) -> str:
    pcm = (np.clip(samples, -1.0, 1.0) * 32767.0).round().astype("<i2")
    with wave.open(path, "wb") as fh:
        fh.setnchannels(1)
        fh.setsampwidth(2)
        fh.setframerate(SR)
        fh.writeframes(pcm.tobytes())
    return path


def codec_roundtrip(name: str, suffix: str, codec_args: list[str]) -> Callable[[str, str], str]:
    """Encode with a lossy codec, decode back to 16 kHz WAV: only the codec's loss differs.

    Ending in WAV keeps the comparison about the codec, not about which decoder the scorer
    happens to have (libsndfile can't read every container ffmpeg can write).
    """

    def apply(src: str, out_dir: str) -> str:
        mid = _out(src, out_dir, name, suffix)
        try:
            _ffmpeg(["-i", src, "-vn", "-ac", "1", *codec_args, mid])
            return _to_wav(mid, _out(src, out_dir, name, ".wav"))
        finally:
            if os.path.exists(mid):
                os.remove(mid)

    return apply


def resample(rate: int) -> Callable[[str, str], str]:
    name = f"resample{rate // 1000}k"

    def apply(src: str, out_dir: str) -> str:
        mid = _to_wav(src, _out(src, out_dir, name, ".mid.wav"), ["-ar", str(rate)])
        try:
            return _to_wav(mid, _out(src, out_dir, name, ".wav"))
        finally:
            os.remove(mid)

    return apply


def background_noise(snr_db: float) -> Callable[[str, str], str]:
    """White noise at a fixed signal-to-noise ratio (a room, a street, a cheap microphone)."""
    name = f"noise-snr{snr_db:g}"

    def apply(src: str, out_dir: str) -> str:
        clean_path = _to_wav(src, _out(src, out_dir, name, ".clean.wav"))
        try:
            x = _read_wav(clean_path)
        finally:
            os.remove(clean_path)
        power = float(np.mean(x**2)) if x.size else 0.0
        if power == 0.0:
            raise ValueError("silent audio: SNR undefined")
        rng = np.random.default_rng(seed_for(name, src))
        noise = rng.normal(0.0, np.sqrt(power / 10 ** (snr_db / 10)), x.shape).astype(np.float32)
        return _write_wav(_out(src, out_dir, name, ".wav"), x + noise)

    return apply


def phone_band(src: str, out_dir: str) -> str:
    """Narrowband telephony: 300-3400 Hz band-pass at 8 kHz, then back to 16 kHz for the model."""
    # ".mid.wav": the 8 kHz intermediate must not share the final file's name.
    return codec_roundtrip(
        "phone-band", ".mid.wav", ["-af", "highpass=f=300,lowpass=f=3400", "-ar", "8000", "-c:a", "pcm_s16le"]
    )(src, out_dir)


def video_reencode(name: str, max_width: int, crf: int, audio_kbps: int) -> Callable[[str, str], str]:
    """H.264 re-encode with a width cap (even dimensions, never upscaled) and AAC audio."""

    def apply(src: str, out_dir: str) -> str:
        dst = _out(src, out_dir, name, ".mp4")
        _ffmpeg(
            [
                "-i", src,
                "-vf", f"scale='min({max_width},iw)':-2",
                "-c:v", "libx264", "-preset", "veryfast", "-crf", str(crf), "-pix_fmt", "yuv420p",
                "-c:a", "aac", "-b:a", f"{audio_kbps}k",
                dst,
            ]
        )  # fmt: skip
        return dst

    return apply


def video_downscale(scale: float) -> Callable[[str, str], str]:
    name = f"downscale{scale:g}"

    def apply(src: str, out_dir: str) -> str:
        dst = _out(src, out_dir, name, ".mp4")
        _ffmpeg(
            [
                "-i", src,
                "-vf", f"scale=trunc(iw*{scale}/2)*2:trunc(ih*{scale}/2)*2",
                "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
                "-c:a", "copy",
                dst,
            ]
        )  # fmt: skip
        return dst

    return apply


# ------------------------------------------------------------------ catalogue
CATALOGUE: dict[str, Perturbation] = {
    p.name: p
    for p in (
        Perturbation("jpeg95", "image", "compression", "JPEG quality 95", jpeg(95)),
        Perturbation("jpeg75", "image", "compression", "JPEG quality 75", jpeg(75)),
        Perturbation("jpeg50", "image", "compression", "JPEG quality 50", jpeg(50)),
        Perturbation("resize0.5", "image", "geometry", "Downscale x0.5 (Lanczos)", resize(0.5)),
        Perturbation("resize0.25", "image", "geometry", "Downscale x0.25 (Lanczos)", resize(0.25)),
        Perturbation("crop0.8", "image", "geometry", "Centre crop to 80 % of each side", center_crop(0.8)),
        Perturbation("noise5", "image", "noise", "Gaussian noise, sigma 5 grey levels", gaussian_noise(5)),
        Perturbation("noise10", "image", "noise", "Gaussian noise, sigma 10 grey levels", gaussian_noise(10)),
        Perturbation("blur1", "image", "blur", "Gaussian blur, radius 1 px", blur(1)),
        Perturbation("blur2", "image", "blur", "Gaussian blur, radius 2 px", blur(2), default=False),
        Perturbation("screenshot", "image", "platform", "Display rescale x0.8 + PNG screenshot", screenshot),
        Perturbation(
            "whatsapp-like", "image", "platform", "Long side <= 1600, JPEG q70 (approximation)",
            platform_jpeg("whatsapp-like", 1600, 70),
        ),
        Perturbation(
            "telegram-like", "image", "platform", "Long side <= 1280, JPEG q87 (approximation)",
            platform_jpeg("telegram-like", 1280, 87),
        ),
        Perturbation(
            "mp3-64k", "audio", "compression", "MP3 64 kbit/s round trip",
            codec_roundtrip("mp3-64k", ".mp3", ["-c:a", "libmp3lame", "-b:a", "64k"]),
        ),
        Perturbation(
            "opus-24k", "audio", "compression", "Opus 24 kbit/s round trip (voice-note bitrate)",
            codec_roundtrip("opus-24k", ".ogg", ["-c:a", "libopus", "-b:a", "24k"]),
        ),
        Perturbation("resample8k", "audio", "channel", "Resample to 8 kHz and back", resample(8000)),
        Perturbation("noise-snr20", "audio", "noise", "White noise at 20 dB SNR", background_noise(20)),
        Perturbation(
            "noise-snr10", "audio", "noise", "White noise at 10 dB SNR", background_noise(10), default=False
        ),
        Perturbation("phone-band", "audio", "channel", "300-3400 Hz telephone band at 8 kHz", phone_band),
        Perturbation(
            "whatsapp-like-video", "video", "platform", "Width <= 848, x264 CRF 28, AAC 64k (approximation)",
            video_reencode("whatsapp-like-video", 848, 28, 64),
        ),
        Perturbation(
            "telegram-like-video", "video", "platform", "Width <= 1280, x264 CRF 23, AAC 96k (approximation)",
            video_reencode("telegram-like-video", 1280, 23, 96),
        ),
        Perturbation(
            "crf35", "video", "compression", "Heavy x264 compression (CRF 35)",
            video_reencode("crf35", 4096, 35, 64),
        ),
        Perturbation("downscale0.5", "video", "geometry", "Downscale x0.5, near-lossless re-encode", video_downscale(0.5)),
    )
}  # fmt: skip


def select(spec: str) -> list[Perturbation]:
    """``default`` | ``all`` | a comma-separated list of names (unknown names are an error)."""
    spec = spec.strip()
    if spec == "all":
        return list(CATALOGUE.values())
    if spec == "default":
        return [p for p in CATALOGUE.values() if p.default]
    names = [n.strip() for n in spec.split(",") if n.strip()]
    unknown = [n for n in names if n not in CATALOGUE]
    if unknown or not names:
        raise ValueError(f"unknown perturbation(s) {unknown or spec!r}; known: {', '.join(CATALOGUE)}")
    return [CATALOGUE[n] for n in names]
