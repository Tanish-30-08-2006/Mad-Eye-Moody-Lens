"""``mml``: check media against a Moody Lens server from the command line (Sprint 3, G5).

    mml check photo.jpg                  verdict, "why this verdict", per-model scores
    mml check https://site/a.jpg         the server downloads a public link (if it allows links)
    mml check --json clip.mp4            the raw AnalysisResult
    mml check photo.jpg --report r.json  also save the same report the web app downloads
    mml batch ./folder --csv out.csv     every supported file in a folder (quick evaluations)
    mml verify r.json [--file photo.jpg] was a report edited? is this the file it describes?
    mml models | mml ready

The server comes from ``--server`` or ``MML_SERVER`` (default: the laptop demo on :8080).
The API key comes only from ``MML_API_KEY``: a key on the command line would land in shell
history and in every user's process list.

Exit codes: 0 success; 1 the server refused, a file failed, or a report check failed;
2 usage errors (argparse).
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import sys
from collections.abc import Callable, Sequence
from pathlib import Path
from typing import Any, TextIO

from mml_sdk import __version__
from mml_sdk.client import DEFAULT_SERVER, ApiError, MoodyLensClient
from mml_sdk.media import UnsupportedFile, sniff
from mml_sdk.report import build_report, differences_from_receipt, parse_report, sha256_file
from mml_sdk.types import AnalysisResult, JobStatus

# Same words as the web app (frontend/src/config/models.ts VERDICT_TEXT).
VERDICT_TEXT = {
    "likely_real": "Likely authentic",
    "uncertain": "Uncertain - inspect manually",
    "likely_fake": "Likely AI-generated or manipulated",
}
TASKS = ("ai_generated_image", "face_manipulation", "synthetic_speech")
CSV_FIELDS = ("path", "media_type", "verdict", "fake_probability", *TASKS, "analysis_id", "error")
STAGE_TEXT = {"queued": "Waiting in the queue", "audio": "Checking the audio track", "finalising": "Finishing up"}

ClientFactory = Callable[[argparse.Namespace], MoodyLensClient]


def _pct(p: float) -> str:
    return f"{round(p * 100)}%"


# ---------------------------------------------------------------- printing
def render(result: AnalysisResult, name: str) -> str:
    """Human-readable result: verdict first, then why, then the individual checks."""
    lines = [name, f"  {VERDICT_TEXT.get(result['verdict'], result['verdict'])} · {_pct(result['fake_probability'])}"]
    if result["details"].get("cached"):
        lines.append("  (reused: this exact file was analysed recently with the same models)")
    summary = result.get("summary", [])
    if summary:
        lines.append("  Why this verdict")
        lines += [f"    {item['strength']:<9}{item['text']}" for item in summary]
    lines.append("  Checks")
    lines += [f"    {s['task']:<20}{_pct(s['fake_probability']):>5}  {s['model']}" for s in result["scores"]]
    lines.append(f"  Analysis {result['analysis_id'][:12]} · {result['processing_ms'] / 1000:.1f} s")
    lines.append(f"  {result['disclaimer']}")
    return "\n".join(lines)


def progress_printer(err: TextIO) -> Callable[[JobStatus], None]:
    def show(job: JobStatus) -> None:
        stage = job.get("stage") or ""
        text = f"Scoring frames {_pct(job['progress'])}" if stage == "frames" else STAGE_TEXT.get(stage, "")
        if text:
            err.write(f"\r  {text:<40}" if err.isatty() else f"  {text}\n")
            err.flush()

    return show


# ---------------------------------------------------------------- commands
def _is_link(value: str) -> bool:
    return value.lower().startswith(("https://", "http://"))  # http is refused by the server, in its words


def cmd_check(client: MoodyLensClient, args: argparse.Namespace, out: TextIO, err: TextIO) -> int:
    if _is_link(args.file):
        return _check_link(client, args, out, err)
    path = Path(args.file)
    if not path.is_file():
        err.write(f"{path} is not a file.\n")
        return 1
    try:
        if args.no_wait:
            if (args.kind or _kind(path)) != "video":
                err.write("--no-wait is for video files: images and audio answer straight away.\n")
                return 1
            out.write(json.dumps(client.start_video(path), indent=2) + "\n")
            return 0
        result = client.analyze(path, args.kind, on_progress=None if args.json else progress_printer(err))
    except (ApiError, UnsupportedFile) as exc:
        err.write(f"{getattr(exc, 'message', exc)}\n")
        return 1
    if err.isatty() and not args.json and result["media_type"] == "video":
        err.write("\r" + " " * 44 + "\r")
    out.write((json.dumps(result, indent=2) if args.json else render(result, path.name)) + "\n")
    if args.report:
        _save_report(client, result, path, Path(args.report), err)
    return 0


def _check_link(client: MoodyLensClient, args: argparse.Namespace, out: TextIO, err: TextIO) -> int:
    try:
        if args.no_wait:
            out.write(json.dumps(client.start_url(args.file, args.kind), indent=2) + "\n")
            return 0
        result = client.analyze_url(args.file, args.kind, on_progress=None if args.json else progress_printer(err))
    except ApiError as exc:
        err.write(f"{exc.message}\n")
        return 1
    name = args.file.rstrip("/").rsplit("/", 1)[-1].split("?", 1)[0] or args.file
    out.write((json.dumps(result, indent=2) if args.json else render(result, name)) + "\n")
    if args.report:
        _save_report(client, result, None, Path(args.report), err)
    return 0


def _kind(path: Path) -> str | None:
    with open(path, "rb") as fh:
        return sniff(fh.read(64))


def _save_report(
    client: MoodyLensClient, result: AnalysisResult, media: Path | None, target: Path, err: TextIO
) -> None:
    """``media`` None (a link): no local bytes, so the report has no fingerprint."""
    try:
        receipt: Any = client.receipt(result["analysis_id"])
    except ApiError:
        receipt = None
    sha256, size = (sha256_file(media), media.stat().st_size) if media else (None, None)
    report = build_report(result, receipt, sha256, size)
    target.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    err.write(f"Report saved to {target}\n")


def cmd_batch(client: MoodyLensClient, args: argparse.Namespace, out: TextIO, err: TextIO) -> int:
    root = Path(args.folder)
    if not root.is_dir():
        err.write(f"{root} is not a folder.\n")
        return 1
    pattern = "**/*" if args.recursive else "*"
    files = [p for p in sorted(root.glob(pattern)) if p.is_file() and _kind(p) is not None]
    if not files:
        err.write("No supported image, audio or video files found.\n")
        return 1
    try:
        features = client.features()
    except ApiError as exc:
        err.write(f"{exc.message}\n")
        return 1
    if features:
        outcomes = _batched(client, files, features["batch_max"], err)
    else:  # a server before API 1.4: one upload per file
        outcomes = _one_by_one(client, files, err)
    rows = [_row(path.relative_to(root).as_posix(), outcome) for path, outcome in zip(files, outcomes, strict=True)]

    if args.csv:
        with open(args.csv, "w", newline="", encoding="utf-8") as fh:
            writer = csv.DictWriter(fh, fieldnames=CSV_FIELDS)
            writer.writeheader()
            writer.writerows(rows)
    for row in rows:
        verdict = row.get("verdict")
        tail = f"{VERDICT_TEXT[verdict]} · {_pct(row['fake_probability'])}" if verdict else f"failed: {row['error']}"
        out.write(f"{row['path']}  {tail}\n")
    out.write(_tally(rows) + "\n")
    return 0 if all("error" not in r for r in rows) else 1


Outcome = AnalysisResult | str  # a result, or the plain-language reason the file failed


def _batched(client: MoodyLensClient, files: list[Path], size: int, err: TextIO) -> list[Outcome]:
    """E4: ``size`` files per request; each chunk's jobs run in parallel on the server."""
    outcomes: list[Outcome] = []
    for start in range(0, len(files), size):
        chunk = files[start : start + size]
        err.write(f"[{start + 1}-{start + len(chunk)}/{len(files)}] sending {len(chunk)} files\n")
        try:
            status = client.wait_batch(client.start_batch(chunk)["batch_id"])
        except ApiError as exc:
            outcomes += [exc.message] * len(chunk)  # the whole request was refused (rate limit, busy)
            continue
        for item in sorted(status["items"], key=lambda i: i["index"]):
            result = item.get("result")
            outcomes.append(result if result else item.get("error") or "This file couldn't be analysed.")
    return outcomes


