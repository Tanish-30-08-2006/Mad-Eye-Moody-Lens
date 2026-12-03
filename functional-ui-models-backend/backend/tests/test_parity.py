"""check_parity catches contract drift, including the API 1.2 evidence enums (CI gate)."""

from __future__ import annotations

import shutil
from pathlib import Path

import pytest

from scripts.check_parity import main

FRONTEND = Path(__file__).resolve().parents[2] / "frontend"
pytestmark = pytest.mark.skipif(not (FRONTEND / "src/api/client.ts").exists(), reason="frontend not checked out")


def _copy(tmp_path: Path) -> Path:
    for rel in ("src/api/client.ts", "src/config/models.ts", "src/config/measured.generated.ts"):
        (tmp_path / rel).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy(FRONTEND / rel, tmp_path / rel)
    return tmp_path


def test_repository_frontend_agrees():
    assert main(str(FRONTEND)) == 0


@pytest.mark.parametrize(
    ("old", "new", "message"),
    [
        ('  | "known_match";', ";", "EvidenceKind: client.ts is missing ['known_match']"),
        ('"strong" | "moderate"', '"strong" | "medium" | "moderate"', "Strength: client.ts has extra ['medium']"),
        ("  forensics_available?: boolean;\n}", "}", "client.ts is missing AnalysisResult.forensics_available"),
        ("  spatial: boolean;\n", "", "client.ts is missing ForensicLayer.spatial"),
    ],
)
def test_drift_is_reported(tmp_path, capsys, old, new, message):
    root = _copy(tmp_path)
    client = root / "src/api/client.ts"
    text = client.read_text()
    assert old in text
    client.write_text(text.replace(old, new, 1))
    assert main(str(root)) == 1
    assert message in capsys.readouterr().out
