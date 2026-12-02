"""D3 model memory manager: unload/reload, LRU policy, no unload mid-task, honest readiness."""

from __future__ import annotations

import threading

import pytest
from fastapi.testclient import TestClient

from app.core.config import settings
from app.detectors.registry import get_registry, load_for_queues
from app.services import heartbeat, memory
from app.services.memory import MemoryManager


class Clock:
    def __init__(self, t: float = 1000.0) -> None:
        self.t = t

    def __call__(self) -> float:
        return self.t


def _manager(lazy=("image", "audio"), idle_s=60.0, soft_mb=0, rss=lambda: 3000.0, clock=None):  # noqa: ANN001, ANN202
    reg = get_registry()
    for key in ("image", "face", "audio"):
        reg[key].ensure_loaded()
    return MemoryManager(reg, set(lazy), idle_s, soft_mb, rss=rss, clock=clock or Clock(), trim=lambda: None), reg


# ------------------------------------------------------------------ detector
def test_unload_and_reload_on_next_use():
    det = get_registry()["image"]
    det.ensure_loaded()
    stamped = det.last_used
    assert det.loaded and det.unloadable and stamped > 0
    assert det.unload() is True and not det.loaded
    assert det.unload() is False  # already unloaded
    from PIL import Image

    det.predict_pil(Image.new("RGB", (32, 32)))  # every prediction calls ensure_loaded()
    assert det.loaded and det.last_used >= stamped


def test_composites_cannot_be_unloaded_and_follow_the_face_model():
    reg = get_registry()
    reg["video"].ensure_loaded()
    assert reg["video"].loaded and not reg["video"].unloadable
    with pytest.raises(TypeError):
        reg["video"].unload()
    reg["face"].unload()
    assert not reg["video"].loaded  # the shared face weights are gone, so video isn't resident


def test_load_failure_is_reported_then_cleared(monkeypatch):
    det = get_registry()["audio"]
    if det.loaded:
        det.unload()
    monkeypatch.setattr(type(det), "load", lambda self: (_ for _ in ()).throw(RuntimeError("bad weights")))
    with pytest.raises(RuntimeError):
        det.ensure_loaded()
    assert det.load_failed and not det.loaded
    monkeypatch.undo()
    det.ensure_loaded()
    assert det.loaded and not det.load_failed


# ------------------------------------------------------------------ policy
def test_only_idle_lazy_models_are_unloaded_lru_first():
    clock = Clock()
    mgr, reg = _manager(clock=clock)
    reg["image"].last_used, reg["audio"].last_used, reg["face"].last_used = 900.0, 800.0, 0.0
    clock.t = 950.0
    assert mgr.candidates() == ["audio"]  # image used 50 s ago (< 60 s idle); face isn't lazy
    clock.t = 1000.0
    assert mgr.candidates() == ["audio", "image"]  # least recently used first
    assert mgr.sweep() == ["audio", "image"]
    assert not reg["image"].loaded and not reg["audio"].loaded and reg["face"].loaded


def test_stops_once_under_the_soft_limit():
    readings = [3000.0, 1500.0]  # over before the first unload, under after it

    def rss() -> float:
        return readings.pop(0) if len(readings) > 1 else readings[0]

    mgr, reg = _manager(soft_mb=2000, rss=rss)
    reg["audio"].last_used, reg["image"].last_used = 1.0, 2.0
    assert mgr.sweep() == ["audio"] and reg["image"].loaded


def test_under_budget_or_unknown_rss_keeps_everything():
    mgr, reg = _manager(soft_mb=4000, rss=lambda: 3000.0)
    reg["audio"].last_used = reg["image"].last_used = 0.0
    assert mgr.sweep() == []
    mgr, _ = _manager(soft_mb=4000, rss=lambda: None)
    assert mgr.sweep() == []  # can't measure: don't thrash


def test_never_unloads_while_a_task_runs():
    mgr, reg = _manager()
    reg["audio"].last_used = reg["image"].last_used = 0.0
    mgr.task_started()
    assert mgr.sweep() == [] and reg["audio"].loaded
    mgr.task_finished()
    assert mgr.sweep() == ["audio", "image"]


def test_a_task_waits_for_a_sweep_in_progress():
    mgr, _ = _manager()
    mgr.lock.acquire()  # a sweep holding the lock
    t = threading.Thread(target=mgr.task_started)
    t.start()
    t.join(timeout=0.2)
    assert t.is_alive() and mgr.busy == 0  # blocked: it can't start on half-dropped weights
    mgr.lock.release()
    t.join(timeout=2)
    assert mgr.busy == 1


def test_signal_hooks_and_install(monkeypatch):
    monkeypatch.setattr(settings, "lazy_models", [])
    assert memory.install(get_registry()) is None
    memory.on_task_start()  # no manager: no-op
    monkeypatch.setattr(settings, "lazy_models", ["audio"])
    monkeypatch.setattr(MemoryManager, "start_thread", lambda self, interval_s: None)
    mgr = memory.install(get_registry())
    assert mgr is not None and mgr.lazy == {"audio"}
    memory.on_task_start(task_id="t")
    assert mgr.busy == 1
    memory.on_task_end(task_id="t")
    assert mgr.busy == 0
    monkeypatch.setattr(memory, "_manager", None)


