"""C1 dataset adapters (docs/features/03-evaluation.md). Each yields ``Sample(path, label, group)``.

Datasets are **never committed** (size and licences); they live under ``../data/``.
Each adapter's docstring states the dataset's terms of use. ``group`` holds slice
keys (generator, compression, resolution, ...) so aggregate numbers don't hide
where a model fails.

Adapters
* ``folder``   <root>/{real,fake}/[<group>/]* : any dataset rearranged this way.
* ``manifest`` a CSV with ``path,label`` and any extra columns as slice keys.
* ``cifake``   CIFAKE test split, <root>/test/{REAL,FAKE}/*.
* ``asvspoof`` ASVspoof 2019 LA: protocol file + flac folder.
"""

from __future__ import annotations

import csv
import pathlib
from collections.abc import Iterator
from dataclasses import dataclass, field

IMAGE_EXT = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
AUDIO_EXT = {".wav", ".flac", ".mp3", ".ogg", ".m4a"}
VIDEO_EXT = {".mp4", ".mov", ".webm", ".mkv", ".avi"}
MEDIA_EXT = IMAGE_EXT | AUDIO_EXT | VIDEO_EXT

REAL_NAMES = {"real", "bonafide", "bona-fide", "genuine", "authentic", "0"}
FAKE_NAMES = {"fake", "spoof", "synthetic", "generated", "manipulated", "1"}


@dataclass(frozen=True)
class Sample:
    path: str
    label: int  # 1 = fake, 0 = real
    group: dict[str, str] = field(default_factory=dict, hash=False, compare=False)


def parse_label(value: str) -> int:
    v = value.strip().lower()
    if v in REAL_NAMES:
        return 0
    if v in FAKE_NAMES:
        return 1
    raise ValueError(f"unknown label {value!r}; use real/fake (or 0/1)")


def _media(directory: pathlib.Path) -> list[pathlib.Path]:
    return sorted(p for p in directory.rglob("*") if p.is_file() and p.suffix.lower() in MEDIA_EXT)


def _balanced(real: list[Sample], fake: list[Sample], limit: int | None) -> Iterator[Sample]:
    """At most ``limit`` per class, deterministic (sorted), so runs are comparable."""
    yield from real[:limit] if limit else real
    yield from fake[:limit] if limit else fake


def folder(root: str, limit: int | None = None) -> Iterator[Sample]:
    """<root>/real/** and <root>/fake/**; a first-level subfolder becomes ``group["subset"]``.

    Terms: whatever the source dataset's licence says; this adapter adds none.
    """
    base = pathlib.Path(root)
    per_class: dict[int, list[Sample]] = {0: [], 1: []}
    for label_dir in ("real", "fake"):
        d = base / label_dir
        if not d.is_dir():
            raise FileNotFoundError(f"{d} is missing (expected {root}/real and {root}/fake)")
        for p in _media(d):
            rel = p.relative_to(d).parts
            group = {"subset": rel[0]} if len(rel) > 1 else {}
            per_class[parse_label(label_dir)].append(Sample(str(p), parse_label(label_dir), group))
    yield from _balanced(per_class[0], per_class[1], limit)


def manifest(csv_path: str, limit: int | None = None) -> Iterator[Sample]:
    """CSV with columns ``path,label[,generator,compression,...]``; relative paths are from the CSV.

    Every extra column becomes a slice key. Terms: those of the files the manifest lists.
    """
    base = pathlib.Path(csv_path).parent
    per_class: dict[int, list[Sample]] = {0: [], 1: []}
    with open(csv_path, newline="", encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            path = pathlib.Path(row.pop("path"))
            label = parse_label(row.pop("label"))
            group = {k: v for k, v in row.items() if k and v}
            per_class[label].append(Sample(str(path if path.is_absolute() else base / path), label, group))
    yield from _balanced(per_class[0], per_class[1], limit)


def cifake(root: str, limit: int | None = None) -> Iterator[Sample]:
    """CIFAKE (Bird & Lotfi 2023): <root>/test/{REAL,FAKE}. 32x32, so upscaled by the model.

    Terms: CIFAKE is distributed for research (Kaggle, derived from CIFAR-10, MIT-style); the
    FAKE half was generated with Stable Diffusion v1.4. Slice: ``generator`` = sd-1.4 / camera.
    """
    base = pathlib.Path(root) / "test"
    real = [Sample(str(p), 0, {"generator": "camera"}) for p in _media(base / "REAL")]
    fake = [Sample(str(p), 1, {"generator": "sd-1.4"}) for p in _media(base / "FAKE")]
    yield from _balanced(real, fake, limit)


def asvspoof(root: str, limit: int | None = None, split: str = "eval") -> Iterator[Sample]:
    """ASVspoof 2019 LA (Edinburgh DataShare): protocol lines ``SPK FILE - ATTACK bonafide|spoof``.

    Expects <root>/ASVspoof2019_LA_cm_protocols/ASVspoof2019.LA.cm.<split>.trl.txt (eval/dev:
    ``.trl``, train: ``.trn``) and <root>/ASVspoof2019_LA_<split>/flac/<FILE>.flac.
    Terms: ODC-By 1.0 (attribution required). Slice: ``attack`` (A01..A19, "-" = bona fide).
    """
    base = pathlib.Path(root)
    suffix = "trn" if split == "train" else "trl"
    protocol = base / "ASVspoof2019_LA_cm_protocols" / f"ASVspoof2019.LA.cm.{split}.{suffix}.txt"
    audio = base / f"ASVspoof2019_LA_{split}" / "flac"
    per_class: dict[int, list[Sample]] = {0: [], 1: []}
    for line in protocol.read_text(encoding="utf-8").splitlines():
        parts = line.split()
        if len(parts) < 5:
            continue
        _, file_id, _, attack, key = parts[:5]
        label = parse_label(key)
        per_class[label].append(Sample(str(audio / f"{file_id}.flac"), label, {"attack": attack}))
    yield from _balanced(per_class[0], per_class[1], limit)


ADAPTERS = {"folder": folder, "manifest": manifest, "cifake": cifake, "asvspoof": asvspoof}
