"""Mad-Eye Moody Lens SDK: a typed client and the ``mml`` command for the /api/v1 API (Sprint 3, G5).

The SDK never loads a model: every analysis goes to a Moody Lens server, so results match
the web app exactly (same models, bands, limits and privacy rules).
"""

from mml_sdk.client import ApiError, MoodyLensClient
from mml_sdk.media import UnsupportedFile, detect_kind
from mml_sdk.webhooks import InvalidWebhook, parse_webhook, verify_webhook

__all__ = [
    "ApiError",
    "InvalidWebhook",
    "MoodyLensClient",
    "UnsupportedFile",
    "detect_kind",
    "parse_webhook",
    "verify_webhook",
    "__version__",
]
__version__ = "0.1.0"
