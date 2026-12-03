"""E7. OpenTelemetry tracing, API -> Celery -> worker (docs/features/05-platform.md).

Off by default. With ``MML_OTEL_ENDPOINT`` unset (the laptop demo), every ``span()`` is a
no-op and the SDK is never imported. With it set, spans go to an OTLP/HTTP collector
(Jaeger, Tempo, a hosted backend) in batches.

Privacy (CLAUDE.md): span attributes pass an **allow-list** of keys and scalar types.
File names, client IPs, URLs, EXIF, prompts or any free text can't be attached by
accident: an unknown key is dropped, never sent. Route attributes use the *template*
(``/api/v1/analyses/{analysis_id}``), not the raw path.

Propagation: the API injects the W3C ``traceparent`` into a small dict that travels as a
Celery task keyword (``trace``), with the enqueue time, so the worker continues the same
trace and records how long the task waited in the queue.
"""

from __future__ import annotations

import contextlib
import threading
import time
from collections.abc import Iterator
from typing import Any

from app.core.config import settings
from app.core.logging import get_logger

log = get_logger(__name__)

# The only attribute keys a span may carry. Values must be str, int, float or bool.
ALLOWED_ATTRIBUTES = frozenset(
    {
        "mml.media_type",
        "mml.stage",
        "mml.model",
        "mml.extractor",
        "mml.method",
        "mml.target",
        "mml.queue",
        "mml.verdict",
        "mml.cache",
        "mml.analysis_id",
        "mml.job_id",
        "mml.outcome",
        "mml.queue_wait_ms",
        "mml.items",
        "http.request.method",
        "http.route",
        "http.response.status_code",
    }
)
MAX_STRING = 120

_lock = threading.Lock()
_tracer: Any = None
_enabled = False


def clean_attributes(attrs: dict[str, Any]) -> dict[str, Any]:
    """Keep allow-listed keys with scalar values; strings are truncated."""
    out: dict[str, Any] = {}
    for key, value in attrs.items():
        if key not in ALLOWED_ATTRIBUTES or value is None:
            continue
        if isinstance(value, bool | int | float):
            out[key] = value
        elif isinstance(value, str):
            out[key] = value[:MAX_STRING]
    return out


def init_tracing(service_name: str, exporter: Any = None) -> bool:
    """Configure the global tracer once per process. ``exporter`` is for tests (in-memory).

    Returns True when tracing is active. Never raises: tracing must not stop a process.
    """
    global _tracer, _enabled
    with _lock:
        if _enabled:
            return True
        if exporter is None and not settings.otel_endpoint:
            return False
        try:
            from opentelemetry import trace  # noqa: PLC0415
            from opentelemetry.sdk.resources import Resource  # noqa: PLC0415
            from opentelemetry.sdk.trace import TracerProvider  # noqa: PLC0415
            from opentelemetry.sdk.trace.export import BatchSpanProcessor, SimpleSpanProcessor  # noqa: PLC0415

            provider = TracerProvider(resource=Resource.create({"service.name": service_name}))
            if exporter is not None:
                provider.add_span_processor(SimpleSpanProcessor(exporter))
            else:
                from opentelemetry.exporter.otlp.proto.http.trace_exporter import (  # noqa: PLC0415
                    OTLPSpanExporter,
                )

                endpoint = str(settings.otel_endpoint).rstrip("/") + "/v1/traces"
                provider.add_span_processor(BatchSpanProcessor(OTLPSpanExporter(endpoint=endpoint)))
            trace.set_tracer_provider(provider)
            _tracer = provider.get_tracer("mad-eye-moody-lens")
            _enabled = True
            log.info("tracing_enabled", service=service_name)
            return True
        except Exception:  # noqa: BLE001 - observability is optional
            log.warning("tracing_unavailable", exc_info=True)
            return False


def reset() -> None:
    """Tests: back to the no-op state."""
    global _tracer, _enabled
    with _lock:
        _tracer, _enabled = None, False


def enabled() -> bool:
    return _enabled


@contextlib.contextmanager
def span(name: str, context: Any = None, **attrs: Any) -> Iterator[Any]:
    """A span with allow-listed attributes; a no-op when tracing is off.

    Yields an object with ``set(**attrs)`` to add attributes later (also filtered).
    Exceptions are recorded on the span and re-raised unchanged.
    """
    if not _enabled:
        yield _NoopSpan()
        return
    with _tracer.start_as_current_span(name, context=context, attributes=clean_attributes(attrs)) as s:
        yield _SpanHandle(s)


class _NoopSpan:
    def set(self, **attrs: Any) -> None:
        pass


class _SpanHandle:
    def __init__(self, inner: Any) -> None:
        self._inner = inner

    def set(self, **attrs: Any) -> None:
        for key, value in clean_attributes(attrs).items():
            self._inner.set_attribute(key, value)


def inject() -> dict[str, Any] | None:
    """Carrier for a Celery task: W3C trace context + enqueue time (None when tracing is off)."""
    if not _enabled:
        return None
    from opentelemetry.propagate import inject as otel_inject  # noqa: PLC0415

    carrier: dict[str, Any] = {}
    otel_inject(carrier)
    carrier["enqueued_at"] = time.time()
    return carrier


@contextlib.contextmanager
def task_span(name: str, carrier: dict[str, Any] | None, **attrs: Any) -> Iterator[Any]:
    """Worker side: continue the API's trace and record how long the task waited in the queue."""
    if not _enabled:
        yield _NoopSpan()
        return
    from opentelemetry.propagate import extract  # noqa: PLC0415

    carrier = carrier or {}
    ctx = extract({k: v for k, v in carrier.items() if isinstance(v, str)})
    enqueued = carrier.get("enqueued_at")
    if isinstance(enqueued, int | float):
        attrs["mml.queue_wait_ms"] = int(max(0.0, time.time() - enqueued) * 1000)
    with span(name, context=ctx, **attrs) as s:
        yield s
