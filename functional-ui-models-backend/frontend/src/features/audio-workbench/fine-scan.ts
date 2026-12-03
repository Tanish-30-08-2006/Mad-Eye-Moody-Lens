import type { AnalysisResult } from "../../api/client";
import { SAMPLE_RATE, WINDOW_SAMPLES, type Range, scoreOrNull, wavExcerpt } from "./evidence.ts";

const MAX_REQUESTS = 9;
export const RETRY_BUDGET = 2;
const MAX_RETRY_WAIT_MS = 10_000;

export function planFineScan(selection: Range | null, sampleCount: number): Range[] {
  if (!selection) return [];
  const { start, end } = selection;
  const size = end - start;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end > sampleCount
    || size < WINDOW_SAMPLES || size > 12 * SAMPLE_RATE) return [];
  const windows: Range[] = [];
  const lastStart = end - WINDOW_SAMPLES;
  for (let offset = start; offset <= lastStart; offset += SAMPLE_RATE) {
    windows.push({ start: offset, end: offset + WINDOW_SAMPLES });
  }
  if (windows[windows.length - 1].end < end) windows.push({ start: lastStart, end });
  return windows.length <= MAX_REQUESTS ? windows : [];
}

type WindowStatus = "waiting" | "sending" | "retrying" | "scored" | "failed" | "cancelled" | "skipped";
type ScanWindow = Range & {
  status: WindowStatus;
  score?: number;
  scoredRange?: Range;
  reason?: string;
  source?: "Window score" | "Excerpt score";
};
export type ScanProgress = {
  windows: ScanWindow[];
  requests: number;
  state: "running" | "finished" | "cancelled" | "stopped";
  reason?: string;
};

class ScanStopped extends Error {}

function excerptScore(
  result: AnalysisResult, window: Range, model: string, revision: string | null,
): Pick<ScanWindow, "score" | "source" | "scoredRange"> {
  const values = result?.scores;
  const segments = result?.segments;
  if (result?.media_type !== "audio" || !Array.isArray(values) || values.length !== 1
    || values[0]?.task !== "synthetic_speech" || !Array.isArray(segments)) throw new Error("Unexpected audio result.");
  if (values[0].model !== model || (revision && result.model_versions?.[model] !== revision)) {
    throw new ScanStopped("The server changed audio models or revisions. Analyse the recording again.");
  }
  if (segments.length === 0) {
    const score = scoreOrNull(values[0].fake_probability);
    if (score !== null) return { score, source: "Excerpt score", scoredRange: window };
  }
  const [segment] = segments;
  const score = scoreOrNull(segment?.fake_probability);
  const measured = segment && Number.isFinite(segment.start) && Number.isFinite(segment.end)
    && Math.abs(segment.start * SAMPLE_RATE) <= 1
    && Math.abs(segment.end * SAMPLE_RATE - WINDOW_SAMPLES) <= 1;
  if (segments.length !== 1 || !measured || score === null) {
    throw new Error("The scored interval does not match the four-second excerpt.");
  }
  return {
    score, source: "Window score", scoredRange: {
      start: Math.max(window.start, window.start + Math.round(segment.start * SAMPLE_RATE)),
      end: Math.min(window.end, window.start + Math.round(segment.end * SAMPLE_RATE)),
    },
  };
}

function retryDelay(status: number | undefined, retryAfter: string | null | undefined): number | null {
  if (status === undefined || ![0, 429, 502, 503, 504].includes(status)) return null;
  if (!retryAfter) return 600;
  const seconds = Number(retryAfter);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.max(600, seconds * 1000);
  const date = Date.parse(retryAfter);
  return Number.isFinite(date) ? Math.max(600, date - Date.now()) : 600;
}

function waitForRetry(ms: number, signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, ms);
    const abort = () => { clearTimeout(timer); reject(signal.reason); };
    signal.addEventListener("abort", abort, { once: true });
  });
}

export async function runFineScan({ pcm, selection, model, revision, signal, analyze, onProgress }: {
  pcm: Float32Array;
  selection: Range;
  model: string;
  revision: string | null;
  signal: AbortSignal;
  analyze: (file: File, signal: AbortSignal) => Promise<AnalysisResult>;
  onProgress?: (state: ScanProgress) => void;
}): Promise<ScanProgress> {
  const windows: ScanWindow[] = planFineScan(selection, pcm.length).map(window => ({ ...window, status: "waiting" }));
  if (!windows.length) throw new Error("Select between four and twelve seconds.");
  const progress: ScanProgress = { windows, requests: 0, state: "running" };
  const publish = () => onProgress?.({ ...progress, windows: windows.map(window => ({ ...window })) });
  let attemptsLeft = RETRY_BUDGET;
  let active: ScanWindow | undefined;

  try {
    for (const window of windows) {
      signal.throwIfAborted();
      active = window;
      const file = wavExcerpt(pcm, window);
      for (let attempt = 0; attempt < 2; attempt++) {
        signal.throwIfAborted();
        window.status = "sending";
        progress.requests++;
        publish();
        try {
          signal.throwIfAborted();
          const result = await analyze(file, signal);
          signal.throwIfAborted();
          Object.assign(window, excerptScore(result, window, model, revision), { status: "scored" });
          break;
        } catch (error) {
          if (signal.aborted || error instanceof ScanStopped) throw error;
          const api = error as { status?: number; retryAfter?: string | null };
          const delay = retryDelay(api?.status, api?.retryAfter);
          if (attempt === 0 && attemptsLeft > 0 && delay !== null && delay <= MAX_RETRY_WAIT_MS) {
            attemptsLeft--;
            window.status = "retrying";
            publish();
            await waitForRetry(delay, signal);
            continue;
          }
          window.status = "failed";
          window.reason = api?.status === undefined && error instanceof Error ? error.message : "The server could not score this excerpt.";
          if (api?.status === 429 || (delay !== null && delay > MAX_RETRY_WAIT_MS)) {
            throw new ScanStopped("The server asked for a longer wait. Later excerpts were skipped.");
          }
          if (api?.status === 401 || api?.status === 403) throw new ScanStopped("The server denied access.");
          break;
        }
      }
      publish();
    }
    progress.state = "finished";
  } catch (error) {
    progress.state = signal.aborted ? "cancelled" : "stopped";
    progress.reason = signal.aborted ? "Scan cancelled. The server may still finish an accepted request."
      : error instanceof Error ? error.message : "The scan stopped.";
    if (active && (active.status === "sending" || active.status === "retrying")) {
      active.status = signal.aborted ? "cancelled" : "failed";
      active.reason = progress.reason;
    }
    for (const window of windows) if (window.status === "waiting") window.status = "skipped";
  }
  publish();
  return progress;
}
