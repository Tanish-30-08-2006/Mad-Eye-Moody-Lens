import { describe, expect, it } from "vitest";
import { envelope, fft, mel, melInverse, melY, N_FFT, peak, spectrogram, SR } from "./spectrogram";
import { article } from "./text";

/** Ground truth: O(n²) DFT. */
function dft(x: number[]): Array<[number, number]> {
  const n = x.length;
  return x.map((_, k) => {
    let re = 0;
    let im = 0;
    for (let t = 0; t < n; t++) {
      re += x[t] * Math.cos((-2 * Math.PI * k * t) / n);
      im += x[t] * Math.sin((-2 * Math.PI * k * t) / n);
    }
    return [re, im];
  });
}

const sine = (hz: number, seconds: number, amp = 0.5) =>
  Float32Array.from({ length: Math.floor(seconds * SR) }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / SR));

describe("fft", () => {
  it.each([8, 64, 512])("matches a direct DFT (n = %i)", (n) => {
    const x = Array.from({ length: n }, (_, i) => Math.sin(i * 0.7) + 0.3 * Math.cos(i * 2.1) + (i % 5) * 0.1);
    const re = Float32Array.from(x);
    const im = new Float32Array(n);
    fft(re, im);
    dft(x).forEach(([r, i], k) => {
      expect(re[k]).toBeCloseTo(r, 2);
      expect(im[k]).toBeCloseTo(i, 2);
    });
  });
});

describe("spectrogram", () => {
  it("puts a 1 kHz tone in the 1 kHz bin, every column", () => {
    const { cols, bins } = spectrogram(sine(1000, 2), 50);
    expect(bins).toBe(N_FFT / 2 + 1);
    const expected = Math.round((1000 / (SR / 2)) * (bins - 1)); // bin 32
    for (const col of cols) {
      let best = 0;
      col.forEach((v, b) => {
        if (v > col[best]) best = b;
      });
      expect(Math.abs(best - expected)).toBeLessThanOrEqual(1);
    }
  });

  it("returns values in [0, 1] and never more columns than asked", () => {
    const { cols } = spectrogram(sine(300, 1), 40);
    expect(cols.length).toBeLessThanOrEqual(40);
    for (const col of cols) for (const v of col) expect(v >= 0 && v <= 1).toBe(true);
  });

  it("copes with audio shorter than one FFT frame", () => {
    const { cols } = spectrogram(new Float32Array(100), 10);
    expect(cols.length).toBe(1);
    expect(Array.from(cols[0]).every(Number.isFinite)).toBe(true);
  });
});

describe("waveform helpers", () => {
  it("envelope gives min/max per column and peak finds the loudest sample", () => {
    const s = Float32Array.from([0, 0.5, -0.25, 0.1, -0.9, 0.2]);
    expect(envelope(s, 3)).toEqual([
      [0, 0.5],
      [-0.25, expect.closeTo(0.1, 5)],
      [expect.closeTo(-0.9, 5), expect.closeTo(0.2, 5)],
    ]);
    expect(peak(s)).toBeCloseTo(0.9, 5);
  });
});

describe("mel axis", () => {
  it("round-trips and grows with frequency", () => {
    for (const hz of [0, 100, 300, 1000, 4000, 8000]) expect(melInverse(mel(hz))).toBeCloseTo(hz, 3);
    expect(mel(1000)).toBeCloseTo(1000, -1); // mel is defined so 1 kHz ≈ 1000 mel
  });

  it("maps higher frequencies higher on screen and gives the voice band room", () => {
    const h = 160;
    expect(melY(0, h, 8000)).toBe(h);
    expect(melY(8000, h, 8000)).toBe(0);
    expect(melY(4000, h, 8000)).toBeLessThan(melY(300, h, 8000));
    // The bug this fixed: on a linear axis 0–300 Hz was 6 px of 160. On mel it gets far more.
    expect(h - melY(300, h, 8000)).toBeGreaterThan(20);
  });
});

describe("article", () => {
  it.each([
    ["audio", "an"],
    ["image", "an"],
    ["video", "a"],
    ["Audio", "an"],
  ])("%s -> %s", (word, expected) => expect(article(word)).toBe(expected));
});
