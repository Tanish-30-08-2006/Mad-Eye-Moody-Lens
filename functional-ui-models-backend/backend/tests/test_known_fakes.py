"""E5 known-fake matching: PDQ format, robustness, extractor, video frames, operator script, privacy."""

from __future__ import annotations

import io
import re
import shutil
import subprocess
import uuid
from datetime import UTC, datetime

import numpy as np
import pytest
from PIL import Image
from sqlalchemy import inspect, text

from app.core.config import settings
from app.db.models import KnownFake
from app.db.session import session_scope
from app.detectors.registry import get_registry
from app.forensics.base import EvidenceContext
from app.services import known_fakes
from tests.media_fixtures import ffmpeg_mp4, jpeg_roundtrip, texture

pdqhash = pytest.importorskip("pdqhash")
from app.forensics.known_match import KnownMatchExtractor, hashes_for_entry, pdq, video_frame_hashes  # noqa: E402

needs_ffmpeg = pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="ffmpeg not installed")


@pytest.fixture(autouse=True)
def fresh_index():
    known_fakes.invalidate()
    yield
    known_fakes.invalidate()


def _png(img: Image.Image) -> bytes:
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return buf.getvalue()


def variant(img: Image.Image) -> Image.Image:
    """A re-shared copy: resized to 70 %, then JPEG q70 (what a chat app does)."""
    w, h = img.size
    return jpeg_roundtrip(img.resize((int(w * 0.7), int(h * 0.7)), Image.Resampling.LANCZOS), 70)


# ------------------------------------------------------------------ format
def test_hex_format_round_trips_in_metas_word_order():
    bits = np.zeros(256, dtype=np.uint8)
    bits[255] = 1  # the highest bit lives in the first hex digit
    assert known_fakes.bits_to_hex(bits) == "8" + "0" * 63
    bits = np.random.default_rng(0).integers(0, 2, 256).astype(np.uint8)
    assert (known_fakes.hex_to_bits(known_fakes.bits_to_hex(bits)) == bits).all()
    for bad in ("", "g" * 64, "a" * 63, "a" * 65):
        with pytest.raises(ValueError):
            known_fakes.hex_to_bits(bad)


def test_hamming_counts_differing_bits():
    a = known_fakes.hex_to_bytes("0" * 64)
    m = np.stack([known_fakes.hex_to_bytes(h) for h in ("0" * 64, "f" + "0" * 63, "f" * 64)])
    assert known_fakes.hamming(a, m).tolist() == [0, 4, 256]
    assert known_fakes.hamming(a, np.zeros((0, 32), dtype=np.uint8)).size == 0


# ------------------------------------------------------------------ PDQ behaviour
def test_pdq_survives_resharing_and_tells_different_media_apart():
    original = texture(256, seed=1, noise=8)
    h0, q0 = pdq(original)
    h1, _ = pdq(variant(original))
    h2, _ = pdq(texture(256, seed=99, noise=8))
    d = lambda a, b: int(known_fakes.hamming(known_fakes.hex_to_bytes(a), known_fakes.hex_to_bytes(b)[None, :])[0])  # noqa: E731
    assert q0 >= settings.known_match_min_quality
    assert d(h0, h1) <= settings.known_match_threshold < d(h0, h2)


def test_flat_media_has_too_little_detail():
    _, quality = pdq(Image.new("RGB", (128, 128), (120, 120, 120)))
    assert quality < settings.known_match_min_quality


# ------------------------------------------------------------------ extractor
def _ctx(img: Image.Image, tmp_path) -> EvidenceContext:  # noqa: ANN001
    path = tmp_path / "q.png"
    img.save(path)
    return EvidenceContext(path=str(path), media_type="image", image=img)


def test_extractor_image(tmp_path):
    ex = KnownMatchExtractor()
    original = texture(256, seed=1, noise=8)
    assert ex.run(_ctx(variant(original), tmp_path)).evidence == []  # empty list: nothing to say

    h, _ = pdq(original)
    entry = known_fakes.add([h], "image", "Viral flood photo", "import")
    (match,) = ex.run(_ctx(variant(original), tmp_path)).evidence
    assert (match.kind, match.strength, match.direction) == ("known_match", "strong", "fake")
    assert match.summary == "This image matches media previously confirmed as manipulated."
    assert match.details["known_fake"] == entry["fake_id"][:8] and match.details["label"] == "Viral flood photo"
    assert match.details["distance"] <= match.details["threshold"] == settings.known_match_threshold

    (none,) = ex.run(_ctx(texture(256, seed=7, noise=8), tmp_path)).evidence
    assert (none.strength, none.direction) == ("none", "neutral") and "proves nothing" in none.summary
    (flat,) = ex.run(_ctx(Image.new("RGB", (128, 128), (90, 90, 90)), tmp_path)).evidence
    assert flat.summary == "Too little detail to compare with known fakes."

    known_fakes.remove(entry["fake_id"])
    assert ex.run(_ctx(variant(original), tmp_path)).evidence == []  # removed entries never match


