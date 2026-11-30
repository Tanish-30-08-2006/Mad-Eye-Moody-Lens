import assert from "node:assert/strict";
import test from "node:test";
import "../providers/video-provider-engine.js";
import { toVideoResponse, framesToVideoResponse } from "../providers/moodylens-client.js";
import { normalizeZeroTrueVideoResponse } from "../audio/zerotrue-client.js";
import { createVideoReport, formatVideoTimestamp, MAX_EVIDENCE_ROWS } from "../../frontend/video-report.mjs";

const urlInput = { scanType: "manual_url", videoUrl: "https://example.test/private.mp4?token=source-secret" };
const fileInput = {
  scanType: "drag_drop", videoFileIsVideo: true, title: "private-filename.mp4", videoDuration: 6,
  frames: [0.5, 3, 5.4].map(timestamp => ({ timestamp, dataUri: "data:image/jpeg;base64,private-bytes" })),
};
const frameResult = {
  provider: "bitmind", model: "Renaming this model does not change evidence provenance", verdict: "uncertain",
  isAI: true, confidence: 0.56, durationMs: 0,
  evidenceSource: "captured_frames", evidenceTimeUnit: "seconds", evidenceScoreType: "provider_score",
  frameBreakdown: [{ timestamp: 5.4, isAI: false, confidence: 0 }, { timestamp: 0.5, isAI: true, confidence: 0.84 }],
};

test("orders submitted frames and distinguishes unreported, unflagged and zero", () => {
  const { report, matchesPreview } = createVideoReport(frameResult, fileInput);
  assert.equal(matchesPreview, true);
  assert.equal(report.verdict, "uncertain");
  assert.equal(report.processingMs, 0);
  assert.deepEqual(report.evidence, {
    source: "captured_frames", kind: "captured_frames", scoreType: "provider_score", returnedEntries: 2, truncated: false,
    entries: [
      { timestampSeconds: 0.5, endSeconds: null, outcome: "flagged", score: 0.84 },
      { timestampSeconds: 3, endSeconds: null, outcome: "unreported", score: null },
      { timestampSeconds: 5.4, endSeconds: null, outcome: "unflagged", score: 0 },
    ],
  });
});

test("cached or unmatched frames never link to the current preview", () => {
  const cached = createVideoReport({ ...frameResult, fromCache: true }, fileInput);
  assert.equal(cached.report.cached, true);
  assert.equal(cached.matchesPreview, false);
  assert.deepEqual(cached.report.evidence.entries.map(e => e.timestampSeconds), [5.4, 0.5]);
  const mismatch = createVideoReport(frameResult, { ...fileInput, frames: [{ timestamp: 3 }] });
  assert.equal(mismatch.matchesPreview, false);
  assert.deepEqual(mismatch.report.evidence.entries, cached.report.evidence.entries);
});

test("provider indexes and unverified timestamps never become seconds", () => {
  const raw = { isAI: true, confidence: 0.9, frames: [{ isAI: true, confidence: 0.9 }, { isAI: false, timestamp: 9, score: 0.1 }] };
  const { normalizeBitMindResponse, normalizeCustomResponse } = globalThis.VideoProviderEngine;
  for (const response of [normalizeBitMindResponse(raw), normalizeCustomResponse(raw)]) {
    const { report, matchesPreview } = createVideoReport(response, urlInput);
    assert.equal(report.evidence.kind, "provider_breakdown");
    assert.equal(matchesPreview, false);
    assert.deepEqual(report.evidence.entries.map(e => e.timestampSeconds), [null, null]);
  }
});

test("server segments retain both boundaries and probability semantics", () => {
  const normalized = toVideoResponse({ analysis_id: "private-id", fake_probability: 0.82, verdict: "likely_fake",
    segments: [{ start: 0, end: 2, fake_probability: 0.73 }, { start: 2, end: 4, fake_probability: 0.91 }] });
  const { report, matchesPreview } = createVideoReport(normalized, urlInput);
  assert.equal(matchesPreview, false);
  assert.equal(report.evidence.source, "whole_video");
  assert.equal(report.evidence.scoreType, "ai_probability");
  assert.deepEqual(report.evidence.entries, [
    { timestampSeconds: 0, endSeconds: 2, outcome: "flagged", score: 0.73 },
    { timestampSeconds: 2, endSeconds: 4, outcome: "flagged", score: 0.91 },
  ]);
  assert.equal(JSON.stringify(report).includes("private-id"), false);
});

