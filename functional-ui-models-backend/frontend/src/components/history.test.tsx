import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AnalysisResult, ModelInfo } from "../api/client";
import { PRIVATE_KEY, useHistory } from "../hooks/useHistory";
import { type HistoryEntry, type NativeEntry, LEGACY_KEY, MemoryStore } from "../lib/historyStore";
import { linkProblem } from "./Analyser";
import { History } from "./History";
import { ResultCard } from "./ResultCard";

afterEach(cleanup);
// jsdom without a URL has no localStorage here; a tiny in-memory Storage stands in.
function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, String(v)),
  };
}

beforeEach(() => {
  vi.stubGlobal("localStorage", memoryStorage());
  vi.stubGlobal("fetch", vi.fn(() => new Promise(() => undefined)));
});
afterEach(() => vi.unstubAllGlobals());

const result = (over: Partial<AnalysisResult> = {}): AnalysisResult => ({
  analysis_id: "a".repeat(32),
  media_type: "image",
  verdict: "likely_fake",
  fake_probability: 0.9,
  scores: [{ model: "Organika/sdxl-detector", task: "ai_generated_image", fake_probability: 0.9 }],
  segments: [],
  details: { faces_found: 0 },
  processing_ms: 1,
  disclaimer: "Probabilistic estimate.",
  model_versions: { "Organika/sdxl-detector": "rev-1" },
  summary: [{ id: "model.image", text: "The AI-image model rates it 90% likely AI-generated.", strength: "moderate", source: "m" }],
  ...over,
});

const entry = (id: string, over: Partial<NativeEntry> = {}, r: Partial<AnalysisResult> = {}): HistoryEntry => ({
  id,
  fileName: `${id}.png`,
  at: new Date().toISOString(),
  result: result(r),
  sha256: "ab".repeat(32),
  ...over,
});

describe("useHistory (F1)", () => {
  const hook = () => {
    const store = new MemoryStore();
    return { store, ...renderHook(() => useHistory(async () => store)) };
  };

  it("adds, removes and clears results; a memory store says it isn't persistent", async () => {
    const { result: h } = hook();
    await waitFor(() => expect(h.current.persistent).toBe(false));
    vi.useFakeTimers({ toFake: ["Date"] }); // only the clock: promises and timers stay real
    vi.setSystemTime(new Date("2026-11-20T10:00:00Z"));
    await act(() => h.current.add(result(), "first.png"));
    vi.setSystemTime(new Date("2026-11-20T10:00:01Z"));
    await act(() => h.current.add(result({ verdict: "likely_real" }), "second.png"));
    vi.useRealTimers();
    expect(h.current.entries.map((e) => e.fileName)).toEqual(["second.png", "first.png"]);
    expect(h.current.entries[0].sha256).toBeNull(); // no file given: nothing to fingerprint
    await act(() => h.current.remove(h.current.entries[0].id));
    expect(h.current.entries.map((e) => e.fileName)).toEqual(["first.png"]);
    await act(() => h.current.clear());
    expect(h.current.entries).toEqual([]);
  });

  it("removes legacy history permanently when IndexedDB is unavailable", async () => {
    localStorage.setItem(LEGACY_KEY, JSON.stringify([entry("first"), entry("second")]));
    const { result: h, unmount } = hook();
    await waitFor(() => expect(h.current.entries).toHaveLength(2));
    const first = h.current.entries.find(e => e.fileName === "first.png")!;
    await act(() => h.current.remove(first.id));
    unmount();
    const { result: reopened } = hook();
    await waitFor(() => expect(reopened.current.entries.map(e => e.fileName)).toEqual(["second.png"]));
    await act(() => reopened.current.clear());
    expect(localStorage.getItem(LEGACY_KEY)).toBeNull();
  });

  it("saves nothing in private mode, and remembers the choice", async () => {
    const { result: h } = hook();
    act(() => h.current.setPrivateMode(true));
    expect(localStorage.getItem(PRIVATE_KEY)).toBe("1");
    await act(() => h.current.add(result(), "secret.png"));
    expect(h.current.entries).toEqual([]);
    act(() => h.current.setPrivateMode(false));
    expect(localStorage.getItem(PRIVATE_KEY)).toBeNull();
  });
});

