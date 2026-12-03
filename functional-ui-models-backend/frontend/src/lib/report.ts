import type { AnalysisResult, Receipt } from "../api/client";

/**
 * B4: the analysis report, built in this browser (docs/features/02-explainability.md).
 *
 * Why in the browser: heatmaps are drawn over the user's own file, which the server never
 * keeps, so only the browser has everything a report shows. The server contributes a signed
 * receipt (GET /analyses/{id}/receipt) so a reader can later check the verdict wasn't edited.
 *
 * What a report holds, and why:
 * - the result as the server returned it (verdict, scores, evidence, summary, model versions);
 * - the receipt, the only part the server vouches for;
 * - the file's SHA-256 and size, computed here. They identify the file without containing it,
 *   and are NOT covered by the receipt: the server never learns the hash (privacy rules);
 * - no file name: reports get shared, and a name can say more than the user means to.
 */

export const REPORT_VERSION = 1;

export interface Report {
  report_version: typeof REPORT_VERSION;
  generated_at: string;
  file: { sha256: string | null; size_bytes: number | null };
  result: AnalysisResult;
  receipt: Receipt | null;
  notes: string[];
}

export const FILE_NOTE =
  "The SHA-256 was computed in the browser that made this report. The signed receipt does not cover it.";
export const NO_RECEIPT_NOTE =
  "No signed receipt could be fetched (the result may have expired), so this report can't be verified.";

/** Hex SHA-256 of a file, or null where Web Crypto is unavailable (plain-http pages on a LAN). */
export async function sha256Hex(file: Blob): Promise<string | null> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return null;
  const digest = await subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function buildReport(
  result: AnalysisResult,
  receipt: Receipt | null,
  file: { sha256: string | null; size_bytes: number | null },
  now: Date = new Date(),
): Report {
  const notes = [result.disclaimer];
  if (file.sha256) notes.push(FILE_NOTE);
  if (!receipt) notes.push(NO_RECEIPT_NOTE);
  return { report_version: REPORT_VERSION, generated_at: now.toISOString(), file, result, receipt, notes };
}

export const reportFileName = (r: AnalysisResult) => `moody-lens-report-${r.analysis_id.slice(0, 12)}.json`;

/** Offer text as a download without a server round trip. */
export function downloadText(name: string, text: string, type = "application/json") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

// ------------------------------------------------------------------ checking a report
export interface ParsedReport {
  /** Whatever sits in the receipt slot; the server decides whether it's a receipt. */
  receipt: unknown;
  /** Present when a whole report was given, absent for a bare receipt. */
  report?: Partial<Report>;
}

/** Accepts a whole report or a bare receipt; null when the text isn't either. */
export function parseReport(text: string): ParsedReport | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if ("signature" in obj) return { receipt: obj };
  if ("receipt" in obj) return { receipt: obj.receipt, report: obj as Partial<Report> };
  return null;
}

const same = (a: number, b: number) => Math.abs(a - b) < 1e-9;

/**
 * Where the report's visible result differs from its receipt. A genuine receipt next to an
 * edited result is the edit the signature alone can't reveal, so the checker compares them.
 */
export function differencesFromReceipt(report: Partial<Report>, receipt: Receipt): string[] {
  const r = report.result;
  if (!r) return ["the report has no result"];
  const out: string[] = [];
  if (r.analysis_id !== receipt.analysis_id) out.push("analysis ID");
  if (r.media_type !== receipt.media_type) out.push("media type");
  if (r.verdict !== receipt.verdict) out.push("verdict");
  if (typeof r.fake_probability !== "number" || !same(r.fake_probability, receipt.fake_probability)) {
    out.push("overall score");
  }
  const scores = Array.isArray(r.scores) ? r.scores : [];
  const scoresMatch =
    scores.length === receipt.scores.length &&
    receipt.scores.every(
      (s, i) =>
        scores[i]?.model === s.model &&
        scores[i]?.task === s.task &&
        typeof scores[i]?.fake_probability === "number" &&
        same(scores[i].fake_probability, s.fake_probability),
    );
  if (!scoresMatch) out.push("individual scores");
  if (canonical(r.model_versions ?? {}) !== canonical(receipt.model_versions ?? {})) out.push("model versions");
  return out;
}

const canonical = (o: Record<string, string>) => JSON.stringify(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));
