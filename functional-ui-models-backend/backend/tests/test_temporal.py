"""A7: face tracks and temporal consistency (app/forensics/temporal.py).

Unit cases build ``FrameFaces`` directly (the Haar cropper never fires on synthetic
shapes); the API cases replace the stub video detector's frames. The synthetic cases
here are what the placeholder thresholds in config.py sit between:

* smooth sine trend (the video stub): flicker ~0.06, judged steady;
* on/off swap (0.2 / 0.8 alternating): flicker 0.6, flagged;
* two faces, 0.8 vs 0.2 on average: a track gap of 0.6, flagged.
"""

from __future__ import annotations

import math

import pytest
from pydantic import ValidationError

from app.core.config import Settings, settings
from app.detectors.base import DetectionResult, FaceScore, FrameFaces, SegmentScore, VideoAnalysis
from app.detectors.registry import get_registry
from app.forensics import temporal
from app.services.explain_text import MAX_CHARS, build_summary


def face(x: int, y: int, p: float, size: int = 100) -> FaceScore:
    return FaceScore(box=(x, y, x + size, y + size), fake_probability=p)


def frames_of(*per_frame: list[FaceScore], step: float = 0.5) -> list[FrameFaces]:
    return [FrameFaces(time_s=i * step, faces=faces) for i, faces in enumerate(per_frame)]


def two_people(n: int = 10, left_p=lambda i: 0.2, right_p=lambda i: 0.2) -> list[FrameFaces]:  # noqa: ANN001
    """Two faces drifting right by 5 px per frame, 300 px apart."""
    return frames_of(*[[face(10 + 5 * i, 50, left_p(i)), face(310 + 5 * i, 50, right_p(i))] for i in range(n)])


# ---------------------------------------------------------------- geometry
@pytest.mark.parametrize(
    ("a", "b", "expected"),
    [
        ((0, 0, 10, 10), (0, 0, 10, 10), 1.0),
        ((0, 0, 10, 10), (5, 0, 15, 10), 50 / 150),
        ((0, 0, 10, 10), (20, 20, 30, 30), 0.0),
        ((0, 0, 0, 0), (0, 0, 0, 0), 0.0),  # empty boxes never divide by zero
    ],
)
def test_iou(a, b, expected):
    assert temporal.iou(a, b) == pytest.approx(expected)


# ---------------------------------------------------------------- tracking
def test_two_moving_faces_give_two_tracks():
    tracks = temporal.link_tracks(two_people(), min_iou=0.3)
    assert [len(t.observations) for t in tracks] == [10, 10]
    # Each track stays on its own side of the frame.
    assert all(o.box[0] < 200 for o in tracks[0].observations)
    assert all(o.box[0] > 200 for o in tracks[1].observations)


def test_closest_overlap_wins_when_faces_are_near():
    # Second frame lists the faces in the opposite order; best overlap first keeps identities.
    frames = frames_of([face(0, 0, 0.1), face(60, 0, 0.9)], [face(65, 0, 0.9), face(5, 0, 0.1)])
    tracks = temporal.link_tracks(frames, min_iou=0.3)
    assert [[o.fake_probability for o in t.observations] for t in tracks] == [[0.1, 0.1], [0.9, 0.9]]


def test_a_missed_detection_keeps_the_track_open():
    frames = frames_of([face(0, 0, 0.3)], [], [face(4, 0, 0.3)])
    assert [len(t.observations) for t in temporal.link_tracks(frames, min_iou=0.3)] == [2]


def test_a_face_that_jumps_far_starts_a_new_track():
    frames = frames_of([face(0, 0, 0.3)], [face(400, 0, 0.3)])
    assert len(temporal.link_tracks(frames, min_iou=0.3)) == 2