describe("History (F1)", () => {
  const props = (entries: HistoryEntry[], models: ModelInfo[] = []) => ({
    entries,
    models,
    persistent: true,
    privateMode: false,
    onPrivateMode: vi.fn(),
    onOpen: vi.fn(),
    onRemove: vi.fn(),
    onClear: vi.fn(),
    onExport: vi.fn(),
  });

  it("filters by verdict", () => {
    render(<History {...props([entry("fake"), entry("real", {}, { verdict: "likely_real" })])} />);
    expect(screen.getAllByRole("button", { name: /^Open result/ })).toHaveLength(2);
    fireEvent.change(screen.getByLabelText("Verdict"), { target: { value: "likely_real" } });
    // The accessible name is the prefix + the visible text (WCAG 2.5.3); the thumbnail is hidden.
    expect(screen.getAllByRole("button", { name: /^Open result/ })).toHaveLength(1);
    expect(screen.getByRole("button", { name: /^Open result for real\.png\s*Native detector\s*Authentic\s*90%/ })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Type"), { target: { value: "audio" } });
    expect(screen.getByText("No results match these filters")).toBeTruthy();
  });

  it("compares two ticked results side by side", () => {
    const a = entry("a");
    const b = entry("b", {}, { verdict: "uncertain", fake_probability: 0.5, scores: [{ model: "Organika/sdxl-detector", task: "ai_generated_image", fake_probability: 0.5 }] });
    render(<History {...props([a, b])} />);
    fireEvent.click(screen.getByLabelText("Compare a.png"));
    expect(screen.getByText("Tick one more result to compare.")).toBeTruthy();
    fireEvent.click(screen.getByLabelText("Compare b.png"));
    const table = within(screen.getByRole("region", { name: "Comparison of two results" }));
    expect(table.getByText(/same file: Yes/)).toBeTruthy();
    const verdictRow = table.getByRole("row", { name: /Verdict/ });
    expect(verdictRow.className).toBe("is-diff");
    expect(within(verdictRow).getAllByRole("cell").map((c) => c.textContent)).toEqual(["Manipulated", "Uncertain"]);
  });

  it("flags results from models the server has since replaced", () => {
    const models: ModelInfo[] = [{ key: "image", name: "Organika/sdxl-detector", media_type: "image", loaded: true, revision: "rev-2" }];
    render(<History {...props([entry("x")], models)} />);
    expect(screen.getByText("Older models · re-analyse")).toBeTruthy();
  });

  it("removes one result, exports, and shows the private-mode note", () => {
    const p = props([entry("x")]);
    render(<History {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "Remove x.png" }));
    fireEvent.click(screen.getByRole("button", { name: "Export" }));
    fireEvent.click(screen.getByLabelText(/Private mode/));
    expect(p.onRemove).toHaveBeenCalledWith("x");
    expect(p.onExport).toHaveBeenCalled();
    expect(p.onPrivateMode).toHaveBeenCalledWith(true);
    cleanup();
    render(<History {...props([])} privateMode persistent={false} />);
    expect(screen.getByText(/Private mode is on/)).toBeTruthy();
    expect(screen.getByText(/lasts only until you close this tab/)).toBeTruthy();
  });
});

describe("links and aggregation wording (E4, A5)", () => {
  it.each([
    ["https://example.com/a.jpg", null],
    ["http://example.com/a.jpg", "Only https:// links can be analysed."],
    ["example.com/a.jpg", "That doesn't look like a web link."],
  ])("linkProblem(%s)", (url, problem) => {
    expect(linkProblem(url)).toBe(problem);
  });

  it("names the aggregation and warns when the checks disagree", () => {
    const r = result({
      details: { faces_found: 1, aggregation: "mean_logit", models_agree: false },
      scores: [
        { model: "Organika/sdxl-detector", task: "ai_generated_image", fake_probability: 0.9 },
        { model: "Xicor9/efficientnet-b0-ffpp-c23", task: "face_manipulation", fake_probability: 0.1 },
      ],
    });
    render(<ResultCard result={r} file={null} />);
    expect(screen.getByText(/overall = pooled score/)).toBeTruthy();
    expect(screen.getByText(/checks disagree by more than 30 points/)).toBeTruthy();
  });
});
