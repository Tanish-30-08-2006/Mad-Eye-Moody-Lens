// Export only fixed identifiers and validated numbers: provider text can contain input data.
const PROVIDERS = new Set(["bitmind", "zerotrue", "moodylens", "custom"]);
const VERDICTS = new Set(["likely_ai", "likely_not_ai", "uncertain", "unknown"]);
const SOURCES = new Set(["whole_video", "captured_frames", "still_image", "provider_breakdown"]);
export const MAX_EVIDENCE_ROWS = 500;
const nonnegative = value => typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
const time = value => nonnegative(value) !== null && Number.isSafeInteger(Math.round(value * 1000)) ? value : null;
const fraction = value => nonnegative(value) !== null && value <= 1 ? value : null;
const row = value => value && typeof value === "object" && !Array.isArray(value);

function verdict(result) {
  if (VERDICTS.has(result.verdict)) return result.verdict;
  return typeof result.isAI === "boolean" ? (result.isAI ? "likely_ai" : "likely_not_ai") : "unknown";
}

export function createVideoReport(result, payload) {
  const input = payload.scanType !== "drag_drop" ? "video_url" : payload.videoFileIsVideo ? "video_file" : "still_image";
  const source = input === "still_image" ? "still_image" : SOURCES.has(result.evidenceSource) ? result.evidenceSource : "unspecified";
  const cached = result.fromCache === true;
  const provider = PROVIDERS.has(result.provider) ? result.provider : null;
  const raw = source === "still_image" || !Array.isArray(result.frameBreakdown) ? [] : result.frameBreakdown;
  const truncated = raw.length > MAX_EVIDENCE_ROWS;
  const breakdown = raw.slice(0, MAX_EVIDENCE_ROWS).filter(row);
  const seconds = result.evidenceTimeUnit === "seconds" && ["whole_video", "captured_frames"].includes(source);
  const kind = source === "still_image" ? "still_image" : source === "captured_frames" ? "captured_frames" :
    breakdown.length ? (seconds ? "video_segments" : "provider_breakdown") : "summary_only";
  const duration = time(payload.videoDuration);
  const position = value => {
    const t = seconds ? time(value) : null;
    return t !== null && duration !== null && duration > 0 && t > duration ? null : t;
  };
  let entries = breakdown.map(frame => {
    const start = position(frame.timestamp);
    const end = position(frame.endTimestamp);
    return {
      timestampSeconds: start,
      endSeconds: start !== null && end !== null && end >= start ? end : null,
      outcome: typeof frame.isAI === "boolean" ? (frame.isAI ? "flagged" : "unflagged") : "unknown",
      score: fraction(frame.confidence),
    };
  });
  let matchesPreview = false;
  if (kind === "captured_frames" && seconds && !cached && !truncated && Array.isArray(payload.frames)
    && payload.frames.length <= MAX_EVIDENCE_ROWS) {
    const submitted = payload.frames.map(frame => position(frame?.timestamp));
    const returned = new Map(entries.map(entry => [entry.timestampSeconds, entry]));
    matchesPreview = submitted.length > 0 && !submitted.includes(null) && new Set(submitted).size === submitted.length
      && returned.size === entries.length && entries.every(entry => submitted.includes(entry.timestampSeconds));
    if (matchesPreview) entries = submitted.map(timestampSeconds => returned.get(timestampSeconds) ?? {
      timestampSeconds, endSeconds: null, outcome: "unreported", score: null,
    });
  }
  return {
    report: {
      schemaVersion: 2, input, provider, verdict: verdict(result), confidence: fraction(result.confidence),
      processingMs: nonnegative(result.durationMs), cached,
      evidence: {
        source, kind, scoreType: entries.length ? (result.evidenceScoreType === "ai_probability" ? "ai_probability" : "provider_score") : null,
        returnedEntries: raw.length, truncated, entries,
      },
    },
    matchesPreview,
  };
}

export function formatVideoTimestamp(seconds) {
  if (time(seconds) === null) return "Unavailable";
  const tenths = Math.round(seconds * 10);
  return `${Math.floor(tenths / 600)}:${(tenths % 600 / 10).toFixed(1).padStart(4, "0")}`;
}
