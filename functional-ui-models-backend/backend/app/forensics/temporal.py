"""A7. Video face tracks and temporal consistency (docs/features/01-detection.md).

Frame-wise scoring pools every face of every sampled frame into one curve. This module
links the face boxes of the sampled frames into **tracks** (one per person, by box
overlap) and measures how each track's score behaves over time:

* ``flicker``: mean |change in P(fake)| between consecutive observations of a track. A
  frame-by-frame face swap can switch on and off between frames, while a smooth trend
  (someone turning towards the camera) keeps it low. It is the only indicator that raises
  evidence.
* ``volatility``: standard deviation of the track's scores. Reported, not judged: a steady
  trend has spread too.
* ``max_jump``: the largest single change. Reported.
* ``box_jitter``: median centre shift between consecutive observations, relative to the
  box diagonal. Reported, never judged: camera motion causes it as well.
* Across tracks: one face scoring far above the others, as when only one face is swapped.

Design decisions

* **Works on scores already computed**, not on the file: no decoding, no model, well under
  a millisecond. So it is not an ``EvidenceExtractor`` (those read the upload under the
  registry's time budget). The video pipeline calls it during ``stage=finalising``, where
  progress holds at 1.0 (CLAUDE.md rule 6).
* **Box overlap only, no identity model.** A face joins the open track whose last box
  overlaps it most (IoU >= ``MML_TRACK_MIN_IOU``), at most one face per track per frame.
  The 24 samples of a long video are seconds apart, so someone who moves far between two
  samples starts a new track. Identity drift needs a face-embedding model, which is the
  documented upgrade after a memory-budget re-check, and is not computed here.
* **Indicators, not probabilities.** Evidence is at most ``weak`` and ``score`` stays
  None. Thresholds sit between the synthetic cases in ``tests/test_temporal.py`` until the
  benchmark (C1) re-sets them on FF++ / Celeb-DF.
* **Privacy.** Boxes, times and scores only: no crops, no pixels.
* Pure Python (no NumPy), so it is importable anywhere, including the API process.
"""

from __future__ import annotations

import statistics
from collections.abc import Sequence
from dataclasses import dataclass, field

from app.core.config import settings
from app.detectors.base import FrameFaces
from app.schemas import Direction, Evidence, FaceTrack, Strength, TrackPoint

Box = tuple[int, int, int, int]


@dataclass(frozen=True)
class Observation:
    time_s: float
    box: Box
    fake_probability: float


@dataclass
class Track:
    observations: list[Observation] = field(default_factory=list)

    @property
    def last_box(self) -> Box:
        return self.observations[-1].box


@dataclass
class TemporalReport:
    tracks: list[FaceTrack]
    evidence: list[Evidence]


# ----------------------------------------------------------------- geometry
def iou(a: Box, b: Box) -> float:
    """Intersection over union of two (x0, y0, x1, y1) boxes; 0 for empty boxes."""
    ix = max(0, min(a[2], b[2]) - max(a[0], b[0]))
    iy = max(0, min(a[3], b[3]) - max(a[1], b[1]))
    inter = ix * iy
    union = _area(a) + _area(b) - inter
    return inter / union if union > 0 else 0.0


def _area(b: Box) -> int:
    return max(0, b[2] - b[0]) * max(0, b[3] - b[1])


def _centre_shift(a: Box, b: Box) -> float:
    """Distance between box centres, relative to the mean box diagonal."""
    ax, ay = (a[0] + a[2]) / 2, (a[1] + a[3]) / 2
    bx, by = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
    diag = (_diagonal(a) + _diagonal(b)) / 2
    return ((ax - bx) ** 2 + (ay - by) ** 2) ** 0.5 / diag if diag > 0 else 0.0


def _diagonal(b: Box) -> float:
    return float(((b[2] - b[0]) ** 2 + (b[3] - b[1]) ** 2) ** 0.5)


# ----------------------------------------------------------------- tracking
def link_tracks(frames: Sequence[FrameFaces], min_iou: float) -> list[Track]:
    """Greedy one-to-one association of each frame's faces with the open tracks.

    Pairs are taken best overlap first, so two people standing close together keep
    their own tracks. A face that overlaps no track enough starts a new one. Tracks stay
    open across frames where the face cropper missed the face (common with Haar).
    """
    tracks: list[Track] = []
    for frame in sorted(frames, key=lambda f: f.time_s):
        pairs = sorted(
            (
                (iou(track.last_box, face.box), ti, fi)
                for ti, track in enumerate(tracks)
                for fi, face in enumerate(frame.faces)
            ),
            reverse=True,
        )
        taken_tracks: set[int] = set()
        taken_faces: set[int] = set()
        for overlap, ti, fi in pairs:
            if overlap < min_iou:
                break  # sorted: every remaining pair overlaps less
            if ti in taken_tracks or fi in taken_faces:
                continue
            taken_tracks.add(ti)
            taken_faces.add(fi)
            tracks[ti].observations.append(_observation(frame, fi))
        for fi in range(len(frame.faces)):
            if fi not in taken_faces:
                tracks.append(Track([_observation(frame, fi)]))
    return tracks