def test_selection_drops_singletons_caps_and_numbers_by_first_appearance():
    long_late = [face(500, 0, 0.5) for _ in range(6)]
    frames = frames_of(
        [face(0, 0, 0.2), face(900, 900, 0.9)],  # the second face is seen once: dropped
        [face(0, 0, 0.2), long_late[0]],
        *[[f] for f in long_late[1:]],
    )
    tracks = temporal.select_tracks(temporal.link_tracks(frames, 0.3), limit=8)
    assert [(t.track_id, t.frames, t.start_s) for t in tracks] == [(1, 2, 0.0), (2, 6, 0.5)]
    capped = temporal.select_tracks(temporal.link_tracks(frames, 0.3), limit=1)
    assert [(t.track_id, t.frames) for t in capped] == [(1, 6)]  # the longest is kept


# ----------------------------------------------------------------- metrics
def test_statistics_of_a_track():
    frames = frames_of(*[[face(0, 0, p)] for p in (0.2, 0.8, 0.2, 0.8)])
    (t,) = temporal.select_tracks(temporal.link_tracks(frames, 0.3), limit=8)
    assert t.mean == 0.5 and t.max == 0.8
    assert t.flicker == pytest.approx(0.6) and t.max_jump == pytest.approx(0.6)
    assert t.volatility == pytest.approx(0.3)
    assert t.box_jitter == 0.0
    assert [p.time_s for p in t.points] == [0.0, 0.5, 1.0, 1.5]


def test_describe_needs_change_to_measure():
    with pytest.raises(ValueError, match="two observations"):
        temporal.describe(temporal.Track([temporal.Observation(0.0, (0, 0, 1, 1), 0.5)]), 1)


# ---------------------------------------------------------------- evidence
def _report(frames: list[FrameFaces]) -> temporal.TemporalReport:
    return temporal.analyse(frames, "face-model")


def test_smooth_trend_is_steady_not_reassuring():
    frames = frames_of(*[[face(0, 0, round(0.5 + 0.3 * math.sin(k / 3), 4))] for k in range(24)])
    report = _report(frames)
    assert report.tracks[0].flicker < settings.temporal_flicker_threshold
    (ev,) = report.evidence
    assert (ev.kind, ev.strength, ev.direction, ev.details["check"]) == ("temporal", "none", "neutral", "steady")
    assert "doesn't show the video is real" in ev.summary


def test_on_off_swap_flickers():
    report = _report(frames_of(*[[face(0, 0, 0.8 if k % 2 else 0.2)] for k in range(8)]))
    (ev,) = report.evidence
    assert (ev.strength, ev.direction, ev.details["check"], ev.details["track_id"]) == ("weak", "fake", "flicker", 1)
    assert ev.score is None  # an indicator, never a probability


def test_one_face_far_above_the_others():
    report = _report(two_people(left_p=lambda i: 0.2, right_p=lambda i: 0.8))
    (ev,) = report.evidence
    assert ev.details["check"] == "track_gap" and ev.details["track_id"] == 2
    assert "80% vs 20%" in ev.summary


def test_short_tracks_are_listed_but_not_judged():
    report = _report(frames_of(*[[face(0, 0, 0.8 if k % 2 else 0.2)] for k in range(3)]))
    assert len(report.tracks) == 1
    (ev,) = report.evidence
    assert (ev.strength, ev.details["check"]) == ("none", "insufficient")


def test_no_faces_in_frames():
    report = _report([])
    assert report.tracks == [] and report.evidence[0].details["check"] == "insufficient"


def test_summary_lines_are_short_plain_and_templated():
    flicker = _report(frames_of(*[[face(0, 0, 0.8 if k % 2 else 0.2)] for k in range(8)])).evidence
    gap = _report(two_people(left_p=lambda i: 0.2, right_p=lambda i: 0.8)).evidence
    steady = _report(frames_of(*[[face(0, 0, 0.5)] for _ in range(8)])).evidence
    items = build_summary("video", "uncertain", [], flicker + gap + steady)
    assert [i.id for i in items] == ["temporal.flicker", "temporal.one_face"]  # "steady" is no reassurance
    assert all(len(i.text) <= MAX_CHARS and "_" not in i.text for i in items)
    assert all(len(e.summary) <= MAX_CHARS for e in flicker + gap + steady)


