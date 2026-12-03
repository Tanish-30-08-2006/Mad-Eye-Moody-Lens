"""Settings for hosted deployments (Render + Vercel, docs/deployment/): database URL, client IP, metrics.

The laptop defaults must not change; each hosted switch is opt-in.
"""

from __future__ import annotations

from pathlib import Path

import pytest
from starlette.requests import Request

from app.core.config import Settings, settings
from app.core.ratelimit import client_identity

REPO = Path(__file__).resolve().parents[3]


@pytest.mark.parametrize(
    ("given", "expected"),
    [
        ("postgres://u:p@h:5432/db", "postgresql+psycopg://u:p@h:5432/db"),
        ("postgresql://u:p@h/db", "postgresql+psycopg://u:p@h/db"),
        ("postgresql+psycopg://u:p@h/db", "postgresql+psycopg://u:p@h/db"),
        ("sqlite:///./data/mml.db", "sqlite:///./data/mml.db"),
    ],
)
def test_hosted_postgres_urls_use_psycopg3(given, expected):
    assert Settings(database_url=given).database_url == expected


def test_blank_settings_fall_back_to_defaults(monkeypatch):
    for name in ("MML_IMAGE_MODEL_REVISION", "MML_FACE_MODEL_SHA256", "MML_API_KEYS", "MML_CLIENT_IP_HEADER"):
        monkeypatch.setenv(name, "")
    s = Settings()
    assert s.image_model_revision is None and s.face_model_sha256 is None
    assert s.api_keys == [] and s.client_ip_header == ""


def _request(headers: dict[str, str], peer: str = "10.0.0.9") -> Request:
    raw = [(k.lower().encode(), v.encode()) for k, v in headers.items()]
    return Request({"type": "http", "headers": raw, "client": (peer, 1234), "method": "GET", "path": "/"})


def test_laptop_default_reads_nginx_forwarded_for(monkeypatch):
    monkeypatch.setattr(settings, "client_ip_header", "")
    a, _ = client_identity(_request({"X-Forwarded-For": "203.0.113.5"}))
    b, _ = client_identity(_request({"X-Forwarded-For": "203.0.113.5"}, peer="10.0.0.1"))
    assert a == b  # same client behind nginx, whatever the proxy's own address


def test_trusted_header_ignores_spoofed_forwarded_for(monkeypatch):
    monkeypatch.setattr(settings, "client_ip_header", "true-client-ip")
    real = _request({"True-Client-IP": "198.51.100.7", "X-Forwarded-For": "1.1.1.1, 198.51.100.7"})
    spoof = _request({"True-Client-IP": "198.51.100.7", "X-Forwarded-For": "2.2.2.2, 198.51.100.7"})
    assert client_identity(real) == client_identity(spoof)
    other = _request({"True-Client-IP": "198.51.100.8"})
    assert client_identity(other) != client_identity(real)
    # Header missing (request not via the trusted proxy): the peer address, never X-Forwarded-For.
    no_header = _request({"X-Forwarded-For": "3.3.3.3"}, peer="10.0.0.9")
    assert client_identity(no_header) == client_identity(_request({}, peer="10.0.0.9"))


def test_metrics_can_be_hidden(client, monkeypatch):
    assert client.get("/api/v1/metrics").status_code == 200
    monkeypatch.setattr(settings, "metrics_enabled", False)
    r = client.get("/api/v1/metrics")
    assert r.status_code == 404 and "error" in r.json()


def _run_lines(dockerfile: Path) -> list[str]:
    text = dockerfile.read_text().replace("\\\n", " ")
    return [" ".join(line.split()) for line in text.splitlines() if line.startswith(("RUN pip", "RUN apt-get"))]


@pytest.mark.skipif(not (REPO / "render.yaml").exists(), reason="repository root not available")
def test_render_dockerfile_installs_the_same_stack():
    laptop = _run_lines(REPO / "functional-ui-models-backend/backend/Dockerfile")
    render = _run_lines(REPO / "functional-ui-models-backend/backend/Dockerfile.render")
    assert laptop and laptop == render


def test_the_render_blueprint_sets_the_secret_production_needs():
    """app/core/auth.py stops start-up in production when MML_JWT_SECRET is missing."""
    blueprint = Path(__file__).resolve().parents[3] / "render.yaml"
    assert "- key: MML_JWT_SECRET" in blueprint.read_text(encoding="utf-8")