def test_lazy_models_are_not_loaded_at_start(monkeypatch):
    monkeypatch.setattr(settings, "lazy_models", ["face"])
    assert memory.lazy_keys() == {"face", "video"}
    assert load_for_queues(["inference.fast", "inference.video"]) == ["image", "audio"]
    reg = get_registry()
    assert not reg["face"].loaded and not reg["video"].loaded and reg["image"].loaded


# ------------------------------------------------------------------ readiness and /models
def _publish(models: dict) -> None:
    heartbeat.publish("w-fast", ["inference.fast"], models)
    heartbeat.publish("w-video", ["inference.video", "maintenance"], models)


def _models(**over: dict) -> dict:
    base = {k: {"name": d.name, "revision": "stub", "loaded": True} for k, d in get_registry().items()}
    for key, values in over.items():
        base[key] = {**base[key], **values}
    return base


def test_an_idle_lazy_model_keeps_the_service_ready(infra):
    from app.main import app

    _publish(_models(audio={"loaded": False, "lazy": True, "failed": False}))
    c = TestClient(app)
    assert c.get("/api/v1/ready").status_code == 200
    audio = next(m for m in c.get("/api/v1/models").json() if m["key"] == "audio")
    assert audio == {**audio, "loaded": True, "resident": False, "lazy": True}
    image = next(m for m in c.get("/api/v1/models").json() if m["key"] == "image")
    assert image["resident"] is True and image["lazy"] is False


def test_a_lazy_model_that_failed_to_load_is_not_servable(infra):
    from app.main import app

    _publish(_models(audio={"loaded": False, "lazy": True, "failed": True}))
    c = TestClient(app)
    assert c.get("/api/v1/ready").status_code == 503
    assert next(m for m in c.get("/api/v1/models").json() if m["key"] == "audio")["loaded"] is False


def test_heartbeats_from_older_workers_still_work(infra):
    _publish(_models())  # no lazy/failed keys at all
    assert heartbeat.ready_queues()["inference.fast"] == 1
    assert heartbeat.servable({}) is False and heartbeat.servable({"loaded": True}) is True


# ------------------------------------------------------------------ real model
def test_real_face_model_unloads_and_reloads_with_the_checksum(tmp_path, monkeypatch):
    torch = pytest.importorskip("torch")
    pytest.importorskip("torchvision")
    pytest.importorskip("cv2")
    import hashlib
    import os

    import numpy as np
    from PIL import Image
    from torchvision import models

    from app.detectors.face import EfficientNetFaceDetector

    url = "https://huggingface.co/Xicor9/efficientnet-b0-ffpp-c23/resolve/main/efficientnet_b0_ffpp_c23.pth"
    monkeypatch.setenv("TORCH_HOME", str(tmp_path))
    torch.hub.set_dir(str(tmp_path / "hub"))
    (tmp_path / "hub" / "checkpoints").mkdir(parents=True)
    torch.manual_seed(0)
    m = models.efficientnet_b0(weights=None)
    m.classifier[1] = torch.nn.Linear(m.classifier[1].in_features, 2)
    path = tmp_path / "hub" / "checkpoints" / os.path.basename(url)
    torch.save(m.state_dict(), path)
    det = EfficientNetFaceDetector("x", url, sha256=hashlib.sha256(path.read_bytes()).hexdigest())

    crop = Image.fromarray(np.random.default_rng(0).integers(0, 255, (160, 160, 3), dtype=np.uint8))
    before = det.score_crops([crop])
    assert det.unload() and det.model is None and det.tf is None
    assert det.score_crops([crop]) == pytest.approx(before)  # reloaded from the local cache
    path.write_bytes(b"tampered")
    det.unload()
    with pytest.raises(RuntimeError, match="SHA-256"):
        det.ensure_loaded()  # a reload re-checks the weights, it doesn't trust the first check
    assert det.load_failed


# ------------------------------------------------------------------ process helpers
def test_rss_reader_and_trim_are_safe_here():
    rss = memory.current_rss_mb()
    assert rss is None or rss > 10  # Linux /proc or psutil; None elsewhere is fine
    memory._return_memory_to_os()  # gc + malloc_trim where glibc exists; never raises


def test_background_thread_sweeps_and_survives_errors():
    mgr, reg = _manager()
    reg["audio"].last_used = reg["image"].last_used = 0.0
    calls = {"n": 0}
    real = mgr.sweep

    def flaky() -> list[str]:
        calls["n"] += 1
        if calls["n"] == 1:
            raise RuntimeError("first sweep fails")
        return real()

    mgr.sweep = flaky  # type: ignore[method-assign]
    done = threading.Event()
    orig_trim = mgr._trim
    mgr._trim = lambda: (orig_trim(), done.set())  # type: ignore[method-assign]
    t = mgr.start_thread(0.01)
    assert done.wait(timeout=5) and t.daemon and calls["n"] >= 2
    assert not reg["audio"].loaded


def test_unknown_rss_warns_once(monkeypatch):
    mgr, _ = _manager(soft_mb=100, rss=lambda: None)
    assert mgr._over_budget() is False and mgr._warned_no_rss
    assert mgr._over_budget() is False
