/**
 * Local audio analysis for the evidence viewer (Sprint 3, F2/B2).
 *
 * Everything here runs in the browser on the user's own file: the server never sends audio
 * back (it doesn't keep any), only numbers (scores, saliency grids). Pure functions, so they
 * can be unit-tested without a DOM.
 */

export const SR = 16_000;
export const N_FFT = 512;

/** Decode any browser-playable file to 16 kHz mono (decodeAudioData resamples to the context rate). */
export async function decodeMono16k(file: File, maxSeconds = 600): Promise<Float32Array> {
  const ctx = new OfflineAudioContext(1, SR, SR);
  const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
  const n = Math.min(buffer.length, Math.floor(maxSeconds * SR));
  const out = new Float32Array(n);
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < n; i++) out[i] += data[i] / buffer.numberOfChannels;
  }
  return out;
}

/** In-place iterative radix-2 FFT (length must be a power of two). */
export function fft(re: Float32Array, im: Float32Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k;
        const b = a + len / 2;
        const xr = re[b] * cr - im[b] * ci;
        const xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr;
        im[b] = im[a] - xi;
        re[a] += xr;
        im[a] += xi;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
}

/**
 * Spectrogram with at most `columns` columns: one Hann-windowed FFT per column (sampled, not
 * every hop), so a 10-minute file costs ~1,000 FFTs. Returns log-magnitude in [0, 1], column-major
 * ([col][bin], bins 0..N_FFT/2 = 0..8 kHz).
 */
export function spectrogram(samples: Float32Array, columns: number): { cols: Float32Array[]; bins: number } {
  const bins = N_FFT / 2 + 1;
  const count = Math.max(1, Math.min(columns, Math.floor(samples.length / (N_FFT / 4))));
  const hann = new Float32Array(N_FFT).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N_FFT - 1)));
  const cols: Float32Array[] = [];
  let lo = Infinity;
  let hi = -Infinity;
  for (let c = 0; c < count; c++) {
    const start = Math.floor(((samples.length - N_FFT) * c) / Math.max(1, count - 1));
    const re = new Float32Array(N_FFT);
    const im = new Float32Array(N_FFT);
    for (let i = 0; i < N_FFT; i++) re[i] = (samples[start + i] ?? 0) * hann[i];
    fft(re, im);
    const col = new Float32Array(bins);
    for (let b = 0; b < bins; b++) {
      const v = Math.log10(1e-10 + re[b] * re[b] + im[b] * im[b]);
      col[b] = v;
      if (v > hi) hi = v;
      if (v < lo) lo = v;
    }
    cols.push(col);
  }
  // Normalise to [0, 1] over the top 80 dB so silence doesn't dominate the contrast.
  const floor = Math.max(lo, hi - 8);
  for (const col of cols) for (let b = 0; b < bins; b++) col[b] = Math.max(0, (col[b] - floor) / (hi - floor || 1));
  return { cols, bins };
}

/** Min/max envelope per column for a waveform drawing. */
export function envelope(samples: Float32Array, columns: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const step = Math.max(1, Math.floor(samples.length / columns));
  for (let c = 0; c < columns && c * step < samples.length; c++) {
    let mn = 0;
    let mx = 0;
    for (let i = c * step; i < Math.min(samples.length, (c + 1) * step); i++) {
      if (samples[i] < mn) mn = samples[i];
      if (samples[i] > mx) mx = samples[i];
    }
    out.push([mn, mx]);
  }
  return out;
}

/** Mel scale: speech energy sits low, so a linear 0–8 kHz axis squeezes the voice into a sliver. */
export const mel = (hz: number) => 2595 * Math.log10(1 + hz / 700);
export const melInverse = (m: number) => 700 * (10 ** (m / 2595) - 1);

/** Pixel row (0 = top) for a frequency on a mel axis from 0 Hz (bottom) to `maxHz` (top). */
export function melY(hz: number, height: number, maxHz: number): number {
  return height - (mel(Math.min(hz, maxHz)) / mel(maxHz)) * height;
}

/** Largest absolute sample, for scaling a waveform to its own peak. */
export function peak(samples: Float32Array): number {
  let p = 0;
  for (let i = 0; i < samples.length; i++) p = Math.max(p, Math.abs(samples[i]));
  return p;
}
