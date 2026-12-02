"""E8 abuse protection (docs/features/05-platform.md).

* load shedding: past MML_ANON_VIDEO_SHED_FRACTION of the queue cap, anonymous video gets 503
  + Retry-After, while API-key clients and image/audio keep working up to the hard cap;
* decompression bombs: a tiny file that decodes to a huge image is refused (422), a normal
  photo of the same size and a small flat screenshot are not;
* frame-rate bombs: video above MML_MAX_VIDEO_FPS is refused (422);
* the Reddit host brain's call (no ``anonymous`` flag) is never shed.
"""

from __future__ import annotations

import io

import numpy as np
import pytest
from PIL import Image

from app.core.config import settings
from app.preprocessing.media import _rate
from app.services import dispatch
from tests.conftest import png_bytes

KEY = "test-key-0123456789"


def _fill_queue(r, queue: str, n: int) -> None:
    for _ in range(n):
        r.rpush(queue, "x")


@pytest.fixture
def keyed(monkeypatch):
    monkeypatch.setattr(settings, "api_keys", [KEY])
    return {"X-API-Key": KEY}


def test_anonymous_video_is_shed_first(client, infra, keyed, mp4_bytes):
    _fill_queue(infra, dispatch.VIDEO, int(0.6 * settings.max_queue_depth))
    files = {"file": ("v.mp4", mp4_bytes, "video/mp4")}

    r = client.post("/api/v1/analyze/video", files=files)
    assert r.status_code == 503 and r.headers["retry-after"] == "60"
    assert r.json()["error"].startswith("The server is busy with other videos")

    ok = client.post("/api/v1/analyze/video", files=files, headers=keyed)
    assert ok.status_code == 202  # keyed clients keep going

    img = client.post("/api/v1/analyze/image", files={"file": ("a.png", png_bytes(), "image/png")})
    assert img.status_code == 200  # the fast queue isn't shed


def test_below_the_threshold_nobody_is_shed(client, infra, mp4_bytes):
    _fill_queue(infra, dispatch.VIDEO, int(0.6 * settings.max_queue_depth) - 1)
    r = client.post("/api/v1/analyze/video", files={"file": ("v.mp4", mp4_bytes, "video/mp4")})
    assert r.status_code == 202


def test_hard_cap_still_applies_to_keyed_clients(client, infra, keyed, mp4_bytes):
    _fill_queue(infra, dispatch.VIDEO, settings.max_queue_depth)
    r = client.post("/api/v1/analyze/video", files={"file": ("v.mp4", mp4_bytes, "video/mp4")}, headers=keyed)
    assert r.status_code == 503 and "busy" in r.json()["error"]


def test_shedding_can_be_disabled(client, infra, monkeypatch, mp4_bytes):
    monkeypatch.setattr(settings, "anon_video_shed_fraction", 1.0)
    _fill_queue(infra, dispatch.VIDEO, settings.max_queue_depth - 1)
    assert client.post("/api/v1/analyze/video", files={"file": ("v.mp4", mp4_bytes, "video/mp4")}).status_code == 202


def test_internal_callers_are_not_shed(workers_up, infra):
    _fill_queue(infra, dispatch.VIDEO, settings.max_queue_depth - 1)
    dispatch.ensure_capacity(dispatch.VIDEO)  # Reddit host brain: no anonymous flag -> no 503
    with pytest.raises(Exception, match="busy"):
        dispatch.ensure_capacity(dispatch.VIDEO, anonymous=True)


# ------------------------------------------------------- decompression bombs
def _png(img: Image.Image) -> bytes:
    buf = io.BytesIO()
    img.save(buf, "PNG", optimize=True)
    return buf.getvalue()


@pytest.fixture
def small_bomb_threshold(monkeypatch):
    # 1 MB instead of 32 MB keeps the fixtures small; the rule is the same.
    monkeypatch.setattr(settings, "bomb_min_raw_mb", 1)


@pytest.mark.usefixtures("small_bomb_threshold")
def test_one_bit_bomb_is_refused(client):
    # 1-bit PNG: 8 pixels per byte before deflate, so 1.4 MP fits in a few hundred bytes but
    # decodes to 4.3 MB of RGB (the pipeline converts every image to RGB).
    bomb = _png(Image.new("1", (1200, 1200), 0))
    assert 1200 * 1200 * 3 / len(bomb) > settings.max_decompression_ratio
    r = client.post("/api/v1/analyze/image", files={"file": ("b.png", bomb, "image/png")})
    assert r.status_code == 422 and r.json()["error"] == (
        "The image is compressed in an unusual way and can't be checked safely."
    )


@pytest.mark.usefixtures("small_bomb_threshold")
def test_flat_rgb_and_normal_photos_pass(client):
    # Deflate tops out near 1032:1, so a flat RGB image stays under the 2000:1 limit.
    flat = _png(Image.new("RGB", (1200, 1200), (10, 10, 10)))
    assert 1200 * 1200 * 3 / len(flat) < settings.max_decompression_ratio
    noise = np.random.default_rng(0).integers(0, 255, (1200, 1200, 3), dtype=np.uint8)
    for name, data in (("flat.png", flat), ("photo.png", _png(Image.fromarray(noise)))):
        r = client.post("/api/v1/analyze/image", files={"file": (name, data, "image/png")})
        assert r.status_code == 200, name


def test_small_images_are_never_refused(client):
    # Default threshold (32 MB decoded): even a 1-bit 1080p image (6 MB as RGB) passes.
    small = _png(Image.new("1", (1920, 1080), 1))
    assert 1920 * 1080 * 3 / len(small) > settings.max_decompression_ratio
    r = client.post("/api/v1/analyze/image", files={"file": ("s.png", small, "image/png")})
    assert r.status_code == 200


# ------------------------------------------------------- frame-rate bombs
def test_video_above_the_fps_cap_is_refused(client, monkeypatch, mp4_bytes):
    monkeypatch.setattr(settings, "max_video_fps", 10.0)  # the fixture clip is 12 fps
    r = client.post("/api/v1/analyze/video", files={"file": ("v.mp4", mp4_bytes, "video/mp4")})
    assert r.status_code == 422 and r.json()["error"] == "Video frame rate above 10 fps is not supported."


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        ("30000/1001", pytest.approx(29.97, abs=0.01)),
        ("25/1", 25.0),
        ("12", 12.0),
        ("0/0", None),
        ("", None),
        ("x/y", None),
    ],
)
def test_rate_parsing(value, expected):
    assert _rate(value) == expected
