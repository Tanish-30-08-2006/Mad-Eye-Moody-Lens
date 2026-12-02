"""Prometheus metrics (design doc Section 10).

The API exposes them on ``/api/v1/metrics`` (blocked at nginx). Workers run in
separate processes; they expose their own registry on ``MML_WORKER_METRICS_PORT``
when set, so the API never needs to aggregate across processes.
"""

from __future__ import annotations

from prometheus_client import Counter, Gauge, Histogram

HTTP_REQUESTS = Counter("mml_http_requests_total", "HTTP requests", ["route", "status"])
HTTP_SECONDS = Histogram("mml_http_request_seconds", "HTTP latency", ["route"])

ANALYSIS_SECONDS = Histogram(
    "mml_analysis_seconds",
    "Time spent per analysis stage",
    ["media_type", "stage"],
    buckets=(0.1, 0.25, 0.5, 1, 2, 4, 8, 15, 30, 60, 120, 300),
)
MODEL_SECONDS = Histogram(
    "mml_model_inference_seconds",
    "Per-call model inference time",
    ["model"],
    buckets=(0.01, 0.05, 0.1, 0.25, 0.5, 1, 2, 4, 8),
)
VERDICTS = Counter("mml_verdicts_total", "Verdicts returned", ["media_type", "verdict"])
FAILURES = Counter("mml_analysis_failures_total", "Failed analyses", ["media_type", "reason"])
QUEUE_DEPTH = Gauge("mml_queue_depth", "Tasks waiting per queue", ["queue"])
WORKERS_READY = Gauge("mml_workers_ready", "Workers with models loaded per queue", ["queue"])
RATE_LIMITED = Counter("mml_rate_limited_total", "Requests rejected by rate limiting", ["bucket"])
# D2, E1
RESULT_CACHE = Counter("mml_result_cache_total", "Content-hash result cache lookups", ["media_type", "outcome"])
SSE_STREAMS = Gauge("mml_sse_streams", "Open job event streams (Server-Sent Events)")
# D3: lazy models unloaded by the memory manager (worker processes, MML_WORKER_METRICS_PORT).
MODEL_UNLOADS = Counter("mml_model_unloads_total", "Idle lazy models unloaded to free memory", ["model"])
# C5 (recomputed from Redis day counts at each scrape, so worker-side scores are visible here).
SCORE_PSI = Gauge(
    "mml_score_psi", "Score drift (PSI) of the last window vs its reference", ["media_type", "series", "reference"]
)
SCORED_WINDOW = Gauge("mml_scored_window", "Scores counted in the monitoring window", ["media_type", "series"])
UNCERTAIN_RATE = Gauge("mml_uncertain_rate", "Share of 'uncertain' verdicts in the monitoring window", ["media_type"])
# E2: delivered | retry | failed (retries exhausted) | refused (address no longer allowed) | skipped
WEBHOOKS = Counter("mml_webhook_deliveries_total", "Webhook delivery attempts by outcome", ["outcome"])
