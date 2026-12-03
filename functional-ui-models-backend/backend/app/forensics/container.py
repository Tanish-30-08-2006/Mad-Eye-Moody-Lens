"""A4. Container forensics for video and audio (docs/features/01-detection.md).

Reduces ``ffprobe`` output to derived flags. Container tags can hold GPS
(``com.apple.quicktime.location.ISO6709``), device serials and creation times;
none of those values leave this module. Only families ("ffmpeg", "Apple device"),
booleans and stream parameters do.

Signals (all **weak**: containers are rewritten by every upload pipeline):

* encoder ``Lavf…`` / ``VideoHandler``: re-encoded with ffmpeg. Neutral: most
  generated videos *and* most re-uploads look like this.
* Apple/Android capture tags present (``com.apple.quicktime.make``, ``com.android.version``):
  weak real.
* audio-only file at a typical text-to-speech sample rate (16 / 22.05 / 24 kHz), mono:
  weak fake.
* no creation time at all: recorded as a flag, not as evidence.
"""

from __future__ import annotations

from typing import Any

from app.forensics.base import EvidenceContext, EvidenceExtractor, ExtractorOutput, ExtractorUnavailable
from app.forensics.known_tools import handler_family, match_software, tts_sample_rates
from app.preprocessing.media import probe_json
from app.schemas import Evidence

CAPTURE_TAG_PREFIXES = ("com.apple.quicktime.make", "com.apple.quicktime.model", "com.android.version")


def _tags(obj: dict[str, Any]) -> dict[str, str]:
    tags = obj.get("tags") or {}
    return {str(k).lower(): str(v) for k, v in tags.items()} if isinstance(tags, dict) else {}


def container_facts(info: dict[str, Any]) -> dict[str, Any]:
    fmt = info.get("format") or {}
    streams = info.get("streams") or []
    ftags = _tags(fmt)
    encoder = ftags.get("encoder")
    handlers = [_tags(s).get("handler_name") for s in streams]
    families = sorted({f for f in (handler_family(h) for h in handlers) if f})
    video = next((s for s in streams if s.get("codec_type") == "video"), None)
    audio = next((s for s in streams if s.get("codec_type") == "audio"), None)

    tool = match_software(encoder)
    facts: dict[str, Any] = {
        "format": str(fmt.get("format_name") or "")[:40] or None,
        "major_brand": ftags.get("major_brand"),
        "encoder_family": "ffmpeg (libavformat)"
        if encoder and encoder.lower().startswith("lavf")
        else (tool.tool if tool else ("other" if encoder else None)),
        "encoder_tool_category": tool.category if tool else None,
        "handler_families": families,
        "creation_time_present": "creation_time" in ftags or any("creation_time" in _tags(s) for s in streams),
        "capture_tags_present": any(k.startswith(CAPTURE_TAG_PREFIXES) for k in ftags),
        "has_video": video is not None,
        "has_audio": audio is not None,
    }
    if video is not None:
        facts["video_codec"] = video.get("codec_name")
        facts["variable_frame_rate"] = video.get("r_frame_rate") != video.get("avg_frame_rate")
    if audio is not None:
        rate = audio.get("sample_rate")
        facts["audio_codec"] = audio.get("codec_name")
        facts["audio_sample_rate"] = int(rate) if rate and str(rate).isdigit() else None
        facts["audio_channels"] = audio.get("channels")
    return facts


class ContainerExtractor(EvidenceExtractor):
    name = "container"
    kind = "container"
    media_types = ("video", "audio")

    def run(self, ctx: EvidenceContext) -> ExtractorOutput:
        info = probe_json(ctx.path)
        if info is None:
            raise ExtractorUnavailable("ffprobe could not read the file")
        facts = container_facts(info)
        evidence: list[Evidence] = []

        if facts["encoder_tool_category"] == "generator":
            evidence.append(
                self.evidence(
                    f"The file's encoder tag names an AI generation tool ({facts['encoder_family']}).",
                    "moderate",
                    "fake",
                    {"encoder_family": facts["encoder_family"]},
                )
            )
        elif facts["encoder_family"] == "ffmpeg (libavformat)" or "ffmpeg default" in facts["handler_families"]:
            evidence.append(
                self.evidence(
                    "The file was re-encoded with ffmpeg. Generated media and most re-uploads look like this, so "
                    "it doesn't point either way.",
                    "weak",
                    "neutral",
                    {"encoder_family": facts["encoder_family"]},
                )
            )
        if facts["capture_tags_present"]:
            evidence.append(
                self.evidence(
                    "The container has tags a phone camera writes. They can be copied, so this is a weak hint.",
                    "weak",
                    "real",
                    {"check": "capture_tags"},
                )
            )
        rate = facts.get("audio_sample_rate")
        if (
            ctx.media_type == "audio"
            and rate in tts_sample_rates()
            and facts.get("audio_channels") == 1
            and not facts["capture_tags_present"]
        ):
            evidence.append(
                self.evidence(
                    f"Mono audio at {rate / 1000:g} kHz, a rate many text-to-speech systems use. Phones usually "
                    "record at 44.1 or 48 kHz.",
                    "weak",
                    "fake",
                    {"audio_sample_rate": rate},
                )
            )
        return ExtractorOutput(evidence=evidence, details={"container": facts})
