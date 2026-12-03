"""A3 classical forensics + A4 metadata/container extractors (docs/features/01-detection.md).

Synthetic fixtures (tests/media_fixtures.py) with known ground truth:
* copy-move style splice -> ELA ratio above the threshold, hotspot inside the box;
* a region with stronger noise -> noise-residual inconsistency;
* a period-8 checkerboard -> a spectrum peak at +/- 1/8 cycles per pixel;
* double vs single JPEG -> the double-compression score separates them;
* PNG with Stable Diffusion WebUI parameters -> strong evidence, prompt text absent.
Plus a Hypothesis property test: every grid is finite, the right shape and deterministic.
"""

from __future__ import annotations

import json
import shutil

import numpy as np
import pytest
from hypothesis import given
from hypothesis import settings as hsettings
from hypothesis import strategies as st
from PIL import Image

from app.core.config import settings
from app.forensics import registry
from app.forensics.base import EvidenceContext, EvidenceExtractor, ExtractorOutput
from app.forensics.ela import ElaExtractor
from app.forensics.grids import block_reduce, hotspot, inconsistency, normalise
from app.forensics.jpeg import JpegExtractor, estimate_quality, ijg_table
from app.forensics.metadata import MetadataExtractor
from app.forensics.noise_residual import NoiseResidualExtractor
from app.forensics.spectrum import SpectrumExtractor
from tests.media_fixtures import (
    SPLICE_BOX,
    jpeg_bytes,
    jpeg_roundtrip,
    noisy_region,
    periodic,
    png_bytes,
    spliced,
    texture,
    with_exif,
)


def ctx_for(img: Image.Image, path: str = "unused") -> EvidenceContext:
    return EvidenceContext(path=path, media_type="image", image=img)


def write(tmp_path, name: str, data: bytes) -> str:
    p = tmp_path / name
    p.write_bytes(data)
    return str(p)


# ---------------------------------------------------------------------- A3: ELA
def test_ela_flags_splice_and_localises_it():
    clean, splice = spliced()
    ex = ElaExtractor()
    c = ex.run(ctx_for(clean)).evidence[0]
    s_out = ex.run(ctx_for(splice))
    s = s_out.evidence[0]
    assert c.strength == "none" and c.details["ratio"] < settings.ela_ratio_threshold
    assert s.strength == "weak" and s.direction == "fake" and s.details["ratio"] >= settings.ela_ratio_threshold
    lo, hi = SPLICE_BOX[0] / 512, SPLICE_BOX[1] / 512
    assert lo <= s.details["hotspot"]["x"] <= hi and lo <= s.details["hotspot"]["y"] <= hi
    layer = s_out.layers[0]
    assert layer.kind == "ela" and layer.rows == layer.cols == settings.forensics_grid and layer.spatial


def test_ela_flat_image_is_inconclusive():
    out = ElaExtractor().run(ctx_for(Image.new("RGB", (300, 300), (40, 90, 160))))
    assert out.evidence[0].strength == "none" and "inconclusive" in out.evidence[0].summary


# -------------------------------------------------------------- A3: noise residual
def test_noise_residual_flags_inconsistent_region():
    ex = NoiseResidualExtractor()
    clean = ex.run(ctx_for(jpeg_roundtrip(texture(), 70))).evidence[0]
    noisy = ex.run(ctx_for(noisy_region())).evidence[0]
    assert clean.strength == "none"
    assert noisy.strength == "weak" and noisy.direction == "fake"
    assert noisy.details["ratio"] > 2 * clean.details["ratio"]


# ------------------------------------------------------------------- A3: spectrum
@pytest.mark.parametrize("period", [4, 8])
def test_spectrum_finds_periodic_trace_at_expected_frequency(period):
    out = SpectrumExtractor().run(ctx_for(periodic(period=period)))
    ev = out.evidence[0]
    assert ev.strength == "weak" and ev.direction == "fake"
    fx, fy = ev.details["peak_frequency"]
    assert abs(abs(fx) - 1 / period) < 0.01 and abs(abs(fy) - 1 / period) < 0.01
    assert out.layers[0].spatial is False and len(ev.details["radial_profile"]) == 64