@needs_ffmpeg
def test_extractor_video_needs_several_matching_frames(tmp_path):
    pytest.importorskip("cv2")
    original = ffmpeg_mp4(str(tmp_path / "fake.mp4"), seconds=3.0)
    hashes = hashes_for_entry(original, "video")
    assert 3 <= len(hashes) <= settings.known_fakes_max_hashes
    known_fakes.add(hashes, "video", "Viral clip", "upload")

    reshared = str(tmp_path / "reshared.mp4")
    ffmpeg_mp4(reshared, seconds=3.0, extra=["-crf", "35", "-vf", "scale=128:96"])
    ctx = EvidenceContext(path=reshared, media_type="video")
    (match,) = KnownMatchExtractor().run(ctx).evidence
    assert match.strength == "strong" and match.details["frames_matched"] >= settings.known_match_video_min_frames
    assert match.summary.startswith("Frames of this video match")

    other = str(tmp_path / "other.mp4")
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "mandelbrot=size=160x120:rate=10",
         "-t", "3", "-c:v", "libx264", "-pix_fmt", "yuv420p", other],
        check=True,
    )  # fmt: skip
    (none,) = KnownMatchExtractor().run(EvidenceContext(path=other, media_type="video")).evidence
    assert none.strength == "none"
    assert len(video_frame_hashes(other, 4)) == 4


def test_index_reloads_after_the_refresh_interval(monkeypatch):
    assert known_fakes.get_index().empty
    with session_scope() as s:  # written behind the cache's back (another API process)
        s.add(KnownFake(id=uuid.uuid4(), media_type="image", hashes=["0" * 64], label="x",
                        source="import", created_at=datetime.now(UTC)))  # fmt: skip
    assert known_fakes.get_index().empty  # still cached
    monkeypatch.setattr(settings, "known_fakes_refresh_s", 0)
    assert known_fakes.get_index().entries == 1


# ------------------------------------------------------------------ the analysis path
def test_an_upload_that_matches_gets_the_finding_and_can_drive_the_verdict(client, monkeypatch):
    original = texture(256, seed=3, noise=8)
    known_fakes.add([pdq(original)[0]], "image", "Known fake", "import")
    reg = get_registry()
    monkeypatch.setattr(reg["image"], "p", 0.1)  # the classifier would call this copy authentic
    monkeypatch.setattr(reg["face"], "faces", False)
    files = {"file": ("copy.png", _png(variant(original)), "image/png")}

    body = client.post("/api/v1/analyze/image", files=files).json()
    assert body["verdict"] == "likely_real"  # display policy: shown, not decisive
    assert any(e["kind"] == "known_match" and e["strength"] == "strong" for e in body["evidence"])

    monkeypatch.setattr(settings, "evidence_policy", "provenance_override")
    monkeypatch.setattr(settings, "result_cache_enabled", False)
    body = client.post("/api/v1/analyze/image", files=files).json()
    assert body["verdict"] == "likely_fake"


def test_upload_hashes_are_never_stored(client):
    known_fakes.add(["f" * 64], "image", "unrelated", "import")
    img = texture(256, seed=11, noise=8)
    client.post("/api/v1/analyze/image", files={"file": ("u.png", _png(img), "image/png")})
    upload_hash = pdq(img)[0]
    with session_scope() as s:
        for table in inspect(s.get_bind()).get_table_names():
            for row in s.execute(text(f'SELECT * FROM "{table}"')):  # noqa: S608 - names from the schema
                assert upload_hash not in repr(row), table
        assert s.execute(text("SELECT COUNT(*) FROM known_fakes")).scalar() == 1
    from app.core.redis import get_redis

    r = get_redis()
    assert all(upload_hash.encode() not in (r.dump(k) or b"") for k in r.keys("*"))


# ------------------------------------------------------------------ operator script
def test_operator_script_adds_lists_and_removes(client, tmp_path, capsys, store_root):
    from scripts.known_fakes import main

    assert main(["import", "--label", "dup", "A" * 64, "a" * 64]) == 0
    assert "1 hashes" in capsys.readouterr().out  # normalised and de-duplicated
    assert main(["import", "--label", "x", "xyz"]) == 1
    assert capsys.readouterr().err.strip() == "Each hash must be 64 hexadecimal characters (a PDQ hash)."

    fake = tmp_path / "fake.png"
    fake.write_bytes(_png(texture(256, seed=5, noise=8)))
    assert main(["add-file", "--label", "confirmed", str(fake)]) == 0
    assert not any(p.is_file() for p in store_root.rglob("*"))  # the confirmed fake itself is not kept

    flat = tmp_path / "flat.png"
    flat.write_bytes(_png(Image.new("RGB", (128, 128), (128, 128, 128))))
    capsys.readouterr()
    assert main(["add-file", "--label", "flat", str(flat)]) == 1
    assert capsys.readouterr().err.strip() == "This file has too little detail to fingerprint reliably."
    assert main(["add-file", "--label", "gone", str(tmp_path / "missing.png")]) == 1

    entries = known_fakes.list_entries()
    assert [e["label"] for e in entries] == ["confirmed", "dup"]
    assert all(not re.search(r"[0-9a-f]{64}", str(e)) for e in entries)  # hashes are never shown
    assert main(["remove", entries[1]["fake_id"]]) == 0
    assert known_fakes.get_index().entries == 1
    assert main(["list"]) == 0
    out = capsys.readouterr().out
    assert "removed" in out and "active" in out


def test_the_list_has_no_http_routes(client):
    for path in ("/api/v1/admin/known-fakes", "/api/v1/admin/overview", "/api/v1/me/keys"):
        assert client.get(path).status_code == 404
