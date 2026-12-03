"""E5. The list of media confirmed as manipulated, and the in-worker match index.

Operators add entries from the command line (``python -m scripts.known_fakes``), two ways:
* **import**: hex PDQ hashes, e.g. from a hash-sharing programme;
* **upload**: a local copy of the confirmed fake itself; only its hashes are kept.

Workers keep the active hashes in memory as an (N, 32) packed matrix and reload it every
``MML_KNOWN_FAKES_REFRESH_S``: a brute-force Hamming scan is fine to ~10^5 hashes (design doc);
past that, swap ``Index.nearest`` for a BK-tree or multi-index hashing.
"""

from __future__ import annotations

import threading
import time
import uuid
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any

import numpy as np
from sqlalchemy import select

from app.core.config import settings
from app.core.errors import AnalysisError, NotFound
from app.db.models import KnownFake
from app.db.session import session_scope

LABEL_MAX = 120
HEX_LEN = 64


# ------------------------------------------------------------------ hash format (Meta's PDQ hex)
# Sixteen 16-bit words, most significant first, bit k in word k // 16, so hashes from shared
# lists import as-is. Hamming distance doesn't depend on bit order; only interop does.
def bits_to_hex(bits: Any) -> str:
    b = np.asarray(bits, dtype=np.uint8).reshape(16, 16)  # word i = bits[16i .. 16i+15], bit j = 2**j
    words = (b.astype(np.uint32) << np.arange(16, dtype=np.uint32)).sum(axis=1)
    return "".join(f"{int(w):04x}" for w in words[::-1])


def hex_to_bits(value: str) -> np.ndarray:
    value = value.strip().lower()
    if len(value) != HEX_LEN or any(c not in "0123456789abcdef" for c in value):
        raise ValueError("a PDQ hash is 64 hexadecimal characters")
    words = [int(value[i : i + 4], 16) for i in range(0, HEX_LEN, 4)][::-1]
    return np.array([(w >> j) & 1 for w in words for j in range(16)], dtype=np.uint8)


def hex_to_bytes(value: str) -> np.ndarray:
    """32 packed bytes (bit order irrelevant to Hamming distance), for fast XOR + popcount."""
    return np.packbits(hex_to_bits(value))


POPCOUNT = np.array([bin(i).count("1") for i in range(256)], dtype=np.uint16)


def hamming(query: np.ndarray, matrix: np.ndarray) -> np.ndarray:
    """Distances from one packed hash (32,) to each row of an (N, 32) packed matrix."""
    if matrix.size == 0:
        return np.zeros(0, dtype=np.uint16)
    return POPCOUNT[np.bitwise_xor(matrix, query[None, :])].sum(axis=1)


# ------------------------------------------------------------------ list management
def _view(k: KnownFake) -> dict[str, Any]:
    return {
        "fake_id": k.id.hex,
        "media_type": k.media_type,
        "label": k.label,
        "source": k.source,
        "n_hashes": len(k.hashes or []),
        "created_at": k.created_at if k.created_at.tzinfo else k.created_at.replace(tzinfo=UTC),
        "removed": k.removed_at is not None,
    }


def validate_hashes(values: list[str]) -> list[str]:
    cleaned = []
    for v in values:
        try:
            hex_to_bytes(v)
        except ValueError as exc:
            raise AnalysisError("Each hash must be 64 hexadecimal characters (a PDQ hash).", 422) from exc
        cleaned.append(v.strip().lower())
    cleaned = list(dict.fromkeys(cleaned))
    if not 1 <= len(cleaned) <= settings.known_fakes_max_hashes:
        raise AnalysisError(f"Give between 1 and {settings.known_fakes_max_hashes} hashes for one entry.", 422)
    return cleaned