def _observation(frame: FrameFaces, index: int) -> Observation:
    face = frame.faces[index]
    return Observation(time_s=frame.time_s, box=face.box, fake_probability=face.fake_probability)


# ------------------------------------------------------------------ metrics
def _diffs(values: Sequence[float]) -> list[float]:
    return [abs(b - a) for a, b in zip(values, values[1:], strict=False)]


def describe(track: Track, track_id: int) -> FaceTrack:
    """Summary statistics of one track (needs at least two observations)."""
    obs = track.observations
    if len(obs) < 2:
        raise ValueError("a track needs at least two observations to describe change")
    probs = [o.fake_probability for o in obs]
    jumps = _diffs(probs)
    shifts = [_centre_shift(a.box, b.box) for a, b in zip(obs, obs[1:], strict=False)]
    return FaceTrack(
        track_id=track_id,
        frames=len(obs),
        start_s=round(obs[0].time_s, 3),
        end_s=round(obs[-1].time_s, 3),
        mean=round(statistics.fmean(probs), 4),
        max=round(max(probs), 4),
        volatility=round(statistics.pstdev(probs), 4),
        flicker=round(statistics.fmean(jumps), 4),
        max_jump=round(max(jumps), 4),
        box_jitter=round(statistics.median(shifts), 4),
        points=[TrackPoint(time_s=round(o.time_s, 3), fake_probability=round(o.fake_probability, 4)) for o in obs],
    )


def select_tracks(tracks: list[Track], limit: int) -> list[FaceTrack]:
    """Tracks seen at least twice, the ``limit`` longest, numbered 1..n by first appearance.

    A face seen once has no change to measure and is usually a cropper false positive.
    """
    multi = [t for t in tracks if len(t.observations) >= 2]
    longest = sorted(multi, key=lambda t: (-len(t.observations), t.observations[0].time_s))[:limit]
    ordered = sorted(longest, key=lambda t: t.observations[0].time_s)
    return [describe(t, i + 1) for i, t in enumerate(ordered)]


# ----------------------------------------------------------------- evidence
def _pct(p: float) -> str:
    return f"{round(p * 100)}%"


def _evidence(
    source: str, summary: str, strength: Strength, direction: Direction, details: dict[str, object]
) -> Evidence:
    return Evidence(
        kind="temporal", source=source, summary=summary, strength=strength, direction=direction, details=details
    )


def judge(tracks: list[FaceTrack], source: str) -> list[Evidence]:
    """Temporal findings for the tracks long enough to judge (``MML_TEMPORAL_MIN_FRAMES``)."""
    judged = [t for t in tracks if t.frames >= settings.temporal_min_frames]
    if not judged:
        return [
            _evidence(
                source,
                "Too few sampled frames showed the same face to judge consistency over time.",
                "none",
                "neutral",
                {"check": "insufficient", "tracks": len(tracks), "min_frames": settings.temporal_min_frames},
            )
        ]

    found: list[Evidence] = []
    flickering = [t for t in judged if t.flicker >= settings.temporal_flicker_threshold]
    if flickering:
        worst = max(flickering, key=lambda t: t.flicker)
        found.append(
            _evidence(
                source,
                f"Face {worst.track_id}'s score jumps between sampled frames "
                f"(by {round(worst.flicker * 100)} points on average), which frame-by-frame face swaps can cause.",
                "weak",
                "fake",
                {
                    "check": "flicker",
                    "track_id": worst.track_id,
                    "flicker": worst.flicker,
                    "volatility": worst.volatility,
                    "max_jump": worst.max_jump,
                    "tracks_flagged": len(flickering),
                },
            )
        )

    if len(judged) >= 2:
        top = max(judged, key=lambda t: t.mean)
        rest = max((t for t in judged if t is not top), key=lambda t: t.mean)
        if top.mean - rest.mean >= settings.temporal_track_gap:
            found.append(
                _evidence(
                    source,
                    f"Face {top.track_id} scores much higher than the other faces "
                    f"({_pct(top.mean)} vs {_pct(rest.mean)} on average), as when only one face is swapped.",
                    "weak",
                    "fake",
                    {
                        "check": "track_gap",
                        "track_id": top.track_id,
                        "track_mean": top.mean,
                        "next_mean": rest.mean,
                        "tracks": len(judged),
                    },
                )
            )

    if found:
        return found
    return [
        _evidence(
            source,
            "Face scores change smoothly between sampled frames. On its own this doesn't show the video is real.",
            "none",
            "neutral",
            {"check": "steady", "tracks": len(judged)},
        )
    ]


def analyse(frames: Sequence[FrameFaces], model_name: str) -> TemporalReport:
    """Tracks + temporal evidence for a video's scored frames."""
    tracks = select_tracks(link_tracks(frames, settings.track_min_iou), settings.temporal_max_tracks)
    return TemporalReport(tracks=tracks, evidence=judge(tracks, f"face tracks over {model_name}"))
