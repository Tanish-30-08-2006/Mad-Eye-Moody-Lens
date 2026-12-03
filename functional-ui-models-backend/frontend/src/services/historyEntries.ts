import type { AnalysisResult } from "../api/client.ts";
import type { ExternalAnalysisResult } from "./externalProvider.ts";

export interface HistoryEntry {
  kind: "native" | "external";
  fileName: string;
  at: string;
  result?: AnalysisResult;
  externalResult?: ExternalAnalysisResult;
}

export function normalizeHistoryEntry(raw: unknown): HistoryEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const fileName = typeof r.fileName === "string" ? r.fileName : "Untitled file";
  const at = typeof r.at === "string" ? r.at : new Date().toISOString();

  if (r.kind === "external" || (r.externalResult && typeof r.externalResult === "object")) {
    const ext = r.externalResult as ExternalAnalysisResult | undefined;
    if (!ext || typeof ext !== "object") return null;
    // Strip any accidental rawResponse bloat and retain exact verdict/confidence/model metadata
    const cleanExt = { ...ext };
    delete cleanExt.rawResponse;
    return {
      kind: "external",
      fileName,
      at,
      externalResult: cleanExt as ExternalAnalysisResult,
    };
  }

  if (r.result && typeof r.result === "object") {
    return {
      kind: "native",
      fileName,
      at,
      result: r.result as AnalysisResult,
    };
  }
  return null;
}

export function createExternalHistoryEntry(
  externalResult: ExternalAnalysisResult,
  fileName: string
): HistoryEntry {
  // Never persist credentials or rawResponse; preserve exact verdict, confidence, and provider/model metadata
  const preserved = { ...externalResult, fileName };
  delete preserved.rawResponse;
  return {
    kind: "external",
    fileName,
    at: externalResult.analyzedAt || new Date().toISOString(),
    externalResult: preserved,
  };
}
