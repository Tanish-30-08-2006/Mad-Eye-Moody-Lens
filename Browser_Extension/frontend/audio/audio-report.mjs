import { BAND_HIGH, BAND_LOW, PROVIDER_NAME, cmScore } from "../../backend/providers/moodylens-client.js";

export const SAMPLE_RATE = 16000;
export const MAX_AUDIO_SECONDS = 600;
export const WINDOW_SAMPLES = 4 * SAMPLE_RATE;
export const OFFICIAL_ENGINE = "moodylens_server";

const verdicts = {
  SUSPICIOUS_AUDIO_DETECTED: "Likely synthetic",
  CLEAN_SPEECH: "Likely real",
  UNCERTAIN_AUDIO: "Inconclusive",
  UNCERTAIN: "Inconclusive",
  NO_SPEECH: "No speech",
  ANALYSIS_FAILED: "Analysis unavailable",
  likely_ai: "Likely synthetic",
  likely_human: "Likely real",
  likely_not_ai: "Likely real",
  no_speech: "No speech",
  analysis_failed: "Analysis unavailable",
};

export function scoreOrNull(value) {
  return Number.isFinite(value) && value >= 0 && value <= 1 ? value : null;
}

export function scoreBand(score) {
  if (scoreOrNull(score) === null) return "unknown";
  if (score >= BAND_HIGH) return "fake";
  if (score <= BAND_LOW) return "real";
  return "uncertain";
}

export function formatAudioScore(score) {
  return score === null ? "Unavailable" : `${(score * 100).toFixed(1)}%`;
}

function positiveNumber(value) {
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function safeText(value) {
  return typeof value === "string" ? value.slice(0, 200) : "";
}

function originalWindows(report, samples, pcm) {
  if (report.engine !== OFFICIAL_ENGINE || !Array.isArray(report.timeline)) return [];
  if (!Number.isSafeInteger(samples) || samples <= 0 || samples > MAX_AUDIO_SECONDS * SAMPLE_RATE) return [];

  // The report can use a duration rounded to hundredths. The uploaded PCM is exact.
  const tolerance = SAMPLE_RATE / 100;
  const candidates = report.timeline.slice(0, MAX_AUDIO_SECONDS * 2).flatMap(window => {
    if (window?.is_speech !== true || !["LIKELY_NATURAL", "UNCERTAIN", "POSSIBLE_SYNTHETIC_SPEECH"].includes(window.category)) return [];
    const score = scoreOrNull(window.p_spoof);
    if (score === null || !Number.isFinite(window.start_sec) || !Number.isFinite(window.end_sec)) return [];
    const start = Math.round(window.start_sec * SAMPLE_RATE);
    const end = Math.round(window.end_sec * SAMPLE_RATE);
    if (window.start_sec < 0 || end > samples + tolerance || end - start > WINDOW_SAMPLES + tolerance) return [];
    const clippedEnd = Math.min(samples, end);
    if (clippedEnd - start < SAMPLE_RATE / 2 - tolerance) return [];
    // Suppress digital silence where local PCM is available. This is not speech detection.
    if (pcm && !pcm.subarray(start, clippedEnd).some(value => Math.abs(value) >= 1 / 32767)) return [];
    return [{ start, end: clippedEnd, score, band: scoreBand(score) }];
  }).sort((a, b) => a.start - b.start || a.end - b.end);
  let lastEnd = 0;
  return candidates.filter(window => {
    if (window.start < lastEnd) return false;
    lastEnd = window.end;
    return true;
  });
}

export function audioReportView(report, pcm) {
  const official = report.engine === OFFICIAL_ENGINE;
  const duration = positiveNumber(report.duration_sec);
  const label = report.status === "error" ? "Analysis unavailable"
    : (Object.hasOwn(verdicts, report.overall_verdict) && verdicts[report.overall_verdict])
      || (Object.hasOwn(verdicts, report.verdict) && verdicts[report.verdict]) || "Inconclusive";
  const unavailable = label === "Analysis unavailable" || label === "No speech";
  const windows = unavailable ? [] : originalWindows(report, pcm?.length ?? Math.round(duration * SAMPLE_RATE), pcm);
  const ranked = windows.slice().sort((a, b) => b.score - a.score || a.start - b.start || a.end - b.end);
  return {
    label,
    engine: safeText(report.engine),
    provider: official ? PROVIDER_NAME : report.engine === "cloud_zerotrue" ? "ZeroTrue Cloud API"
      : safeText(report.providerName) || safeText(report.provider_name) || safeText(report.source) || "Audio provider",
    model: safeText(report.model_name) || "Model unavailable",
    modelRevision: safeText(report.model_revision),
    duration,
    latency: positiveNumber(report.processing_time_ms),
    score: unavailable ? null : scoreOrNull(report.ai_probability),
    confidence: unavailable ? null : scoreOrNull(report.confidence),
    cm: unavailable ? null : official ? (ranked.length ? cmScore(ranked[0].score) : null)
      : Number.isFinite(report.cm_score) ? report.cm_score : null,
    derivedCm: official,
    windows,
    peak: ranked[0]?.score ?? null,
    suspicious: ranked.filter(w => w.band === "fake").slice(0, 3),
    temporalNote: windows.length ? "Original detector windows. Blank intervals have no valid score."
      : official ? "There are no valid timed scores in this report."
        : "This report does not provide verified time-localised scores.",
  };
}

export function audioReportForExport(report, view) {
  const categories = { fake: "POSSIBLE_SYNTHETIC_SPEECH", uncertain: "UNCERTAIN", real: "LIKELY_NATURAL" };
  const timeline = view.windows.map(({ start, end, score, band }, window_index) => {
    const start_sec = start / SAMPLE_RATE, end_sec = end / SAMPLE_RATE;
    return {
      window_index,
      start_sec,
      end_sec,
      timestamp_range: `${start_sec}–${end_sec} s`,
      is_speech: true,
      p_spoof: score,
      p_bonafide: 1 - score,
      cm_score: cmScore(score),
      category: categories[band],
      verdict: { fake: "Likely synthetic", uncertain: "Inconclusive", real: "Likely real" }[band],
    };
  });
  const flaggedIncidents = timeline.filter(w => w.category === "POSSIBLE_SYNTHETIC_SPEECH").map(w => ({
    timestamp_range: w.timestamp_range,
    description: "Window reached the likely synthetic band.",
    max_spoof: w.p_spoof,
    min_cm: w.cm_score,
  }));
  return {
    overallVerdict: Object.hasOwn(verdicts, report.overall_verdict) ? report.overall_verdict : null,
    verdictLabel: view.label,
    source: view.provider,
    engine: view.engine || null,
    modelName: view.model,
    durationSec: view.duration,
    processingTimeMs: view.latency,
    aiProbability: view.score,
    confidence: view.confidence,
    analyzedWindows: positiveNumber(report.analyzed_windows),
    totalWindows: positiveNumber(report.total_windows),
    incidentsCount: flaggedIncidents.length,
    flaggedIncidents,
    timeline,
    visuals: null,
    analysisId: safeText(report.analysis_id) || null,
    disclaimer: "Detector scores estimate synthetic speech. Interpret them alongside other evidence.",
  };
}
