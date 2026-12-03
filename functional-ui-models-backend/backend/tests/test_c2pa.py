"""A1 C2PA Content Credentials (docs/features/01-detection.md).

Real signed fixtures, made in the test with a throwaway CA (tests/media_fixtures.py):
* signed with an AI ``digitalSourceType`` -> strong fake, issuer "not on the trust list";
* the same with the test CA configured as a trust anchor -> trusted;
* one byte flipped -> manifest present but invalid (weak fake: tampering signal);
* re-saved by Pillow (stripped) -> no manifest, neutral.
Privacy: the manifest title, the signer's common name (a person) and certificate
details never reach the evidence.
"""

from __future__ import annotations

import importlib.util
import json

import pytest

from app.core.config import settings
from app.forensics.base import EvidenceContext
from app.forensics.c2pa_check import summarise_manifest

pytestmark = pytest.mark.skipif(importlib.util.find_spec("c2pa") is None, reason="c2pa-python not installed")


@pytest.fixture(scope="module")
def signer():
    from tests.media_fixtures import c2pa_test_signer

    return c2pa_test_signer()


def _run(path: str):
    from app.forensics.c2pa_check import C2paExtractor

    return C2paExtractor().run(EvidenceContext(path=path, media_type="image"))


def _write(tmp_path, name: str, data: bytes) -> str:
    p = tmp_path / name
    p.write_bytes(data)
    return str(p)


def test_valid_ai_claim_is_strong_fake(tmp_path, signer):
    from tests.media_fixtures import c2pa_signed_jpeg

    out = _run(_write(tmp_path, "ai.jpg", c2pa_signed_jpeg(signer)))
    ev = out.evidence[0]
    assert (ev.kind, ev.strength, ev.direction) == ("c2pa", "strong", "fake")
    assert ev.details["validation_state"] == "Valid" and ev.details["trusted"] is False
    assert ev.details["issuer"] == "MML Test Org" and "not on the trust list" in ev.summary
    assert ev.details["digital_source_types"] == ["trainedAlgorithmicMedia"]
    assert out.details == {"c2pa_present": True}

    blob = json.dumps(ev.model_dump())
    assert "secret-holiday-photo" not in blob  # manifest title
    assert "Jane Example" not in blob  # signer common name (a person)
    assert "BEGIN CERTIFICATE" not in blob


def test_trust_anchor_marks_issuer_trusted(tmp_path, signer, monkeypatch):
    from tests.media_fixtures import c2pa_signed_jpeg

    anchors = tmp_path / "anchors.pem"
    anchors.write_bytes(signer.ca_pem)
    monkeypatch.setattr(settings, "c2pa_trust_anchors_path", str(anchors))
    ev = _run(_write(tmp_path, "ai.jpg", c2pa_signed_jpeg(signer))).evidence[0]
    assert ev.details["validation_state"] == "Trusted" and ev.details["trusted"] is True
    assert "on the trust list" in ev.summary and "not on" not in ev.summary


def test_capture_claim_is_real_and_weak_when_untrusted(tmp_path, signer):
    from tests.media_fixtures import c2pa_signed_jpeg

    ev = _run(_write(tmp_path, "cam.jpg", c2pa_signed_jpeg(signer, "digitalCapture"))).evidence[0]
    assert (ev.strength, ev.direction) == ("weak", "real")


def test_flipped_byte_is_detected_as_tampering(tmp_path, signer):
    from tests.media_fixtures import c2pa_signed_jpeg

    data = bytearray(c2pa_signed_jpeg(signer))
    data[-200] ^= 0xFF  # inside the image data, after the manifest
    ev = _run(_write(tmp_path, "flip.jpg", bytes(data))).evidence[0]
    assert (ev.strength, ev.direction) == ("weak", "fake")
    assert ev.details["broken"] is True and ev.details["failure_codes"]


def test_stripped_copy_has_no_manifest(tmp_path, signer):
    from PIL import Image

    from tests.media_fixtures import c2pa_signed_jpeg

    signed = _write(tmp_path, "ai.jpg", c2pa_signed_jpeg(signer))
    stripped = tmp_path / "stripped.jpg"
    Image.open(signed).save(stripped, "JPEG")
    ev = _run(str(stripped)).evidence[0]
    assert (ev.strength, ev.direction) == ("none", "neutral")
    assert "says nothing" in ev.summary  # absence is never reassurance


def test_unsupported_type_yields_nothing(tmp_path):
    assert _run(_write(tmp_path, "x.bin", b"\x00" * 64)).evidence == []


# ------------------------------------------------------- decision table (pure)
def _store(source_type: str | None, failures: list[str] | None = None, edits_only: bool = False) -> dict:
    action = {"action": "c2pa.edited" if edits_only else "c2pa.created"}
    if source_type:
        action["digitalSourceType"] = "http://cv.iptc.org/newscodes/digitalsourcetype/" + source_type
    return {
        "active_manifest": "m1",
        "manifests": {
            "m1": {
                "claim_generator_info": [{"name": "Tool", "version": "2"}],
                "signature_info": {"issuer": "Org", "common_name": "Private Person", "cert_serial_number": "99"},
                "assertions": [{"label": "c2pa.actions.v2", "data": {"actions": [action]}}],
            }
        },
        "validation_results": {"activeManifest": {"failure": [{"code": c} for c in failures or []]}},
    }


@pytest.mark.parametrize(
    ("store", "state", "expected"),
    [
        (_store("trainedAlgorithmicMedia"), "Valid", ("strong", "fake")),
        (_store("compositeWithTrainedAlgorithmicMedia"), "Trusted", ("strong", "fake")),
        (_store("algorithmicMedia"), "Valid", ("moderate", "fake")),
        (_store("digitalCapture"), "Trusted", ("moderate", "real")),
        (_store("digitalCapture"), "Valid", ("weak", "real")),
        (_store(None, edits_only=True), "Trusted", ("moderate", "neutral")),
        (_store("digitalCapture", ["assertion.dataHash.mismatch"]), "Invalid", ("weak", "fake")),
        # "untrusted" alone is not breakage:
        (_store("trainedAlgorithmicMedia", ["signingCredential.untrusted"]), "Valid", ("strong", "fake")),
    ],
)
def test_decision_table(store, state, expected):
    from app.forensics.c2pa_check import C2paExtractor, evidence_from_summary

    facts = summarise_manifest(store, state)
    ev = evidence_from_summary(C2paExtractor(), facts, "test")
    assert (ev.strength, ev.direction) == expected
    assert "Private Person" not in json.dumps(facts) and "99" not in json.dumps(facts)
