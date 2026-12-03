"""The ``mml`` command against a scripted server: output, CSV, report checks, exit codes."""

from __future__ import annotations

import csv
import io
import json

import httpx
import pytest

from mml_sdk import cli
from mml_sdk.client import MoodyLensClient
from mml_sdk.report import build_report, sha256_file

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
WAV = b"RIFF\x00\x00\x00\x00WAVEfmt " + b"\x00" * 64


def result(verdict="likely_fake", p=0.91, media="image", task="ai_generated_image", **over):
    base = {
        "analysis_id": "b" * 32, "media_type": media, "verdict": verdict, "fake_probability": p,
        "scores": [{"model": "m", "task": task, "fake_probability": p}], "segments": [], "details": {},
        "processing_ms": 900, "disclaimer": "Probabilistic estimate.",
        "summary": [{"id": "model.image", "text": "The AI-image model rates it 91% likely AI-generated.",
                     "strength": "moderate", "source": "m"}],
    }  # fmt: skip
    return {**base, **over}


RECEIPT = {"receipt_version": 1, "analysis_id": "b" * 32, "media_type": "image", "verdict": "likely_fake",
           "fake_probability": 0.91, "scores": result()["scores"], "model_versions": {},
           "created_at": "2026-11-20T10:00:00+00:00", "expires_at": "2026-11-27T10:00:00+00:00",
           "api_version": "1.3", "algorithm": "HMAC-SHA256", "key_id": "0" * 16, "signature": "f" * 64}  # fmt: skip


def run(handler, *argv: str) -> tuple[int, str, str]:
    out, err = io.StringIO(), io.StringIO()
    http = httpx.Client(base_url="http://mml", transport=httpx.MockTransport(handler))
    code = cli.main(list(argv), client_factory=lambda a: MoodyLensClient(http=http, sleep=lambda s: None), out=out,
                    err=err)  # fmt: skip
    return code, out.getvalue(), err.getvalue()


def test_check_prints_verdict_why_and_checks(tmp_path):
    (tmp_path / "p.png").write_bytes(PNG)
    code, out, _ = run(lambda r: httpx.Response(200, json=result()), "check", str(tmp_path / "p.png"))
    assert code == 0
    lines = out.splitlines()
    assert lines[:2] == ["p.png", "  Likely AI-generated or manipulated · 91%"]
    assert "    moderate The AI-image model rates it 91% likely AI-generated." in lines
    assert any(line.startswith("    ai_generated_image    91%") for line in lines)


def test_check_json_and_report(tmp_path):
    media = tmp_path / "p.png"
    media.write_bytes(PNG)

    def handler(request):
        return httpx.Response(200, json=RECEIPT if request.url.path.endswith("/receipt") else result())

    code, out, err = run(handler, "check", str(media), "--json", "--report", str(tmp_path / "r.json"))
    assert code == 0 and json.loads(out) == result()
    report = json.loads((tmp_path / "r.json").read_text())
    assert report["receipt"] == RECEIPT and report["file"] == {"sha256": sha256_file(media), "size_bytes": len(PNG)}
    assert "p.png" not in json.dumps(report)  # no file name in a report that gets shared
    assert "Report saved" in err


def test_check_reports_the_servers_refusal(tmp_path):
    (tmp_path / "p.png").write_bytes(PNG)
    code, _, err = run(lambda r: httpx.Response(415, json={"error": "Unsupported image format."}), "check",
                       str(tmp_path / "p.png"))  # fmt: skip
    assert code == 1 and err.strip() == "Unsupported image format."


def test_no_wait_is_only_for_video(tmp_path):
    (tmp_path / "p.png").write_bytes(PNG)
    code, _, err = run(lambda r: httpx.Response(200), "check", str(tmp_path / "p.png"), "--no-wait")
    assert code == 1 and "--no-wait is for video" in err


def test_batch_writes_one_row_per_file_and_keeps_going(tmp_path):
    folder = tmp_path / "media"
    folder.mkdir()
    (folder / "a.png").write_bytes(PNG)
    (folder / "b.wav").write_bytes(WAV)
    (folder / "notes.txt").write_text("skipped: not media")

    def handler(request):
        if request.url.path.endswith("/features"):
            return httpx.Response(404, json={"error": "Not Found"})  # a server before API 1.4: one by one
        if request.url.path.endswith("/audio"):
            return httpx.Response(422, json={"error": "Audio is shorter than 0.5 seconds."})
        return httpx.Response(200, json=result())

    code, out, _ = run(handler, "batch", str(folder), "--csv", str(tmp_path / "out.csv"))
    assert code == 1  # one file failed
    rows = list(csv.DictReader(open(tmp_path / "out.csv", encoding="utf-8")))
    assert [(r["path"], r["verdict"], r["error"]) for r in rows] == [
        ("a.png", "likely_fake", ""),
        ("b.wav", "", "Audio is shorter than 0.5 seconds."),
    ]
    assert rows[0]["ai_generated_image"] == "0.91"
    assert out.splitlines()[-1] == "2 files: 1 likely manipulated, 0 uncertain, 0 likely authentic, 1 failed"


@pytest.fixture
def report_file(tmp_path):
    media = tmp_path / "p.png"
    media.write_bytes(PNG)
    report = build_report(result(), RECEIPT, sha256_file(media), len(PNG))
    path = tmp_path / "r.json"
    path.write_text(json.dumps(report))
    return path, media, report


def _verifier(valid: bool):
    message = "Issued by this service, unchanged." if valid else "Something in it was changed."
    return lambda request: httpx.Response(200, json={"valid": valid, "message": message})


