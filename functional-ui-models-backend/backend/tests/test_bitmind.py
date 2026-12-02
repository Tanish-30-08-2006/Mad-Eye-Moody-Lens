"""Tests for direct BitMind Oracle integration (service + API routes)."""

from __future__ import annotations

import base64
import tempfile
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, Mock, patch

import requests
from fastapi.testclient import TestClient

from app.api import routes
from app.core.config import settings
from app.core.errors import AnalysisError
from app.core.uploads import SavedUpload
from app.main import app
from app.services import bitmind


class BitMindServiceTests(unittest.TestCase):
    def test_analyze_image_uses_predefined_endpoint_and_headers(self):
        with tempfile.TemporaryDirectory() as directory:
            image = Path(directory) / "photo.png"
            raw_bytes = b"\x89PNG\r\n\x1a\nfake"
            image.write_bytes(raw_bytes)
            saved = SavedUpload(str(image), "image", "image/png", len(raw_bytes))
            response = Mock(status_code=200)
            response.json.return_value = {"isAI": True, "confidence": 0.93, "similarity": 0.88}

            captured: dict = {}

            def post(url, **kwargs):
                captured["url"] = url
                captured["kwargs"] = kwargs
                return response

            with patch.object(bitmind.requests, "post", side_effect=post):
                out = bitmind.analyze_image(saved, "bm_secret_123")

            self.assertTrue(out["isAI"])
            self.assertEqual(captured["url"], bitmind.IMAGE_ENDPOINT)
            self.assertFalse(captured["kwargs"]["allow_redirects"])
            self.assertEqual(
                captured["kwargs"]["headers"],
                {
                    "Authorization": "Bearer bm_secret_123",
                    "x-bitmind-application": "oracle-api",
                },
            )
            expected_uri = f"data:image/png;base64,{base64.b64encode(raw_bytes).decode('ascii')}"
            self.assertEqual(captured["kwargs"]["json"], {"image": expected_uri, "rich": True})

    def test_analyze_video_direct_upload_under_10mb(self):
        with tempfile.TemporaryDirectory() as directory:
            video = Path(directory) / "clip.mp4"
            video.write_bytes(b"video-bytes")
            saved = SavedUpload(str(video), "video", "video/mp4", 11)
            response = Mock(status_code=200)
            response.json.return_value = {"isAI": False, "confidence": 0.84}

            captured: dict = {}

            def post(url, **kwargs):
                captured["url"] = url
                captured["kwargs"] = kwargs
                return response

            with patch.object(bitmind.requests, "post", side_effect=post):
                out = bitmind.analyze_video(saved, "bm_secret_vid")

            self.assertFalse(out["isAI"])
            self.assertEqual(captured["url"], bitmind.VIDEO_ENDPOINT)
            self.assertEqual(captured["kwargs"]["data"], {"rich": "true"})
            self.assertEqual(captured["kwargs"]["files"]["video"][0], "video-upload.mp4")
            self.assertFalse(captured["kwargs"]["allow_redirects"])

    def test_analyze_video_large_upload_uses_presigned_s3_flow(self):
        with tempfile.TemporaryDirectory() as directory:
            video = Path(directory) / "large.mp4"
            video.write_bytes(b"large-video")
            saved = SavedUpload(str(video), "video", "video/mp4", bitmind.DIRECT_VIDEO_MAX_BYTES + 1)
            calls: list[tuple[str, dict]] = []

            def post(url, **kwargs):
                calls.append((url, kwargs))
                if url == bitmind.VIDEO_UPLOAD_URL_ENDPOINT:
                    resp = Mock(status_code=200)
                    resp.json.return_value = {
                        "url": "https://s3.example.com/upload",
                        "videoUrl": "https://cdn.example.com/uploads/large.mp4",
                        "fields": {"key": "uploads/large.mp4", "policy": "abc"},
                    }
                    return resp
                if url == "https://s3.example.com/upload":
                    return Mock(status_code=204)
                if url == bitmind.VIDEO_ENDPOINT:
                    resp = Mock(status_code=200)
                    resp.json.return_value = {"isAI": True, "confidence": 0.77}
                    return resp
                raise AssertionError(f"Unexpected URL: {url}")

            with patch.object(bitmind.requests, "post", side_effect=post):
                out = bitmind.analyze_video(saved, "bm_secret_large")

            self.assertTrue(out["isAI"])
            self.assertEqual(
                [u for u, _ in calls],
                [
                    bitmind.VIDEO_UPLOAD_URL_ENDPOINT,
                    "https://s3.example.com/upload",
                    bitmind.VIDEO_ENDPOINT,
                ],
            )
            # S3 presigned POST must not receive the BitMind Bearer token.
            self.assertNotIn("headers", calls[1][1])
            self.assertFalse(calls[1][1]["allow_redirects"])
            self.assertEqual(
                calls[2][1]["json"],
                {"video": "https://cdn.example.com/uploads/large.mp4", "rich": True, "startTime": 0, "fps": 30},
            )

    def test_rejects_non_https_presigned_upload_url(self):
        with tempfile.TemporaryDirectory() as directory:
            video = Path(directory) / "large.mp4"
            video.write_bytes(b"large-video")
            saved = SavedUpload(str(video), "video", "video/mp4", bitmind.DIRECT_VIDEO_MAX_BYTES + 1)
            presign_resp = Mock(status_code=200)
            presign_resp.json.return_value = {
                "url": "http://127.0.0.1:8080/internal",
                "videoUrl": "https://cdn.example.com/video.mp4",
                "fields": {"key": "k"},
            }
            with patch.object(bitmind.requests, "post", return_value=presign_resp):
                with self.assertRaises(AnalysisError) as ctx:
                    bitmind.analyze_video(saved, "bm_key")
            self.assertEqual(ctx.exception.status_code, 502)

    def test_error_mapping_never_exposes_api_key(self):
        secret = "bm_super_secret_token_xyz"
        with tempfile.TemporaryDirectory() as directory:
            image = Path(directory) / "a.png"
            image.write_bytes(b"img")
            saved = SavedUpload(str(image), "image", "image/png", 3)

            for status_code, expected_status in [(401, 401), (403, 401), (429, 429), (500, 502)]:
                with patch.object(bitmind.requests, "post", return_value=Mock(status_code=status_code)):
                    with self.assertRaises(AnalysisError) as ctx:
                        bitmind.analyze_image(saved, secret)
                    self.assertEqual(ctx.exception.status_code, expected_status)
                    self.assertNotIn(secret, ctx.exception.message)

            with patch.object(bitmind.requests, "post", side_effect=requests.Timeout("timed out")):
                with self.assertRaises(AnalysisError) as ctx:
                    bitmind.analyze_image(saved, secret)
                self.assertEqual(ctx.exception.status_code, 504)
                self.assertNotIn(secret, ctx.exception.message)

            with patch.object(bitmind.requests, "post", side_effect=requests.ConnectionError("dns fail")):
                with self.assertRaises(AnalysisError) as ctx:
                    bitmind.analyze_image(saved, secret)
                self.assertEqual(ctx.exception.status_code, 502)
                self.assertNotIn(secret, ctx.exception.message)

            bad_json = Mock(status_code=200)
            bad_json.json.side_effect = ValueError("not json")
            with patch.object(bitmind.requests, "post", return_value=bad_json):
                with self.assertRaises(AnalysisError) as ctx:
                    bitmind.analyze_image(saved, secret)
                self.assertEqual(ctx.exception.status_code, 502)

            missing_verdict = Mock(status_code=200)
            missing_verdict.json.return_value = {"confidence": 0.5}
            with patch.object(bitmind.requests, "post", return_value=missing_verdict):
                with self.assertRaises(AnalysisError) as ctx:
                    bitmind.analyze_image(saved, secret)
                self.assertEqual(ctx.exception.status_code, 502)

    def test_rejects_unsupported_media_kind(self):
        saved = SavedUpload("unused.wav", "audio", "audio/wav", 10)
        with self.assertRaises(AnalysisError) as ctx:
            bitmind.analyze_image(saved, "key")
        self.assertEqual(ctx.exception.status_code, 415)


