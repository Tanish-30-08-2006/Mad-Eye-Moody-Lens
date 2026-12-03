import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import App from "../src/App";
import { MemoryStore } from "../src/lib/historyStore";

vi.mock("../src/lib/history", async (importOriginal) => ({
  ...await importOriginal<typeof import("../src/lib/history")>(),
  makeThumbnail: vi.fn(async () => null),
}));
import { Analyser } from "../src/components/Analyser";
import { ExternalResultCard } from "../src/components/ExternalResultCard";
import { analyzeBitMindVideo, type ModelInfo } from "../src/api/client";
import type { ExternalAnalysisResult } from "../src/services/externalProvider";

const MOCK_MODELS: ModelInfo[] = [
  { key: "image", name: "Organika/sdxl-detector", media_type: "image", loaded: true },
  { key: "face", name: "Xicor9/efficientnet-b0-ffpp-c23", media_type: "face", loaded: true },
  { key: "audio", name: "MelodyMachine/Deepfake-audio-detection-V2", media_type: "audio", loaded: true },
  { key: "video", name: "Xicor9/efficientnet-b0-ffpp-c23", media_type: "video", loaded: true },
];

type RecordedXhr = {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: unknown;
};

function installBrowserMocks(xhrResponder: (req: RecordedXhr) => { status: number; body: unknown }) {
  const sentXhrs: RecordedXhr[] = [];

  class MockXHR {
    method = "";
    url = "";
    headers: Record<string, string> = {};
    responseType = "";
    timeout = 0;
    status = 0;
    response: unknown = null;
    upload = { onprogress: null as ((ev: ProgressEvent) => void) | null };
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    ontimeout: (() => void) | null = null;
    onabort: (() => void) | null = null;

    open(method: string, url: string) {
      this.method = method;
      this.url = url;
    }

    setRequestHeader(k: string, v: string) {
      this.headers[k] = v;
    }

    getResponseHeader() {
      return null;
    }

    listeners: Record<string, Array<() => void>> = {};

    addEventListener(event: string, fn: () => void) {
      this.listeners[event] = [...(this.listeners[event] ?? []), fn];
    }
    removeEventListener(event: string, fn: () => void) {
      this.listeners[event] = (this.listeners[event] ?? []).filter((cb) => cb !== fn);
    }
    abort() {}

    send(body: unknown) {
      const req: RecordedXhr = { method: this.method, url: this.url, headers: { ...this.headers }, body };
      sentXhrs.push(req);
      this.upload.onprogress?.({ lengthComputable: true, loaded: 100, total: 100 } as ProgressEvent);
      const reply = xhrResponder(req);
      this.status = reply.status;
      this.response = reply.body;
      queueMicrotask(() => {
        this.onload?.();
        for (const fn of this.listeners.loadend ?? []) fn();
      });
    }
  }

  vi.stubGlobal("XMLHttpRequest", MockXHR);
  return sentXhrs;
}

