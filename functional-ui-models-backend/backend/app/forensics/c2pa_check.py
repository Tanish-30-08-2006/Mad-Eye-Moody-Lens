"""A1. C2PA Content Credentials verification (docs/features/01-detection.md).

Reads and validates the file's C2PA manifest store with ``c2pa-python`` (binding of
``c2pa-rs``), offline: remote manifests and OCSP are never fetched (the worker runs
without network, and a remote fetch would tell a third party what is being checked).

What leaves the worker: validation state, whether the signer is on the trust list,
the signing organisation, the claim generator (software name), action names and the
IPTC digital source type. Never: title, author, instance ids, certificate serials,
common names (often a person), thumbnails, or the manifest JSON itself.

Decision table (``direction`` / ``strength``):

=================================  ============================  ==================
Manifest                           Claim                         Evidence
=================================  ============================  ==================
none                               -                             neutral / none
present, hash or signature broken  any                           fake / weak
valid (trusted or not)             generative AI source type     fake / strong
valid + trusted                    digital capture               real / moderate
valid, untrusted                   digital capture               real / weak
valid                              edits only                    neutral / moderate
=================================  ============================  ==================

An AI claim is strong whoever signed it: nobody gains by falsely labelling their own
media as AI-generated, while a capture claim is only as good as the signer.
"""

from __future__ import annotations

import json
from typing import Any

from app.core.config import settings
from app.forensics.base import EvidenceContext, EvidenceExtractor, ExtractorOutput, module_version
from app.schemas import Evidence

IPTC = "http://cv.iptc.org/newscodes/digitalsourcetype/"
# IPTC Digital Source Type vocabulary, grouped by what they mean for this product.
GENERATIVE_SOURCE_TYPES = {"trainedAlgorithmicMedia", "compositeWithTrainedAlgorithmicMedia"}
SYNTHETIC_SOURCE_TYPES = {"algorithmicMedia", "compositeSynthetic", "virtualRecording"}
CAPTURE_SOURCE_TYPES = {
    "digitalCapture",
    "computationalCapture",
    "negativeFilm",
    "positiveFilm",
    "print",
    "minorHumanEdits",
}
# Failure codes that only mean "issuer not on our trust list", not "broken".
TRUST_ONLY_FAILURES = {"signingCredential.untrusted"}

MIME_BY_EXTENSION = {
    "jpg": "image/jpeg",
    "png": "image/png",
    "webp": "image/webp",
    "gif": "image/gif",
    "tif": "image/tiff",
    "heic": "image/heic",
    "avif": "image/avif",
    "mp4": "video/mp4",
    "mov": "video/quicktime",
    "m4a": "audio/mp4",
    "wav": "audio/wav",
    "mp3": "audio/mpeg",
    "flac": "audio/flac",
}


def sniff_mime(path: str) -> str | None:
    """MIME from magic bytes (never from the file name, which is never kept)."""
    import filetype  # noqa: PLC0415

    kind = filetype.guess(path)
    if kind is None:
        return None
    return MIME_BY_EXTENSION.get(kind.extension, kind.mime)


def _source_type(value: str | None) -> str | None:
    if not value:
        return None
    return value.rsplit("/", 1)[-1] if value.startswith(("http://", "https://")) else value


def _context() -> Any:
    """Offline reader settings, plus the trust list when configured."""
    import c2pa  # noqa: PLC0415

    cfg: dict[str, Any] = {"verify": {"remote_manifest_fetch": False, "ocsp_fetch": False}}
    if settings.c2pa_trust_anchors_path:
        with open(settings.c2pa_trust_anchors_path, encoding="utf-8") as fh:
            cfg["trust"] = {"trust_anchors": fh.read()}
    return c2pa.Context(c2pa.Settings.from_dict(cfg))


