"""Lookup of known generators, editors and container handlers (A4 data file).

``data/generators.json`` is data, not code: add a tool there. Matching is a
case-insensitive whole-word match, so "imagen" does not hit "imagenes".
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

DATA = Path(__file__).with_name("data") / "generators.json"


@dataclass(frozen=True)
class ToolMatch:
    tool: str
    category: str  # generator | ai_editor | editor | camera


@lru_cache(maxsize=1)
def _data() -> dict:
    return json.loads(DATA.read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def _software_patterns() -> list[tuple[re.Pattern[str], ToolMatch]]:
    out = []
    for entry in _data()["software"]:
        rx = re.compile(rf"(?<![\w]){re.escape(entry['pattern'])}(?![\w])", re.IGNORECASE)
        out.append((rx, ToolMatch(entry["tool"], entry["category"])))
    return out


def match_software(text: str | None) -> ToolMatch | None:
    """First known tool named in ``text`` (generators listed first win)."""
    if not text:
        return None
    sample = text[:2000]  # never scan (or keep) more than a short prefix
    for rx, match in _software_patterns():
        if rx.search(sample):
            return match
    return None


def png_generation_tool(keys: set[str]) -> str | None:
    """Tool that writes generation parameters under one of these PNG text-chunk keys."""
    for entry in _data()["png_generation_keys"]:
        if entry["key"] in keys:
            return str(entry["tool"])
    return None


def handler_family(text: str | None) -> str | None:
    if not text:
        return None
    low = text.lower()
    for entry in _data()["container_handlers"]:
        if entry["pattern"] in low:
            return str(entry["family"])
    return None


def tts_sample_rates() -> set[int]:
    return {int(r) for r in _data()["tts_sample_rates"]}