# -------------------------------------------------------------- settings
@pytest.mark.parametrize(
    "env",
    [
        {"MML_TRACK_MIN_IOU": "0"},
        {"MML_TEMPORAL_FLICKER_THRESHOLD": "1.5"},
        {"MML_TEMPORAL_TRACK_GAP": "-0.1"},
        {"MML_TEMPORAL_MIN_FRAMES": "1"},
    ],
)
def test_settings_refuse_meaningless_thresholds(monkeypatch, env):
    for k, v in env.items():
        monkeypatch.setenv(k, v)
    with pytest.raises(ValidationError):
        Settings()


# --------------------------------------------------------------- the API
def _fake_video(frames: list[FrameFaces]):  # noqa: ANN202
    def analyse(path, progress=None, cancelled=None):  # noqa: ANN001, ANN202
        segs = [SegmentScore(f.time_s, f.time_s + 0.04, f.max_probability) for f in frames]
        if progress:
            progress(1.0)
        probs = [s.fake_probability for s in segs]
        extra = {
            "frames_sampled": len(frames),
            "frames_with_face": len(frames),
            "max_frame_probability": max(probs),
            "fraction_flagged": sum(p >= 0.5 for p in probs) / len(probs),
        }
        return VideoAnalysis(DetectionResult(sum(probs) / len(probs), "stub-face", segs, extra), frames)

    return analyse


def _run_video(client, mp4_bytes) -> dict:  # noqa: ANN001
    job = client.post("/api/v1/analyze/video", files={"file": ("v.mp4", mp4_bytes, "video/mp4")}).json()
    done = client.get(f"/api/v1/jobs/{job['job_id']}").json()
    assert done["status"] == "done", done
    return done["result"]


def test_video_result_lists_tracks(client, mp4_bytes):
    res = _run_video(client, mp4_bytes)
    (track,) = res["details"]["tracks"]  # the stub keeps one face in the same place
    assert track["track_id"] == 1 and track["frames"] == settings.video_frames
    assert len(track["points"]) == settings.video_frames
    assert set(track) == {
        "track_id", "frames", "start_s", "end_s", "mean", "max", "volatility", "flicker", "max_jump", "box_jitter",
        "points",
    }  # fmt: skip
    (ev,) = [e for e in res["evidence"] if e["kind"] == "temporal"]
    assert ev["details"]["check"] == "steady"
    # Stored with the row, so a re-fetch shows the same tracks.
    assert client.get(f"/api/v1/analyses/{res['analysis_id']}").json()["details"]["tracks"] == res["details"]["tracks"]


def test_video_with_one_swapped_face(client, mp4_bytes, monkeypatch):
    frames = two_people(n=8, left_p=lambda i: 0.15, right_p=lambda i: 0.9 if i % 2 else 0.3)
    monkeypatch.setattr(get_registry()["video"], "analyse", _fake_video(frames))
    res = _run_video(client, mp4_bytes)
    assert [t["frames"] for t in res["details"]["tracks"]] == [8, 8]
    checks = {e["details"]["check"] for e in res["evidence"] if e["kind"] == "temporal"}
    assert checks == {"flicker", "track_gap"}
    ids = [i["id"] for i in res["summary"]]
    assert "temporal.flicker" in ids and "temporal.one_face" in ids
    # Temporal evidence is display-only: the verdict still comes from the scores.
    assert res["fake_probability"] == max(s["fake_probability"] for s in res["scores"])


def test_temporal_can_be_switched_off(client, mp4_bytes, monkeypatch):
    monkeypatch.setattr(settings, "temporal_enabled", False)
    res = _run_video(client, mp4_bytes)
    assert "tracks" not in res["details"]
    assert not [e for e in res["evidence"] if e["kind"] == "temporal"]


def test_a_temporal_failure_never_fails_the_video(client, mp4_bytes, monkeypatch):
    def boom(*_a, **_k):  # noqa: ANN002, ANN003, ANN202
        raise RuntimeError("bug")

    monkeypatch.setattr(temporal, "analyse", boom)
    res = _run_video(client, mp4_bytes)
    assert "temporal" in res["details"]["evidence_skipped"]
    assert "tracks" not in res["details"]
