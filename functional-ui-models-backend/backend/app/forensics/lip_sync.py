"""A8. Audio-visual lip-sync check with SyncNet (docs/features/01-detection.md).

Dubbed or lip-synced deepfakes often get the mouth and the voice slightly wrong. SyncNet
(Chung & Zisserman, ACCV 2016 workshops; github.com/joonson/syncnet_python, MIT) embeds 0.2 s of
mouth video and 0.2 s of speech into one space; searching ±15 frames (±0.6 s) for the closest
match gives the **audio-video offset** and a **confidence** (median distance minus the minimum).

This module follows upstream ``SyncNetInstance.evaluate`` step for step, so its numbers mean the
same thing:
* 25 fps, 224x224 BGR face crops as raw 0-255 floats, 5-frame clips;
* MFCCs from ``python_speech_features.mfcc(audio, 16000)`` with its defaults (100 per second,
  13 coefficients) on 16-bit PCM, 20 MFCC frames per 5 video frames;
* ``offset = vshift - argmin(mean distance)``, ``conf = median - min``.
Checked against upstream's published demo result on its own ``example.avi`` (offset 3, confidence
about 10): see ``tests/test_lip_sync.py``.

Differences, deliberately: the face comes from the project's Haar cascade (steady face, median box,
cropped with upstream's 0.4 crop scale) instead of S3FD (no extra 90 MB detector), and only a
``MML_LIP_SYNC_WINDOW_S`` window from the middle of the video is scored (CPU budget).

Findings are display-only and never ``strong``:
* clear match, small offset -> weak evidence the speech belongs to the face;
* clear match at a large offset (> ``MML_LIP_SYNC_MAX_OFFSET`` frames) -> weak evidence of
  dubbing or manipulation (a badly muxed file can do this too, so the summary says so);
* no clear match -> inconclusive (the person may not be the one speaking, or not speaking at all).
Privacy: crops and audio stay in memory for the check; only numbers are kept.
"""

from __future__ import annotations

import hashlib
import math
import os
import pathlib
import threading
from dataclasses import dataclass
from typing import Any

import numpy as np

from app.core.config import settings
from app.forensics.base import EvidenceContext, EvidenceExtractor, ExtractorOutput

FPS = 25.0
SR = 16_000
VSHIFT = 15  # upstream demo default: ±15 frames = ±0.6 s
CROP_SCALE = 0.4  # upstream run_pipeline.py --crop_scale default
BATCH = 20

_lock = threading.Lock()
_model: Any = None


class Skip(Exception):
    """The video doesn't meet the requirements; the message says which, in plain words."""


@dataclass
class SyncResult:
    offset: int  # frames (+ = audio leads, upstream's sign); 1 frame = 40 ms
    confidence: float
    min_dist: float
    windows: int


# ------------------------------------------------------------------ model
def weights_path() -> pathlib.Path:
    return pathlib.Path(settings.weights_dir) / "syncnet" / "syncnet_v2.model"


def load_model() -> Any:
    """SyncNet's network with the pinned weights; once per process (lock-guarded)."""
    global _model
    with _lock:
        if _model is None:
            import torch  # noqa: PLC0415

            from app.detectors.syncnet_net import S  # noqa: PLC0415

            path = weights_path()
            if not path.is_file():
                raise RuntimeError("SyncNet weights are missing: run python -m scripts.download_models --syncnet")
            if settings.syncnet_sha256 and hashlib.sha256(path.read_bytes()).hexdigest() != settings.syncnet_sha256:
                raise RuntimeError("SyncNet weights failed the SHA-256 check; refusing to load.")
            net = S(num_layers_in_fc_layers=1024)
            net.load_state_dict(torch.load(path, map_location="cpu", weights_only=True))
            _model = net.eval()
    return _model


def reset_model() -> None:
    global _model
    with _lock:
        _model = None


