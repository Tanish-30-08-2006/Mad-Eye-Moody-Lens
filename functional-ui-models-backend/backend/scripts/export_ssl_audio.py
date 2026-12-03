"""Export the trusted upstream SSL-AASIST checkpoint for CPU inference in Docker.

Run this script with the upstream repository's Fairseq Python environment.
"""

import argparse
import importlib.util
import inspect
import os
import sys
import tempfile
from contextlib import contextmanager
from pathlib import Path
from unittest.mock import patch


@contextmanager
def upstream_environment(source: Path):
    """Resolve upstream absolute imports and relative resources only while exporting."""
    old_cwd, old_path = Path.cwd(), sys.path[:]
    try:
        sys.path.insert(0, str(source))
        os.chdir(source)
        yield
    finally:
        os.chdir(old_cwd)
        sys.path[:] = old_path


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="SSL_Anti-spoofing checkout containing model.py and xlsr2_300m.pt")
    parser.add_argument("checkpoint", type=Path, help="Trusted upstream SSL-AASIST state dictionary")
    parser.add_argument("output", type=Path, help="Output TorchScript model")
    args = parser.parse_args()

    import torch  # noqa: PLC0415
    from fairseq.models.wav2vec import wav2vec2  # noqa: PLC0415

    source = args.source.resolve()
    checkpoint, output = args.checkpoint.resolve(), args.output.resolve()
    if not (source / "model.py").is_file():
        parser.error("The source directory must contain model.py")
    if not checkpoint.is_file():
        parser.error(f"Checkpoint does not exist: {checkpoint}")
    if not (source / "xlsr2_300m.pt").is_file():
        parser.error("The source directory must contain xlsr2_300m.pt")
    with upstream_environment(source):
        spec = importlib.util.spec_from_file_location("ssl_aasist_source", source / "model.py")
        assert spec is not None and spec.loader is not None
        upstream = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(upstream)

        torch.set_num_threads(2)
        torch.manual_seed(7)
        print("Loading the SSL encoder and anti-spoofing checkpoint", flush=True)
        device = torch.device("cpu")
        model = upstream.Model(args=None, device=device)
        load_options = {"weights_only": True} if "weights_only" in inspect.signature(torch.load).parameters else {}
        weights = torch.load(str(checkpoint), map_location=device, **load_options)
        model.load_state_dict({k[7:] if k.startswith("module.") else k: v for k, v in weights.items()}, strict=True)
        del weights
        model.eval()
        print("Tracing and comparing eager and exported logits", flush=True)
        noise = torch.randn(1, 64_600) * 0.05
        tone = (0.1 * torch.sin(torch.arange(64_600) * (2 * 3.14159265 * 440 / 16_000))).unsqueeze(0)

        def pad_fixed_length(tensor, multiple, dim=-1, value=0):
            # During tracing, old Fairseq receives a Tensor from size() and calls float.is_integer().
            if tensor is None:
                return None, 0
            remainder = -int(tensor.size(dim)) % multiple
            if not remainder:
                return tensor, 0
            pad_offset = (0,) * (-1 - dim) * 2
            return torch.nn.functional.pad(tensor, (*pad_offset, 0, remainder), value=value), remainder

        with torch.no_grad():
            with patch.object(wav2vec2, "pad_to_multiple", pad_fixed_length):
                exported = torch.jit.trace(model, noise, check_trace=False)
            for waveform in (noise, tone):
                expected = model(waveform)
                actual = exported(waveform)
                if not torch.allclose(expected, actual, rtol=1e-4, atol=1e-5):
                    raise RuntimeError("Exported logits differ from the upstream model.")
        output.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(prefix=f".{output.name}.", suffix=".tmp", dir=output.parent, delete=False) as tmp:
            staging = Path(tmp.name)
        try:
            torch.jit.save(exported, str(staging))
            torch.jit.load(str(staging), map_location="cpu")
            staging.replace(output)
        finally:
            if staging.exists():
                staging.unlink()
        print(f"Exported {output}", flush=True)


if __name__ == "__main__":
    main()
