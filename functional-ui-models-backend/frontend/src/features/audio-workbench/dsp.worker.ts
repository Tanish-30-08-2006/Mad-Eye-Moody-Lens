import { computeVisuals } from "./dsp.ts";

self.onmessage = ({ data }: MessageEvent<Float32Array>) => {
  try {
    const result = computeVisuals(data);
    self.postMessage(result, { transfer: [result.edges.buffer, result.envelope.buffer, result.spectrum.buffer] });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : "Acoustic plots unavailable." });
  }
};
