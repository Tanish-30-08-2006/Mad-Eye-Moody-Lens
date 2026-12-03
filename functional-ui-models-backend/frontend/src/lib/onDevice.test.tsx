import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { API_BASE, type BrowserModel } from "../api/client";
import { Analyser } from "../components/Analyser";
import { OnDeviceCheck } from "../components/OnDeviceCheck";

const env = { allowRemoteModels: true, allowLocalModels: false, localModelPath: "", useBrowserCache: false, backends: { onnx: { wasm: {} as Record<string, unknown> } } };
const pipeline = vi.fn();
vi.mock("@huggingface/transformers", () => ({ env, pipeline }));

const MODEL: BrowserModel = {
  model_id: "Organika/sdxl-detector",
  name: "Organika/sdxl-detector",
  path: "/api/v1/web-models/9e500f7f5707/",
  precision: "int8",
  size_mb: 95.4,
  licence: "CC BY-NC 3.0",
};

afterEach(cleanup);
beforeEach(() => {
  pipeline.mockReset();
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn(() => "blob:local-image"), revokeObjectURL: vi.fn() }));
});

describe("F3 on-device check", () => {
  it("maps labels like the server does", async () => {
    const { fakeProbability, labelIsFake } = await import("./onDevice");
    expect(labelIsFake("artificial")).toBe(true);
    expect(() => fakeProbability([])).toThrow();
    expect(() => fakeProbability([{ label: "human", score: NaN }])).toThrow();
    expect(labelIsFake("human")).toBe(false);
    expect(() => labelIsFake("cat")).toThrow();
    expect(fakeProbability([{ label: "artificial", score: 0.7 }, { label: "human", score: 0.3 }])).toBeCloseTo(0.7);
  });

  it("loads only from this site, never the Hub or a CDN, and keeps the file local", async () => {
    const clf = vi.fn(async () => [
      { label: "artificial", score: 0.56 },
      { label: "human", score: 0.44 },
    ]);
    pipeline.mockResolvedValue(clf);
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const { classifyOnDevice, ORT_PATH } = await import("./onDevice");
    const p = await classifyOnDevice(new File(["x"], "a.png", { type: "image/png" }), MODEL);
    expect(p).toBeCloseTo(0.56);
    expect(env.allowRemoteModels).toBe(false);
    expect(env.localModelPath).toBe(`${API_BASE}/api/v1/web-models/9e500f7f5707/`); // the API's origin, versioned
    const base = new URL(ORT_PATH, window.location.origin);
    expect(env.backends.onnx.wasm.wasmPaths).toEqual({
      mjs: new URL("ort-wasm-simd-threaded.mjs", base).href,
      wasm: new URL("ort-wasm-simd-threaded.wasm", base).href,
    });
    expect(pipeline).toHaveBeenCalledWith("image-classification", "Organika/sdxl-detector", expect.objectContaining({ dtype: "q8", device: "wasm" }));
    expect(clf).toHaveBeenCalledWith("blob:local-image", { top_k: null }); // a local blob URL, no upload
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("shows a provisional verdict with shape + text, and says how to get the full analysis", async () => {
    pipeline.mockResolvedValue(async () => [{ label: "artificial", score: 0.91 }, { label: "human", score: 0.09 }]);
    render(<OnDeviceCheck file={new File(["x"], "b.png", { type: "image/png" })} model={{ ...MODEL, path: "/v2/" }} busy={false} />);
    fireEvent.click(screen.getByRole("button", { name: /check on my device/i }));
    const status = await screen.findByRole("status");
    expect(status.textContent).toContain("91% · provisional, on this device");
    expect(status.querySelector(".verdict-chip.v-likely_fake .vmark")).toBeTruthy();
    expect(status.textContent).toContain("use Analyse (this sends the file to the server)");
  });

  it("discards a pending result when the selected image changes", async () => {
    let finish!: (scores: { label: string; score: number }[]) => void;
    const pending = new Promise<{ label: string; score: number }[]>((resolve) => { finish = resolve; });
    pipeline.mockResolvedValue(() => pending);
    const model = { ...MODEL, path: "/pending/" };
    const { rerender } = render(<OnDeviceCheck file={new File(["1"], "old.png")} model={model} busy={false} />);
    fireEvent.click(screen.getByRole("button", { name: /check on my device/i }));
    rerender(<OnDeviceCheck file={new File(["2"], "new.png")} model={model} busy={false} />);
    await act(async () => { finish([{ label: "artificial", score: 0.9 }]); await pending; });
    expect(screen.queryByRole("status")).toBeNull();
    expect((screen.getByRole("button", { name: /check on my device/i }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("explains when a browser can't run it", async () => {
    pipeline.mockRejectedValue(new Error("no wasm"));
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    render(<OnDeviceCheck file={new File(["x"], "c.png", { type: "image/png" })} model={{ ...MODEL, path: "/v3/" }} busy={false} />);
    fireEvent.click(screen.getByRole("button", { name: /check on my device/i }));
    expect((await screen.findByRole("alert")).textContent).toContain("couldn't run the check");
  });

  it("is offered on the image tab only, and only when the server has a browser model", () => {
    const props = { phase: { stage: "idle" as const }, error: null, byKey: () => undefined, onSubmit: vi.fn(), onZeroTrueSubmit: vi.fn() };
    const { rerender } = render(<Analyser {...props} features={null} />);
    expect(screen.queryByText(/Privacy mode/)).toBeNull();
    rerender(
      <Analyser
        {...props}
        features={{ api_version: "1.9", url_analysis: false, batch_max: 10, aggregation: "max", max_mb: {}, browser_model: MODEL }}
      />,
    );
    expect(screen.getByText(/Privacy mode/)).toBeTruthy();
    fireEvent.click(screen.getByRole("tab", { name: "Audio" }));
    expect(screen.queryByText(/Privacy mode/)).toBeNull();
  });
});
