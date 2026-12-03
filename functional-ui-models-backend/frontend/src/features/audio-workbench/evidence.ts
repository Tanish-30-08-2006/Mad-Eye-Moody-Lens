import type { AnalysisResult, Segment } from "../../api/client";
import type { ExternalAnalysisResult } from "../../services/externalProvider";
import { BANDS, MEDIA } from "../../config/models.ts";

export const SAMPLE_RATE = 16_000;
export const WINDOW_SAMPLES = 4 * SAMPLE_RATE;
export const MAX_AUDIO_SAMPLES = 600 * SAMPLE_RATE;
const MAX_ROUNDING = Math.round(0.02 * SAMPLE_RATE);

export type Range = { start: number; end: number };
export type ScoreBand = "real" | "uncertain" | "fake";
export type ScoredWindow = Range & { score: number; band: ScoreBand };
export type AudioReport = {
  provider: string;
  source: "official" | "zerotrue" | "external";
  model: string | null;
  revision: string | null;
  verdict: string;
  recordingScore: number | null;
  confidence: number | null;
  duration: number | null;
  segments: readonly Segment[];
};
export type AudioReview = { id: number; file: File; report: AudioReport };

export function scoreOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1 ? value : null;
}

export function scoreBand(score: number): ScoreBand {
  return score >= BANDS.high ? "fake" : score <= BANDS.low ? "real" : "uncertain";
}

export const bandLabels: Record<ScoreBand, string> = { real: "Likely real", uncertain: "Inconclusive", fake: "Likely synthetic" };

function label(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, 200) : null;
}

export function siteAudioReport(result: AnalysisResult, source: "official" | "zerotrue"): AudioReport {
  const model = label(result.scores?.find(s => s.task === "synthetic_speech")?.model);
  const duration = result.details?.duration_s;
  return {
    provider: source === "official" ? "Mad-Eye Moody Lens" : "ZeroTrue",
    source, model,
    revision: model && source === "official" ? label(result.model_versions?.[model]) : null,
    verdict: result.verdict,
    recordingScore: scoreOrNull(result.fake_probability),
    confidence: null,
    duration: typeof duration === "number" && Number.isFinite(duration) && duration > 0 ? duration : null,
    segments: source === "official" && Array.isArray(result.segments) ? result.segments : [],
  };
}

export function externalAudioReport(result: ExternalAnalysisResult): AudioReport {
  return {
    provider: label(result.providerName) ?? "Custom audio provider",
    source: "external", model: label(result.model), revision: null,
    verdict: result.verdict, recordingScore: scoreOrNull(result.aiProbability),
    confidence: scoreOrNull(result.confidence), duration: null, segments: [],
  };
}

export function audioTimeMatches(report: AudioReport, sampleCount: number) {
  return report.duration === null || Math.abs(Math.round(report.duration * SAMPLE_RATE) - sampleCount) <= MAX_ROUNDING;
}

export function originalWindows(report: AudioReport, pcm: Float32Array): ScoredWindow[] {
  if (report.source !== "official" || !audioTimeMatches(report, pcm.length)) return [];
  const candidates: ScoredWindow[] = [];
  for (const segment of report.segments.slice(0, 1200)) {
    const score = scoreOrNull(segment?.fake_probability);
    if (!segment || score === null || !Number.isFinite(segment.start) || !Number.isFinite(segment.end) || segment.start < 0) continue;
    const start = Math.round(segment.start * SAMPLE_RATE);
    const rawEnd = Math.round(segment.end * SAMPLE_RATE);
    const end = Math.min(rawEnd, pcm.length);
    if (rawEnd > pcm.length + MAX_ROUNDING || rawEnd - start > WINDOW_SAMPLES + MAX_ROUNDING
      || end - start < SAMPLE_RATE / 2 - MAX_ROUNDING) continue;
    // Suppress digital silence. Speech detection is the provider's responsibility.
    if (!pcm.subarray(start, end).some(sample => Math.abs(sample) >= 1 / 32767)) continue;
    candidates.push({ start, end, score, band: scoreBand(score) });
  }
  candidates.sort((a, b) => a.start - b.start || a.end - b.end);
  let lastEnd = 0;
  return candidates.filter(window => {
    if (window.start < lastEnd) return false;
    lastEnd = window.end;
    return true;
  });
}

export function clampSample(sample: number, length: number) {
  return Math.max(0, Math.min(length, Number.isFinite(sample) ? Math.round(sample) : 0));
}

export function selectionRange(a: number, b: number, length: number): Range | null {
  const first = clampSample(a, length), last = clampSample(b, length);
  return first === last ? null : { start: Math.min(first, last), end: Math.max(first, last) };
}

