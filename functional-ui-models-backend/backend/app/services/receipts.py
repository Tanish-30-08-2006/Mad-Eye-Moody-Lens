"""B4. Signed result receipts (docs/features/02-explainability.md).

The forensic report is built in the browser, because its heatmaps are drawn over the
user's own file and the server never keeps it. So that a third party can check that a
shared report was not edited, the report embeds a receipt from
``GET /analyses/{id}/receipt``: the verdict, scores and model revisions, signed with
HMAC-SHA256. ``POST /receipts/verify`` recomputes the signature.

Design decisions

* **HMAC, not a public-key signature.** Only this server can verify, which matches how a
  receipt is used (you ask the service that issued it) and needs no key management beyond
  one secret. Ed25519 is the upgrade if offline verification is ever required.
* **Key separation.** The key is ``MML_RECEIPT_SECRET`` or, when that is unset,
  HMAC(``MML_CLIENT_HASH_SECRET``, a fixed label). Rate-limit identities and receipts
  never share a key.
* **Canonical JSON.** The signature covers every field except ``signature``, including
  ``algorithm`` and ``key_id`` (so neither can be swapped), serialised with sorted keys
  and no whitespace. Both signing and verifying serialise through the ``Receipt`` model,
  so a browser's ``1`` and Python's ``1.0`` are the same number.
* **Verifiable after retention.** Verification needs only the key, not the stored row,
  so a receipt stays checkable after the result itself is deleted (7 days).
* **Nothing identifying.** No media, file name, file hash or IP: only what the result row
  already holds. Pure Python, safe in the API process.
"""

from __future__ import annotations

import hashlib
import hmac
import json
from typing import Any

from pydantic import ValidationError

from app.core.config import settings
from app.schemas import Receipt, ReceiptCheck

KEY_LABEL = b"mml-receipt-key-v1"
MAX_RECEIPT_BYTES = 64 * 1024  # a real receipt is ~1 KB; anything far larger is not one

VALID = "This receipt was issued by this service and nothing in it has been changed."
TAMPERED = "This receipt doesn't match its signature: something in it was changed."
OTHER_KEY = "This receipt was signed with a key this service no longer uses, so it can't be checked."
NOT_A_RECEIPT = "This is not a receipt from this service."


def _key() -> bytes:
    if settings.receipt_secret:
        return settings.receipt_secret.encode()
    return hmac.new(settings.client_hash_secret.encode(), KEY_LABEL, hashlib.sha256).digest()


def key_id() -> str:
    """Short public id of the current key: tells a rotated key apart from a tampered receipt."""
    return hashlib.sha256(b"mml-receipt-key-id|" + _key()).hexdigest()[:16]


def _canonical(receipt: Receipt) -> bytes:
    body = receipt.model_dump(mode="json", exclude={"signature"})
    return json.dumps(body, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()


def _signature(receipt: Receipt) -> str:
    return hmac.new(_key(), _canonical(receipt), hashlib.sha256).hexdigest()


def sign(fields: dict[str, Any]) -> Receipt:
    """A receipt over ``fields`` (every ``Receipt`` field except the key id and signature)."""
    unsigned = Receipt(**fields, key_id=key_id(), signature="")
    return unsigned.model_copy(update={"signature": _signature(unsigned)})


def verify(receipt: Receipt) -> ReceiptCheck:
    if not hmac.compare_digest(receipt.key_id, key_id()):
        return ReceiptCheck(valid=False, message=OTHER_KEY)
    if not hmac.compare_digest(receipt.signature, _signature(receipt)):
        return ReceiptCheck(valid=False, message=TAMPERED)
    return ReceiptCheck(valid=True, message=VALID)


def verify_bytes(raw: bytes) -> ReceiptCheck:
    """Verify a request body. Anything that does not parse as a receipt is simply not valid."""
    try:
        receipt = Receipt.model_validate_json(raw)
    except ValidationError:
        return ReceiptCheck(valid=False, message=NOT_A_RECEIPT)
    return verify(receipt)
