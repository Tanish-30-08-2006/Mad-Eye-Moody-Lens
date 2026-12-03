import type { MediaType } from "../api/client.ts";
import {
  type ExternalAnalysisResult,
  normalizeConfidence,
  verdictForExternal,
} from "./externalProvider.ts";

export const BITMIND_PROFILE_ID = "bitmind";

export const BITMIND_PREDEFINED_CONFIG = Object.freeze({
  providerId: BITMIND_PROFILE_ID,
  imageEndpoint: "https://api.bitmind.ai/oracle/v1/34/detect-image",
  videoEndpoint: "https://api.bitmind.ai/oracle/v1/34/detect-video",
  videoUploadUrlEndpoint: "https://api.bitmind.ai/oracle/v1/34/get-video-upload-url",
  applicationHeaderName: "x-bitmind-application",
  applicationHeaderValue: "oracle-api",
  authType: "bearer",
  supportedMediaTypes: ["image", "video"] as readonly MediaType[],
});

export type BitMindUploader = (
  file: File,
  apiKey: string,
  onProgress?: (fraction: number) => void
) => Promise<unknown>;

export interface BitMindUploaders {
  image: BitMindUploader;
  video: BitMindUploader;
}

const NEGATED_AI_RE = /\b(?:not|non|no)\s+ai\b/g;
const AMBIGUOUS_TOKENS = new Set([
  "uncertain",
  "ambiguous",
  "inconclusive",
  "unknown",
  "pending",
  "processing",
  "queued",
  "error",
  "indeterminate",
]);
const AI_TOKENS = new Set([
  "ai",
  "artificial",
  "fake",
  "synthetic",
  "deepfake",
  "manipulated",
  "generated",
  "spoof",
]);
const REAL_TOKENS = new Set([
  "real",
  "human",
  "authentic",
  "genuine",
  "original",
  "bonafide",
]);

function nextResultId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return `bitmind-${globalThis.crypto.randomUUID()}`;
  }
  return `bitmind-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function isBitMindSupportedMedia(mediaType: MediaType): boolean {
  return mediaType === "image" || mediaType === "video";
}

export function validateBitMindApiKey(raw: string): string {
  const key = String(raw || "").trim();
  if (!key) {
    throw new Error("Please enter your BitMind API key.");
  }
  if (key.length > 512 || /[\r\n]/.test(key)) {
    throw new Error("Enter a valid BitMind API key.");
  }
  return key;
}

/**
 * Maps explicit BitMind verdict strings to isAI (true/false) while rejecting
 * ambiguous, processing, or unsupported labels (e.g. "uncertain", "processing").
 * Negated labels like "not_ai", "non-ai", and "human (no ai)" map to false.
 */
export function parseBitMindLabel(rawLabel: string): boolean {
  const normalized = String(rawLabel || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  if (!normalized) {
    throw new Error("BitMind returned an empty verdict label.");
  }

  const tokens = normalized.split(/\s+/);
  if (tokens.some((token) => AMBIGUOUS_TOKENS.has(token))) {
    throw new Error("BitMind returned an unsupported or ambiguous verdict label.");
  }

  let hasReal = NEGATED_AI_RE.test(normalized);
  NEGATED_AI_RE.lastIndex = 0;
  const remainingTokens = normalized
    .replace(NEGATED_AI_RE, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const hasAi = remainingTokens.some((token) => AI_TOKENS.has(token));
  hasReal = hasReal || remainingTokens.some((token) => REAL_TOKENS.has(token));

  if (hasAi && hasReal) {
    throw new Error("BitMind returned an unsupported or ambiguous verdict label.");
  }
  if (hasAi) return true;
  if (hasReal) return false;
  throw new Error("BitMind returned an unsupported or ambiguous verdict label.");
}

export function normalizeBitMindResult(
  raw: unknown,
  mediaType: MediaType,
  processingMs: number,
  fileName?: string
): ExternalAnalysisResult {
  if (!isBitMindSupportedMedia(mediaType)) {
    throw new Error("BitMind supports image and video files only.");
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("BitMind returned an invalid response.");
  }

  const r = raw as Record<string, unknown>;
  let isAI: boolean | null = null;

  if (typeof r.isAI === "boolean") {
    isAI = r.isAI;
  } else if (typeof r.prediction === "boolean") {
    isAI = r.prediction;
  } else if (typeof r.label === "string") {
    isAI = parseBitMindLabel(r.label);
  }

  if (isAI === null) {
    throw new Error("BitMind did not return a usable AI verdict.");
  }

  const confidence = normalizeConfidence(
    r.confidence ?? (mediaType === "video" ? (r.score ?? r.probability) : undefined)
  );
  const aiProbability =
    confidence === null ? null : isAI ? confidence : Number((1 - confidence).toFixed(4));
  const similarity =
    r.similarity !== undefined && r.similarity !== null ? (r.similarity as string | number) : null;
  const model =
    typeof r.model === "string" && r.model.trim()
      ? r.model.trim()
      : mediaType === "video"
        ? "BitMind Video Oracle (Subnet 34)"
        : "BitMind Oracle";

  let explanation: string | null =
    typeof r.explanation === "string" && r.explanation.trim() ? r.explanation.trim() : null;
  if (!explanation && mediaType === "video") {
    const pct = confidence !== null ? `${(confidence * 100).toFixed(1)}%` : "high";
    explanation = isAI
      ? `BitMind identified synthetic patterns consistent with AI video generation (${pct} confidence).`
      : `BitMind evaluated the video as likely authentic (${pct} confidence).`;
  }

  const modality: "image" | "video" = mediaType === "video" ? "video" : "image";

  return {
    id: nextResultId(),
    modality,
    profileId: BITMIND_PROFILE_ID,
    providerName: modality === "video" ? "BitMind Video Oracle" : "BitMind Oracle",
    endpoint:
      modality === "video"
        ? BITMIND_PREDEFINED_CONFIG.videoEndpoint
        : BITMIND_PREDEFINED_CONFIG.imageEndpoint,
    mediaType: modality,
    model,
    isAI,
    verdict: verdictForExternal(isAI, confidence),
    confidence,
    aiProbability,
    similarity,
    explanation,
    processingMs,
    analyzedAt: new Date().toISOString(),
    ...(fileName ? { fileName } : {}),
    ...(modality === "video" ? { videoAnalysisMode: "direct_video" as const } : {}),
    rawResponse: r,
  };
}

export async function submitBitMindMedia(
  mediaType: MediaType,
  file: File,
  rawKey: string,
  uploaders: BitMindUploaders,
  onProgress?: (fraction: number) => void
): Promise<ExternalAnalysisResult> {
  if (!isBitMindSupportedMedia(mediaType)) {
    throw new Error("BitMind supports image and video files only.");
  }
  const key = validateBitMindApiKey(rawKey);
  const started = performance.now();
  const raw =
    mediaType === "video"
      ? await uploaders.video(file, key, onProgress)
      : await uploaders.image(file, key, onProgress);
  return normalizeBitMindResult(raw, mediaType, Math.round(performance.now() - started), file.name);
}