def test_verify_passes_an_untouched_report_and_its_file(report_file):
    path, media, _ = report_file
    code, out, _ = run(_verifier(True), "verify", str(path), "--file", str(media))
    assert code == 0
    assert out.splitlines() == [
        "PASS  Issued by this service, unchanged.",
        "PASS  The verdict and scores in the report match the signed receipt.",
        "PASS  The file is the file the report describes (same SHA-256).",
    ]


def test_verify_catches_an_edited_verdict_next_to_a_genuine_receipt(report_file, tmp_path):
    path, _, report = report_file
    report["result"]["verdict"] = "likely_real"
    path.write_text(json.dumps(report))
    code, out, _ = run(_verifier(True), "verify", str(path))
    assert code == 1 and "its verdict differ from the signed receipt" in out


def test_verify_catches_a_different_file_and_a_bad_receipt(report_file, tmp_path):
    path, _, _ = report_file
    other = tmp_path / "other.png"
    other.write_bytes(PNG + b"!")
    code, out, _ = run(_verifier(False), "verify", str(path), "--file", str(other))
    assert code == 1
    assert out.splitlines() == [
        "FAIL  Something in it was changed.",
        "FAIL  The file is not the file the report describes (different SHA-256).",
    ]


def test_verify_refuses_other_json(tmp_path):
    (tmp_path / "x.json").write_text('{"hello": 1}')
    code, _, err = run(_verifier(True), "verify", str(tmp_path / "x.json"))
    assert code == 1 and "not a Moody Lens report" in err


def test_models_and_ready():
    models = [{"key": "image", "name": "Organika/sdxl-detector", "media_type": "image", "loaded": True}]
    code, out, _ = run(lambda r: httpx.Response(200, json=models), "models")
    assert code == 0 and out.split() == ["image", "loaded", "Organika/sdxl-detector"]
    code, out, _ = run(lambda r: httpx.Response(503, json={"error": "The service is not ready yet."}), "ready")
    assert code == 1 and out.strip() == "not ready: The service is not ready yet."


def test_the_api_key_never_comes_from_the_command_line():
    with pytest.raises(SystemExit):
        cli.build_parser().parse_args(["--api-key", "secret", "models"])


FEATURES = {"api_version": "1.4", "url_analysis": True, "batch_max": 2, "aggregation": "max",
            "max_mb": {"image": 10, "audio": 25, "video": 100}}  # fmt: skip


def test_batch_uses_the_batch_api_in_chunks_of_the_servers_limit(tmp_path):
    folder = tmp_path / "media"
    folder.mkdir()
    for name in ("a.png", "b.png", "c.wav"):
        (folder / name).write_bytes(WAV if name.endswith(".wav") else PNG)
    sent: list[list[bytes]] = []

    def handler(request):
        path = request.url.path
        if path.endswith("/features"):
            return httpx.Response(200, json=FEATURES)
        if path.endswith("/analyze/batch"):
            body = request.read()
            sent.append([n for n in (b"upload-0", b"upload-1") if n in body])
            assert b"a.png" not in body and b"c.wav" not in body  # generic names only
            n = len(sent[-1])
            return httpx.Response(202, json={"batch_id": f"b{len(sent)}", "status": "running", "total": n,
                                              "done": 0, "failed": 0, "progress": 0.0, "items": []})  # fmt: skip
        if path.startswith("/api/v1/batches/"):
            n = len(sent[int(path[-1]) - 1])
            items = [{"index": i, "status": "done", "progress": 1.0, "result": result()} for i in range(n)]
            if n == 1:  # the second chunk holds the wav: refused at upload
                items = [{"index": 0, "status": "failed", "progress": 0.0, "error": "The file has no audio stream."}]
            return httpx.Response(200, json={"batch_id": "b", "status": "done", "total": n, "done": n, "failed": 0,
                                              "progress": 1.0, "items": items})  # fmt: skip
        raise AssertionError(path)

    code, out, _ = run(handler, "batch", str(folder), "--csv", str(tmp_path / "out.csv"))
    assert [len(chunk) for chunk in sent] == [2, 1]
    rows = list(csv.DictReader(open(tmp_path / "out.csv", encoding="utf-8")))
    assert [(r["path"], r["verdict"], r["error"]) for r in rows] == [
        ("a.png", "likely_fake", ""),
        ("b.png", "likely_fake", ""),
        ("c.wav", "", "The file has no audio stream."),
    ]
    assert code == 1


def test_check_a_link(tmp_path):
    def handler(request):
        if request.url.path.endswith("/analyze/url"):
            assert json.loads(request.read()) == {"url": "https://example.com/pics/cat.png?x=1"}
            return httpx.Response(202, json={"job_id": "j1", "status": "queued", "progress": 0.0})
        if request.url.path.endswith("/receipt"):
            return httpx.Response(200, json=RECEIPT)
        return httpx.Response(200, json={"job_id": "j1", "status": "done", "progress": 1.0, "result": result()})

    report = tmp_path / "r.json"
    code, out, _ = run(handler, "check", "https://example.com/pics/cat.png?x=1", "--report", str(report))
    assert code == 0 and out.splitlines()[0] == "cat.png"
    assert json.loads(report.read_text())["file"] == {"sha256": None, "size_bytes": None}


def test_a_refused_link_shows_the_servers_words():
    message = "Analysing links is turned off on this server. Upload the file instead."
    code, _, err = run(lambda r: httpx.Response(403, json={"error": message}), "check", "https://example.com/a.png")
    assert code == 1 and err.strip() == message
