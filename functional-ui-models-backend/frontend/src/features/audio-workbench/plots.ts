import type { AudioVisuals } from "./dsp.ts";

function canvasContext(canvas: HTMLCanvasElement) {
  const { width, height } = canvas.getBoundingClientRect();
  if (width === 0 || height === 0) return null;
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.min(2048, Math.ceil(width * scale));
  canvas.height = Math.min(512, Math.ceil(height * scale));
  return canvas.getContext("2d");
}

function rgb(hex: string) {
  const value = Number.parseInt(hex.trim().slice(1), 16);
  return [value >> 16 & 255, value >> 8 & 255, value & 255];
}

export function bindAudioPlots(data: AudioVisuals, waveform: HTMLCanvasElement, spectrum: HTMLCanvasElement) {
  const colors = getComputedStyle(waveform);
  const { columns, bins, edges, envelope } = data;
  const length = edges[columns];
  const palette = ["--ink", "--blue", "--blue-soft", "--on-ink"].map(key => rgb(colors.getPropertyValue(key)));
  const source = document.createElement("canvas");
  source.width = columns;
  source.height = bins;
  const image = source.getContext("2d");
  if (!image || !columns) return () => {};
  const pixels = image.createImageData(columns, bins);
  for (let bin = 0; bin < bins; bin++) {
    for (let column = 0; column < columns; column++) {
      const position = 3 * data.spectrum[column * bins + bin] / 255;
      const stop = Math.min(2, Math.floor(position));
      const offset = 4 * ((bins - bin - 1) * columns + column);
      for (let channel = 0; channel < 3; channel++) {
        const from = palette[stop][channel], to = palette[stop + 1][channel];
        pixels.data[offset + channel] = from + (to - from) * (position - stop);
      }
      pixels.data[offset + 3] = 255;
    }
  }
  image.putImageData(pixels, 0, 0);

  const paint = () => {
    const wave = canvasContext(waveform);
    const spectrogram = canvasContext(spectrum);
    if (wave) {
      const { width, height } = waveform;
      const mid = height / 2;
      wave.fillStyle = colors.getPropertyValue("--hairline");
      wave.fillRect(0, mid, width, 1);
      wave.fillStyle = colors.getPropertyValue("--blue");
      for (let i = 0; i < columns; i++) {
        const x = width * edges[i] / length;
        const next = width * edges[i + 1] / length;
        const top = mid - envelope[2 * i + 1] * (mid - 2);
        const bottom = mid - envelope[2 * i] * (mid - 2);
        wave.fillRect(x, top, Math.max(1, next - x), Math.max(1, bottom - top));
      }
    }
    if (spectrogram) {
      const { width, height } = spectrum;
      spectrogram.imageSmoothingEnabled = false;
      for (let i = 0; i < columns; i++) {
        const x = Math.round(width * edges[i] / length);
        const next = Math.round(width * edges[i + 1] / length);
        if (next > x) spectrogram.drawImage(source, i, 0, 1, bins, x, 0, next - x, height);
      }
    }
  };
  const resize = new ResizeObserver(paint);
  resize.observe(waveform);
  resize.observe(spectrum);
  window.addEventListener("resize", paint);
  paint();
  return () => {
    resize.disconnect();
    window.removeEventListener("resize", paint);
    waveform.width = spectrum.width = waveform.height = spectrum.height = 1;
  };
}