def test_spectrum_clean_and_tiny_images():
    assert SpectrumExtractor().run(ctx_for(texture())).evidence[0].strength == "none"
    assert SpectrumExtractor().run(ctx_for(Image.new("RGB", (32, 32)))).evidence == []


# ----------------------------------------------------------------------- A3: JPEG
@pytest.mark.parametrize("quality", [10, 30, 45, 49, 50, 70, 95])
def test_libjpeg_files_read_as_standard_tables(quality):
    """Regression: below q50 the scale must use integer division, as libjpeg does."""
    import io

    buf = io.BytesIO()
    texture(64).save(buf, "JPEG", quality=quality)
    buf.seek(0)
    with Image.open(buf) as im:
        table = list(im.quantization[0])
    assert estimate_quality(table) == {"tables": "standard", "quality": quality}


def test_ijg_tables_round_trip():
    for q in (30, 50, 75, 90, 95):
        assert estimate_quality(ijg_table(q)) == {"tables": "standard", "quality": q}
    custom = [v + 1 for v in ijg_table(80)]
    assert estimate_quality(custom)["tables"] == "custom"


def test_double_compression_separates_single_from_double(tmp_path):
    img = texture(seed=9)
    single = write(tmp_path, "s.jpg", jpeg_bytes(img, 90))
    double = write(tmp_path, "d.jpg", jpeg_bytes(jpeg_roundtrip(img, 60), 90))
    s = JpegExtractor().run(EvidenceContext(path=single, media_type="image"))
    d = JpegExtractor().run(EvidenceContext(path=double, media_type="image"))
    assert s.details["jpeg"]["double_compression"] < settings.jpeg_double_threshold
    assert d.details["jpeg"]["double_compression"] >= settings.jpeg_double_threshold
    assert d.evidence[0].strength == "weak" and d.evidence[0].direction == "neutral"  # re-uploads do this too
    assert s.details["jpeg"]["quality"] == 90 and s.details["jpeg"]["tables"] == "standard"


def test_jpeg_extractor_ignores_png(tmp_path):
    p = write(tmp_path, "a.png", png_bytes(texture(64)))
    assert JpegExtractor().run(EvidenceContext(path=p, media_type="image")).evidence == []


# --------------------------------------------------------------- A4: image metadata
PROMPT = "a photorealistic portrait of my neighbour Bob at 42 Elm Street"


def test_sd_webui_parameters_are_strong_and_prompt_is_never_kept(tmp_path):
    p = write(tmp_path, "g.png", png_bytes(texture(64), {"parameters": f"{PROMPT}\nSteps: 30, Sampler: Euler a"}))
    out = MetadataExtractor().run(EvidenceContext(path=p, media_type="image", image=texture(64)))
    strong = [e for e in out.evidence if e.strength == "strong"]
    assert strong and strong[0].direction == "fake" and "Stable Diffusion WebUI" in strong[0].summary
    blob = json.dumps([e.model_dump() for e in out.evidence]) + json.dumps(out.details)
    assert "neighbour" not in blob and "Elm Street" not in blob and "Steps" not in blob


def test_comfyui_workflow_chunk(tmp_path):
    p = write(tmp_path, "c.png", png_bytes(texture(64), {"workflow": json.dumps({"nodes": [1, 2]})}))
    out = MetadataExtractor().run(EvidenceContext(path=p, media_type="image", image=texture(64)))
    assert any(e.strength == "strong" and "ComfyUI" in e.summary for e in out.evidence)


def test_camera_exif_is_weak_real_and_values_are_not_kept(tmp_path):
    img = texture(128)
    p = write(tmp_path, "cam.jpg", with_exif(img, "Canon", "EOS R5 SN-0042"))
    out = MetadataExtractor().run(EvidenceContext(path=p, media_type="image", image=img))
    assert [(e.strength, e.direction) for e in out.evidence] == [("weak", "real")]
    assert out.details["metadata"]["camera_present"] is True
    assert "SN-0042" not in json.dumps(out.details) + json.dumps([e.model_dump() for e in out.evidence])


