import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AnalysisResult, FaceTrack, Faithfulness } from "../api/client";
import { faithfulnessText } from "./HeatmapPanel";
import { ReportCheck } from "./ReportCheck";
import { ResultCard } from "./ResultCard";
import { VideoEvidenceViewer } from "./VideoEvidenceViewer";

afterEach(cleanup);

beforeEach(() => {
  // Panels fetch explanations / forensics; keep them pending so tests are about rendering only.
  vi.stubGlobal("fetch", vi.fn(() => new Promise(() => undefined)));
});

function videoResult(over: Partial<AnalysisResult> = {}): AnalysisResult {
  return {
    analysis_id: "abc123",
    media_type: "video",
    verdict: "uncertain",
    fake_probability: 0.6,
    scores: [{ model: "Xicor9/efficientnet-b0-ffpp-c23", task: "face_manipulation", fake_probability: 0.6 }],
    segments: [0, 0.5, 1, 1.5].map((t, i) => ({ start: t, end: t + 0.04, fake_probability: [0.2, 0.8, 0.5, 0.1][i] })),
    details: { frames_sampled: 4, frames_with_face: 4 },
    processing_ms: 1200,
    disclaimer: "Probabilistic estimate.",
    explanation_available: true,
    evidence: [],
    summary: [],
    ...over,
  };
}

describe("faithfulnessText", () => {
  const base: Faithfulness = { fraction: 0.2, original: 0.9, deletion_drop: 0.3, random_drop: 0.05, applicable: true, low: false };

  it("says the map was checked when deletion beats random", () => {
    const t = faithfulnessText(base)!;
    expect(t.tone).toBe("ok");
    expect(t.text).toContain("30 points");
    expect(t.text).toContain("5 points");
  });

  it("warns when the map does no better than random", () => {
    expect(faithfulnessText({ ...base, low: true, deletion_drop: 0.04 })!.tone).toBe("low");
  });

  it("doesn't judge when the model leaned real", () => {
    const t = faithfulnessText({ ...base, applicable: false, original: 0.1 })!;
    expect(t.tone).toBe("na");
    expect(t.text).toMatch(/^Not checked/);
  });

  it("shows nothing when the check was off", () => {
    expect(faithfulnessText(null)).toBeNull();
    expect(faithfulnessText(undefined)).toBeNull();
  });
});

describe("VideoEvidenceViewer", () => {
  it("draws one marker per sampled frame, flagged ones labelled", () => {
    render(<VideoEvidenceViewer result={videoResult()} file={null} />);
    const frames = screen.getAllByRole("button", { name: /^Frame at/ });
    expect(frames).toHaveLength(4);
    expect(screen.getAllByRole("button", { name: /flagged/ })).toHaveLength(2); // 0.8 and 0.5 (threshold 0.5)
    expect(screen.getByText(/2 of 4 at or above 50%/)).toBeTruthy();
    expect(screen.getByText(/only the frame markers are shown/)).toBeTruthy(); // no file (History)
  });

  it("marks the clicked frame and describes it", () => {
    render(<VideoEvidenceViewer result={videoResult()} file={null} />);
    const second = screen.getByRole("button", { name: /^Frame at 0.5 s/ });
    fireEvent.click(second);
    expect(second.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText(/Frame at 0.5 s: face score 80%/)).toBeTruthy();
  });

  it("renders nothing without frames", () => {
    const { container } = render(<VideoEvidenceViewer result={videoResult({ segments: [] })} file={null} />);
    expect(container.innerHTML).toBe("");
  });
});

describe("ResultCard", () => {
  it("renders the video viewer exactly once next to the heatmaps (round 4 duplicate-key bug)", () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { container } = render(<ResultCard result={videoResult()} fileName="clip.mp4" file={null} />);
    expect(container.querySelectorAll("section.vev")).toHaveLength(1);
    expect(container.querySelectorAll("section.heatmaps")).toHaveLength(1);
    const keyWarnings = errors.mock.calls.filter((args) => String(args[0]).includes("same key"));
    expect(keyWarnings).toHaveLength(0);
  });

  it("shows the audio viewer, not image heatmaps, for audio", () => {
    const audio = videoResult({
      media_type: "audio",
      scores: [{ model: "MelodyMachine/Deepfake-audio-detection-V2", task: "synthetic_speech", fake_probability: 0.6 }],
      segments: [{ start: 0, end: 4, fake_probability: 0.6 }],
      details: { duration_s: 4 },
    });
    const { container } = render(<ResultCard result={audio} file={null} />);
    expect(container.querySelectorAll("section.aev")).toHaveLength(1);
    expect(container.querySelectorAll("section.heatmaps")).toHaveLength(0);
  });

  it("names a second speech model (A6) by its own spec, not the primary's", () => {
    const audio = videoResult({
      media_type: "audio",
      scores: [
        { model: "MelodyMachine/Deepfake-audio-detection-V2", task: "synthetic_speech", fake_probability: 0.2 },
        { model: "clovaai/aasist", task: "synthetic_speech", fake_probability: 0.9 },
      ],
      segments: [{ start: 0, end: 4, fake_probability: 0.2 }],
      details: { duration_s: 4, models_agree: false },
    });
    render(<ResultCard result={audio} file={null} />);
    expect(screen.getByText("Synthetic speech check")).toBeTruthy();
    expect(screen.getByText("Synthetic speech check (second model)")).toBeTruthy();
    expect(screen.getByText("AASIST graph attention")).toBeTruthy();
  });

  it("says when a result was reused from the cache", () => {
    render(<ResultCard result={videoResult({ details: { ...videoResult().details, cached: true } })} file={null} />);
    expect(screen.getByText(/stored result was reused/)).toBeTruthy();
  });
});

