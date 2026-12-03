import type { MediaType, ModelInfo, Verdict } from "../api/client";
import type { HistoryEntry } from "./historyStore";

/** F1: filtering, "older models" detection and local thumbnails for the history list. */

export type DateRange = "any" | "today" | "7d" | "30d";

export interface HistoryFilter {
  verdict: Verdict | "any";
  media: MediaType | "any";
  range: DateRange;
}

export const ANY: HistoryFilter = { verdict: "any", media: "any", range: "any" };

const DAY = 24 * 60 * 60 * 1000;

function since(range: DateRange, now: Date): number {
  if (range === "today") return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (range === "7d") return now.getTime() - 7 * DAY;
  if (range === "30d") return now.getTime() - 30 * DAY;
  return -Infinity;
}

export function applyFilter(entries: HistoryEntry[], f: HistoryFilter, now: Date = new Date()): HistoryEntry[] {
  const from = since(f.range, now);
  return entries.filter(
    (e) =>
      (f.verdict === "any" || (e.external ? { likely_ai: "likely_fake", likely_not_ai: "likely_real", uncertain: "uncertain", inconclusive: "inconclusive" }[e.external.verdict] : e.result.verdict) === f.verdict) &&
      (f.media === "any" || (e.result?.media_type ?? e.external?.modality ?? "image") === f.media) &&
      new Date(e.at).getTime() >= from,
  );
}

/** Revisions that say nothing about the weights (CI stubs, unpinned development servers). */
const UNKNOWN_REVISIONS = new Set(["", "stub", "unpinned"]);

/**
 * Models that produced this result and now run at a different pinned revision on the
 * server, e.g. ["Organika/sdxl-detector"]. Empty when nothing changed or nothing can be told.
 */
export function changedModels(entry: HistoryEntry, models: ModelInfo[]): string[] {
  const now = new Map(models.filter((m) => m.revision).map((m) => [m.name, m.revision as string]));
  return Object.entries(entry.result?.model_versions ?? {})
    .filter(([name, then]) => {
      const current = now.get(name);
      return current !== undefined && !UNKNOWN_REVISIONS.has(then) && !UNKNOWN_REVISIONS.has(current) && current !== then;
    })
    .map(([name]) => name);
}

const THUMB = 96;

function toDataUrl(source: CanvasImageSource, width: number, height: number): string | null {
  const scale = THUMB / Math.max(width, height, 1);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.7);
}

function videoFrame(file: File, timeoutMs: number): Promise<string | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    const done = (value: string | null) => {
      window.clearTimeout(timer);
      URL.revokeObjectURL(url);
      resolve(value);
    };
    const timer = window.setTimeout(() => done(null), timeoutMs);
    video.muted = true;
    video.preload = "auto";
    video.onloadeddata = () => {
      video.currentTime = Math.min(1, (video.duration || 0) / 2);
    };
    video.onseeked = () => done(toDataUrl(video, video.videoWidth, video.videoHeight));
    video.onerror = () => done(null);
    video.src = url;
  });
}

/**
 * A ~96 px JPEG of the user's own file, drawn in this browser; null for audio or when the
 * browser can't decode it. It never leaves the browser (it lives in IndexedDB only).
 */
export async function makeThumbnail(file: File, kind: MediaType, timeoutMs = 3000): Promise<string | null> {
  try {
    if (kind === "image" && typeof createImageBitmap === "function") {
      const bitmap = await createImageBitmap(file);
      const url = toDataUrl(bitmap, bitmap.width, bitmap.height);
      bitmap.close();
      return url;
    }
    if (kind === "video" && typeof document !== "undefined") return await videoFrame(file, timeoutMs);
  } catch {
    /* undecodable here: the entry simply has no thumbnail */
  }
  return null;
}
