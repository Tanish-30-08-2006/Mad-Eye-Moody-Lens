"""B4: signed receipts (app/services/receipts.py, GET /analyses/{id}/receipt, POST /receipts/verify).

A receipt must verify unchanged, fail on any edit (verdict, score, model revision, key id),
refuse unsigned extra claims, outlive the result's retention, and never carry the file name.
"""

from __future__ import annotations

import json
import uuid
from datetime import UTC, datetime, timedelta

import pytest

from app.core.config import settings
from app.db.models import Analysis
from app.db.session import session_scope
from app.services import receipts
from tests.conftest import png_bytes

FILE_NAME = "holiday-in-goa.png"


@pytest.fixture
def analysis_id(client) -> str:
    r = client.post("/api/v1/analyze/image", files={"file": (FILE_NAME, png_bytes(), "image/png")})
    assert r.status_code == 200, r.text
    return r.json()["analysis_id"]


@pytest.fixture
def receipt(client, analysis_id) -> dict:
    r = client.get(f"/api/v1/analyses/{analysis_id}/receipt")
    assert r.status_code == 200, r.text
    return r.json()


def _verify(client, body: object) -> dict:
    data = body if isinstance(body, bytes) else json.dumps(body).encode()
    r = client.post("/api/v1/receipts/verify", content=data, headers={"Content-Type": "application/json"})
    assert r.status_code == 200, r.text
    return r.json()


# ------------------------------------------------------------------ issue
def test_receipt_carries_the_result_and_nothing_identifying(client, analysis_id, receipt):
    result = client.get(f"/api/v1/analyses/{analysis_id}").json()
    assert receipt["analysis_id"] == analysis_id
    for key in ("media_type", "verdict", "fake_probability", "scores", "model_versions"):
        assert receipt[key] == result[key]
    assert receipt["algorithm"] == "HMAC-SHA256" and receipt["receipt_version"] == 1
    assert len(receipt["signature"]) == 64 and len(receipt["key_id"]) == 16
    assert datetime.fromisoformat(receipt["expires_at"]) > datetime.fromisoformat(receipt["created_at"])
    assert FILE_NAME not in json.dumps(receipt)


def test_unknown_analysis_has_no_receipt(client):
    r = client.get(f"/api/v1/analyses/{uuid.uuid4().hex}/receipt")
    assert r.status_code == 404 and r.json() == {"error": "Analysis not found."}


# ----------------------------------------------------------------- verify
def test_an_unchanged_receipt_verifies(client, receipt):
    assert _verify(client, receipt) == {"valid": True, "message": receipts.VALID}


@pytest.mark.parametrize(
    "edit",
    [
        lambda r: r.update(verdict="likely_real"),
        lambda r: r.update(fake_probability=0.12),
        lambda r: r["scores"][0].update(fake_probability=0.01),
        lambda r: r.update(model_versions={"Organika/sdxl-detector": "another-revision"}),
        lambda r: r.update(created_at="2020-01-01T00:00:00+00:00"),
        lambda r: r.update(signature="0" * 64),
    ],
)
def test_any_edit_is_detected(client, receipt, edit):
    edit(receipt)
    assert _verify(client, receipt) == {"valid": False, "message": receipts.TAMPERED}


def test_a_changed_key_id_is_reported_as_another_key(client, receipt):
    receipt["key_id"] = "0" * 16
    assert _verify(client, receipt)["message"] == receipts.OTHER_KEY


@pytest.mark.parametrize(
    "body",
    [
        b"",
        b"not json",
        b"[]",
        b'{"analysis_id": "x"}',
    ],
)
def test_anything_else_is_not_a_receipt(client, body):
    assert _verify(client, body) == {"valid": False, "message": receipts.NOT_A_RECEIPT}


def test_unsigned_extra_claims_and_other_algorithms_are_refused(client, receipt):
    assert _verify(client, {**receipt, "verified_by": "a court"})["message"] == receipts.NOT_A_RECEIPT
    assert _verify(client, {**receipt, "algorithm": "none"})["message"] == receipts.NOT_A_RECEIPT


def test_a_browser_rewriting_1_0_as_1_still_verifies():
    fields = {
        "analysis_id": "a" * 32, "media_type": "image", "verdict": "likely_fake", "fake_probability": 1.0,
        "scores": [{"model": "m", "task": "ai_generated_image", "fake_probability": 1.0}],
        "created_at": "2026-11-20T10:00:00+00:00", "expires_at": "2026-11-27T10:00:00+00:00", "api_version": "1.3",
    }  # fmt: skip
    as_js = receipts.sign(fields).model_dump_json().replace("1.0", "1")  # what JSON.stringify writes
    assert '"fake_probability":1,' in as_js
    assert receipts.verify_bytes(as_js.encode()).valid


def test_oversized_bodies_are_refused_before_parsing(client):
    big = b'{"x": "' + b"a" * (receipts.MAX_RECEIPT_BYTES + 1) + b'"}'
    r = client.post("/api/v1/receipts/verify", content=big, headers={"Content-Type": "application/json"})
    assert r.status_code == 413 and r.json() == {"error": "This is too large to be a receipt."}


# --------------------------------------------------------------- lifetime
def test_a_receipt_outlives_the_result(client, analysis_id, receipt):
    with session_scope() as s:
        row = s.get(Analysis, uuid.UUID(hex=analysis_id))
        row.expires_at = datetime.now(UTC) - timedelta(seconds=1)
    assert client.get(f"/api/v1/analyses/{analysis_id}/receipt").status_code == 404
    assert _verify(client, receipt)["valid"] is True


def test_rotating_the_key_retires_old_receipts(client, receipt, monkeypatch):
    monkeypatch.setattr(settings, "receipt_secret", "a-new-receipt-key")
    assert _verify(client, receipt)["message"] == receipts.OTHER_KEY


def test_receipt_key_is_separate_from_the_rate_limit_secret(monkeypatch):
    monkeypatch.setattr(settings, "receipt_secret", None)
    derived_id = receipts.key_id()
    assert receipts._key() != settings.client_hash_secret.encode()
    monkeypatch.setattr(settings, "receipt_secret", "explicit")
    assert receipts._key() == b"explicit" and receipts.key_id() != derived_id
