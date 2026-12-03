import { MAX_AUDIO_SAMPLES, type Range } from "./evidence.ts";

export const FFT_SIZE = 512;
export const HOP = 128;
export const MIN_DB = -80;
const MAX_COLUMNS = 1024;

export type AudioVisuals = {
  columns: number;
  bins: number;
  edges: Uint32Array;
  envelope: Float32Array;
  spectrum: Uint8Array;
  framesUsed: number;
  frameCount: number;
};

function validateSize(size: number) {
  if (!Number.isInteger(size) || size < 2 || size > FFT_SIZE || (size & (size - 1)) !== 0) {
    throw new RangeError("FFT size must be a power of two from 2 to 512.");
  }
}

export function hannWindow(size: number) {
  validateSize(size);
  return Float64Array.from({ length: size }, (_, i) => 0.5 * (1 - Math.cos(2 * Math.PI * i / size)));
}

// In-place radix-2 transform shared in approach with the extension workbench.
export function fftInPlace(real: Float64Array, imaginary: Float64Array) {
  const n = real.length;
  validateSize(n);
  if (imaginary.length !== n) throw new RangeError("FFT buffers must have equal lengths.");

  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const re = real[i], im = imaginary[i];
      real[i] = real[j];
      imaginary[i] = imaginary[j];
      real[j] = re;
      imaginary[j] = im;
    }
  }
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2;
    const angle = -2 * Math.PI / size;
    const stepRe = Math.cos(angle), stepIm = Math.sin(angle);
    for (let offset = 0; offset < n; offset += size) {
      let twiddleRe = 1, twiddleIm = 0;
      for (let k = 0; k < half; k++) {
        const a = offset + k, b = a + half;
        const re = real[b] * twiddleRe - imaginary[b] * twiddleIm;
        const im = real[b] * twiddleIm + imaginary[b] * twiddleRe;
        real[b] = real[a] - re;
        imaginary[b] = imaginary[a] - im;
        real[a] += re;
        imaginary[a] += im;
        const nextRe = twiddleRe * stepRe - twiddleIm * stepIm;
        twiddleIm = twiddleRe * stepIm + twiddleIm * stepRe;
        twiddleRe = nextRe;
      }
    }
  }
}

function sampleAt(pcm: Float32Array, index: number) {
  const value = pcm[index];
  return Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0;
}

function* visualSteps(pcm: Float32Array, maxColumns: number, framesPerColumn: number): Generator<void, AudioVisuals> {
  if (!(pcm instanceof Float32Array) || pcm.length > MAX_AUDIO_SAMPLES) throw new RangeError("Audio plot budget exceeded.");
  const frameCount = Math.ceil(pcm.length / HOP);
  const columns = Math.min(frameCount, maxColumns);
  const bins = FFT_SIZE / 2 + 1;
  const edges = new Uint32Array(columns + 1);
  const envelope = new Float32Array(columns * 2);
  const spectrum = new Uint8Array(columns * bins);
  const window = hannWindow(FFT_SIZE);
  const coherentGain = window.reduce((sum, value) => sum + value, 0);
  const real = new Float64Array(FFT_SIZE), imaginary = new Float64Array(FFT_SIZE);
  const peak = new Float64Array(bins);
  let framesUsed = 0;

  for (let column = 0; column < columns; column++) {
    const firstFrame = Math.floor(column * frameCount / columns);
    const nextFrame = Math.floor((column + 1) * frameCount / columns);
    const start = firstFrame * HOP;
    const end = Math.min(nextFrame * HOP, pcm.length);
    edges[column] = start;
    let low = 1, high = -1;
    for (let i = start; i < end; i++) {
      const value = sampleAt(pcm, i);
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
    envelope[column * 2] = low;
    envelope[column * 2 + 1] = high;

    peak.fill(0);
    const count = Math.min(framesPerColumn, nextFrame - firstFrame);
    framesUsed += count;
    for (let i = 0; i < count; i++) {
      const span = nextFrame - firstFrame - 1;
      const frame = firstFrame + (count === 1 ? Math.floor(span / 2) : Math.round(i * span / (count - 1)));
      const offset = frame * HOP - FFT_SIZE / 2;
      imaginary.fill(0);
      for (let j = 0; j < FFT_SIZE; j++) real[j] = sampleAt(pcm, offset + j) * window[j];
      fftInPlace(real, imaginary);
      for (let bin = 0; bin < bins; bin++) {
        const sided = bin === 0 || bin === bins - 1 ? 1 : 2;
        peak[bin] = Math.max(peak[bin], sided * Math.hypot(real[bin], imaginary[bin]) / coherentGain);
      }
    }
    for (let bin = 0; bin < bins; bin++) {
      // Hann amplitude correction with a fixed -80..0 dBFS display scale.
      const db = 20 * Math.log10(Math.max(1e-8, peak[bin]));
      spectrum[column * bins + bin] = Math.round(255 * (Math.max(MIN_DB, Math.min(0, db)) - MIN_DB) / -MIN_DB);
    }
    if ((column + 1) % 16 === 0) yield;
  }
  edges[columns] = pcm.length;
  return { columns, bins, edges, envelope, spectrum, framesUsed, frameCount };
}

export function computeVisuals(pcm: Float32Array) {
  const steps = visualSteps(pcm, MAX_COLUMNS, 4);
  let result = steps.next();
  while (!result.done) result = steps.next();
  return result.value;
}

export async function loadVisuals(pcm: Float32Array, range: Range, signal: AbortSignal): Promise<AudioVisuals> {
  signal.throwIfAborted();
  try {
    const worker = new Worker(new URL("./dsp.worker.ts", import.meta.url), { type: "module" });
    let abort = () => {};
    try {
      return await new Promise<AudioVisuals>((resolve, reject) => {
        abort = () => reject(signal.reason);
        signal.addEventListener("abort", abort, { once: true });
        worker.onmessage = ({ data }: MessageEvent<AudioVisuals | { error: string }>) =>
          "error" in data ? reject(new Error(data.error)) : resolve(data);
        worker.onerror = () => reject(new Error("Audio worker unavailable."));
        const slice = pcm.slice(range.start, range.end);
        worker.postMessage(slice, [slice.buffer]);
      });
    } finally {
      signal.removeEventListener("abort", abort);
      worker.terminate();
    }
  } catch {
    // ponytail: use a smaller, cooperative overview in browsers that block module workers.
    const steps = visualSteps(pcm.subarray(range.start, range.end), 256, 1);
    for (;;) {
      signal.throwIfAborted();
      const result = steps.next();
      if (result.done) return result.value;
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  }
}
