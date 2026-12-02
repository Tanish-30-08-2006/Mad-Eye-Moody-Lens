"""Forward validated image/video uploads to BitMind Oracle Subnet 34 endpoints."""

from __future__ import annotations

import base64
from typing import Any

import requests

from app.core.errors import AnalysisError
from app.core.uploads import SavedUpload

IMAGE_ENDPOINT = "https://api.bitmind.ai/oracle/v1/34/detect-image"
VIDEO_ENDPOINT = "https://api.bitmind.ai/oracle/v1/34/detect-video"
VIDEO_UPLOAD_URL_ENDPOINT = "https://api.bitmind.ai/oracle/v1/34/get-video-upload-url"
APPLICATION_HEADER = "oracle-api"
DIRECT_VIDEO_MAX_BYTES = 10 * 1024 * 1024
MAX_VIDEO_BYTES = 200 * 1024 * 1024

_VIDEO_EXTENSIONS = {
    "video/mp4": "mp4",
    "video/quicktime": "mov",
    "video/webm": "webm",
    "video/x-matroska": "mkv",
    "video/x-msvideo": "avi",
}


def _auth_headers(api_key: str) -> dict[str, str]:
    return {
        "Authorization": f"Bearer {api_key}",
        "x-bitmind-application": APPLICATION_HEADER,
    }


def _parse_json_response(response: requests.Response) -> dict[str, Any]:
    if response.status_code in (401, 403):
        raise AnalysisError("BitMind rejected the API key. Check the key and try again.", 401)
    if response.status_code == 429:
        raise AnalysisError("BitMind rate limit reached. Please try again later.", 429)
    if not 200 <= response.status_code < 300:
        raise AnalysisError(f"BitMind returned HTTP {response.status_code}.", 502)
    try:
        payload = response.json()
    except ValueError as exc:
        raise AnalysisError("BitMind returned an invalid response.", 502) from exc
    if not isinstance(payload, dict):
        raise AnalysisError("BitMind returned an invalid response.", 502)
    return payload


def _request(url: str, *, timeout: tuple[int, int], **kwargs: Any) -> requests.Response:
    try:
        return requests.post(url, timeout=timeout, allow_redirects=False, **kwargs)
    except requests.Timeout as exc:
        raise AnalysisError("BitMind timed out. Please try again.", 504) from exc
    except requests.RequestException as exc:
        raise AnalysisError("Could not reach BitMind. Check the server's internet connection.", 502) from exc


def analyze_image(saved: SavedUpload, api_key: str) -> dict[str, Any]:
    """Encode a validated image as a Data URI and forward to BitMind detect-image."""
    if saved.kind != "image":
        raise AnalysisError("BitMind image analysis accepts image files only.", 415)
    with open(saved.path, "rb") as fh:
        encoded = base64.b64encode(fh.read()).decode("ascii")
    data_uri = f"data:{saved.mime};base64,{encoded}"
    response = _request(
        IMAGE_ENDPOINT,
        headers=_auth_headers(api_key),
        json={"image": data_uri, "rich": True},
        timeout=(10, 60),
    )
    payload = _parse_json_response(response)
    if not isinstance(payload.get("isAI"), bool):
        raise AnalysisError("BitMind returned an unexpected response without a Boolean verdict.", 502)
    return payload


def analyze_video(saved: SavedUpload, api_key: str) -> dict[str, Any]:
    """Forward a validated video to BitMind detect-video (direct <= 10 MB, presigned S3 > 10 MB)."""
    if saved.kind != "video":
        raise AnalysisError("BitMind video analysis accepts video files only.", 415)
    if saved.size > MAX_VIDEO_BYTES:
        raise AnalysisError("BitMind supports video uploads up to 200 MB.", 413)

    ext = _VIDEO_EXTENSIONS.get(saved.mime, "mp4")
    filename = f"video-upload.{ext}"
    headers = _auth_headers(api_key)

    if saved.size <= DIRECT_VIDEO_MAX_BYTES:
        with open(saved.path, "rb") as video:
            response = _request(
                VIDEO_ENDPOINT,
                headers=headers,
                data={"rich": "true"},
                files={"video": (filename, video, saved.mime)},
                timeout=(10, 180),
            )
        return _require_video_verdict(_parse_json_response(response))

    # BitMind API Gateway caps direct multipart uploads at 10 MB; larger videos use presigned S3 upload.
    presign_resp = _request(
        VIDEO_UPLOAD_URL_ENDPOINT,
        headers=headers,
        json={"filename": filename, "contentType": saved.mime},
        timeout=(10, 60),
    )
    presign = _parse_json_response(presign_resp)
    upload_url = presign.get("url")
    video_url = presign.get("videoUrl")
    fields = presign.get("fields")
    if (
        not isinstance(upload_url, str)
        or not upload_url.startswith("https://")
        or not isinstance(video_url, str)
        or not video_url.startswith("https://")
        or not isinstance(fields, dict)
    ):
        raise AnalysisError("BitMind returned incomplete upload instructions.", 502)

    form_fields = {str(k): str(v) for k, v in fields.items() if v is not None}
    with open(saved.path, "rb") as video:
        upload_resp = _request(
            upload_url,
            data=form_fields,
            files={"file": (filename, video, saved.mime)},
            timeout=(10, 180),
        )
    if not 200 <= upload_resp.status_code < 300:
        raise AnalysisError(f"BitMind temporary video upload failed (HTTP {upload_resp.status_code}).", 502)

    detect_resp = _request(
        VIDEO_ENDPOINT,
        headers=headers,
        json={"video": video_url, "rich": True, "startTime": 0, "fps": 30},
        timeout=(10, 180),
    )
    return _require_video_verdict(_parse_json_response(detect_resp))


def _require_video_verdict(payload: dict[str, Any]) -> dict[str, Any]:
    has_verdict = (
        isinstance(payload.get("isAI"), bool)
        or isinstance(payload.get("prediction"), bool)
        or isinstance(payload.get("label"), str)
    )
    if not has_verdict:
        raise AnalysisError("BitMind returned an unexpected video response without a verdict.", 502)
    return payload
