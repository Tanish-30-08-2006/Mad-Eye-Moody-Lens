"""CPU inference for the exported Tak et al. SSL-AASIST audio detector."""

from pathlib import Path
from typing import Any

from app.detectors.audio import score_audio
from app.detectors.base import DetectionResult, Detector

SSL_AUDIO_NAME = "SSL Anti-Spoofing (XLS-R + AASIST)"
SSL_AUDIO_QUEUE = "inference.ssl-audio"
WINDOW_SAMPLES = 64_600


class SSLAudioDetector(Detector):
    media_type = "audio"
    name = SSL_AUDIO_NAME
    revision = "Best_LA_model_for_DF"

    def __init__(self, model_path: Path):
        super().__init__()
        self.model_path = model_path
        self.model: Any = None

    def load(self) -> None:
        import torch  # noqa: PLC0415

        self.model = torch.jit.load(str(self.model_path), map_location="cpu").eval()

    def predict(self, path: str) -> DetectionResult:
        import numpy as np  # noqa: PLC0415
        import torch  # noqa: PLC0415

        self.ensure_loaded()

        def score_window(chunk: Any) -> float:
            # The upstream evaluation repeats short windows to 64,600 samples.
            waveform = torch.from_numpy(np.resize(chunk, WINDOW_SAMPLES)).unsqueeze(0)
            with torch.inference_mode():
                logits = self.model(waveform)
                # Upstream class order is spoof (0), bona fide (1).
                return float(logits.softmax(dim=1)[0, 0].item())

        return score_audio(path, self.name, WINDOW_SAMPLES, score_window)
