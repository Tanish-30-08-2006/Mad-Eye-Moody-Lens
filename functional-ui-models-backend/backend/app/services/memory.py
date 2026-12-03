"""D3. Model memory manager: lazy load, idle unload (docs/features/04-performance.md).

Models listed in ``MML_LAZY_MODELS`` are skipped at worker start and load on first use (every
prediction calls ``Detector.ensure_loaded``). A background thread in each worker process unloads
the least recently used of them once it has been idle ``MML_MODEL_IDLE_S`` and the process RSS
is above ``MML_WORKER_RSS_SOFT_MB`` (0 = whenever idle). It exists so rare, heavy models can
share a worker's memory budget (CLAUDE.md rule 3) without holding RAM all day.

Invariants
* **Never mid-prediction.** Workers run one task at a time (``--concurrency=1``), but the
  sweep runs on its own thread. Celery's ``task_prerun``/``task_postrun`` signals count running
  tasks under ``lock``, and a sweep runs only while holding ``lock`` with no task running, so
  a task can't start while weights are being dropped, nor be unloaded under.
* **One registry** (CLAUDE.md rule 5): the manager unloads the instances ``get_registry()``
  built; it never builds or replaces any.
* **Honest heartbeats.** Unloaded models report ``loaded=false`` with ``lazy=true``; readiness
  (``heartbeat.ready_queues``) counts a lazy model that hasn't failed as servable, so ``/ready``
  stays green while the first request pays the load time.
* Freed tensors don't always return to the OS (allocator arenas): after an unload the manager
  runs ``gc.collect()`` and, on glibc, ``malloc_trim(0)``, then re-measures before the next.
"""

from __future__ import annotations

import ctypes
import ctypes.util
import gc
import os
import platform
import threading
import time
from collections.abc import Callable, Mapping
from typing import Any

from app.core.config import settings
from app.core.logging import get_logger

log = get_logger(__name__)


def current_rss_mb() -> float | None:
    """Resident set size *now* (not the peak), or None where it can't be read cheaply."""
    if platform.system() == "Linux":
        try:
            with open("/proc/self/statm", encoding="ascii") as fh:
                pages = int(fh.read().split()[1])
            return pages * os.sysconf("SC_PAGE_SIZE") / (1024 * 1024)
        except (OSError, ValueError, IndexError):
            return None
    try:
        import psutil  # type: ignore[import-untyped]  # noqa: PLC0415 - optional, dev machines only

        return float(psutil.Process().memory_info().rss) / (1024 * 1024)
    except Exception:  # noqa: BLE001 - not installed / not permitted
        return None


def _return_memory_to_os() -> None:
    gc.collect()
    if platform.system() != "Linux":
        return
    try:
        libc = ctypes.CDLL(ctypes.util.find_library("c") or "libc.so.6")
        libc.malloc_trim(0)
    except (OSError, AttributeError):
        pass  # musl or no glibc: gc.collect() is all we can do


class MemoryManager:
    def __init__(
        self,
        registry: Mapping[str, Any],
        lazy: set[str],
        idle_s: float,
        soft_mb: int,
        rss: Callable[[], float | None] = current_rss_mb,
        clock: Callable[[], float] = time.monotonic,
        trim: Callable[[], None] = _return_memory_to_os,
    ) -> None:
        self.registry, self.lazy = registry, set(lazy)
        self.idle_s, self.soft_mb = idle_s, soft_mb
        self._rss, self._clock, self._trim = rss, clock, trim
        self.lock = threading.Lock()
        self.busy = 0
        self._warned_no_rss = False

    # ------------------------------------------------------------ task signals
    def task_started(self) -> None:
        with self.lock:  # waits for a sweep in progress: never start on half-dropped weights
            self.busy += 1

    def task_finished(self) -> None:
        with self.lock:
            self.busy = max(0, self.busy - 1)

    # ------------------------------------------------------------ policy
    def _over_budget(self) -> bool:
        if self.soft_mb <= 0:
            return True
        rss = self._rss()
        if rss is None:
            if not self._warned_no_rss:
                log.warning("memory_rss_unavailable", soft_mb=self.soft_mb)
                self._warned_no_rss = True
            return False  # can't tell: keep models rather than thrash
        return rss > self.soft_mb

    def candidates(self) -> list[str]:
        """Idle, resident, unloadable lazy models, least recently used first."""
        now = self._clock()
        found = []
        for key in self.lazy:
            det = self.registry.get(key)
            if det is None or not det.unloadable or not det.loaded:
                continue
            if now - det.last_used >= self.idle_s:
                found.append((det.last_used, key))
        return [k for _, k in sorted(found)]

    def sweep(self) -> list[str]:
        """Unload idle lazy models while over budget; returns the keys unloaded."""
        from app.core.metrics import MODEL_UNLOADS  # noqa: PLC0415

        unloaded: list[str] = []
        with self.lock:
            if self.busy:
                return unloaded
            for key in self.candidates():
                if not self._over_budget():
                    break
                if self.registry[key].unload():
                    unloaded.append(key)
                    MODEL_UNLOADS.labels(key).inc()
                    self._trim()
        if unloaded:
            log.info("models_unloaded", models=unloaded, rss_mb=self._rss())
        return unloaded

    def start_thread(self, interval_s: float) -> threading.Thread:
        def loop() -> None:
            while True:
                time.sleep(interval_s)
                try:
                    self.sweep()
                except Exception:  # noqa: BLE001 - a failed sweep must not kill the worker
                    log.warning("memory_sweep_failed", exc_info=True)

        t = threading.Thread(target=loop, name="mml-memory", daemon=True)
        t.start()
        return t


# ------------------------------------------------------------------ process wiring
_manager: MemoryManager | None = None


def lazy_keys() -> set[str]:
    """Configured lazy keys; ``video`` follows ``face`` (it is a composite over that instance)."""
    keys: set[str] = set(settings.lazy_models)
    if "face" in keys:
        keys.add("video")
    return keys


def install(registry: Mapping[str, Any]) -> MemoryManager | None:
    """Called once per worker process (``worker_process_init``). None when nothing is lazy."""
    global _manager
    lazy: set[str] = set(settings.lazy_models)
    if not lazy:
        _manager = None
        return None
    _manager = MemoryManager(registry, lazy, settings.model_idle_s, settings.worker_rss_soft_mb)
    _manager.start_thread(settings.memory_check_interval_s)
    log.info(
        "memory_manager_started", lazy=sorted(lazy), idle_s=settings.model_idle_s, soft_mb=settings.worker_rss_soft_mb
    )
    return _manager


def on_task_start(**_kwargs: Any) -> None:
    if _manager is not None:
        _manager.task_started()


def on_task_end(**_kwargs: Any) -> None:
    if _manager is not None:
        _manager.task_finished()
