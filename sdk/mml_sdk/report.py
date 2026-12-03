"""Checking a Moody Lens report (B4) from Python; mirrors ``frontend/src/lib/report.ts``.

A report answers three separate questions, and ``mml verify`` asks all three:

1. Is its receipt genuine? Only the server can tell (``POST /receipts/verify``).
2. Does the report show what the receipt says? A genuine receipt next to an edited verdict
   is the one edit a signature can't reveal, so the visible result is compared here.
3. Optionally, is a given file the one described? Its SHA-256 is computed locally.
"""

from __future__ import annotations

import hashlib
import json
import math
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

REPORT_VERSION = 1
FILE_NOTE = "The SHA-256 was computed by the program that made this report. The signed receipt does not cover it."
NO_RECEIPT_NOTE = "No signed receipt could be fetched (the result may have expired), so this report can't be verified."


def build_report(
    result: Mapping[str, Any],
    receipt: Mapping[str, Any] | None,
    sha256: str | None,
    size_bytes: int | None,
    now: datetime | None = None,
) -> dict[str, Any]:
    """The same report the web app downloads: result + receipt + local fingerprint, no file name."""
    notes = [result.get("disclaimer", "")]
    if sha256:
        notes.append(FILE_NOTE)
    if receipt is None:
        notes.append(NO_RECEIPT_NOTE)
    return {
        "report_version": REPORT_VERSION,
        "generated_at": (now or datetime.now(UTC)).isoformat().replace("+00:00", "Z"),
        "file": {"sha256": sha256, "size_bytes": size_bytes},
        "result": result,
        "receipt": receipt,
        "notes": notes,
    }


@dataclass(frozen=True)
class ParsedReport:
    receipt: Any  # whatever sits in the receipt slot; the server decides whether it is one
    report: dict[str, Any] | None = None  # None for a bare receipt


def parse_report(text: str) -> ParsedReport | None:
    """A whole report or a bare receipt; None when the text is neither."""
    try:
        raw = json.loads(text)
    except ValueError:
        return None
    if not isinstance(raw, dict):
        return None
    if "signature" in raw:
        return ParsedReport(receipt=raw)
    if "receipt" in raw:
        return ParsedReport(receipt=raw["receipt"], report=raw)
    return None


def _same(a: Any, b: Any) -> bool:
    return isinstance(a, int | float) and isinstance(b, int | float) and math.isclose(a, b, abs_tol=1e-9)


def differences_from_receipt(report: dict[str, Any], receipt: dict[str, Any]) -> list[str]:
    """Parts of the report's visible result that differ from the signed receipt."""
    result = report.get("result")
    if not isinstance(result, dict):
        return ["the report has no result"]
    out = []
    for key, label in (("analysis_id", "analysis ID"), ("media_type", "media type"), ("verdict", "verdict")):
        if result.get(key) != receipt.get(key):
            out.append(label)
    if not _same(result.get("fake_probability"), receipt.get("fake_probability")):
        out.append("overall score")
    shown, signed = result.get("scores") or [], receipt.get("scores") or []
    if len(shown) != len(signed) or not all(
        isinstance(a, dict)
        and a.get("model") == b.get("model")
        and a.get("task") == b.get("task")
        and _same(a.get("fake_probability"), b.get("fake_probability"))
        for a, b in zip(shown, signed, strict=False)
    ):
        out.append("individual scores")
    if (result.get("model_versions") or {}) != (receipt.get("model_versions") or {}):
        out.append("model versions")
    return out


def sha256_file(path: str | Path, chunk: int = 1 << 20) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as fh:
        while block := fh.read(chunk):
            digest.update(block)
    return digest.hexdigest()
