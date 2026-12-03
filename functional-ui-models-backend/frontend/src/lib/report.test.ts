import { afterEach, describe, expect, it, vi } from "vitest";
import type { AnalysisResult, Receipt } from "../api/client";
import { buildReport, differencesFromReceipt, FILE_NOTE, NO_RECEIPT_NOTE, parseReport, sha256Hex } from "./report";

afterEach(() => vi.unstubAllGlobals());

const result: AnalysisResult = {
  analysis_id: "a".repeat(32),
  media_type: "image",
  verdict: "likely_fake",
  fake_probability: 0.9,
  scores: [{ model: "Organika/sdxl-detector", task: "ai_generated_image", fake_probability: 0.9 }],
  segments: [],
  details: { faces_found: 0 },
  processing_ms: 900,
  disclaimer: "Probabilistic estimate.",
  model_versions: { "Organika/sdxl-detector": "abc" },
};

const receipt: Receipt = {
  receipt_version: 1,
  analysis_id: result.analysis_id,
  media_type: "image",
  verdict: "likely_fake",
  fake_probability: 0.9,
  scores: result.scores,
  model_versions: { "Organika/sdxl-detector": "abc" },
  created_at: "2026-11-20T10:00:00+00:00",
  expires_at: "2026-11-27T10:00:00+00:00",
  api_version: "1.3",
  algorithm: "HMAC-SHA256",
  key_id: "0123456789abcdef",
  signature: "f".repeat(64),
};

// jsdom's Blob lacks arrayBuffer() (every target browser has it), so hand over a Blob-like.
const blobOf = (text: string) => ({ arrayBuffer: async () => new TextEncoder().encode(text).buffer }) as Blob;

describe("sha256Hex", () => {
  it("hashes the file's bytes", async () => {
    const digest = await sha256Hex(blobOf("abc"));
    expect(digest).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("gives null where Web Crypto is unavailable", async () => {
    vi.stubGlobal("crypto", {});
    expect(await sha256Hex(blobOf("abc"))).toBeNull();
  });
});

describe("buildReport", () => {
  const at = new Date("2026-11-20T12:00:00Z");

  it("holds the result, receipt and fingerprint, and notes what the receipt doesn't cover", () => {
    const r = buildReport(result, receipt, { sha256: "ab".repeat(32), size_bytes: 1234 }, at);
    expect(r).toMatchObject({ report_version: 1, generated_at: "2026-11-20T12:00:00.000Z", receipt, result });
    expect(r.notes).toEqual([result.disclaimer, FILE_NOTE]);
  });

  it("says when there is no receipt to verify", () => {
    const r = buildReport(result, null, { sha256: null, size_bytes: null }, at);
    expect(r.notes).toEqual([result.disclaimer, NO_RECEIPT_NOTE]);
  });

  it("never includes the file name", () => {
    const r = buildReport(result, receipt, { sha256: null, size_bytes: 1 }, at);
    expect(JSON.stringify(r)).not.toMatch(/holiday|\.png|\.jpg/);
  });
});

describe("parseReport", () => {
  it("accepts a whole report or a bare receipt", () => {
    const report = buildReport(result, receipt, { sha256: null, size_bytes: null });
    expect(parseReport(JSON.stringify(report))).toEqual({ receipt, report });
    expect(parseReport(JSON.stringify(receipt))).toEqual({ receipt });
  });

  it.each(["not json", "[]", "null", "42", '{"verdict": "likely_real"}'])("refuses %s", (text) => {
    expect(parseReport(text)).toBeNull();
  });
});

describe("differencesFromReceipt", () => {
  const report = buildReport(result, receipt, { sha256: null, size_bytes: null });

  it("finds nothing when the report shows what was signed", () => {
    expect(differencesFromReceipt(report, receipt)).toEqual([]);
  });

  it("names every edited part", () => {
    const edited = {
      ...report,
      result: {
        ...result,
        verdict: "likely_real" as const,
        fake_probability: 0.1,
        scores: [{ ...result.scores[0], fake_probability: 0.1 }],
        model_versions: { "Organika/sdxl-detector": "other" },
      },
    };
    expect(differencesFromReceipt(edited, receipt)).toEqual([
      "verdict",
      "overall score",
      "individual scores",
      "model versions",
    ]);
  });

  it("treats a missing result as an edit", () => {
    expect(differencesFromReceipt({ receipt }, receipt)).toEqual(["the report has no result"]);
  });
});
