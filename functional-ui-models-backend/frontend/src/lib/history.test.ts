import { describe, expect, it } from "vitest";
import type { AnalysisResult, ModelInfo } from "../api/client";
import { ANY, applyFilter, changedModels } from "./history";
import { type HistoryEntry, LEGACY_KEY, MemoryStore, migrateLegacy, trim } from "./historyStore";

const result = (over: Partial<AnalysisResult> = {}): AnalysisResult => ({
  analysis_id: "a".repeat(32),
  media_type: "image",
  verdict: "likely_fake",
  fake_probability: 0.9,
  scores: [],
  segments: [],
  details: {},
  processing_ms: 1,
  disclaimer: "",
  model_versions: { "Organika/sdxl-detector": "rev-1" },
  ...over,
});

const entry = (id: string, at: string, over: Partial<AnalysisResult> = {}): HistoryEntry => ({
  id,
  fileName: `${id}.png`,
  at,
  result: result(over),
});

describe("applyFilter", () => {
  const now = new Date("2026-11-20T12:00:00");
  const entries = [
    entry("today-fake", "2026-11-20T09:00:00"),
    entry("week-real-audio", "2026-11-16T09:00:00", { verdict: "likely_real", media_type: "audio" }),
    entry("old-uncertain", "2026-09-01T09:00:00", { verdict: "uncertain", media_type: "video" }),
  ];
  const ids = (f: Partial<typeof ANY>) => applyFilter(entries, { ...ANY, ...f }, now).map((e) => e.id);

  it("keeps everything by default", () => expect(ids({})).toHaveLength(3));
  it("filters by verdict and type", () => {
    expect(ids({ verdict: "likely_real" })).toEqual(["week-real-audio"]);
    expect(ids({ media: "video" })).toEqual(["old-uncertain"]);
    expect(ids({ verdict: "likely_fake", media: "audio" })).toEqual([]);
  });
  it("filters by date", () => {
    expect(ids({ range: "today" })).toEqual(["today-fake"]);
    expect(ids({ range: "7d" })).toEqual(["today-fake", "week-real-audio"]);
    expect(ids({ range: "30d" })).toHaveLength(2);
  });
});

describe("changedModels", () => {
  const model = (revision: string | null): ModelInfo => ({
    key: "image", name: "Organika/sdxl-detector", media_type: "image", loaded: true, revision,
  });
  const e = entry("x", "2026-11-20T09:00:00");

  it("names a model the server now runs at another revision", () => {
    expect(changedModels(e, [model("rev-2")])).toEqual(["Organika/sdxl-detector"]);
  });
  it("says nothing when unchanged or unknowable", () => {
    expect(changedModels(e, [model("rev-1")])).toEqual([]);
    expect(changedModels(e, [model(null)])).toEqual([]);
    expect(changedModels(e, [model("stub")])).toEqual([]);
    expect(changedModels(entry("y", "2026", { model_versions: { "Organika/sdxl-detector": "unpinned" } }), [model("rev-2")])).toEqual([]);
    expect(changedModels(e, [])).toEqual([]);
  });
});

describe("history store helpers", () => {
  it("keeps the newest first and trims the oldest", async () => {
    const store = new MemoryStore();
    for (const [id, at] of [["b", "2026-02"], ["a", "2026-01"], ["c", "2026-03"]]) await store.put(entry(id, at));
    expect((await store.all()).map((e) => e.id)).toEqual(["c", "b", "a"]);
    await trim(store, 2);
    expect((await store.all()).map((e) => e.id)).toEqual(["c", "b"]);
  });

  it("moves Sprint 2 localStorage history over once, then removes it", async () => {
    const data = new Map([[LEGACY_KEY, JSON.stringify([{ fileName: "old.png", at: "2026-10-01T00:00:00Z", result: result() }, { junk: 1 }])]]);
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      removeItem: (k: string) => void data.delete(k),
    } as unknown as Storage;
    const store = new MemoryStore();
    await migrateLegacy(store, storage);
    expect(data.has(LEGACY_KEY)).toBe(true); // A volatile store must keep the durable original.
    const durable = { persistent: true, all: () => store.all(), put: store.put.bind(store),
      clear: store.clear.bind(store), remove: store.remove.bind(store) };
    await migrateLegacy(durable, storage);
    const all = await store.all();
    expect(all.map((e) => e.fileName)).toEqual(["old.png"]);
    expect(all[0].id).toBeTruthy();
    expect(data.has(LEGACY_KEY)).toBe(false);
    await migrateLegacy(store, storage); // nothing left: no duplicates
    expect(await store.all()).toHaveLength(1);
  });

  it("survives broken legacy data", async () => {
    const storage = { getItem: () => "{not json", removeItem: () => undefined } as unknown as Storage;
    const store = new MemoryStore();
    await migrateLegacy(store, storage);
    expect(await store.all()).toEqual([]);
  });
});

it("migrates current provider history without losing modality, frame evidence or exact scores", async () => {
  const ext = {
    id: "provider-video", modality: "video", profileId: "profile-1", providerName: "Provider",
    endpoint: "https://user:secret@api.example.test/scan?token=secret#secret", model: "video-v2",
    isAI: true, verdict: "likely_ai", confidence: 0.95, aiProbability: 0.95,
    similarity: null, explanation: "Frame evidence", processingMs: 20, analyzedAt: "2026-12-03T00:00:00Z",
    videoAnalysisMode: "extracted_frames", frameBreakdown: [{ timestamp: 1, isAI: true, confidence: 0.95, verdict: "likely_ai" }],
    rawResponse: { secret: "do-not-save" }, injectedKey: "do-not-save",
  };
  localStorage.setItem(LEGACY_KEY, JSON.stringify([
    { kind: "external", at: ext.analyzedAt, fileName: "same.mp4", externalResult: ext },
    { kind: "native", at: ext.analyzedAt, fileName: "same.mp4", result: result({ media_type: "video" }) },
  ]));
  const store = new MemoryStore();
  await migrateLegacy(store);
  const all = await store.all();
  expect(all).toHaveLength(2);
  const external = all.find(e => e.external)!;
  expect(external.external).toMatchObject({ confidence: 0.95, modality: "video", model: "video-v2", endpoint: "https://api.example.test" });
  expect(external.external?.frameBreakdown).toEqual(ext.frameBreakdown);
  expect(JSON.stringify(all)).not.toContain("secret");
  expect(JSON.stringify(all)).not.toContain("do-not-save");
  expect(applyFilter(all, { ...ANY, media: "video" })).toHaveLength(2);
  expect(applyFilter(all, { ...ANY, media: "image" })).toHaveLength(0);
  // Explicit removal also persists in browsers whose IndexedDB is blocked.
  const { removeLegacy } = await import("./historyStore");
  removeLegacy(external.id);
  const reopened = new MemoryStore();
  await migrateLegacy(reopened);
  expect((await reopened.all()).map(e => e.result?.fake_probability)).toEqual([0.9]);
  localStorage.removeItem(LEGACY_KEY);
});
