import { computeAudioVisuals } from "./audio-visuals.mjs";

self.onmessage = ({ data }) => {
  try {
    const result = computeAudioVisuals(data.pcm, { maxColumns: data.maxColumns });
    self.postMessage(result, [result.envelope.buffer, result.spectrum.buffer, result.edges.buffer]);
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