def summarise_manifest(store: dict[str, Any], state: str | None) -> dict[str, Any]:
    """Reduce a manifest store to the privacy-safe facts listed in the module docstring."""
    manifests = store.get("manifests") or {}
    active = manifests.get(store.get("active_manifest") or "", {})
    generator = None
    info = active.get("claim_generator_info") or []
    if info and isinstance(info, list) and isinstance(info[0], dict):
        generator = " ".join(x for x in (info[0].get("name"), info[0].get("version")) if x) or None
    generator = generator or active.get("claim_generator")
    issuer = (active.get("signature_info") or {}).get("issuer")

    actions: list[str] = []
    agents: list[str] = []
    source_types: set[str] = set()
    for manifest in [active, *[m for k, m in manifests.items() if m is not active]]:
        for assertion in manifest.get("assertions") or []:
            if not str(assertion.get("label", "")).startswith("c2pa.actions"):
                continue
            for action in (assertion.get("data") or {}).get("actions") or []:
                if manifest is active and action.get("action"):
                    actions.append(str(action["action"]))
                st = _source_type(action.get("digitalSourceType"))
                if st:
                    source_types.add(st)
                agent = action.get("softwareAgent")
                name = agent.get("name") if isinstance(agent, dict) else agent
                if manifest is active and isinstance(name, str):
                    agents.append(name)

    failures = [
        f.get("code") for f in ((store.get("validation_results") or {}).get("activeManifest") or {}).get("failure", [])
    ]
    broken = [c for c in failures if c and c not in TRUST_ONLY_FAILURES]
    return {
        "validation_state": state,
        "trusted": state == "Trusted",
        "broken": bool(broken) or state == "Invalid",
        "failure_codes": sorted({c for c in broken if c}),
        "issuer": issuer,
        "claim_generator": generator,
        "actions": sorted(set(actions)),
        "software_agents": sorted(set(agents)),
        "digital_source_types": sorted(source_types),
        "manifest_count": len(manifests),
    }


def evidence_from_summary(ex: EvidenceExtractor, facts: dict[str, Any], version: str | None) -> Evidence:
    issuer = facts.get("issuer") or "an unknown issuer"
    trust = "on the trust list" if facts["trusted"] else "not on the trust list"
    types = set(facts["digital_source_types"])
    if facts["broken"]:
        return ex.evidence(
            "Content Credentials are present but don't match the file: it was changed after it was signed.",
            "weak",
            "fake",
            facts,
            version=version,
        )
    if types & GENERATIVE_SOURCE_TYPES:
        return ex.evidence(
            f"Content Credentials say this was created with a generative AI tool (signed by {issuer}, {trust}).",
            "strong",
            "fake",
            facts,
            version=version,
        )
    if types & SYNTHETIC_SOURCE_TYPES:
        return ex.evidence(
            f"Content Credentials say this is computer-generated (signed by {issuer}, {trust}).",
            "moderate",
            "fake",
            facts,
            version=version,
        )
    if types & CAPTURE_SOURCE_TYPES:
        return ex.evidence(
            f"Content Credentials say this was captured by a camera or recorder (signed by {issuer}, {trust}).",
            "moderate" if facts["trusted"] else "weak",
            "real",
            facts,
            version=version,
        )
    tool = facts.get("claim_generator") or "an unknown tool"
    return ex.evidence(
        f"Content Credentials record edits made with {tool} (signed by {issuer}, {trust}). They don't say how "
        "the original was made.",
        "moderate",
        "neutral",
        facts,
        version=version,
    )


class C2paExtractor(EvidenceExtractor):
    name = "c2pa"
    kind = "c2pa"
    requires = ("c2pa",)

    def run(self, ctx: EvidenceContext) -> ExtractorOutput:
        import c2pa  # noqa: PLC0415

        version = module_version("c2pa")
        mime = ctx.mime or sniff_mime(ctx.path)
        supported = set(c2pa.Reader.get_supported_mime_types())
        if mime is None or mime not in supported:
            return ExtractorOutput()
        with open(ctx.path, "rb") as fh:
            try:
                reader = c2pa.Reader.try_create(mime, fh, context=_context())
            except c2pa.C2paError:
                # Unreadable or malformed JUMBF: report like a broken manifest, never crash.
                facts = summarise_manifest({}, "Invalid")
                return ExtractorOutput(evidence=[evidence_from_summary(self, facts, version)])
            if reader is None:
                return ExtractorOutput(
                    evidence=[
                        self.evidence(
                            "No Content Credentials found. Most apps and platforms remove them, so this says "
                            "nothing about the file.",
                            "none",
                            "neutral",
                            {"present": False},
                            version=version,
                        )
                    ]
                )
            with reader:
                store = json.loads(reader.json())
                state = reader.get_validation_state()
        facts = summarise_manifest(store, state)
        return ExtractorOutput(
            evidence=[evidence_from_summary(self, facts, version)],
            details={"c2pa_present": True},
        )
