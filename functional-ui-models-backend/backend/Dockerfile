# syntax=docker/dockerfile:1.4
# One image for every backend role; the compose command picks the role:
#   api          gunicorn app.main:app -k uvicorn.workers.UvicornWorker (ONE worker, see CMD)
#   worker-fast  celery -A app.worker.celery_app worker -Q inference.fast
#   worker-video celery -A app.worker.celery_app worker -Q inference.video,maintenance
#   beat         celery -A app.worker.celery_app beat
FROM python:3.11-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

# ffmpeg: audio extraction + ffprobe validation; libglib/libgomp: OpenCV + PyTorch CPU.
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg libglib2.0-0 libgomp1 \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# CPU-only PyTorch first, so pip never pulls the multi-GB CUDA build (no GPU on the laptop).
RUN pip install torch torchvision --index-url https://download.pytorch.org/whl/cpu
COPY requirements.txt requirements-evidence.txt requirements-onnx.txt ./
RUN pip install -r requirements.txt
# D1: ONNX Runtime (MML_ONNX_MODELS) and the exporter. Resolves without moving torch/transformers.
RUN pip install -r requirements-onnx.txt
# evidence extractors (C2PA, watermarks). --no-deps on purpose: invisible-watermark
# declares opencv-python, whose 5.x overwrites opencv-python-headless's cv2 and has no Haar
# cascades. Transitive dependencies are listed in the file itself.
# pdqhash has no Linux wheel: g++ compiles it and is removed in the same layer.
RUN apt-get update \
 && apt-get install -y --no-install-recommends g++ \
 && pip install --no-deps -r requirements-evidence.txt \
 && apt-get purge -y --auto-remove g++ \
 && rm -rf /var/lib/apt/lists/* \
 && python -c "import cv2; assert hasattr(cv2, 'CascadeClassifier'), 'opencv-python replaced the headless build'"

COPY app ./app
COPY migrations ./migrations
COPY alembic.ini .
COPY scripts ./scripts

# Model caches live on a volume; workers never download at runtime.
ENV HF_HOME=/models/hf \
    TORCH_HOME=/models/torch \
    AUDIOSEAL_CACHE_DIR=/models \
    NO_TORCH_COMPILE=1 \
    HF_HUB_OFFLINE=1 \
    TRANSFORMERS_OFFLINE=1 \
    MML_TMP_DIR=/tmp/mml \
    MML_STORAGE_ROOT=/data/uploads \
    NUMBA_CACHE_DIR=/tmp/numba \
    XDG_CACHE_HOME=/tmp/.cache \
    MPLCONFIGDIR=/tmp/mpl
# ^ librosa's numba JIT and other libraries cache on disk; the containers run
#   read_only, so every cache points at the /tmp tmpfs. AudioSeal's weights are the
#   exception: AUDIOSEAL_CACHE_DIR keeps them on the models volume (/models/audioseal),
#   and NO_TORCH_COMPILE stops AudioSeal calling torch.compile (no C++ toolchain here).

# Non-root user; upload and model volumes are created owned by it.
RUN useradd --create-home --uid 10001 mml \
 && mkdir -p /models /data/uploads /tmp/mml \
 && chown -R mml:mml /models /data /tmp/mml
USER mml

EXPOSE 8000
# ONE worker on purpose: the API never runs a model (blocking waits go to
# Celery workers), so one async worker is enough for the laptop demo.
CMD ["gunicorn", "app.main:app", "-k", "uvicorn.workers.UvicornWorker", "-w", "1", "-b", "0.0.0.0:8000", \
     "--timeout", "90", "--graceful-timeout", "30", "--access-logfile", "-"]
