"""H2 media-parser hardening (docs/features/08-quality-security.md, deliverable 4).

Every ffprobe/ffmpeg run gets ``-max_alloc`` (largest single allocation) and ffmpeg a decoder
thread cap, next to the existing timeouts. These tests prove the caps are *applied and
enforced*, and that an over-limit file fails closed (rejected), never half-processed.
"""

from __future__ import annotations

import shutil
import subprocess

import pytest

from app.core.config import settings
from app.preprocessing import media

needs_ffmpeg = pytest.mark.skipif(not shutil.which("ffmpeg"), reason="ffmpeg not installed")


def test_every_ffmpeg_and_ffprobe_call_carries_the_caps(monkeypatch, tmp_path):
    calls = []

    def spy(cmd, **kwargs):  # type: ignore[no-untyped-def]
        calls.append(cmd)
        assert kwargs.get("timeout"), "every media subprocess needs a timeout"
        return subprocess.CompletedProcess(cmd, 1, b"", b"")

    monkeypatch.setattr(media.subprocess, "run", spy)
    media.probe_json(str(tmp_path / "x"))
    media.extract_audio(str(tmp_path / "x"), str(tmp_path / "y.wav"))
    assert [c[0] for c in calls] == ["ffprobe", "ffmpeg"]
    for cmd in calls:
        i = cmd.index("-max_alloc")
        assert int(cmd[i + 1]) == settings.ffmpeg_max_alloc_mb * 1024 * 1024
        assert "-max_alloc" in cmd[:3]  # a global option: before the input
    assert calls[1][calls[1].index("-threads") + 1] == str(settings.ffmpeg_threads)


@needs_ffmpeg
def test_allocation_cap_is_enforced_and_fails_closed(client, monkeypatch, mp4_bytes):
    """With an absurdly low cap, ffprobe can't open the file: the upload is refused (422)."""
    monkeypatch.setattr(settings, "ffmpeg_max_alloc_mb", 0)  # 0 bytes per allocation
    r = client.post("/api/v1/analyze/video", files={"file": ("v.mp4", mp4_bytes, "video/mp4")})
    assert r.status_code == 422 and r.json() == {"error": "Could not decode the video file."}


@needs_ffmpeg
def test_normal_files_pass_with_the_default_caps(client, mp4_bytes):
    r = client.post("/api/v1/analyze/video", files={"file": ("v.mp4", mp4_bytes, "video/mp4")})
    assert r.status_code == 202
