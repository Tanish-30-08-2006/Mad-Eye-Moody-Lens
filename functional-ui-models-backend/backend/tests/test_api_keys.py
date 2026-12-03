"""Static API keys (MML_API_KEYS), error shape for bad values, and the migration chain."""

from __future__ import annotations

from pathlib import Path

from app.core.config import settings
from tests.conftest import png_bytes


def _image(client, key=None):  # type: ignore[no-untyped-def]
    headers = {"X-API-Key": key} if key else {}
    return client.post("/api/v1/analyze/image", files={"file": ("a.png", png_bytes(), "image/png")}, headers=headers)


def test_invalid_keys_are_refused_not_downgraded(client, monkeypatch):
    monkeypatch.setattr(settings, "api_keys", ["right-key"])
    for enabled in (True, False):
        monkeypatch.setattr(settings, "rate_limit_enabled", enabled)
        assert _image(client, "wrong-key").status_code == 401
        assert _image(client, "right-key").status_code == 200
    assert _image(client).status_code == 200  # no key at all: anonymous, as before


def test_a_configured_key_gets_its_own_bucket(monkeypatch):
    from starlette.requests import Request

    from app.core.ratelimit import client_identity

    monkeypatch.setattr(settings, "api_keys", ["right-key"])

    def who(*headers):  # type: ignore[no-untyped-def]
        scope = {"type": "http", "headers": list(headers), "client": ("10.0.0.9", 1), "state": {}}
        return client_identity(Request(scope))

    keyed, anonymous = who((b"x-api-key", b"right-key")), who()
    assert keyed[1] is True and keyed[0].startswith("k:") and "right-key" not in keyed[0]
    assert anonymous[1] is False and anonymous[0].startswith("ip:")


def test_bad_values_get_the_error_contract_not_framework_detail(client):
    r = client.post("/api/v1/analyze/image")
    assert r.status_code == 422 and set(r.json()) == {"error"} and r.json()["error"].startswith("Check file:")


def test_migrations_are_one_chain_and_match_the_models(tmp_path, monkeypatch):
    import sqlalchemy as sa
    from alembic import command
    from alembic.config import Config
    from alembic.script import ScriptDirectory

    from app.db.models import Base

    root = Path(__file__).resolve().parents[1]
    url = f"sqlite:///{tmp_path / 'm.db'}"
    monkeypatch.setattr(settings, "database_url", url)
    cfg = Config(str(root / "alembic.ini"))
    cfg.set_main_option("script_location", str(root / "migrations"))
    cfg.set_main_option("sqlalchemy.url", url)
    assert len(ScriptDirectory.from_config(cfg).get_heads()) == 1  # two heads stop "upgrade head" at start-up
    command.upgrade(cfg, "head")
    insp = sa.inspect(sa.create_engine(url))
    for name, table in Base.metadata.tables.items():
        assert {c["name"] for c in insp.get_columns(name)} == set(table.columns.keys()), name
    command.downgrade(cfg, "base")
    assert set(sa.inspect(sa.create_engine(url)).get_table_names()) <= {"alembic_version"}