def add(hashes: list[str], media_type: str, label: str, source: str) -> dict[str, Any]:
    label = (label or "").strip()
    if not 1 <= len(label) <= LABEL_MAX:
        raise AnalysisError(f"Give the entry a short note of 1 to {LABEL_MAX} characters.", 422)
    if media_type not in ("image", "video"):
        raise AnalysisError("Known fakes are images or videos.", 422)
    cleaned = validate_hashes(hashes)
    with session_scope() as s:
        row = KnownFake(
            id=uuid.uuid4(),
            media_type=media_type,
            hashes=cleaned,
            label=label,
            source=source,
            created_at=datetime.now(UTC),
        )
        s.add(row)
        s.flush()
        view = _view(row)
    invalidate()
    return view


def list_entries() -> list[dict[str, Any]]:
    with session_scope() as s:
        return [_view(k) for k in s.scalars(select(KnownFake).order_by(KnownFake.created_at.desc()))]


def remove(fake_id: str) -> dict[str, Any]:
    try:
        key = uuid.UUID(fake_id)
    except ValueError as exc:
        raise NotFound("Known fake") from exc
    with session_scope() as s:
        row = s.get(KnownFake, key)
        if row is None:
            raise NotFound("Known fake")
        if row.removed_at is None:
            row.removed_at = datetime.now(UTC)
        s.flush()
        view = _view(row)
    invalidate()
    return view


# ------------------------------------------------------------------ match index (workers)
@dataclass(frozen=True)
class Entry:
    id: str
    label: str
    created_day: str


@dataclass
class Index:
    matrix: np.ndarray = field(default_factory=lambda: np.zeros((0, 32), dtype=np.uint8))
    owners: list[Entry] = field(default_factory=list)  # owners[i] = entry of matrix row i

    @property
    def empty(self) -> bool:
        return self.matrix.shape[0] == 0

    @property
    def entries(self) -> int:
        return len({e.id for e in self.owners})

    def nearest(self, query: np.ndarray) -> tuple[int, Entry | None]:
        if self.empty:
            return 256, None
        d = hamming(query, self.matrix)
        i = int(np.argmin(d))
        return int(d[i]), self.owners[i]

    def best_entry(self, queries: list[np.ndarray], threshold: int) -> tuple[Entry | None, int]:
        """The entry the most query hashes match (each query counted once per entry)."""
        counts: dict[str, int] = {}
        by_id: dict[str, Entry] = {}
        for q in queries:
            d = hamming(q, self.matrix)
            for e in {self.owners[i].id: self.owners[i] for i in np.nonzero(d <= threshold)[0]}.values():
                counts[e.id] = counts.get(e.id, 0) + 1
                by_id[e.id] = e
        if not counts:
            return None, 0
        best = max(counts, key=lambda k: counts[k])
        return by_id[best], counts[best]


_lock = threading.Lock()
_cache: tuple[float, Index] | None = None


def load_index() -> Index:
    rows, owners = [], []
    with session_scope() as s:
        for k in s.scalars(select(KnownFake).where(KnownFake.removed_at.is_(None))):
            created = k.created_at if k.created_at.tzinfo else k.created_at.replace(tzinfo=UTC)
            entry = Entry(id=k.id.hex, label=k.label, created_day=created.date().isoformat())
            for value in k.hashes or []:
                try:
                    rows.append(hex_to_bytes(value))
                except ValueError:
                    continue  # a malformed stored value never stops matching on the rest
                owners.append(entry)
    matrix = np.stack(rows) if rows else np.zeros((0, 32), dtype=np.uint8)
    return Index(matrix=matrix, owners=owners)


def get_index() -> Index:
    """The cached index, reloaded every MML_KNOWN_FAKES_REFRESH_S (lock-guarded, one load at a time)."""
    global _cache
    now = time.monotonic()
    cached = _cache
    if cached is not None and now - cached[0] < settings.known_fakes_refresh_s:
        return cached[1]
    with _lock:
        if _cache is None or now - _cache[0] >= settings.known_fakes_refresh_s:
            _cache = (now, load_index())
        return _cache[1]


def invalidate() -> None:
    """Same process (tests, eager Celery): reload on next use. Other workers catch up on refresh."""
    global _cache
    with _lock:
        _cache = None
