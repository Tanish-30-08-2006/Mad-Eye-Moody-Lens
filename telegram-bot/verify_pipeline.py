"""Check real-vs-fake verdicts before and after a Telegram-style upload.

    python verify_pipeline.py --data samples --mode local
    python verify_pipeline.py --data samples --mode backend --api-url http://localhost:8000/api/v1 [--api-key KEY]

``samples/`` holds ``real/`` and ``fake/`` image folders (use images you know the truth for).
Each image is scored twice: as-is ("original", like a photo sent as a file) and re-encoded the
way Telegram roughly does for a normal photo ("telegram": longest side <= 1280 px, JPEG q~80,
metadata dropped). This is an approximation of Telegram's pipeline, not an exact copy.

Reports a confusion matrix per variant, every image whose verdict changes after the Telegram
re-encode, and refuses to pass if the backend answers with stub (placeholder) scores.
Exit code 1 = stub scores seen, or accuracy below --min-accuracy.
"""

from __future__ import annotations

import argparse
import io
import sys
from collections import Counter
from pathlib import Path

from PIL import Image, ImageOps

EXTS = {".jpg", ".jpeg", ".png", ".webp"}


def telegram_like(data: bytes, max_side: int = 1280, quality: int = 80) -> bytes:
    with Image.open(io.BytesIO(data)) as im:
        im = ImageOps.exif_transpose(im).convert("RGB")  # Telegram bakes the rotation in
        im.thumbnail((max_side, max_side), Image.LANCZOS)
        out = io.BytesIO()
        im.save(out, "JPEG", quality=quality)  # no EXIF/XMP is written
        return out.getvalue()


def make_scorer(args):
    if args.mode == "local":
        from mml_bot.scorer import LightweightForensicScorer

        return LightweightForensicScorer().analyze_image_sync

    import httpx

    headers = {"X-Client": "verify-pipeline", **({"X-API-Key": args.api_key} if args.api_key else {})}
    http = httpx.Client(base_url=args.api_url.rstrip("/"), headers=headers, timeout=60)

    def score(data: bytes) -> dict:
        r = http.post("/analyze/image", files={"file": ("upload.img", data, "application/octet-stream")})
        if r.status_code != 200:
            raise RuntimeError(f"HTTP {r.status_code}: {r.text[:200]}")
        return r.json()

    return score


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--data", required=True, type=Path)
    ap.add_argument("--mode", choices=["local", "backend"], default="backend")
    ap.add_argument("--api-url", default="http://localhost:8000/api/v1")
    ap.add_argument("--api-key")
    ap.add_argument("--limit", type=int, default=50, help="max images per class")
    ap.add_argument("--min-accuracy", type=float, default=None, help="fail below this (counts uncertain as wrong)")
    args = ap.parse_args()

    score = make_scorer(args)
    # truth -> variant -> Counter(verdict)
    table = {t: {"original": Counter(), "telegram": Counter()} for t in ("real", "fake")}
    flips, stub_seen, errors = [], False, 0

    for truth in ("real", "fake"):
        files = [p for p in sorted((args.data / truth).glob("*")) if p.suffix.lower() in EXTS][: args.limit]
        for path in files:
            raw = path.read_bytes()
            got = {}
            for variant, data in (("original", raw), ("telegram", telegram_like(raw))):
                try:
                    res = score(data)
                except Exception as exc:  # noqa: BLE001 - report and keep going
                    errors += 1
                    print(f"ERROR {path.name} [{variant}]: {exc}")
                    break
                stub_seen |= any(str(v).lower() == "stub" for v in (res.get("model_versions") or {}).values())
                got[variant] = (res["verdict"], res["fake_probability"])
                table[truth][variant][res["verdict"]] += 1
            if len(got) == 2:
                flag = "" if got["original"][0] == got["telegram"][0] else "  <-- verdict changed"
                if flag:
                    flips.append(path.name)
                print(
                    f"{truth:4} {path.name[:34]:34} original={got['original'][0]:11}{got['original'][1]:.2f}"
                    f"  telegram={got['telegram'][0]:11}{got['telegram'][1]:.2f}{flag}"
                )

    print()
    worst = 1.0
    for variant in ("original", "telegram"):
        r, f = table["real"][variant], table["fake"][variant]
        n_r, n_f = sum(r.values()), sum(f.values())
        correct = r["likely_real"] + f["likely_fake"]
        acc = correct / (n_r + n_f) if n_r + n_f else 0.0
        worst = min(worst, acc)
        print(f"[{variant}] real->{dict(r)}  fake->{dict(f)}")
        print(f"[{variant}] false alarms (real flagged fake): {r['likely_fake']}/{n_r}   "
              f"missed fakes (fake cleared as real): {f['likely_real']}/{n_f}   accuracy (uncertain=wrong): {acc:.0%}")
    print(f"verdict changed by the Telegram re-encode: {len(flips)} image(s)")
    if stub_seen:
        print("FAIL: the service returned STUB (placeholder) scores; set MML_DETECTOR_BACKEND=real on the backend.")
    if errors:
        print(f"{errors} request(s) failed.")
    bad = stub_seen or (args.min_accuracy is not None and worst < args.min_accuracy)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
