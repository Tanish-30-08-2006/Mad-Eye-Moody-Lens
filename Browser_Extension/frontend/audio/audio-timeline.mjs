import { SAMPLE_RATE } from "./audio-report.mjs";

export function audioSelection(a, b, length) {
  const clamp = sample => Math.max(0, Math.min(length, Number.isFinite(sample) ? Math.round(sample) : 0));
  const first = clamp(a), last = clamp(b);
  return first === last ? null : { start: Math.min(first, last), end: Math.max(first, last) };
}

export function sampleAtPointer(clientX, { left, width }, { start, end }) {
  const fraction = width > 0 ? Math.max(0, Math.min(1, (clientX - left) / width)) : 0;
  return start + Math.round((end - start) * fraction);
}

export function positionInRange(sample, { start, end }) {
  return Math.max(0, Math.min(1, (sample - start) / (end - start)));
}

export function formatAudioTime(sample) {
  const ms = Math.round(sample * 1000 / SAMPLE_RATE);
  return `${Math.floor(ms / 60000)}:${((ms % 60000) / 1000).toFixed(3).padStart(6, "0")}`;
}

export function inspectAudioSelection(selection, sortedWindows) {
  let covered = 0, count = 0, peak = null, lastEnd = selection.start;
  for (const window of sortedWindows) {
    const start = Math.max(selection.start, window.start);
    const end = Math.min(selection.end, window.end);
    if (end <= start) continue;
    count++;
    peak = Math.max(peak ?? 0, window.score);
    covered += Math.max(0, end - Math.max(start, lastEnd));
    lastEnd = Math.max(lastEnd, end);
  }
  return { count, peak, coverage: covered / (selection.end - selection.start) };
}
