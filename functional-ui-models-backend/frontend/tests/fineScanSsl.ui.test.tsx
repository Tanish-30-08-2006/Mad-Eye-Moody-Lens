import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { FineScanPanel } from "../src/features/audio-workbench/FineScanPanel";
import type { AudioReport } from "../src/features/audio-workbench/evidence";

const analyzeAudio = vi.hoisted(() => vi.fn());
vi.mock("../src/api/client", () => ({ analyzeAudio }));

const model = "SSL Anti-Spoofing (XLS-R + AASIST)";
const report: AudioReport = {
  provider: "Mad-Eye Moody Lens", source: "official", model, revision: "rev1",
  verdict: "likely_fake", recordingScore: 0.8, confidence: null, duration: 4, segments: [],
};

afterEach(() => { cleanup(); analyzeAudio.mockReset(); });

it.each([true, false])("uses SSL and checks the original model (matching: %s)", async (matching) => {
  const returnedModel = matching ? model : "another model";
  analyzeAudio.mockResolvedValue({
    media_type: "audio", scores: [{ task: "synthetic_speech", model: returnedModel, fake_probability: 0.8 }],
    model_versions: { [returnedModel]: "rev1" }, segments: [],
  });
  render(<FineScanPanel pcm={new Float32Array(64000)} report={report}
    selected={{ start: 0, end: 64000 }} blocked={null} onInspect={() => {}} useSsl />);
  fireEvent.click(screen.getByRole("button", { name: "Fine Scan selection" }));
  fireEvent.click(screen.getByRole("button", { name: "Send excerpts" }));
  await waitFor(() => expect(analyzeAudio).toHaveBeenCalled());
  expect(analyzeAudio.mock.calls[0][3]).toBe(true);
  await screen.findAllByText(matching ? /Scan finished/ : /server changed audio models or revisions/);
});
