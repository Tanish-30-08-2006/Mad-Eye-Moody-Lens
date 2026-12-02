"""F3: serve the in-browser image model (Transformers.js layout) under /api/v1/web-models/.

Files only, no model code: the API process never imports torch or onnxruntime for this. Served
under the API prefix so one mechanism works in Vite dev, behind nginx and on Render. The browser
caches the model itself (Cache API), and these responses may also be cached for a day.

The export is ``python -m scripts.export_onnx --web`` (see that module): files live under
``<version>/<model id>/`` (version = the model's SHA-256 prefix), ``web.json`` describes them,
and ``browser_model()`` is what ``GET /features`` reports (or None).
"""

from __future__ import annotations

import json
import pathlib
from typing import Any

from starlette.staticfiles import StaticFiles
from starlette.types import Scope

from app.core.config import settings

MOUNT = "/api/v1/web-models"


class CachedStatic(StaticFiles):
    async def get_response(self, path: str, scope: Scope) -> Any:
        response = await super().get_response(path, scope)
        if response.status_code == 200:
            # Overrides the API's default no-store: these are public model files, not results.
            response.headers["Cache-Control"] = "public, max-age=86400"
        return response


def _root() -> pathlib.Path | None:
    if not settings.web_models_dir:
        return None
    root = pathlib.Path(settings.web_models_dir)
    return root if (root / "web.json").is_file() else None


def browser_model() -> dict[str, Any] | None:
    root = _root()
    if root is None:
        return None
    try:
        meta = json.loads((root / "web.json").read_text(encoding="utf-8"))
        if meta.get("model_id") != settings.image_model_id:
            return None  # an export of another model is never offered
        return {
            "model_id": meta["model_id"],
            "name": meta["name"],
            "path": f"{MOUNT}/{meta['version']}/",  # versioned: browsers cache by URL
            "precision": "int8",
            "size_mb": float(meta["size_mb"]),
            "licence": meta.get("licence", "see the model card"),
        }
    except (OSError, ValueError, KeyError):
        return None


def mount(app: Any) -> None:
    root = _root()
    if root is not None:
        app.mount(MOUNT, CachedStatic(directory=str(root)), name="web-models")
