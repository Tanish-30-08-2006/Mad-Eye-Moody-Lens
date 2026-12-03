"""ffmpeg / ffprobe helpers.

Both binaries run as subprocesses with hard timeouts and no shell, so a
hostile file can at worst burn the timeout, never inject a command.
"""

from __future__ import annotations

import json
import os
import subprocess  # nosec B404 - ffprobe/ffmpeg only, list args, never a shell
from dataclasses import dataclass
from typing import Any

from app.core.logging import get_logger

log = get_logger(__name__)

FFPROBE_TIMEOUT_S = 15
FFMPEG_TIMEOUT_S = 60


@dataclass(frozen=True)
class ProbeResult:
    duration_s: float | None
    has_video: bool
    has_audio: bool
    width: int | None
    height: int | None
    fps: float | None = None  # E8: average frame rate, for the frame-rate-bomb cap


def hardening_args(decoder: bool) -> list[str]:
    """H2: resource caps for one ffprobe/ffmpeg run (with the timeouts, the parser hardening)."""
    from app.core.config import settings  # noqa: PLC0415 - light; avoids an import cycle at module load

    args = ["-max_alloc", str(settings.ffmpeg_max_alloc_mb * 1024 * 1024)]
    if decoder:
        args += ["-threads", str(settings.ffmpeg_threads)]
    return args


def probe_json(path: str) -> dict | None:
    """Raw ffprobe format + streams as a dict; None if it is not readable media.

    Callers must not persist it whole: container tags can carry location, device
    serials or names. Reduce it to derived flags first (app/forensics/container.py).
    """
    cmd = [
        "ffprobe",
        *hardening_args(decoder=False),
        "-v",
        "error",
        "-print_format",
        "json",
        "-show_format",
        "-show_streams",
        path,
    ]
    try:
        # nosec B603: fixed argv, no shell, path is a server-generated temp name, hard timeout
        out = subprocess.run(cmd, capture_output=True, timeout=FFPROBE_TIMEOUT_S, check=False)  # nosec B603
    except (subprocess.TimeoutExpired, FileNotFoundError):
        return None
    if out.returncode != 0:
        return None
    try:
        info = json.loads(out.stdout or b"{}")
    except json.JSONDecodeError:
        return None
    return info if isinstance(info, dict) else None


def probe(path: str) -> ProbeResult | None:
    """Inspect a media container with ffprobe; None if it is not readable media."""
    info = probe_json(path)
    if info is None:
        return None
    streams = info.get("streams", [])
    video = next((s for s in streams if s.get("codec_type") == "video"), None)
    audio = next((s for s in streams if s.get("codec_type") == "audio"), None)
    duration = info.get("format", {}).get("duration")
    return ProbeResult(
        duration_s=float(duration) if duration not in (None, "N/A") else None,
        has_video=video is not None,
        has_audio=audio is not None,
        width=int(video["width"]) if video and video.get("width") else None,
        height=int(video["height"]) if video and video.get("height") else None,
        fps=_rate(video.get("avg_frame_rate") or video.get("r_frame_rate")) if video else None,
    )


def _rate(value: str | None) -> float | None:
    """ffprobe rates are fractions like "30000/1001"; "0/0" means unknown."""
    if not value:
        return None
    try:
        num, _, den = str(value).partition("/")
        rate = float(num) / float(den or 1)
    except (ValueError, ZeroDivisionError):
        return None
    return rate if rate > 0 else None


def is_silent(wav_path: str, threshold_dbfs: float) -> bool:
    """True when the WAV's peak level is below ``threshold_dbfs`` (digital silence).

    A muted soundtrack is not speech: scoring it with the synthetic-speech model gives a
    meaningless probability that can flip a video's max-aggregated verdict. Streamed in
    blocks so a 10-minute track never sits in memory at once.
    """
    import numpy as np  # noqa: PLC0415 – worker-only (the API imports this module for probe())
    import soundfile as sf  # noqa: PLC0415

    limit = 10 ** (threshold_dbfs / 20)
    for block in sf.blocks(wav_path, blocksize=65_536, dtype="float32", always_2d=True):
        if block.size and float(np.max(np.abs(block))) >= limit:
            return False
    return True


def load_audio_16k(path: str, duration: float | None = None) -> Any:
    """Decode any accepted audio upload to 16 kHz mono float32.

    libsndfile (through librosa) reads WAV, FLAC, OGG and MP3 directly, but **not AAC**,
    and ``.m4a`` (iPhone voice memos, WhatsApp voice notes) is AAC in an MP4 box. Before
    this fallback, every M4A upload therefore failed with "Could not decode the audio."
    although the upload form lists M4A. Anything libsndfile can't read now goes through
    ffmpeg (present in every worker image); the temporary WAV is deleted at once.
    Raises ``ValueError`` when neither can decode the file.
    """
    import librosa  # noqa: PLC0415 – worker-only

    try:
        wav, _ = librosa.load(path, sr=16_000, mono=True, duration=duration)
        return wav
    except Exception as exc:  # noqa: BLE001 - soundfile raises many types; fall through to ffmpeg
        log.debug("libsndfile_decode_failed_using_ffmpeg", error=type(exc).__name__)
    tmp = f"{path}.decoded.wav"
    try:
        # min_bytes=44 (a bare WAV header): the 1000-byte "no soundtrack" rule is for videos. With
        # it, a very short M4A failed as "could not decode" instead of "shorter than 0.5 seconds".
        if not extract_audio(path, tmp, min_bytes=44):
            raise ValueError("ffmpeg could not decode the audio")
        wav, _ = librosa.load(tmp, sr=16_000, mono=True, duration=duration)
        return wav
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)


def extract_audio(video_path: str, out_wav: str, silence_dbfs: float | None = None, min_bytes: int = 1000) -> bool:
    """Write a 16 kHz mono WAV of the video's audio track.

    False if there is none, or (when ``silence_dbfs`` is given) if it is digital silence.
    """
    cmd = [
        "ffmpeg",
        *hardening_args(decoder=True),
        "-y",
        "-loglevel",
        "error",
        "-i",
        video_path,
        "-vn",
        "-ac",
        "1",
        "-ar",
        "16000",
        out_wav,
    ]
    try:
        result = subprocess.run(cmd, capture_output=True, timeout=FFMPEG_TIMEOUT_S, check=False)  # nosec B603
    except subprocess.TimeoutExpired:
        return False
    if not (result.returncode == 0 and os.path.exists(out_wav) and os.path.getsize(out_wav) > min_bytes):
        return False
    return silence_dbfs is None or not is_silent(out_wav, silence_dbfs)
