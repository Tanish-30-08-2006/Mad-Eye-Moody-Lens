"""evidence through the API (stub detectors, real extractors).

Covers the definition of done for area A/B3:
* additive contract: ``evidence[]``, ``summary[]``, ``forensics_available``; old fields unchanged;
* ``GET /analyses/{id}/forensics``: 200 with grids of numbers, 404 when there are none;
* ``MML_EVIDENCE_POLICY``: display keeps the verdict, provenance_override sets likely_fake;
* privacy: prompts, EXIF values and file names never reach the DB row, storage or logs;
* retention: forensic layers are purged with the analysis;
* the evidence migration upgrades an older database.
"""

from __future__ import annotations

import json
import uuid
from datetime import UTC, datetime, timedelta

import pytest

from app.core.config import settings
from app.db.models import Analysis
from app.db.session import session_scope
from app.forensics import registry
from app.forensics.base import EvidenceContext, EvidenceExtractor, ExtractorOutput
from app.schemas import Evidence
from tests.media_fixtures import png_bytes, spliced, texture, with_exif

PROMPT = "portrait of my neighbour Bob, 42 Elm Street"


def _post_image(client, data: bytes, name: str = "holiday-in-goa.png", mime: str = "image/png"):
    r = client.post("/api/v1/analyze/image", files={"file": (name, data, mime)})
    assert r.status_code == 200, r.text
    return r.json()


def _row(analysis_id: str) -> Analysis:
    with session_scope() as s:
        row = s.get(Analysis, uuid.UUID(hex=analysis_id))
        s.expunge(row)
        return row


# --------------------------------------------------------------- contract
def test_result_carries_evidence_and_summary(client):
    from tests.media_fixtures import jpeg_bytes

    _, splice = spliced()
    body = _post_image(client, jpeg_bytes(splice, 95), "s.jpg", "image/jpeg")
    kinds = {e["kind"] for e in body["evidence"]}
    assert {"ela", "noise_residual", "spectrum", "jpeg", "metadata"} <= kinds
    for e in body["evidence"]:
        assert set(e) == {"kind", "source", "summary", "strength", "direction", "score", "details"}
    assert body["summary"] and all(set(i) == {"id", "text", "strength", "source"} for i in body["summary"])
    assert body["summary"][0]["id"] == "model.image"  # stub 0.9 is the strongest line here
    assert body["forensics_available"] is True
    # The original fields are unchanged.
    assert body["verdict"] == "likely_fake" and body["fake_probability"] == 0.9
    assert body["details"]["faces_found"] == 1

    again = client.get(f"/api/v1/analyses/{body['analysis_id']}").json()
    assert again["evidence"] == body["evidence"] and again["summary"] == body["summary"]
    assert again["forensics_available"] is True


def test_forensics_endpoint_returns_numeric_grids(client):
    body = _post_image(client, png_bytes(texture(256)))
    r = client.get(f"/api/v1/analyses/{body['analysis_id']}/forensics")
    assert r.status_code == 200
    view = r.json()
    names = {layer["kind"] for layer in view["layers"]}
    assert {"ela", "noise_residual", "spectrum"} <= names
    for layer in view["layers"]:
        assert len(layer["values"]) == layer["rows"] * layer["cols"] <= settings.forensics_grid**2
        assert all(isinstance(v, float | int) and 0 <= v <= 1 for v in layer["values"])
        assert layer["description"]


def test_forensics_404s(client):
    assert client.get(f"/api/v1/analyses/{uuid.uuid4().hex}/forensics").status_code == 404
    wav = client.post("/api/v1/analyze/audio", files={"file": ("a.wav", _wav(), "audio/wav")}).json()
    assert wav["forensics_available"] is False
    r = client.get(f"/api/v1/analyses/{wav['analysis_id']}/forensics")
    assert r.status_code == 404 and r.json() == {"error": "No forensic layers are available for this analysis."}


def _wav() -> bytes:
    from tests.conftest import wav_bytes

    return wav_bytes(3.0)


def test_audio_gets_container_and_watermark_evidence(client):
    body = client.post("/api/v1/analyze/audio", files={"file": ("a.wav", _wav(), "audio/wav")}).json()
    kinds = {e["kind"] for e in body["evidence"]} | set(body["details"].get("evidence_skipped", []))
    assert "container" in kinds or "c2pa" in kinds or "watermark_audio" in kinds
    assert body["details"]["duration_s"] > 0  # the original key is unchanged


# ------------------------------------------------------------ verdict policy
class _FakeProvenance(EvidenceExtractor):
    """Stands in for a valid C2PA AI claim, so the policy can be tested without signing."""

    name = "c2pa"
    kind = "c2pa"

    def run(self, ctx: EvidenceContext) -> ExtractorOutput:
        return ExtractorOutput(
            evidence=[
                Evidence(
                    kind="c2pa",
                    source="test",
                    summary="AI claim",
                    strength="strong",
                    direction="fake",
                    details={"issuer": "Org", "digital_source_types": ["trainedAlgorithmicMedia"]},
                )  # fmt: skip
            ]
        )


@pytest.fixture
def low_scores_with_provenance(monkeypatch):
    from app.detectors.registry import get_registry

    reg = get_registry()
    monkeypatch.setattr(reg["image"], "predict_pil", lambda img: 0.1)
    reg["face"].faces = False
    monkeypatch.setattr(registry, "_extractors", [_FakeProvenance()])
    yield