test("whole-video summary and a submitted still image have distinct coverage", () => {
  const normalized = { ...normalizeZeroTrueVideoResponse({ ai_probability: 0.2 }), evidenceSource: "whole_video" };
  const whole = createVideoReport(normalized, urlInput).report;
  assert.equal(whole.verdict, "likely_not_ai");
  assert.equal(whole.evidence.source, "whole_video");
  assert.equal(whole.evidence.kind, "summary_only");
  const still = createVideoReport({ ...normalized, frameBreakdown: frameResult.frameBreakdown }, { ...fileInput, videoFileIsVideo: false }).report;
  assert.equal(still.input, "still_image");
  assert.equal(still.evidence.source, "still_image");
  assert.deepEqual(still.evidence.entries, []);
});

test("exports only typed result fields, excluding identifiers and arbitrary provider text", () => {
  const { report } = createVideoReport({ provider: "secret", confidence: 82, durationMs: -1, verdict: "secret",
    explanation: "secret", model: "secret", sourceUrl: urlInput.videoUrl, title: fileInput.title,
    thumbnail: fileInput.frames[0].dataUri, rawResponse: { apiKey: "secret" },
    frameBreakdown: [null, "secret", { timestamp: -1, isAI: null, confidence: Infinity, apiKey: "secret" }],
  }, fileInput);
  assert.deepEqual(report, {
    schemaVersion: 2, input: "video_file", provider: null, verdict: "unknown", confidence: null, processingMs: null, cached: false,
    evidence: { source: "unspecified", kind: "provider_breakdown", scoreType: "provider_score", returnedEntries: 3, truncated: false,
      entries: [{ timestampSeconds: null, endSeconds: null, outcome: "unknown", score: null }] },
  });
  for (const sensitive of ["secret", "private-filename", "private-bytes", "https://"]) assert.ok(!JSON.stringify(report).includes(sensitive));
});

test("rounding across a minute and invalid times produce safe clock labels", () => {
  assert.equal(formatVideoTimestamp(0), "0:00.0");
  assert.equal(formatVideoTimestamp(3.24), "0:03.2");
  assert.equal(formatVideoTimestamp(59.96), "1:00.0");
  for (const value of [-1, NaN, Infinity, 1e30, "2", true]) assert.equal(formatVideoTimestamp(value), "Unavailable");
});

test("old cached results and model names do not imply captured-frame provenance", () => {
  const result = { ...frameResult, model: "BitMind Video Multi-Frame Analysis", evidenceSource: undefined };
  const { report, matchesPreview } = createVideoReport(result, fileInput);
  assert.equal(report.evidence.source, "unspecified");
  assert.equal(matchesPreview, false);
  assert.ok(report.evidence.entries.every(e => e.timestampSeconds === null));
});

test("duplicate, non-finite, negative and out-of-duration timestamps cannot seek", () => {
  for (const timestamps of [[0.5, 0.5], [-1], [NaN], [Infinity], [7], [true], ["0.5"]]) {
    const response = { ...frameResult, frameBreakdown: timestamps.map(timestamp => ({ timestamp, isAI: false, confidence: 0 })) };
    assert.equal(createVideoReport(response, fileInput).matchesPreview, false);
  }
  const result = toVideoResponse({ fake_probability: 0.2, segments: [{ start: 2, end: 1, fake_probability: 0 }] });
  assert.equal(createVideoReport(result, urlInput).report.evidence.entries[0].endSeconds, null);
});

test("an explicit empty captured-frame response marks each submitted frame unreported", () => {
  const next = createVideoReport({ ...frameResult, frameBreakdown: [] }, fileInput);
  assert.equal(next.matchesPreview, true);
  assert.ok(next.report.evidence.entries.every(e => e.outcome === "unreported"));
});

test("large breakdowns are bounded and truncation is explicit in the export", () => {
  const frameBreakdown = Array.from({ length: MAX_EVIDENCE_ROWS + 1 }, (_, timestamp) => ({ timestamp, isAI: false, confidence: 0 }));
  const next = createVideoReport({ ...frameResult, frameBreakdown }, fileInput);
  assert.equal(next.report.evidence.entries.length, MAX_EVIDENCE_ROWS);
  assert.equal(next.report.evidence.returnedEntries, MAX_EVIDENCE_ROWS + 1);
  assert.equal(next.report.evidence.truncated, true);
  assert.equal(next.matchesPreview, false);
});

test("the backend frame adapter never uses a row index as a captured timestamp", () => {
  const response = framesToVideoResponse([{ result: { fake_probability: 0, verdict: "likely_real" } }]);
  const next = createVideoReport(response, fileInput);
  assert.equal(next.matchesPreview, false);
  assert.equal(next.report.evidence.entries[0].timestampSeconds, null);
  assert.equal(next.report.evidence.entries[0].score, 0);
});