@pytest.mark.parametrize(
    ("software", "expected"),
    [("Adobe Photoshop 25.1", ("weak", "neutral")), ("Midjourney v6", ("moderate", "fake"))],
)
def test_software_tag_categories(tmp_path, software, expected):
    img = texture(128)
    p = write(tmp_path, "sw.jpg", with_exif(img, None, None, software))
    out = MetadataExtractor().run(EvidenceContext(path=p, media_type="image", image=img))
    assert (out.evidence[0].strength, out.evidence[0].direction) == expected


def test_no_metadata_is_neutral(tmp_path):
    p = write(tmp_path, "plain.png", png_bytes(texture(64)))
    out = MetadataExtractor().run(EvidenceContext(path=p, media_type="image", image=texture(64)))
    assert [(e.strength, e.direction) for e in out.evidence] == [("none", "neutral")]


# --------------------------------------------------------------- A4: containers
@pytest.mark.skipif(not shutil.which("ffmpeg"), reason="ffmpeg not installed")
def test_container_flags_ffmpeg_reencode(tmp_path):
    from app.forensics.container import ContainerExtractor
    from tests.media_fixtures import ffmpeg_mp4

    p = ffmpeg_mp4(str(tmp_path / "v.mp4"))
    out = ContainerExtractor().run(EvidenceContext(path=p, media_type="video"))
    assert any("ffmpeg" in e.summary and e.direction == "neutral" for e in out.evidence)
    assert out.details["container"]["has_video"] is True


@pytest.mark.skipif(not shutil.which("ffmpeg"), reason="ffmpeg not installed")
def test_container_tts_sample_rate(tmp_path):
    import soundfile as sf

    from app.forensics.container import ContainerExtractor

    p = str(tmp_path / "tts.wav")
    sf.write(p, np.zeros(22050, dtype=np.float32), 22050)
    out = ContainerExtractor().run(EvidenceContext(path=p, media_type="audio"))
    assert any(e.details.get("audio_sample_rate") == 22050 and e.direction == "fake" for e in out.evidence)


# ----------------------------------------------------------------- registry
class _Boom(EvidenceExtractor):
    name = "boom"
    kind = "ela"

    def run(self, ctx: EvidenceContext) -> ExtractorOutput:
        raise RuntimeError("internal detail /secret/path")


class _Missing(EvidenceExtractor):
    name = "missing"
    requires = ("definitely_not_a_module_xyz",)

    def run(self, ctx: EvidenceContext) -> ExtractorOutput:  # pragma: no cover - never runs
        raise AssertionError


def test_registry_isolates_failures_and_missing_libraries(monkeypatch):
    monkeypatch.setattr(registry, "_extractors", [_Boom(), _Missing(), MetadataExtractor()])
    bundle = registry.run_extractors(EvidenceContext(path="/nonexistent", media_type="audio"))
    assert bundle.evidence == [] and sorted(bundle.skipped) == ["boom", "missing"]
    assert bundle.details["evidence_skipped"] == ["boom", "missing"]


def test_registry_time_budget(monkeypatch):
    monkeypatch.setattr(settings, "forensics_time_budget_s", -1.0)
    monkeypatch.setattr(registry, "_extractors", [ElaExtractor()])
    bundle = registry.run_extractors(ctx_for(texture(64)))
    assert bundle.skipped == ["ela"] and bundle.evidence == []


def test_registry_respects_enabled_list(monkeypatch):
    registry.reset()
    monkeypatch.setattr(settings, "forensics_enabled", ["metadata", "nope"])
    try:
        assert [e.name for e in registry.get_extractors()] == ["metadata"]
    finally:
        registry.reset()


