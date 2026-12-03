"""E4. Batches: several uploads in one request, each its own job (docs/features/05-platform.md).

A batch is only a grouping. Each item is an ordinary job (``services/jobs.py``) on its
own queue: images and audio on ``inference.fast``, video on ``inference.video``. So
progress, cancelling, retries, caching and retention work exactly as for single jobs.

* Redis holds ``batch:<id>`` -> the items' kinds, job ids and refusal messages, for the
  job TTL (24 h). No file names, no media: clients match results by ``index``.
* An item refused at upload (wrong format, too large, corrupt) is recorded with its
  plain-language error and no job; the rest of the batch still runs.
* ``get`` reads every job's live state, so the batch view is never staler than a poll.
"""

from __future__ import annotations

import json
import uuid
from typing import Any, cast

from app.core.config import settings
from app.core.errors import NotFound
from app.core.redis import get_redis
from app.schemas import BatchItem, BatchStatus
from app.services import jobs

FINAL = ("done", "failed")


def _key(batch_id: str) -> str:
    return f"batch:{batch_id}"


def create(items: list[dict[str, Any]]) -> str:
    """Store a batch; each item is ``{"index", "media_type", "job_id"}`` or ``{"index", "error"}``."""
    batch_id = uuid.uuid4().hex
    get_redis().set(_key(batch_id), json.dumps(items), ex=settings.job_ttl_h * 3600)
    return batch_id


def get(batch_id: str) -> BatchStatus:
    try:
        uuid.UUID(hex=batch_id)
    except ValueError as exc:
        raise NotFound("Batch") from exc
    raw = cast("str | None", get_redis().get(_key(batch_id)))  # sync client, decode_responses=True
    if raw is None:
        raise NotFound("Batch")
    items = [_item(entry) for entry in json.loads(raw)]
    finished = [i for i in items if i.status in FINAL]
    progress = sum(1.0 if i.status in FINAL else i.progress for i in items) / max(len(items), 1)
    return BatchStatus(
        batch_id=batch_id,
        status="done" if len(finished) == len(items) else "running",
        total=len(items),
        done=sum(i.status == "done" for i in items),
        failed=sum(i.status == "failed" for i in items),
        progress=round(progress, 3),
        items=items,
    )


def _item(entry: dict[str, Any]) -> BatchItem:
    base = {"index": entry["index"], "media_type": entry.get("media_type")}
    job_id = entry.get("job_id")
    if not job_id:
        return BatchItem(**base, status="failed", error=entry.get("error") or "This file couldn't be analysed.")
    try:
        job = jobs.get_job(job_id)
    except NotFound:
        return BatchItem(**base, job_id=job_id, status="failed", error="The result has expired.")
    return BatchItem(
        **base,
        job_id=job_id,
        status=job.status,
        progress=job.progress,
        stage=job.stage,
        error=job.error,
        result=job.result,
    )
