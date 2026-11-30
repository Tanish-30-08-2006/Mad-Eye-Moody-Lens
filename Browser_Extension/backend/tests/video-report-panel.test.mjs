import test from "node:test";
import assert from "node:assert/strict";
import { mountVideoReport } from "../../frontend/video-report-panel.mjs";
import { makeDocument, walk } from "./video-ui-fixture.mjs";
const input = { scanType: "drag_drop", videoFileIsVideo: true, videoDuration: 6, frames: [{ timestamp: 0.5 }, { timestamp: 3 }] };
const result = { provider: "bitmind", verdict: "uncertain", confidence: 0, durationMs: 0, model: "<img src=x onerror=secret>",
  evidenceSource: "captured_frames", evidenceTimeUnit: "seconds", frameBreakdown: [{ timestamp: 0.5, isAI: false, confidence: 0 }] };
function setup() {
  const doc = makeDocument(), root = doc.getElementById("videoEvidence"), preview = doc.getElementById("videoPreviewPlayer");
  preview.src = "blob:original";
  const blobs = [], revoked = [];
  const panel = mountVideoReport(root, preview, { urlApi: { createObjectURL(blob) { blobs.push(blob); return "blob:report"; }, revokeObjectURL(url) { revoked.push(url); } }, schedule: fn => fn() });
  return { doc, root, preview, panel, blobs, revoked, status: doc.getElementById("videoEvidenceStatus"), buttons: () => walk(root).filter(e => e.tagName === "button") };
}
test("renders safe text, missing outcomes and zero scores, and seeks a matching local preview", async () => {
  const h = setup(); h.panel.show(result, input);
  assert.ok(h.root.textContent.includes("<img src=x onerror=secret>"));
  assert.ok(h.root.textContent.includes("No result"));
  assert.ok(h.root.textContent.includes("0%"));
  assert.equal(walk(h.root).some(e => e.tagName === "img"), false);
  assert.match(h.buttons()[0].getAttribute("aria-label"), /Seek to/);
  await h.buttons()[0].click();
  assert.equal(h.preview.currentTime, 0.5); assert.equal(h.preview.paused, true); assert.equal(h.preview.scrolled, true);
});
test("cached and mismatched evidence has no seek controls", () => {
  for (const [data, payload] of [[{ ...result, fromCache: true }, input], [result, { ...input, frames: [{ timestamp: 2 }] }]]) {
    const h = setup(); h.panel.show(data, payload); assert.equal(h.buttons().length, 0);
  }
});
test("a source change, duration change or clear invalidates a previously rendered seek control", async () => {
  for (const change of [h => { h.preview.src = "blob:replacement"; }, h => { h.preview.duration = 0.1; }, h => h.panel.clear()]) {
    const h = setup(); h.panel.show(result, input); const button = h.buttons()[0]; change(h); await button.click();
    assert.equal(h.preview.currentTime, 0); assert.match(h.status.textContent, /no longer matches/);
  }
});
test("seeking failures are shown without losing the report", async () => {
  const h = setup(); h.panel.show(result, input); h.preview.failSeek = true; await h.buttons()[0].click();
  assert.match(h.status.textContent, /could not seek/); assert.equal(h.root.hidden, false);
});
test("downloads allowlisted JSON and releases its URL; clearing disables export", async () => {
  const h = setup(); const report = h.panel.show(result, input);
  await h.doc.getElementById("downloadVideoReport").click();
  assert.equal(h.blobs[0].type, "application/json");
  assert.deepEqual(JSON.parse(await h.blobs[0].text()), report);
  assert.ok(!(await h.blobs[0].text()).includes("secret"));
  assert.deepEqual(h.revoked, ["blob:report"]);
  h.panel.clear(); await h.doc.getElementById("downloadVideoReport").click(); assert.equal(h.blobs.length, 1);
});
test("a blocked download keeps a retryable report and still releases its URL", async () => {
  const h = setup(); h.panel.show(result, input); h.doc.failDownload = true;
  await h.doc.getElementById("downloadVideoReport").click(); assert.match(h.status.textContent, /could not be downloaded/);
  assert.equal(h.revoked.length, 1); h.doc.failDownload = false;
  await h.doc.getElementById("downloadVideoReport").click(); assert.equal(h.doc.downloads.length, 1);
});
test("segment ranges and truncated coverage are visible without fabricated seeking", () => {
  const h = setup(); h.panel.show({ ...result, evidenceSource: "whole_video", frameBreakdown: [{ timestamp: 0, endTimestamp: 2, isAI: false, confidence: 0 }] }, input);
  assert.ok(h.root.textContent.includes("0:00.0–0:02.0")); assert.equal(h.buttons().length, 0);
  h.panel.show({ ...result, frameBreakdown: Array.from({ length: 501 }, (_, timestamp) => ({ timestamp })) }, input);
  assert.match(h.root.textContent, /report is truncated/);
  assert.equal(h.doc.getElementById("videoEvidenceDetails").querySelector("tbody").childNodes.length, 500);
});