export function fractionAt(sample: number, range: Range) {
  return Math.max(0, Math.min(1, (sample - range.start) / (range.end - range.start)));
}

export function sampleAt(x: number, left: number, width: number, range: Range) {
  const fraction = width > 0 ? fractionAt(x, { start: left, end: left + width }) : 0;
  return range.start + Math.round(fraction * (range.end - range.start));
}

export function inspectRange(range: Range, windows: readonly ScoredWindow[]) {
  let count = 0, peak: number | null = null, covered = 0, lastEnd = range.start;
  for (const window of windows) {
    const start = Math.max(window.start, range.start);
    const end = Math.min(window.end, range.end);
    if (end <= start) continue;
    count++;
    peak = Math.max(peak ?? 0, window.score);
    covered += Math.max(0, end - Math.max(start, lastEnd));
    lastEnd = Math.max(lastEnd, end);
  }
  return { count, peak, coverage: covered / (range.end - range.start) };
}

export function rankWindows(windows: readonly ScoredWindow[]) {
  return [...windows].sort((a, b) => b.score - a.score || a.start - b.start || a.end - b.end);
}

export function audioTime(sample: number) {
  const ms = Math.round(sample * 1000 / SAMPLE_RATE);
  return `${Math.floor(ms / 60000)}:${((ms % 60000) / 1000).toFixed(3).padStart(6, "0")}`;
}

export function audioPercent(score: number | null) {
  return score === null ? "Unavailable" : `${(100 * score).toFixed(1)}%`;
}

let activeDecode: Promise<unknown> = Promise.resolve();

export function decodeAudio(file: File, signal: AbortSignal) {
  const job = activeDecode.then(async () => {
    signal.throwIfAborted();
    if (file.size === 0 || file.size > MEDIA.audio.maxMb * 1024 ** 2) {
      throw new Error(`Choose a non-empty audio file up to ${MEDIA.audio.maxMb} MB.`);
    }
    const encoded = await file.arrayBuffer();
    signal.throwIfAborted();
    // The backend also downmixes to mono. Browser and server resamplers can differ.
    const decoder = new OfflineAudioContext(1, 1, SAMPLE_RATE);
    const audio = await decoder.decodeAudioData(encoded);
    signal.throwIfAborted();
    if (audio.sampleRate !== SAMPLE_RATE || audio.length === 0 || audio.length > MAX_AUDIO_SAMPLES) {
      throw new Error("Acoustic plots support up to 10 minutes of decoded audio at 16 kHz.");
    }
    if (audio.numberOfChannels === 1) return audio.getChannelData(0);
    const pcm = new Float32Array(audio.length);
    for (let channel = 0; channel < audio.numberOfChannels; channel++) {
      const input = audio.getChannelData(channel);
      for (let i = 0; i < pcm.length; i++) {
        pcm[i] += (Number.isFinite(input[i]) ? input[i] : 0) / audio.numberOfChannels;
      }
    }
    return pcm;
  });
  activeDecode = job.then(() => {}, () => {});
  return job;
}

export function wavExcerpt(pcm: Float32Array, range: Range) {
  const length = range.end - range.start;
  if (!Number.isSafeInteger(range.start) || range.start < 0 || range.end > pcm.length || length !== WINDOW_SAMPLES) {
    throw new RangeError("A Fine Scan excerpt must be four complete seconds of the decoded file.");
  }
  const wav = new DataView(new ArrayBuffer(44 + 2 * length));
  wav.setUint32(0, 0x52494646);
  wav.setUint32(4, wav.byteLength - 8, true);
  wav.setUint32(8, 0x57415645);
  wav.setUint32(12, 0x666d7420);
  wav.setUint32(16, 16, true);
  wav.setUint16(20, 1, true);
  wav.setUint16(22, 1, true);
  wav.setUint32(24, SAMPLE_RATE, true);
  wav.setUint32(28, SAMPLE_RATE * 2, true);
  wav.setUint16(32, 2, true);
  wav.setUint16(34, 16, true);
  wav.setUint32(36, 0x64617461);
  wav.setUint32(40, 2 * length, true);
  for (let i = 0; i < length; i++) {
    const input = pcm[range.start + i];
    const sample = Number.isFinite(input) ? Math.max(-1, Math.min(1, input)) : 0;
    wav.setInt16(44 + 2 * i, sample * (sample < 0 ? 32768 : 32767), true);
  }
  return new File([wav.buffer], "audio-excerpt.wav", { type: "audio/wav" });
}
