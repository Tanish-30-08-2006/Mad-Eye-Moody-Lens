"""Synthetic media for the evidence tests (no binary fixtures are committed).

Every file is generated in the test from a fixed seed, so results are reproducible
and nothing with real people, real EXIF or real prompts lives in the repository.
The thresholds in ``app/core/config.py`` were set between the clean and manipulated
values these fixtures produce (docs/features/01-detection.md, A3 "Tests").
"""

from __future__ import annotations

import datetime
import io
import json
import os
import subprocess
from dataclasses import dataclass

import numpy as np
from PIL import Image, PngImagePlugin


# ------------------------------------------------------------------ images
def texture(size: int = 512, seed: int = 0, noise: float = 4.0, cell: int = 8) -> Image.Image:
    """Photo-like texture: smooth random colour field + fine sensor-like noise."""
    rng = np.random.default_rng(seed)
    base = rng.normal(128, 40, (size // cell, size // cell, 3))
    img = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8)).resize((size, size), Image.BICUBIC)
    arr = np.asarray(img).astype(np.float32) + rng.normal(0, noise, (size, size, 3))
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))


def jpeg_roundtrip(img: Image.Image, quality: int) -> Image.Image:
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=quality)
    buf.seek(0)
    with Image.open(buf) as out:
        return out.convert("RGB")


def jpeg_bytes(img: Image.Image, quality: int = 90, **kwargs: object) -> bytes:
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=quality, **kwargs)
    return buf.getvalue()


def png_bytes(img: Image.Image, text: dict[str, str] | None = None) -> bytes:
    info = PngImagePlugin.PngInfo()
    for k, v in (text or {}).items():
        info.add_text(k, v)
    buf = io.BytesIO()
    img.save(buf, "PNG", pnginfo=info)
    return buf.getvalue()


SPLICE_BOX = (192, 320)  # rows/cols of the pasted square in a 512 x 512 image


def spliced(seed: int = 0) -> tuple[Image.Image, Image.Image]:
    """(clean, spliced): a q=50 JPEG photo, and the same with a sharp uncompressed patch pasted in."""
    clean = jpeg_roundtrip(texture(seed=seed), 50)
    donor = np.asarray(texture(seed=seed + 5, noise=20))
    arr = np.asarray(clean).copy()
    a, b = SPLICE_BOX
    arr[a:b, a:b] = donor[a:b, a:b]
    return clean, Image.fromarray(arr)


def noisy_region(seed: int = 0, sigma: float = 20.0) -> Image.Image:
    """A region with much stronger noise than the rest (inconsistent 'sensor' noise)."""
    base = np.asarray(jpeg_roundtrip(texture(seed=seed), 70)).astype(np.float32)
    rng = np.random.default_rng(seed + 1)
    a, b = 160, 320
    base[a:b, a:b] += rng.normal(0, sigma, (b - a, b - a, 3))
    return Image.fromarray(np.clip(base, 0, 255).astype(np.uint8))


def periodic(period: int = 8, amplitude: float = 2.0, seed: int = 3) -> Image.Image:
    """A faint checkerboard of the given period: the trace up-sampling layers leave."""
    base = np.asarray(texture(seed=seed)).astype(np.float32)
    n = base.shape[0]
    yy, xx = np.mgrid[0:n, 0:n]
    pattern = amplitude * np.sign(np.cos(2 * np.pi * xx / period) * np.cos(2 * np.pi * yy / period))
    return Image.fromarray(np.clip(base + pattern[..., None], 0, 255).astype(np.uint8))


def with_exif(img: Image.Image, make: str | None, model: str | None, software: str | None = None) -> bytes:
    exif = Image.Exif()
    if make:
        exif[271] = make
    if model:
        exif[272] = model
    if software:
        exif[305] = software
    return jpeg_bytes(img, 90, exif=exif.tobytes())


# --------------------------------------------------------------- watermark
def sdxl_watermarked(img: Image.Image) -> Image.Image:
    """Embed the SDXL default watermark exactly as diffusers does (BGR, dwtDct)."""
    from imwatermark import WatermarkEncoder

    from app.forensics.watermark_image import SDXL_BITS

    enc = WatermarkEncoder()
    enc.set_watermark("bits", list(SDXL_BITS))
    bgr = np.ascontiguousarray(np.asarray(img.convert("RGB"))[:, :, ::-1])
    return Image.fromarray(np.ascontiguousarray(enc.encode(bgr, "dwtDct")[:, :, ::-1]))


def speechlike(seconds: float = 6.0, sr: int = 16_000, seed: int = 1) -> np.ndarray:
    t = np.linspace(0, seconds, int(seconds * sr), endpoint=False)
    rng = np.random.default_rng(seed)
    y = 0.2 * np.sin(2 * np.pi * 180 * t) * (1 + np.sin(2 * np.pi * 3 * t)) + 0.02 * rng.normal(size=t.size)
    return y.astype(np.float32)


