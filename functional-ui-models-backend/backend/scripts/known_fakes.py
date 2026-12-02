"""Manage the known-fake list (E5) from the command line. Hashes only: media is never stored.

    python -m scripts.known_fakes import --label "Forwarded clip, confirmed" <64-hex hash> [...]
    python -m scripts.known_fakes add-file --label "Confirmed fake" --type image ./fake.png
    python -m scripts.known_fakes list
    python -m scripts.known_fakes remove <fake id>

Add only media confirmed as manipulated. The label is shown with a match: no personal data.
"""

from __future__ import annotations

import argparse
import sys

from app.core.errors import AnalysisError
from app.services import known_fakes


def _hash_file(path: str, media_type: str) -> list[str]:
    from app.forensics.known_match import hashes_for_entry  # noqa: PLC0415 - needs pdqhash

    image = None
    if media_type == "image":
        from PIL import Image  # noqa: PLC0415

        with Image.open(path) as im:
            image = im.convert("RGB")
    hashes = hashes_for_entry(path, media_type, image)
    if not hashes:
        raise AnalysisError("This file has too little detail to fingerprint reliably.", 422)
    return hashes


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="scripts.known_fakes", description="Manage the known-fake list.")
    sub = p.add_subparsers(dest="command", required=True)
    i = sub.add_parser("import", help="add an entry from PDQ hashes")
    i.add_argument("hashes", nargs="+")
    f = sub.add_parser("add-file", help="hash a local file; the file itself is not stored")
    f.add_argument("path")
    for parser in (i, f):
        parser.add_argument("--label", required=True)
        parser.add_argument("--type", choices=("image", "video"), default="image")
    sub.add_parser("list")
    sub.add_parser("remove").add_argument("fake_id")
    args = p.parse_args(argv)
    try:
        if args.command == "import":
            entry = known_fakes.add(args.hashes, args.type, args.label, "import")
        elif args.command == "add-file":
            entry = known_fakes.add(_hash_file(args.path, args.type), args.type, args.label, "upload")
        elif args.command == "remove":
            entry = known_fakes.remove(args.fake_id)
        else:
            for e in known_fakes.list_entries():
                state = "removed" if e["removed"] else "active"
                print(f"{e['fake_id']}  {e['media_type']:5}  {state:7}  {e['n_hashes']:2} hashes  {e['label']}")
            return 0
    except (AnalysisError, OSError) as exc:
        print(getattr(exc, "message", None) or "The file could not be read.", file=sys.stderr)
        return 1
    print(f"{entry['fake_id']}  {'removed' if entry['removed'] else 'added'}  {entry['n_hashes']} hashes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
