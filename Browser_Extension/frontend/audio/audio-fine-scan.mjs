import { analyzeBlob, getServerConfig, serverIsUsable } from "../../backend/providers/moodylens-client.js";
import { pcmToWavBlob } from "../../backend/audio/zerotrue-client.js";
import { SAMPLE_RATE, WINDOW_SAMPLES, scoreOrNull } from "./audio-report.mjs";

export const MAX_FINE_SCAN_WINDOWS = 9;
export const FINE_SCAN_RETRIES = 2;
const MAX_RETRY_WAIT_MS = 10_000;

export function fineScanWindows(selection, sampleLength) {
  if (!selection) return [];
  const { start, end } = selection;
  const duration = end - start;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end > sampleLength
    || duration < WINDOW_SAMPLES || duration > 12 * SAMPLE_RATE) return [];
  const windows = [];
  const lastStart = end - WINDOW_SAMPLES;
  for (let offset = start; offset <= lastStart; offset += SAMPLE_RATE) {
    windows.push({ start: offset, end: offset + WINDOW_SAMPLES });
  }
  if (windows.at(-1).end < end) windows.push({ start: lastStart, end });
  return windows.length <= MAX_FINE_SCAN_WINDOWS ? windows : [];
}

class ScanStopped extends Error {}

function fineScanScore(result, window, model, revision) {
  const segments = result?.segments;
  const score = result?.scores?.[0];
  if (result?.media_type !== "audio" || !Array.isArray(segments) || !Array.isArray(result.scores)
    || result.scores.length !== 1 || score?.task !== "synthetic_speech") {
    throw new Error("Unexpected audio response.");
  }
  if (score.model !== model || (revision && result.model_versions?.[model] !== revision)) {
    throw new ScanStopped("The server reported a different model or revision. Analyze the file again.");
  }
  if (segments.length === 0 && scoreOrNull(score.fake_probability) !== null) {
    // The request itself defines this chunk's bounds. This score is for the whole excerpt.
    return { score: score.fake_probability, source: "Excerpt score" };
  }
  const [segment] = segments;
  const validSegment = segments.length === 1 && Number.isFinite(segment?.start) && Number.isFinite(segment.end)
    && Math.abs(segment.start * SAMPLE_RATE) <= 1
    && Math.abs(segment.end * SAMPLE_RATE - (window.end - window.start)) <= 1;
  if (!validSegment || scoreOrNull(segment.fake_probability) === null) {
    throw new Error("The returned segment does not match the requested excerpt.");
  }
  return {
    score: segment.fake_probability,
    scoreStart: Math.max(window.start, window.start + Math.round(segment.start * SAMPLE_RATE)),
    scoreEnd: Math.min(window.end, window.start + Math.round(segment.end * SAMPLE_RATE)),
    source: "Single segment score",
  };
}

export async function fineScanConfig(revision) {
  const config = await getServerConfig();
  if (!Number.isSafeInteger(revision) || config.updatedAt !== revision) {
    throw new ScanStopped("The server settings changed. Analyze the file again.");
  }
  if (!(await serverIsUsable(config))) {
    throw new ScanStopped("Allow access to the configured Moody Lens server in Provider Settings.");
  }
  return config;
}

function retryDelay(error) {
  if (!error.retryable && ![429, 502, 503, 504].includes(error.status)) return null;
  if (!error.retryAfter) return 500;
  const seconds = Number(error.retryAfter);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.max(500, seconds * 1000);
  const date = Date.parse(error.retryAfter);
  return Number.isFinite(date) ? Math.max(500, date - Date.now()) : 500;
}

function waitForRetry(ms, signal) {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const cancel = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", cancel);
      resolve();
    }, ms);
    signal.addEventListener("abort", cancel, { once: true });
  });
}

export async function runFineScan({ pcm, selection, model, modelRevision, serverRevision, signal, onProgress }) {
  const windows = fineScanWindows(selection, pcm.length).map(window => ({ ...window, status: "remaining" }));
  if (!windows.length) throw new Error("Select between 4 and 12 seconds.");
  const state = { windows, requests: 0, retries: 0, status: "running", reason: "" };
  const publish = () => onProgress?.({ ...state, windows: windows.map(window => ({ ...window })) });
  let active;

  try {
    signal.throwIfAborted();
    const snapshot = await fineScanConfig(serverRevision);
    async function verifyConfig() {
      signal.throwIfAborted();
      const current = await fineScanConfig(serverRevision);
      if (current.baseUrl !== snapshot.baseUrl || current.apiKey !== snapshot.apiKey) {
        throw new ScanStopped("The server settings changed. Analyze the file again.");
      }
      signal.throwIfAborted();
    }

    for (const window of windows) {
      active = window;
      await verifyConfig();
      const wav = pcmToWavBlob(pcm.subarray(window.start, window.end), SAMPLE_RATE);
      for (let attempt = 0; attempt < 2; attempt++) {
        window.status = "sending";
        state.requests++;
        publish();
        try {
          const result = await analyzeBlob("audio", wav, snapshot, { signal });
          await verifyConfig();
          Object.assign(window, fineScanScore(result, window, model, modelRevision), { status: "scored" });
          break;
        } catch (error) {
          if (signal.aborted || error instanceof ScanStopped) throw error;
          const delay = retryDelay(error);
          if (attempt === 0 && state.retries < FINE_SCAN_RETRIES && delay !== null && delay <= MAX_RETRY_WAIT_MS) {
            window.status = "retrying";
            publish();
            await waitForRetry(delay, signal);
            await verifyConfig();
            state.retries++;
            continue;
          }
          window.status = "failed";
          window.reason = delay === null && !error.status ? error.message : "The server could not score this excerpt.";
          if (error.status === 429 || (error.retryAfter && delay > MAX_RETRY_WAIT_MS)) {
            throw new ScanStopped("The server is rate limiting or asked for a longer wait. Later excerpts were skipped.");
          }
          if ([401, 403].includes(error.status)) {
            throw new ScanStopped("The server rejected access. Check the configured API key and permissions.");
          }
          break;
        }
      }
      publish();
    }
    state.status = "finished";
  } catch (error) {
    state.status = signal.aborted ? "cancelled" : "stopped";
    state.reason = signal.aborted ? signal.reason?.message || "Scan cancelled." : error.message;
    if (active && ["sending", "retrying"].includes(active.status)) {
      active.status = signal.aborted ? "cancelled" : "failed";
      active.reason = state.reason;
    }
    for (const window of windows) {
      if (window.status === "remaining") window.status = "not requested";
    }
  }
  publish();
  return state;
}
