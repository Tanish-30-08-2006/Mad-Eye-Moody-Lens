import test, { before } from "node:test";
import assert from "node:assert/strict";
import { installChromeMock } from "./chrome-mock.mjs";
import { createVideoReport } from "../../frontend/video-report.mjs";
const mock = installChromeMock();
const dataUri = `data:image/jpeg;base64,${Buffer.from([255, 216, 255, 224, 1, 2, 3]).toString("base64")}`;
let expectedProvider;
let fetchOverride;
globalThis.fetch = async (url, init) => {
  if (fetchOverride) return fetchOverride(url, init);
  assert.ok(String(url).includes(expectedProvider === "bitmind" ? "api.bitmind.ai" : "zerotrue.app"));
  return new Response(JSON.stringify(expectedProvider === "bitmind" ? { isAI: false, confidence: 0 } : { ai_probability: 0 }), { headers: { "Content-Type": "application/json" } });
};
before(async () => { await import("../background.js"); for (const fn of mock.runtime.onInstalled.fns) await fn({ reason: "install" }); });
for (const provider of ["bitmind", "zerotrue"]) {
  test(`${provider}: a single captured-frame fallback retains its position and scope through the worker and cache`, async () => {
    expectedProvider = provider;
    mock.store.apiKey = "test";
    mock.store.zeroTrueApiKey = "test";
    const payload = { provider, videoFileIsVideo: true, scanType: "drag_drop", frames: [{ timestamp: 0.5, dataUri }], videoDuration: 1 };
    const result = await mock.send({ type: "SCAN_VIDEO", payload });
    assert.equal(result.ok, true, result.error);
    assert.equal(result.data.evidenceSource, "captured_frames");
    assert.equal(result.data.evidenceTimeUnit, "seconds");
    assert.equal(result.data.frameBreakdown[0].timestamp, 0.5);
    assert.equal(result.data.frameBreakdown[0].isAI, false);
    const next = createVideoReport(result.data, payload);
    assert.equal(next.matchesPreview, true);
    assert.equal(next.report.evidence.entries[0].score, provider === "bitmind" ? 0 : 1);
    const cached = await mock.send({ type: "SCAN_VIDEO", payload });
    assert.equal(cached.data.fromCache, true);
    assert.equal(createVideoReport(cached.data, payload).matchesPreview, false);
  });
}

test("BitMind multi-frame aggregation preserves a real zero score", async () => {
  expectedProvider = "bitmind";
  const payload = { provider: "bitmind", videoFileIsVideo: true, scanType: "drag_drop", frames: [0.5, 1.5].map(timestamp => ({ timestamp, dataUri })) };
  const result = await mock.send({ type: "SCAN_VIDEO", payload });
  assert.equal(result.ok, true, result.error);
  assert.equal(result.data.confidence, 0);
  assert.ok(result.data.frameBreakdown.every(frame => frame.confidence === 0));
});

for (const provider of ["bitmind", "zerotrue"]) {
  for (const route of ["direct_upload", "remote_url"]) {
    test(`${provider}: ${route} records whole-video scope without inventing positions`, async () => {
      expectedProvider = provider;
      mock.store.apiKey = "test"; mock.store.zeroTrueApiKey = "test";
      const visited = [];
      fetchOverride = async url => {
        visited.push(String(url));
        if (String(url).startsWith("https://video.example/")) throw new Error("Cannot download this source");
        return new Response(JSON.stringify(provider === "bitmind" ? { isAI: false, confidence: 0.9 } : { ai_probability: 0.1 }), { headers: { "Content-Type": "application/json" } });
      };
      try {
        const payload = { provider, videoFileIsVideo: true, scanType: route === "direct_upload" ? "drag_drop" : "manual_url",
          ...(route === "direct_upload" ? { videoFile: new Blob(["video"], { type: "video/mp4" }), videoFileName: "test.mp4" } : { videoUrl: `https://video.example/${provider}.mp4` }) };
        const result = await mock.send({ type: "SCAN_VIDEO", payload });
        assert.equal(result.ok, true, result.error);
        assert.ok(visited.some(url => url.includes(provider === "bitmind" ? "api.bitmind.ai" : "zerotrue.app")));
        const report = createVideoReport(result.data, payload).report;
        assert.equal(report.evidence.source, "whole_video");
        assert.equal(report.evidence.kind, "summary_only");
        assert.equal(report.evidence.entries.length, 0);
      } finally { fetchOverride = undefined; }
    });
  }
}
