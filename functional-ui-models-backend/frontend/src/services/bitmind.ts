import type { MediaType } from "../api/client.ts";
import {
  type ExternalAnalysisResult,
  normalizeConfidence,
  verdictForExternal,
} from "./externalProvider.ts";

export const BITMIND_PREDEFINED_CONFIG = Object.freeze({
  providerId: "bitmind",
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

export function normalizeBitMindResult(
  raw: unknown,
  mediaType: MediaType,
  processingMs: number
): ExternalAnalysisResult {
  if (!isBitMindSupportedMedia(mediaType)) {
    throw new Error("BitMind supports image and video files only.");
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("BitMind returned an invalid response.");
  }

  const r = raw as Record<string, unknown>;
  let isAI: boolean | null = typeof r.isAI === "boolean" ? r.isAI : null;

  if (isAI === null && mediaType === "video") {
    if (typeof r.prediction === "boolean") {
      isAI = r.prediction;
    } else if (typeof r.label === "string") {
      const lower = r.label.toLowerCase();
      if (lower.includes("ai") || lower.includes("fake") || lower.includes("synthetic")) {
        isAI = true;
      } else if (lower.includes("real") || lower.includes("human") || lower.includes("authentic")) {
        isAI = false;
      }
    }
  }

  if (isAI === null) {
    throw new Error("BitMind did not return a usable AI verdict.");
  }

  const confidence = normalizeConfidence(
    r.confidence ?? (mediaType === "video" ? (r.score ?? r.probability) : undefined)
  );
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

  return {
    providerName: mediaType === "video" ? "BitMind Video Oracle" : "BitMind Oracle",
    endpoint:
      mediaType === "video"
        ? BITMIND_PREDEFINED_CONFIG.videoEndpoint
        : BITMIND_PREDEFINED_CONFIG.imageEndpoint,
    mediaType,
    model,
    isAI,
    verdict: verdictForExternal(isAI, confidence),
    confidence,
    similarity,
    explanation,
    processingMs,
    analyzedAt: new Date().toISOString(),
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
  return normalizeBitMindResult(raw, mediaType, Math.round(performance.now() - started));
}