@pytest.mark.usefixtures("low_scores_with_provenance")
def test_display_policy_keeps_model_verdict(client, monkeypatch):
    monkeypatch.setattr(settings, "evidence_policy", "display")
    body = _post_image(client, png_bytes(texture(64)))
    assert body["verdict"] == "likely_real" and "verdict_override" not in body["details"]
    assert body["summary"][0]["id"] == "c2pa.ai_claim"  # shown, strongest first, but not decisive


@pytest.mark.usefixtures("low_scores_with_provenance")
def test_provenance_override_sets_likely_fake(client, monkeypatch):
    monkeypatch.setattr(settings, "evidence_policy", "provenance_override")
    body = _post_image(client, png_bytes(texture(64)))
    assert body["verdict"] == "likely_fake"
    assert body["fake_probability"] == 0.1  # the score stays the models' number
    assert body["details"]["verdict_override"] == "c2pa"
    assert body["summary"][0]["id"] == "policy.provenance_override"
    assert client.get(f"/api/v1/analyses/{body['analysis_id']}").json()["verdict"] == "likely_fake"


# ------------------------------------------------------------------ privacy
def test_no_prompt_exif_or_file_name_is_stored(client, store_root, capsys):
    gen = png_bytes(texture(300), {"parameters": f"{PROMPT}\nSteps: 20"})
    cam = with_exif(texture(300), "Canon", "EOS R5 SERIAL-77", "Adobe Photoshop 25.0")
    ids = [
        _post_image(client, gen, "bobs-secret.png")["analysis_id"],
        _post_image(client, cam, "bobs-camera.jpg", "image/jpeg")["analysis_id"],
    ]
    forbidden = ["neighbour", "Elm Street", "Steps: 20", "SERIAL-77", "EOS R5", "bobs-secret", "bobs-camera"]
    for aid in ids:
        row = _row(aid)
        blob = json.dumps([row.evidence, row.summary, row.details, row.scores])
        for word in forbidden:
            assert word not in blob, word
    stored = " ".join(p.read_text(errors="ignore") for p in store_root.rglob("*") if p.is_file())
    logs = capsys.readouterr()
    for word in forbidden:
        assert word not in stored and word not in logs.out and word not in logs.err, word
    # and the generation tool *was* recognised:
    assert any(e["strength"] == "strong" for e in _row(ids[0]).evidence)


def test_layers_hold_no_pixels(client, store_root):
    body = _post_image(client, png_bytes(texture(512)))
    layers = json.loads(next(store_root.rglob("layers.json")).read_text())
    assert body["analysis_id"] in str(next(store_root.rglob("layers.json")))
    for layer in layers:
        assert layer["rows"] <= settings.forensics_grid and layer["cols"] <= settings.forensics_grid
        assert len(layer["values"]) == layer["rows"] * layer["cols"]  # coarse grid, never 512 x 512


# ---------------------------------------------------------------- retention
def test_purge_removes_forensic_layers(client, store_root):
    from app.services.results import purge_expired

    body = _post_image(client, png_bytes(texture(256)))
    aid = body["analysis_id"]
    assert (store_root / "forensics" / aid / "layers.json").exists()
    with session_scope() as s:
        s.get(Analysis, uuid.UUID(hex=aid)).expires_at = datetime.now(UTC) - timedelta(seconds=1)
    assert purge_expired() == 1
    assert not (store_root / "forensics" / aid).exists()
    assert client.get(f"/api/v1/analyses/{aid}/forensics").status_code == 404


# ---------------------------------------------------------------- migration
def test_the_evidence_migration_upgrades_an_older_database(tmp_path, monkeypatch):
    from pathlib import Path

    import sqlalchemy as sa
    from alembic import command
    from alembic.config import Config

    root = Path(__file__).resolve().parents[1]
    url = f"sqlite:///{tmp_path / 'm.db'}"
    monkeypatch.setattr(settings, "database_url", url)
    cfg = Config(str(root / "alembic.ini"))
    cfg.set_main_option("script_location", str(root / "migrations"))
    cfg.set_main_option("sqlalchemy.url", url)

    command.upgrade(cfg, "0001_initial")
    engine = sa.create_engine(url)
    with engine.begin() as conn:
        conn.execute(
            sa.text(
                "INSERT INTO analyses (id, media_type, verdict, fake_probability, scores, segments, details, "
                "model_versions, explanation_count, processing_ms, created_at, expires_at) VALUES "
                "(:id, 'image', 'likely_real', 0.1, '[]', '[]', '{}', '{}', 0, 5, :now, :now)"
            ),
            {"id": uuid.uuid4().hex, "now": datetime.now(UTC)},
        )
    command.upgrade(cfg, "head")
    cols = {c["name"] for c in sa.inspect(engine).get_columns("analyses")}
    assert {"evidence", "summary", "forensics_count"} <= cols
    with engine.begin() as conn:
        ev, sm, fc = conn.execute(sa.text("SELECT evidence, summary, forensics_count FROM analyses")).one()
    assert json.loads(ev) == [] and json.loads(sm) == [] and fc == 0
    command.downgrade(cfg, "0001_initial")
    assert "evidence" not in {c["name"] for c in sa.inspect(engine).get_columns("analyses")}