describe("PanelBoundary", () => {
  it("replaces only the failing panel with a note; siblings stay (round 5 bug: blank page)", async () => {
    const { PanelBoundary } = await import("./PanelBoundary");
    vi.spyOn(console, "error").mockImplementation(() => undefined); // React logs the caught error
    function Broken(): JSX.Element {
      throw new Error("boom");
    }
    render(
      <div>
        <p>Verdict: likely manipulated</p>
        <PanelBoundary name="heatmap panel">
          <Broken />
        </PanelBoundary>
      </div>,
    );
    expect(screen.getByText("Verdict: likely manipulated")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toMatch(/heatmap panel couldn't be shown/);
  });
});

describe("VideoEvidenceViewer face tracks (A7)", () => {
  const track = (id: number, ps: number[], start = 0): FaceTrack => ({
    track_id: id,
    frames: ps.length,
    start_s: start,
    end_s: start + (ps.length - 1) * 0.5,
    mean: ps.reduce((a, b) => a + b, 0) / ps.length,
    max: Math.max(...ps),
    volatility: 0,
    flicker: 0,
    max_jump: 0,
    box_jitter: 0,
    points: ps.map((p, i) => ({ time_s: start + i * 0.5, fake_probability: p })),
  });

  it("draws one lane per face when several faces were followed", () => {
    const tracks = [track(1, [0.1, 0.2, 0.1, 0.2]), track(2, [0.9, 0.8, 0.9, 0.9])];
    render(<VideoEvidenceViewer result={videoResult({ details: { ...videoResult().details, tracks } })} file={null} />);
    expect(screen.getByText(/2 faces/)).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /^Face 2 at/ })).toHaveLength(4);
    expect(screen.getAllByRole("button", { name: /^Face 2 at .*flagged/ })).toHaveLength(4);
    expect(screen.getByText(/4 frames · mean 88% · max 90%/)).toBeTruthy();

    const point = screen.getByRole("button", { name: /^Face 2 at 0.5 s/ });
    fireEvent.click(point);
    expect(point.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText(/Face 2 at 0.5 s: score 80%/)).toBeTruthy();
    // Only the clicked lane's marker is active, not the overall frame at the same time.
    expect(screen.getByRole("button", { name: /^Frame at 0.5 s/ }).getAttribute("aria-pressed")).toBe("false");
  });

  it("draws no lanes for a single face (the strip above already shows it)", () => {
    const tracks = [track(1, [0.2, 0.8, 0.5, 0.1])];
    render(<VideoEvidenceViewer result={videoResult({ details: { ...videoResult().details, tracks } })} file={null} />);
    expect(screen.queryAllByRole("button", { name: /^Face 1 at/ })).toHaveLength(0);
  });
});

describe("ReportCheck (B4)", () => {
  const receipt = {
    receipt_version: 1, analysis_id: "abc123", media_type: "video", verdict: "uncertain", fake_probability: 0.6,
    scores: videoResult().scores, model_versions: {}, created_at: "2026-11-20T10:00:00+00:00",
    expires_at: "2026-11-27T10:00:00+00:00", api_version: "1.3", algorithm: "HMAC-SHA256",
    key_id: "0123456789abcdef", signature: "f".repeat(64),
  };
  const asFile = (body: unknown) => ({ name: "report.json", text: async () => JSON.stringify(body) }) as unknown as File;

  async function checkReport(report: unknown, serverSays: { valid: boolean; message: string }) {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(serverSays), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<ReportCheck />);
    fireEvent.change(screen.getByLabelText(/Report \(.json\)/), { target: { files: [asFile(report)] } });
    fireEvent.click(screen.getByRole("button", { name: "Check report" }));
    await screen.findByRole("list");
    return fetchMock;
  }

  it("passes an unedited report and sends only the receipt", async () => {
    const report = { report_version: 1, result: videoResult(), receipt, file: { sha256: null, size_bytes: null } };
    const fetchMock = await checkReport(report, { valid: true, message: "Issued by this service, unchanged." });
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual(receipt);
    expect(screen.getByText("Issued by this service, unchanged.")).toBeTruthy();
    expect(screen.getByText(/match the signed receipt/)).toBeTruthy();
    expect(screen.getAllByText("Pass")).toHaveLength(2);
  });

  it("catches a genuine receipt next to an edited verdict", async () => {
    const edited = { report_version: 1, result: videoResult({ verdict: "likely_real" }), receipt };
    await checkReport(edited, { valid: true, message: "Issued by this service, unchanged." });
    expect(screen.getByText(/its verdict differ from the signed receipt/)).toBeTruthy();
    expect(screen.getByText("Fail")).toBeTruthy();
  });

  it("refuses something that isn't a report", async () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<ReportCheck />);
    fireEvent.change(screen.getByLabelText(/Report \(.json\)/), { target: { files: [asFile({ hello: 1 })] } });
    fireEvent.click(screen.getByRole("button", { name: "Check report" }));
    expect(await screen.findByText("This is not a Moody Lens report or receipt.")).toBeTruthy();
  });
});

it("keeps the current audio workbench responsible for local timelines", () => {
  const { container } = render(<ResultCard result={videoResult({ media_type: "audio" })} showSegmentChart={false} />);
  expect(container.querySelectorAll("section.aev")).toHaveLength(0);
  expect(container.querySelectorAll(".audio-saliency")).toHaveLength(1);
});