# ------------------------------------------------------------------ the core (upstream evaluate)
def mfcc(audio_int16: np.ndarray) -> np.ndarray:
    """(1, 1, 13, T) MFCCs exactly as upstream computes them."""
    import python_speech_features  # noqa: PLC0415

    feats = python_speech_features.mfcc(audio_int16, SR)  # (T, 13), 100 per second
    return np.asarray(feats, dtype=np.float32).T[None, None]


def sync_offset(frames_bgr: np.ndarray, audio_int16: np.ndarray) -> SyncResult:
    """``frames_bgr``: (N, 224, 224, 3) uint8 at 25 fps; ``audio_int16``: 16 kHz mono PCM."""
    import torch  # noqa: PLC0415

    net = load_model()
    im = torch.from_numpy(frames_bgr.astype(np.float32)).permute(3, 0, 1, 2)[None]  # (1, 3, N, 224, 224)
    cc = torch.from_numpy(mfcc(audio_int16))
    min_length = min(frames_bgr.shape[0], math.floor(len(audio_int16) / 640))
    lastframe = min_length - 5
    if lastframe <= 2 * VSHIFT:
        raise Skip("the video is too short for the offset search")
    im_feat, cc_feat = [], []
    with torch.inference_mode():
        for i in range(0, lastframe, BATCH):
            frames = range(i, min(lastframe, i + BATCH))
            im_feat.append(net.forward_lip(torch.cat([im[:, :, f : f + 5] for f in frames], 0)))
            cc_feat.append(net.forward_aud(torch.cat([cc[:, :, :, f * 4 : f * 4 + 20] for f in frames], 0)))
    a, b = torch.cat(im_feat, 0), torch.cat(cc_feat, 0)
    # calc_pdist: each video window against audio windows shifted -vshift..+vshift
    b_pad = torch.nn.functional.pad(b, (0, 0, VSHIFT, VSHIFT))
    win = 2 * VSHIFT + 1
    dists = torch.stack(
        [torch.nn.functional.pairwise_distance(a[[i], :].repeat(win, 1), b_pad[i : i + win, :]) for i in range(len(a))],
        1,
    )
    mdist = dists.mean(1)
    minval, minidx = torch.min(mdist, 0)
    return SyncResult(
        offset=int(VSHIFT - int(minidx)),
        confidence=float(torch.median(mdist) - minval),
        min_dist=float(minval),
        windows=len(a),
    )


# ------------------------------------------------------------------ reading a real upload
def face_crop(frame_bgr: np.ndarray, box: tuple[int, int, int, int]) -> np.ndarray:
    """Upstream's crop around a face box (crop_scale 0.4, extends below the box to the chin)."""
    import cv2  # noqa: PLC0415

    x0, y0, x1, y1 = box
    bs = max(x1 - x0, y1 - y0) / 2
    my, mx = (y0 + y1) / 2, (x0 + x1) / 2
    pad = int(bs * (1 + 2 * CROP_SCALE))
    padded = np.pad(frame_bgr, ((pad, pad), (pad, pad), (0, 0)), mode="constant", constant_values=110)
    my, mx = my + pad, mx + pad
    crop = padded[
        int(my - bs) : int(my + bs * (1 + 2 * CROP_SCALE)),
        int(mx - bs * (1 + CROP_SCALE)) : int(mx + bs * (1 + CROP_SCALE)),
    ]
    return cv2.resize(crop, (224, 224))