def audioseal_marked(wav: np.ndarray, sr: int = 16_000) -> np.ndarray:
    """Watermark a waveform with AudioSeal's pretrained generator (needs cached weights)."""
    import torch
    from audioseal import AudioSeal

    from app.forensics.watermark_audio import eager_mode

    gen = AudioSeal.load_generator("audioseal_wm_16bits")
    gen.eval()
    x = torch.from_numpy(wav).reshape(1, 1, -1)
    with torch.inference_mode(), eager_mode():
        wm = gen.get_watermark(x, sample_rate=sr)
    return (x + wm).reshape(-1).numpy()


# -------------------------------------------------------------------- C2PA
@dataclass
class SignerBundle:
    chain_pem: bytes
    key_pem: bytes
    ca_pem: bytes


def c2pa_test_signer(org: str = "MML Test Org") -> SignerBundle:
    """A throwaway test CA + ES256 leaf certificate (C2PA requires a CA-issued signer)."""
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.x509.oid import ExtendedKeyUsageOID, NameOID

    now = datetime.datetime.now(datetime.UTC)

    def name(cn: str) -> x509.Name:
        return x509.Name(
            [x509.NameAttribute(NameOID.COMMON_NAME, cn), x509.NameAttribute(NameOID.ORGANIZATION_NAME, org)]
        )

    def usage(sign: bool, ca: bool) -> x509.KeyUsage:
        return x509.KeyUsage(
            digital_signature=sign, content_commitment=False, key_encipherment=False, data_encipherment=False,
            key_agreement=False, key_cert_sign=ca, crl_sign=ca, encipher_only=False, decipher_only=False,
        )  # fmt: skip

    ca_key = ec.generate_private_key(ec.SECP256R1())
    ca = (
        x509.CertificateBuilder()
        .subject_name(name("MML Test Root"))
        .issuer_name(name("MML Test Root"))
        .public_key(ca_key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - datetime.timedelta(days=1))
        .not_valid_after(now + datetime.timedelta(days=30))
        .add_extension(x509.BasicConstraints(ca=True, path_length=None), critical=True)
        .add_extension(usage(False, True), critical=True)
        .add_extension(x509.SubjectKeyIdentifier.from_public_key(ca_key.public_key()), critical=False)
        .sign(ca_key, hashes.SHA256())
    )
    key = ec.generate_private_key(ec.SECP256R1())
    leaf = (
        x509.CertificateBuilder()
        .subject_name(name("Jane Example"))  # a person's name: must never leave the worker
        .issuer_name(ca.subject)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - datetime.timedelta(days=1))
        .not_valid_after(now + datetime.timedelta(days=30))
        .add_extension(x509.BasicConstraints(ca=False, path_length=None), critical=True)
        .add_extension(usage(True, False), critical=True)
        .add_extension(x509.ExtendedKeyUsage([ExtendedKeyUsageOID.EMAIL_PROTECTION]), critical=False)
        .add_extension(x509.AuthorityKeyIdentifier.from_issuer_public_key(ca_key.public_key()), critical=False)
        .add_extension(x509.SubjectKeyIdentifier.from_public_key(key.public_key()), critical=False)
        .sign(ca_key, hashes.SHA256())
    )
    pem = serialization.Encoding.PEM
    return SignerBundle(
        chain_pem=leaf.public_bytes(pem) + ca.public_bytes(pem),
        key_pem=key.private_bytes(pem, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()),
        ca_pem=ca.public_bytes(pem),
    )


IPTC = "http://cv.iptc.org/newscodes/digitalsourcetype/"


def c2pa_signed_jpeg(
    signer: SignerBundle, source_type: str | None = "trainedAlgorithmicMedia", **manifest_extra
) -> bytes:
    """A small JPEG with a signed C2PA manifest whose c2pa.created action has ``source_type``."""
    import c2pa

    action: dict = {"action": "c2pa.created"}
    if source_type:
        action["digitalSourceType"] = IPTC + source_type
    manifest = {
        "claim_generator_info": [{"name": "MML test generator", "version": "1.0"}],
        "title": "secret-holiday-photo.jpg",  # must never leave the worker
        "assertions": [{"label": "c2pa.actions", "data": {"actions": [action]}}],
        **manifest_extra,
    }
    info = c2pa.C2paSignerInfo(alg=b"es256", sign_cert=signer.chain_pem, private_key=signer.key_pem, ta_url=None)
    out = io.BytesIO()
    c2pa.Builder(json.dumps(manifest)).sign(
        c2pa.Signer.from_info(info), "image/jpeg", io.BytesIO(jpeg_bytes(texture(64, seed=7))), out
    )
    return out.getvalue()


# ------------------------------------------------------------------- video
def ffmpeg_mp4(path: str, seconds: float = 1.0, extra: list[str] | None = None) -> str:
    """A tiny ffmpeg-made MP4 (encoder tag 'Lavf...', i.e. re-encoded)."""
    subprocess.run(
        [
            "ffmpeg", "-y", "-loglevel", "error",
            "-f", "lavfi", "-i", f"testsrc=duration={seconds}:size=160x120:rate=10",
            "-c:v", "libx264", "-pix_fmt", "yuv420p", *(extra or []), path,
        ],
        check=True,
    )  # fmt: skip
    assert os.path.getsize(path) > 0
    return path