def _one_by_one(client: MoodyLensClient, files: list[Path], err: TextIO) -> list[Outcome]:
    outcomes: list[Outcome] = []
    for n, path in enumerate(files, 1):
        err.write(f"[{n}/{len(files)}] {path.name}\n")
        try:
            outcomes.append(client.analyze(path))
        except (ApiError, UnsupportedFile) as exc:
            outcomes.append(getattr(exc, "message", str(exc)))
    return outcomes


def _row(rel: str, outcome: Outcome) -> dict[str, Any]:
    """One CSV row; the relative path stays on this machine (only the bytes were uploaded)."""
    if isinstance(outcome, str):
        return {"path": rel, "error": outcome}
    row: dict[str, Any] = {
        "path": rel,
        "media_type": outcome["media_type"],
        "verdict": outcome["verdict"],
        "fake_probability": outcome["fake_probability"],
        "analysis_id": outcome["analysis_id"],
    }
    for s in outcome["scores"]:
        if s["task"] in TASKS:  # several models per task (A5): keep the highest per task
            row[s["task"]] = max(row.get(s["task"], 0.0), s["fake_probability"])
    return row


def _tally(rows: list[dict[str, Any]]) -> str:
    counts = {v: sum(r.get("verdict") == v for r in rows) for v in VERDICT_TEXT}
    failed = sum("error" in r for r in rows)
    return (
        f"{len(rows)} files: {counts['likely_fake']} likely manipulated, {counts['uncertain']} uncertain, "
        f"{counts['likely_real']} likely authentic, {failed} failed"
    )