def read_window(path: str, detect: Any = None) -> tuple[np.ndarray, np.ndarray]:
    """(face crops at 25 fps, 16-bit audio) for a window from the middle of the video."""
    import cv2  # noqa: PLC0415

    from app.preprocessing.media import extract_audio  # noqa: PLC0415

    if detect is None:
        from PIL import Image  # noqa: PLC0415

        from app.preprocessing.faces import detect_faces  # noqa: PLC0415

        def detect(bgr: np.ndarray) -> tuple[int, int, int, int] | None:
            found = detect_faces(Image.fromarray(bgr[:, :, ::-1]), margin=0.0, max_faces=1)
            return found[0][0] if found else None

    cap = cv2.VideoCapture(path)
    if not cap.isOpened():
        raise Skip("the video could not be read")
    try:
        fps = float(cap.get(cv2.CAP_PROP_FPS) or 0.0)
        total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        duration = total / fps if fps > 0 else 0.0
        if duration < settings.lip_sync_min_seconds:
            raise Skip(f"it needs at least {settings.lip_sync_min_seconds:g} seconds of video")
        window = min(settings.lip_sync_window_s, duration)
        start = (duration - window) / 2
        wanted = [int(round((start + k / FPS) * fps)) for k in range(int(window * FPS))]
        frames, boxes, detections = [], [], 0
        cap.set(cv2.CAP_PROP_POS_FRAMES, wanted[0])
        index, last = wanted[0], None
        for k, target in enumerate(wanted):  # resample to 25 fps by nearest frame
            while index <= target:
                ok, bgr = cap.read()
                if not ok:
                    break
                last, index = bgr, index + 1
            if last is None:
                break
            frames.append(last)
            if k % 10 == 0:
                detections += 1
                box = detect(last)
                if box is not None:
                    boxes.append(box)
    finally:
        cap.release()
    if not boxes or len(boxes) < 0.8 * detections:
        raise Skip("it needs one face visible throughout")
    arr = np.array(boxes, dtype=np.float64)
    centres = (arr[:, :2] + arr[:, 2:]) / 2
    if float(np.max(centres.std(axis=0))) > 0.1 * float(np.median(arr[:, 2] - arr[:, 0])):
        raise Skip("it needs a steady face (the face moves too much)")
    box = tuple(int(v) for v in np.median(arr, axis=0))
    crops = np.stack([face_crop(f, box) for f in frames])  # type: ignore[arg-type]

    wav = f"{path}.lipsync.wav"
    try:
        if not extract_audio(path, wav, settings.video_silence_dbfs):
            raise Skip("the video has no soundtrack")
        import soundfile as sf  # noqa: PLC0415

        audio, sr = sf.read(wav, dtype="int16")
    finally:
        if os.path.exists(wav):
            os.remove(wav)
    a0 = int(start * sr)
    return crops, np.asarray(audio[a0 : a0 + int(window * sr)])


# ------------------------------------------------------------------ extractor
class LipSyncExtractor(EvidenceExtractor):
    name = "lip_sync"
    kind = "lip_sync"
    media_types = ("video",)
    requires = ("cv2", "torch", "python_speech_features")

    def applies(self, ctx: EvidenceContext) -> bool:
        return settings.syncnet_enabled and super().applies(ctx)

    def run(self, ctx: EvidenceContext) -> ExtractorOutput:
        try:
            crops, audio = read_window(ctx.path)
            result = sync_offset(crops, audio)
        except Skip as why:
            return ExtractorOutput(
                evidence=[
                    self.evidence(f"Lip-sync check skipped: {why}.", "none", "neutral", details={"skipped": str(why)})
                ]
            )
        return ExtractorOutput(evidence=[self.judge(result)])

    def judge(self, r: SyncResult) -> Any:
        ms = r.offset * 40
        details = {
            "offset_frames": r.offset,
            "offset_ms": ms,
            "confidence": round(r.confidence, 2),
            "min_dist": round(r.min_dist, 2),
            "windows": r.windows,
            "method": "SyncNet (syncnet_v2)",
        }
        if r.confidence >= settings.lip_sync_conf_ok:
            if abs(r.offset) <= settings.lip_sync_max_offset:
                return self.evidence(
                    f"Lip movements match the speech (offset {ms:+d} ms): a weak sign the voice belongs to this face.",
                    "weak",
                    "real",
                    details=details,
                )
            return self.evidence(
                f"Speech is out of sync with the lips by {abs(ms)} ms: a weak sign of dubbing or manipulation "
                "(a badly muxed file can also do this).",
                "weak",
                "fake",
                details=details,
            )
        return self.evidence(
            "No clear match between lips and speech: inconclusive (the speaker may be off-screen or silent).",
            "none",
            "neutral",
            details=details,
        )