class BitMindRouteTests(unittest.IsolatedAsyncioTestCase):
    async def test_temporary_file_is_removed_even_when_provider_fails(self):
        with tempfile.TemporaryDirectory() as directory:
            image = Path(directory) / "photo"
            image.write_bytes(b"img")
            saved = SavedUpload(str(image), "image", "image/png", 3)

            async def run_inline(function, *args):
                if function is bitmind.analyze_image:
                    raise AnalysisError("Provider unavailable", 502)
                return None

            with patch.object(routes, "run_in_threadpool", side_effect=run_inline), \
                 patch.object(routes, "save_upload", new=AsyncMock(return_value=saved)):
                with self.assertRaises(AnalysisError):
                    await routes.analyze_image_bitmind(Mock(), Mock(), "bm_secret")
            self.assertFalse(image.exists())

    async def test_temporary_video_is_removed_even_when_provider_fails(self):
        with tempfile.TemporaryDirectory() as directory:
            video = Path(directory) / "clip"
            video.write_bytes(b"vid")
            saved = SavedUpload(str(video), "video", "video/mp4", 3)

            async def run_inline(function, *args):
                if function is bitmind.analyze_video:
                    raise AnalysisError("Provider unavailable", 502)
                return None

            with patch.object(routes, "run_in_threadpool", side_effect=run_inline), \
                 patch.object(routes, "save_upload", new=AsyncMock(return_value=saved)):
                with self.assertRaises(AnalysisError):
                    await routes.analyze_video_bitmind(Mock(), Mock(), "bm_secret")
            self.assertFalse(video.exists())


def test_bitmind_routes_validate_key_and_format():
    client = TestClient(app)
    orig_rl = settings.rate_limit_enabled
    settings.rate_limit_enabled = False
    try:
        for path in ("/api/v1/analyze/image/bitmind", "/api/v1/analyze/video/bitmind"):
            # Missing/whitespace API key -> 422
            r = client.post(
                path,
                files={"file": ("a.bin", b"payload", "application/octet-stream")},
                headers={"X-BitMind-Key": "   "},
            )
            assert r.status_code == 422
            assert "BitMind API key" in r.json()["error"]

            # Unsupported file format -> 415
            r2 = client.post(
                path,
                files={"file": ("notes.txt", b"hello world", "text/plain")},
                headers={"X-BitMind-Key": "valid-key"},
            )
            assert r2.status_code == 415
    finally:
        settings.rate_limit_enabled = orig_rl
