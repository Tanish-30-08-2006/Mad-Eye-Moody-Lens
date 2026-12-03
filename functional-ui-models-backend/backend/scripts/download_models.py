"""Fill the model volume once, then print the pins to put in .env.

    docker compose -f docker-compose.prod.yml run --rm -e HF_HUB_OFFLINE=0 \
        -e TRANSFORMERS_OFFLINE=0 worker-fast python -m scripts.download_models

Downloads the three Sprint 2 models into HF_HOME / TORCH_HOME, runs each
worker's load self-check (label map, cascade), and prints:
  MML_IMAGE_MODEL_REVISION, MML_AUDIO_MODEL_REVISION  (Hugging Face commit hashes)
  MML_FACE_MODEL_SHA256                                (checksum of the .pth)
  MML_AUDIOSEAL_DETECTOR_SHA256                        (A2, when audioseal is installed)
Optional extras, fetched into MML_WEIGHTS_DIR and checked against their pins:
  --aasist   A6 AASIST.pth (1.3 MB, MIT, github.com/clovaai/aasist)        -> MML_AASIST_ENABLED=true
  --syncnet  A8 syncnet_v2.model (55 MB, MIT, github.com/joonson/syncnet_python) -> MML_SYNCNET_ENABLED=true
After this, workers run with HF_HUB_OFFLINE=1 and never touch the network.
"""

from __future__ import annotations

import hashlib
import os
import pathlib
import sys
import urllib.request

os.environ["HF_HUB_OFFLINE"] = "0"
os.environ["TRANSFORMERS_OFFLINE"] = "0"
os.environ["MML_DETECTOR_BACKEND"] = "real"


# Upstream locations. SyncNet's weights are only published over plain HTTP by the VGG group,
# so the SHA-256 pin in config.py (checked here and again at every load) is what protects them.
EXTRAS = {
    "aasist": (
        "https://raw.githubusercontent.com/clovaai/aasist/main/models/weights/AASIST.pth",
        "aasist/AASIST.pth",
        "aasist_sha256",
    ),
    "syncnet": (
        "http://www.robots.ox.ac.uk/~vgg/software/lipsync/data/syncnet_v2.model",
        "syncnet/syncnet_v2.model",
        "syncnet_sha256",
    ),
}


def fetch_extra(name: str) -> pathlib.Path:
    """Download one extra into MML_WEIGHTS_DIR (skip if already there and correct); verify the pin."""
    from app.core.config import settings

    url, rel, pin_field = EXTRAS[name]
    pin = getattr(settings, pin_field)
    dest = pathlib.Path(settings.weights_dir) / rel
    if not (dest.is_file() and hashlib.sha256(dest.read_bytes()).hexdigest() == pin):
        dest.parent.mkdir(parents=True, exist_ok=True)
        tmp = dest.with_suffix(".part")
        print(f"downloading {name:<7} {url}", flush=True)
        with urllib.request.urlopen(url, timeout=120) as resp, tmp.open("wb") as out:  # noqa: S310 - fixed URLs
            while chunk := resp.read(1 << 20):
                out.write(chunk)
        got = hashlib.sha256(tmp.read_bytes()).hexdigest()
        if got != pin:
            tmp.unlink()
            raise SystemExit(f"{name}: SHA-256 {got} does not match the pin {pin}; refusing to keep it.")
        tmp.replace(dest)
    print(f"{name:<7} ok  {dest}  sha256:{pin[:12]}")
    return dest


def main(argv: list[str] | None = None) -> int:
    import argparse

    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--aasist", action="store_true", help="also fetch the A6 AASIST weights")
    parser.add_argument("--syncnet", action="store_true", help="also fetch the A8 SyncNet weights")
    parser.add_argument("--extras-only", action="store_true", help="fetch only the extras (skip the HF models)")
    args = parser.parse_args(argv)
    extras = [n for n in EXTRAS if getattr(args, n)]
    for name in extras:
        fetch_extra(name)
    if args.extras_only:
        for name in extras:
            print(f"MML_{name.upper()}_ENABLED=true")
        return 0

    from huggingface_hub import HfApi

    from app.core.config import settings
    from app.detectors.face import _sha256
    from app.detectors.registry import get_registry

    reg = get_registry()
    for key in ("image", "face", "audio"):
        print(f"loading {key:<6} {reg[key].name}", flush=True)
        reg[key].ensure_loaded()

    from torch.hub import get_dir

    face_file = os.path.join(get_dir(), "checkpoints", os.path.basename(settings.face_model_url))
    api = HfApi()
    print("\nAll models cached and self-checked. Pin these in .env:\n")
    print(f"MML_IMAGE_MODEL_REVISION={api.model_info(settings.image_model_id).sha}")
    print(f"MML_AUDIO_MODEL_REVISION={api.model_info(settings.audio_model_id).sha}")
    print(f"MML_FACE_MODEL_SHA256={_sha256(face_file)}")
    _audioseal()
    for name in extras:
        print(f"MML_{name.upper()}_ENABLED=true")
    return 0


def _audioseal() -> None:
    """A2: cache AudioSeal's pretrained detector (pickle checkpoint) and print its pin.

    Lands in AUDIOSEAL_CACHE_DIR (the models volume in Docker). Skipped quietly when the
    optional evidence libraries (requirements-evidence.txt) are not installed.
    """
    import importlib.util

    if importlib.util.find_spec("audioseal") is None:
        print("# audioseal not installed: audio watermark check stays off (requirements-evidence.txt)")
        return
    from audioseal import AudioSeal

    from app.forensics.watermark_audio import CARD, cached_checkpoint, file_sha256

    AudioSeal.load_detector(CARD)  # downloads into the AudioSeal cache on first run
    print(f"MML_AUDIOSEAL_DETECTOR_SHA256={file_sha256(cached_checkpoint())}")


if __name__ == "__main__":
    sys.exit(main())