def cmd_verify(client: MoodyLensClient, args: argparse.Namespace, out: TextIO, err: TextIO) -> int:
    parsed = parse_report(Path(args.report).read_text(encoding="utf-8"))
    if parsed is None:
        err.write("This is not a Moody Lens report or receipt.\n")
        return 1
    try:
        check = client.verify_receipt(parsed.receipt if isinstance(parsed.receipt, dict) else {})
    except ApiError as exc:
        err.write(f"{exc.message}\n")
        return 1
    ok = check["valid"]
    out.write(f"{'PASS' if ok else 'FAIL'}  {check['message']}\n")
    if ok and parsed.report is not None:
        diffs = differences_from_receipt(parsed.report, parsed.receipt)
        ok = not diffs
        out.write(
            f"FAIL  The report's result was edited: its {', '.join(diffs)} differ from the signed receipt.\n"
            if diffs
            else "PASS  The verdict and scores in the report match the signed receipt.\n"
        )
    if args.file:
        expected = (parsed.report or {}).get("file", {}).get("sha256")
        if not expected:
            out.write("NOTE  The report has no file fingerprint to compare with.\n")
        elif sha256_file(args.file) == expected:
            out.write("PASS  The file is the file the report describes (same SHA-256).\n")
        else:
            ok = False
            out.write("FAIL  The file is not the file the report describes (different SHA-256).\n")
    return 0 if ok else 1


def cmd_models(client: MoodyLensClient, args: argparse.Namespace, out: TextIO, err: TextIO) -> int:
    try:
        models = client.models()
    except ApiError as exc:
        err.write(f"{exc.message}\n")
        return 1
    for m in models:
        out.write(f"{m['key']:<7}{'loaded' if m['loaded'] else 'not loaded':<12}{m['name']}\n")
    return 0


def cmd_ready(client: MoodyLensClient, args: argparse.Namespace, out: TextIO, err: TextIO) -> int:
    try:
        ready, body = client.ready()
    except ApiError as exc:
        err.write(f"{exc.message}\n")
        return 1
    out.write(("ready" if ready else f"not ready: {body.get('error', 'unknown')}") + "\n")
    return 0 if ready else 1


# ------------------------------------------------------------------ parser
def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="mml", description="Check images, audio and video with Mad-Eye Moody Lens.")
    parser.add_argument("--version", action="version", version=f"mml {__version__}")
    parser.add_argument(
        "--server",
        default=os.environ.get("MML_SERVER", DEFAULT_SERVER),
        help=f"server address (env MML_SERVER, default {DEFAULT_SERVER}); the API key is read from MML_API_KEY",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    check = sub.add_parser("check", help="analyse one file or an https:// link")
    check.add_argument("file", help="a local file, or an https:// link the server downloads")
    check.add_argument("--kind", choices=("image", "audio", "video"), help="skip detection by file content")
    check.add_argument("--json", action="store_true", help="print the raw result")
    check.add_argument("--no-wait", action="store_true", help="video: print the job and return at once")
    check.add_argument("--report", metavar="PATH", help="also save a report (result + signed receipt + SHA-256)")
    check.set_defaults(run=cmd_check)

    batch = sub.add_parser("batch", help="analyse every supported file in a folder")
    batch.add_argument("folder")
    batch.add_argument("--csv", metavar="PATH", help="write one row per file")
    batch.add_argument("--recursive", action="store_true", help="include sub-folders")
    batch.set_defaults(run=cmd_batch)

    verify = sub.add_parser("verify", help="check a report (or bare receipt) for edits")
    verify.add_argument("report")
    verify.add_argument("--file", help="the original file, to compare its SHA-256 locally")
    verify.set_defaults(run=cmd_verify)

    sub.add_parser("models", help="list the server's models").set_defaults(run=cmd_models)
    sub.add_parser("ready", help="exit 0 when the server can analyse").set_defaults(run=cmd_ready)
    return parser


def _default_client(args: argparse.Namespace) -> MoodyLensClient:
    # A video can wait in the queue and then take minutes on CPU: allow long reads.
    return MoodyLensClient(args.server, os.environ.get("MML_API_KEY") or None, timeout_s=120.0)


def main(
    argv: Sequence[str] | None = None,
    *,
    client_factory: ClientFactory = _default_client,
    out: TextIO = sys.stdout,
    err: TextIO = sys.stderr,
) -> int:
    args = build_parser().parse_args(argv)
    with client_factory(args) as client:
        code: int = args.run(client, args, out, err)
    return code


if __name__ == "__main__":  # pragma: no cover
    sys.exit(main())