# ------------------------------------------------------- property-based (H1)
@hsettings(max_examples=25, deadline=None)
@given(
    h=st.integers(min_value=8, max_value=96),
    w=st.integers(min_value=8, max_value=96),
    grid=st.integers(min_value=1, max_value=40),
    seed=st.integers(min_value=0, max_value=2**16),
)
def test_grids_are_finite_shaped_and_deterministic(h, w, grid, seed):
    values = np.random.default_rng(seed).random((h, w)) * 255
    a = block_reduce(values, grid, "mean")
    b = block_reduce(values, grid, "mean")
    assert a.shape == (min(grid, h), min(grid, w))
    assert np.isfinite(a).all() and np.array_equal(a, b)
    n = normalise(a)
    assert n.min() >= 0.0 and n.max() <= 1.0
    assert inconsistency(a) >= 0.0
    spot = hotspot(n)
    assert 0 < spot["x"] < 1 and 0 < spot["y"] < 1


@hsettings(max_examples=10, deadline=None)
@given(seed=st.integers(min_value=0, max_value=1000), side=st.sampled_from([64, 100, 257]))
def test_image_layers_are_numbers_in_unit_range(seed, side):
    img = texture(side - side % 8 or 64, seed=seed)
    for ex in (ElaExtractor(), NoiseResidualExtractor(), SpectrumExtractor()):
        for layer in ex.run(ctx_for(img)).layers:
            assert len(layer.values) == layer.rows * layer.cols
            assert all(0.0 <= v <= 1.0 for v in layer.values)


# ------------------------------------------------- A4: timestamps and XMP
def test_capture_after_modify_is_flagged(tmp_path):
    img = texture(128)
    exif = Image.Exif()
    exif[271], exif[272] = "Canon", "EOS"
    exif[306] = "2024:01:01 10:00:00"  # DateTime (last modified)
    exif.get_ifd(0x8769)[36867] = "2025:06:01 10:00:00"  # DateTimeOriginal, later: impossible
    p = write(tmp_path, "t.jpg", jpeg_bytes(img, 90, exif=exif.tobytes()))
    out = MetadataExtractor().run(EvidenceContext(path=p, media_type="image", image=img))
    assert out.details["metadata"]["timestamps_consistent"] is False
    assert any(e.details.get("check") == "timestamps" and e.direction == "fake" for e in out.evidence)
    assert not any(e.details.get("check") == "camera" for e in out.evidence)  # no "real" hint next to a fake one
    assert "2025:06:01" not in json.dumps(out.details) + json.dumps([e.model_dump() for e in out.evidence])


XMP = (
    '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">'
    '<rdf:Description xmp:CreatorTool="Adobe Firefly" '
    'Iptc4xmpExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"/>'
    "</rdf:RDF></x:xmpmeta>"
)


def test_xmp_ai_source_type_and_creator_tool(tmp_path):
    p = write(tmp_path, "x.png", png_bytes(texture(64), {"XML:com.adobe.xmp": XMP}))
    out = MetadataExtractor().run(EvidenceContext(path=p, media_type="image", image=texture(64)))
    flags = out.details["metadata"]
    assert flags["iptc_ai_source"] is True and flags["tool"] is not None
    assert any(e.strength == "strong" and e.details.get("field") == "DigitalSourceType" for e in out.evidence)


def test_exif_thumbnail_parser_is_bounds_checked():
    from app.forensics.metadata import exif_thumbnail

    for raw in (b"", b"Exif\x00\x00", b"Exif\x00\x00XX\x00\x00", b"Exif\x00\x00II*\x00\xff\xff\xff\xff", b"\x00" * 64):
        assert exif_thumbnail(raw) is None  # hostile or truncated EXIF never raises


def test_thumbnail_mismatch_detects_a_different_picture():
    import io

    from app.forensics.metadata import thumbnail_mismatch

    main_img = texture(256, seed=1)

    def thumb(img: Image.Image) -> bytes:
        buf = io.BytesIO()
        img.resize((64, 64)).save(buf, "JPEG")
        return buf.getvalue()

    assert thumbnail_mismatch(thumb(main_img), main_img) is False
    assert thumbnail_mismatch(thumb(texture(256, seed=99)), main_img) is True
    assert thumbnail_mismatch(thumb(main_img.crop((0, 0, 256, 128))), main_img) is True  # aspect changed
    assert thumbnail_mismatch(b"not a jpeg", main_img) is None