describe("BitMind UI integration with multi-provider Analyser, History, and ExternalResultCard", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.stubGlobal("URL", {
      ...URL,
      createObjectURL: vi.fn(() => "blob:mock-preview"),
      revokeObjectURL: vi.fn(),
    });
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        observe() {}
        disconnect() {}
        unobserve() {}
      }
    );
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("exposes BitMind for image and video (not audio), masks key by default, and rejects blank key locally", () => {
    const onSelectModel = vi.fn();
    const onBitMindSubmit = vi.fn();
    const onSubmit = vi.fn();

    const { rerender } = render(
      <Analyser
        phase={{ stage: "idle" }}
        error={null}
        byKey={(k) => MOCK_MODELS.find((m) => m.key === k)}
        backendState="online"
        onSubmit={onSubmit}
        onZeroTrueSubmit={vi.fn()}
        onBitMindSubmit={onBitMindSubmit}
        externalProfiles={[
          {
            id: "custom-1",
            name: "Custom Hive",
            providerName: "Hive",
            modality: "image",
            endpoint: "https://hive.example.com/detect",
            authType: "none",
            apiKey: "",
            authHeaderName: "x-api-key",
            additionalHeaders: {},
            modelId: "",
            enabled: true,
            verified: true,
            rememberKey: false,
            requestConfig: {
              transport: "multipart",
              mediaField: "file",
              modelField: "model",
              modelHeaderName: "X-Model-ID",
              videoMode: "direct_video",
            },
            responseMapping: {
              isAIPath: "isAI",
              labelPath: "label",
              confidencePath: "confidence",
              similarityPath: "similarity",
              explanationPath: "explanation",
              modelPath: "model",
              framesPath: "",
              aiLabels: "fake",
              realLabels: "real",
            },
          },
        ]}
        activeSelections={{ image: "bitmind", audio: "local", video: "bitmind" }}
        onSelectModel={onSelectModel}
      />
    );

    const imageSelect = screen.getByLabelText("Image detection model") as HTMLSelectElement;
    const optionValues = Array.from(imageSelect.options).map((o) => o.value);
    expect(optionValues).toContain("native");
    expect(optionValues).toContain("bitmind");
    expect(optionValues).toContain("ext:custom-1");

    const keyInput = screen.getByLabelText("BitMind API key") as HTMLInputElement;
    expect(keyInput.type).toBe("password");
    fireEvent.click(screen.getByLabelText("Show BitMind API key"));
    expect(keyInput.type).toBe("text");

    const fileInput = screen.getByLabelText("Upload image file") as HTMLInputElement;
    const imgFile = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "photo.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [imgFile] } });

    fireEvent.click(screen.getByRole("button", { name: "Analyse with BitMind" }));
    expect(screen.getByRole("alert").textContent).toContain("Please enter your BitMind API key.");
    expect(onBitMindSubmit).not.toHaveBeenCalled();

    fireEvent.change(keyInput, { target: { value: "  bm_ephemeral_ui_key  " } });
    fireEvent.click(screen.getByRole("button", { name: "Analyse with BitMind" }));
    expect(onBitMindSubmit).toHaveBeenCalledWith("image", imgFile, "bm_ephemeral_ui_key");
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);

    // Switch to Audio tab: BitMind option must not be present
    fireEvent.click(screen.getByRole("tab", { name: "Audio" }));
    const audioSelect = screen.getByLabelText("Audio detection model") as HTMLSelectElement;
    const audioValues = Array.from(audioSelect.options).map((o) => o.value);
    expect(audioValues).toEqual(["ssl", "standard", "zerotrue"]);
    expect(audioSelect.value).toBe("standard");

    // Switch to Video tab: BitMind option is selectable
    fireEvent.click(screen.getByRole("tab", { name: "Video" }));
    const videoSelect = screen.getByLabelText("Video detection model") as HTMLSelectElement;
    const videoValues = Array.from(videoSelect.options).map((o) => o.value);
    expect(videoValues).toEqual(["native", "bitmind"]);

    // Verify stale selection cleanup on rerender
    rerender(
      <Analyser
        phase={{ stage: "idle" }}
        error={null}
        byKey={(k) => MOCK_MODELS.find((m) => m.key === k)}
        backendState="online"
        onSubmit={onSubmit}
        onZeroTrueSubmit={vi.fn()}
        onBitMindSubmit={onBitMindSubmit}
        activeSelections={{ image: "native", audio: "bitmind", video: "bitmind" }}
        onSelectModel={onSelectModel}
      />
    );
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("renders BitMind video result and invokes native video fallback", () => {
    const onAnalyseNative = vi.fn();
    const videoResult: ExternalAnalysisResult = {
      id: "bitmind-test-1",
      modality: "video",
      profileId: "bitmind",
      providerName: "BitMind Video Oracle",
      endpoint: "https://api.bitmind.ai/oracle/v1/34/detect-video",
      mediaType: "video",
      model: "BitMind Video Oracle (Subnet 34)",
      isAI: true,
      verdict: "likely_ai",
      confidence: 0.92,
      aiProbability: 0.92,
      similarity: null,
      explanation: "BitMind identified synthetic patterns consistent with AI video generation (92.0% confidence).",
      processingMs: 320,
      analyzedAt: new Date().toISOString(),
      fileName: "clip.mp4",
      videoAnalysisMode: "direct_video",
    };

    render(<ExternalResultCard result={videoResult} fileName="clip.mp4" onAnalyseNative={onAnalyseNative} />);
    expect(screen.getByText(/External Video · BitMind Video Oracle · clip\.mp4/i)).toBeTruthy();
    expect(screen.getByText("Direct Video Upload")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Run native backend analysis instead" }));
    expect(onAnalyseNative).toHaveBeenCalledTimes(1);
  });

  it("submits BitMind video through App async polling, saves non-secret history, and supports native video fallback", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/api/v1/models")) {
        return new Response(JSON.stringify(MOCK_MODELS), { status: 200 });
      }
      if (url.endsWith("/api/v1/analyze/video/bitmind/jobs/job-bm-1")) {
        return new Response(
          JSON.stringify({
            job_id: "job-bm-1",
            status: "done",
            stage: null,
            result: { label: "human (no ai)", confidence: 0.89 },
          }),
          { status: 200 }
        );
      }
      if (url.endsWith("/api/v1/jobs/native-job-1")) {
        return new Response(
          JSON.stringify({ job_id: "native-job-1", status: "queued", progress: 0 }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({}), { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const sentXhrs = installBrowserMocks((req) => {
      if (req.url.endsWith("/api/v1/analyze/video/bitmind")) {
        return { status: 202, body: { job_id: "job-bm-1", status: "queued", stage: "queued" } };
      }
      if (req.url.endsWith("/api/v1/analyze/video")) {
        return { status: 202, body: { job_id: "native-job-1", status: "queued", progress: 0 } };
      }
      return { status: 404, body: {} };
    });

    const saved = vi.spyOn(MemoryStore.prototype, "put");
    render(<App />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("tab", { name: "Video" }));
    fireEvent.change(screen.getByLabelText("Video detection model"), { target: { value: "bitmind" } });
    fireEvent.change(screen.getByLabelText("BitMind API key"), { target: { value: "bm_secret_do_not_persist" } });

    const videoFile = new File(["mp4data"], "clip.mp4", { type: "video/mp4" });
    fireEvent.change(screen.getByLabelText("Upload video file"), { target: { files: [videoFile] } });
    fireEvent.click(screen.getByRole("button", { name: "Analyse with BitMind" }));

    await waitFor(
      () => expect(screen.getByText(/Likely authentic media/i)).toBeTruthy(),
      { timeout: 4000 }
    );

    expect(sentXhrs[0].url).toContain("/api/v1/analyze/video/bitmind");
    expect(sentXhrs[0].headers["X-BitMind-Key"]).toBe("bm_secret_do_not_persist");

    // Verify selection persists as "bitmind" without storing API key in storage/history
    await waitFor(() => expect(saved).toHaveBeenCalled());
    const historyJson = JSON.stringify(saved.mock.calls.map(([entry]) => entry));
    expect(historyJson).toContain("BitMind Video Oracle");
    expect(historyJson).not.toContain("bm_secret_do_not_persist");
    expect(localStorage.getItem("mml-external-profiles-v2") || "").not.toContain("bm_secret_do_not_persist");
    expect(sessionStorage.getItem("mml-external-session-profiles-v2") || "").not.toContain("bm_secret_do_not_persist");

    // Trigger native fallback -> must hit /api/v1/analyze/video
    fireEvent.click(screen.getByRole("button", { name: "Run native backend analysis instead" }));
    await waitFor(() => expect(sentXhrs.some((x) => x.url.endsWith("/api/v1/analyze/video"))).toBe(true));
  });

  it("analyzeBitMindVideo cleans up abort listeners across multiple poll cycles", async () => {
    let pollCount = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        pollCount += 1;
        if (pollCount < 3) {
          return new Response(
            JSON.stringify({ job_id: "job-poll-cleanup", status: "running", stage: "analysing" }),
            { status: 200 }
          );
        }
        return new Response(
          JSON.stringify({
            job_id: "job-poll-cleanup",
            status: "done",
            stage: null,
            result: { isAI: false, confidence: 0.91 },
          }),
          { status: 200 }
        );
      })
    );

    installBrowserMocks((req) => {
      if (req.url.endsWith("/api/v1/analyze/video/bitmind")) {
        return { status: 202, body: { job_id: "job-poll-cleanup", status: "queued", stage: "queued" } };
      }
      return { status: 404, body: {} };
    });

    const controller = new AbortController();
    const addSpy = vi.spyOn(controller.signal, "addEventListener");
    const removeSpy = vi.spyOn(controller.signal, "removeEventListener");

    const file = new File(["mp4data"], "poll.mp4", { type: "video/mp4" });
    const result = await analyzeBitMindVideo(file, "bm_test_key", undefined, { signal: controller.signal }, 5);

    expect(result).toEqual({ isAI: false, confidence: 0.91 });
    const addedAbort = addSpy.mock.calls.filter(([ev]) => ev === "abort");
    const removedAbort = removeSpy.mock.calls.filter(([ev]) => ev === "abort");
    expect(addedAbort.length).toBe(4);
    expect(removedAbort.length).toBe(4);
  });
});
