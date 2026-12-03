/**
 * External AI Model Registry, Validation, Client & Response Normalizer
 *
 * Supports independent per-modality profiles ("image" | "audio" | "video")
 * across multiple external AI providers and models.
 *
 * Security & Architecture:
 * - Requests are dispatched directly from the browser to the external endpoint.
 * - Credentials and API keys NEVER touch the Mad-Eye Moody Lens backend.
 * - API keys are never allowed in URL query parameters or logged in results.
 * - Remote endpoints require HTTPS; HTTP is allowed only for localhost development.
 * - If a remote endpoint blocks browser CORS, an actionable error is shown without
 *   routing user API keys through the Mad-Eye Moody Lens backend.
 */

import type { MediaType } from "../api/client.ts";
import { createTestWavFile, extractVideoFramesFromFile, type ExtractedVideoFrame } from "./videoFrameExtractor.ts";

export type ExternalModality = "image" | "audio" | "video";
export type AuthType = "none" | "bearer" | "header";
export type ImageTransport = "multipart" | "base64_json" | "binary" | "url_json";
export type MediaTransport = ImageTransport;
export type VideoExternalMode = "direct_video" | "extracted_frames";
export type ExternalVerdict = "likely_ai" | "likely_not_ai" | "uncertain" | "inconclusive";

export interface ExternalModelRequestConfig {
  transport: MediaTransport;
  mediaField: string;
  modelField: string;
  modelHeaderName: string;
  videoMode: VideoExternalMode;
}

export interface ExternalModelResponseMapping {
  isAIPath: string;
  labelPath: string;
  confidencePath: string;
  similarityPath: string;
  explanationPath: string;
  modelPath: string;
  framesPath: string;
  aiLabels: string;
  realLabels: string;
}

export interface ExternalModelProfile {
  id: string;
  name: string;
  providerName: string;
  modality: ExternalModality;
  endpoint: string;
  authType: AuthType;
  apiKey: string;
  authHeaderName: string;
  additionalHeaders: Record<string, string>;
  modelId: string;
  enabled: boolean;
  verified: boolean;
  rememberKey: boolean;
  requestConfig: ExternalModelRequestConfig;
  responseMapping: ExternalModelResponseMapping;
  createdAt?: number;
  updatedAt?: number;
}

export interface ExternalFrameResult {
  timestamp: number;
  isAI: boolean | null;
  confidence: number | null;
  verdict: ExternalVerdict;
  explanation?: string | null;
  error?: string | null;
}

/** Legacy flat config contract preserved for backward compatibility and tests. */
export interface ExternalProviderConfig {
  name: string;
  endpoint: string;
  authType: AuthType;
  apiKey: string;
  authHeaderName: string;
  additionalHeaders: string; // JSON string
  imageTransport: ImageTransport;
  imageField: string;
  modelId: string;
  modelField: string;
  modelHeaderName: string;
  isAIPath: string;
  labelPath: string;
  confidencePath: string;
  similarityPath: string;
  explanationPath: string;
  modelPath: string;
  aiLabels: string;
  realLabels: string;
  rememberKey?: boolean;
}

export interface ExternalAnalysisResult {
  id: string;
  modality: ExternalModality;
  profileId: string;
  providerName: string;
  endpoint: string;
  mediaType?: MediaType;
  model: string;
  isAI: boolean | null;
  verdict: ExternalVerdict;
  confidence: number | null; // 0..1
  aiProbability: number | null; // 0..1 when interpretable, else null
  similarity: string | number | null;
  explanation: string | null;
  processingMs: number;
  analyzedAt: string;
  fileName?: string;
  videoAnalysisMode?: VideoExternalMode;
  frameBreakdown?: ExternalFrameResult[] | null;
  rawResponse?: Record<string, unknown>;
}

export const DEFAULT_EXTERNAL_CONFIG: Readonly<ExternalProviderConfig> = Object.freeze({
  name: "Custom AI Provider",
  endpoint: "",
  authType: "bearer",
  apiKey: "",
  authHeaderName: "x-api-key",
  additionalHeaders: "{}",
  imageTransport: "multipart",
  imageField: "file",
  modelId: "",
  modelField: "model",
  modelHeaderName: "X-Model-ID",
  isAIPath: "isAI",
  labelPath: "label",
  confidencePath: "confidence",
  similarityPath: "similarity",
  explanationPath: "explanation",
  modelPath: "model",
  aiLabels: "fake, ai, ai-generated, synthetic, deepfake, manipulated",
  realLabels: "real, human, authentic, not-ai, genuine, bonafide",
  rememberKey: false,
});

const MODALITIES: ReadonlySet<string> = new Set(["image", "audio", "video"]);
const AUTH_TYPES: ReadonlySet<string> = new Set(["none", "bearer", "header"]);
const TRANSPORTS: ReadonlySet<string> = new Set(["multipart", "base64_json", "binary", "url_json"]);
const VIDEO_MODES: ReadonlySet<string> = new Set(["direct_video", "extracted_frames"]);
const RESERVED_HEADERS: ReadonlySet<string> = new Set([
  "authorization",
  "content-type",
  "content-length",
  "host",
  "origin",
  "connection",
  "cookie",
]);
const SENSITIVE_QUERY_KEYS = /^(?:api[_-]?key|key|token|access[_-]?token|secret|auth|authorization|bearer)$/i;

export function generateProfileId(prefix = "ext"): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function createDefaultProfile(modality: ExternalModality = "image"): ExternalModelProfile {
  const defaultField = modality === "audio" ? "audio" : modality === "video" ? "video" : "file";

  return {
    id: generateProfileId(modality),
    name: "",
    providerName: "",
    modality,
    endpoint: "",
    authType: "bearer",
    apiKey: "",
    authHeaderName: "x-api-key",
    additionalHeaders: {},
    modelId: "",
    enabled: true,
    verified: false,
    rememberKey: false,
    requestConfig: {
      transport: "multipart",
      mediaField: defaultField,
      modelField: "model",
      modelHeaderName: "X-Model-ID",
      videoMode: "direct_video",
    },
    responseMapping: {
      isAIPath: "isAI",
      labelPath: "label",
      confidencePath: "confidence",
      similarityPath: "similarity",
      explanationPath: "explanation",
      modelPath: "model",
      framesPath: "frames",
      aiLabels: DEFAULT_EXTERNAL_CONFIG.aiLabels,
      realLabels: DEFAULT_EXTERNAL_CONFIG.realLabels,
    },
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

/**
 * Safely extracts a nested property using dot-notation.
 * Supports array indexing, e.g. "predictions.0.label".
 */
export function getPath(value: unknown, path: string): unknown {
  if (!path || typeof path !== "string") return undefined;
  return path.split(".").filter(Boolean).reduce<unknown>((current, key) => {
    if (current == null || typeof current !== "object") return undefined;
    const record = current as Record<string, unknown>;
    return record[key];
  }, value);
}

/**
 * Normalizes confidence scores from 0..1 or 0..100 into a clean 0..1 float.
 */
export function normalizeConfidence(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "boolean") return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0 || num > 100) return null;
  return num > 1 ? Number((num / 100).toFixed(4)) : Number(num.toFixed(4));
}

/**
 * Splits comma-separated label list into lowercase trimmed tokens.
 */
export function labelsFrom(value: string | undefined): string[] {
  return String(value || "")
    .split(",")
    .map((l) => l.trim().toLowerCase())
    .filter(Boolean);
}

/**
 * Computes the unified verdict based on boolean classification and confidence.
 */
export function verdictForExternal(isAI: boolean | null, confidence: number | null): ExternalVerdict {
  if (isAI === null) return "inconclusive";
  if (confidence !== null && confidence < 0.55) return "uncertain";
  return isAI ? "likely_ai" : "likely_not_ai";
}

function parseHeadersInput(input: Record<string, string> | string | undefined): Record<string, string> {
  if (!input) return {};
  if (typeof input === "string") {
    const trimmed = input.trim();
    if (!trimmed) return {};
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new Error(
        'Additional headers must be a valid JSON object of key-value string pairs (e.g. {"X-Custom": "value"}).'
      );
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error(
        'Additional headers must be a valid JSON object of key-value string pairs (e.g. {"X-Custom": "value"}).'
      );
    }
    return parsed as Record<string, string>;
  }
  if (typeof input === "object" && !Array.isArray(input)) {
    return { ...input };
  }
  throw new Error("Additional headers must be an object of string key-value pairs.");
}

export interface ExternalModelProfileInput
  extends Omit<Partial<ExternalModelProfile>, "additionalHeaders" | "requestConfig" | "responseMapping"> {
  additionalHeaders?: Record<string, string> | string;
  requestConfig?: Partial<ExternalModelRequestConfig>;
  responseMapping?: Partial<ExternalModelResponseMapping>;
}

/**
 * Validates and normalizes an ExternalModelProfile for any modality ("image" | "audio" | "video").
 */
export function validateExternalProfile(input: ExternalModelProfileInput): ExternalModelProfile {
  const modality: ExternalModality =
    input?.modality && MODALITIES.has(input.modality) ? (input.modality as ExternalModality) : "image";
  const base = createDefaultProfile(modality);

  const req: ExternalModelRequestConfig = {
    ...base.requestConfig,
    ...(input.requestConfig || {}),
  };
  const map: ExternalModelResponseMapping = {
    ...base.responseMapping,
    ...(input.responseMapping || {}),
  };

  if (!input.endpoint || typeof input.endpoint !== "string" || !input.endpoint.trim()) {
    throw new Error("Please enter the external API endpoint URL.");
  }

  let endpointUrl: URL;
  try {
    endpointUrl = new URL(input.endpoint.trim());
  } catch {
    throw new Error(
      "The external API endpoint must be a valid absolute URL (e.g. https://api.provider.com/v1/detect)."
    );
  }

  const isLocalHost = ["localhost", "127.0.0.1", "[::1]"].includes(endpointUrl.hostname.toLowerCase());
  if (endpointUrl.protocol !== "https:" && !(endpointUrl.protocol === "http:" && isLocalHost)) {
    throw new Error("Use an HTTPS endpoint for security. HTTP is only permitted for localhost development.");
  }
  if (endpointUrl.username || endpointUrl.password) {
    throw new Error("Do not embed username/password in the endpoint URL. Use the authentication fields instead.");
  }
  if (endpointUrl.hash) {
    throw new Error("The endpoint URL must not contain a URL hash/fragment.");
  }
  for (const param of endpointUrl.searchParams.keys()) {
    if (SENSITIVE_QUERY_KEYS.test(param)) {
      throw new Error(
        `Do not put API keys or tokens in URL parameters ('${param}'). Use Authorization headers instead.`
      );
    }
  }

  const authType = (input.authType ?? base.authType) as AuthType;
  if (!AUTH_TYPES.has(authType)) {
    throw new Error("Select a valid authentication method (Bearer Token, Custom Header, or None).");
  }

  const apiKey = String(input.apiKey ?? "").trim();
  if (authType !== "none" && !apiKey) {
    throw new Error("Please enter your API key or token for this provider.");
  }

  const authHeaderName = String(input.authHeaderName ?? base.authHeaderName).trim() || "x-api-key";
  if (authType === "header") {
    if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(authHeaderName)) {
      throw new Error("Please enter a valid HTTP header name for the API key.");
    }
    if (RESERVED_HEADERS.has(authHeaderName.toLowerCase())) {
      throw new Error(`The header '${authHeaderName}' is reserved and cannot be used as an auth header.`);
    }
  }

  if (!TRANSPORTS.has(req.transport)) {
    throw new Error("Please choose a supported payload transport format.");
  }
  if (modality === "video" && !VIDEO_MODES.has(req.videoMode)) {
    throw new Error("Choose a supported external video analysis mode (Direct video upload or Extracted frames).");
  }

  const mediaField = String(req.mediaField ?? "").trim();
  if (!mediaField && req.transport !== "binary") {
    throw new Error(`Please specify the ${modality} field name expected by the external API.`);
  }

  const modelId = String(input.modelId ?? "").trim();
  const modelField = String(req.modelField ?? "").trim();
  const modelHeaderName = String(req.modelHeaderName ?? "X-Model-ID").trim() || "X-Model-ID";

  if (req.transport === "binary" && modelId && modelHeaderName) {
    if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(modelHeaderName) || RESERVED_HEADERS.has(modelHeaderName.toLowerCase())) {
      throw new Error(`Model header '${modelHeaderName}' is invalid or reserved.`);
    }
  }

  if (req.transport !== "binary" && modelId && modelField && mediaField === modelField) {
    throw new Error(`The ${modality} field and model field cannot share the same name.`);
  }

  if (!String(map.isAIPath || "").trim() && !String(map.labelPath || "").trim()) {
    throw new Error("Please configure at least one response mapping: either a Boolean AI field or a label field.");
  }

  const parsedHeaders = parseHeadersInput(input.additionalHeaders);
  const cleanHeaders: Record<string, string> = {};
  for (const [k, v] of Object.entries(parsedHeaders)) {
    if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(k) || typeof v !== "string" || /[\r\n]/.test(v)) {
      throw new Error(`Invalid header name or value in additional headers: '${k}'.`);
    }
    if (RESERVED_HEADERS.has(k.toLowerCase())) {
      throw new Error(`Header '${k}' in additional headers is reserved and cannot be overridden.`);
    }
    if (authType === "header" && k.toLowerCase() === authHeaderName.toLowerCase()) {
      throw new Error(`The authentication header '${k}' cannot also be set in additional headers.`);
    }
    cleanHeaders[k] = v;
  }

  const fallbackProviderLabel =
    modality === "audio"
      ? "External Audio Provider"
      : modality === "video"
        ? "External Video Provider"
        : "External Image Provider";
  const rawVendor = String(input.providerName ?? "").trim().slice(0, 60);
  const rawName = String(input.name ?? "").trim().slice(0, 60);
  const providerName = rawVendor || rawName || fallbackProviderLabel;
  const displayName =
    rawName ||
    (modelId ? `${providerName} · ${modelId}` : providerName).slice(0, 60);

  return {
    id: String(input.id || "").trim() || base.id,
    name: displayName,
    providerName,
    modality,
    endpoint: endpointUrl.toString(),
    authType,
    apiKey,
    authHeaderName,
    additionalHeaders: cleanHeaders,
    modelId,
    enabled: input.enabled !== false,
    verified: Boolean(input.verified),
    rememberKey: Boolean(input.rememberKey),
    requestConfig: {
      transport: req.transport,
      mediaField,
      modelField,
      modelHeaderName,
      videoMode: req.videoMode,
    },
    responseMapping: {
      isAIPath: String(map.isAIPath ?? "").trim(),
      labelPath: String(map.labelPath ?? "").trim(),
      confidencePath: String(map.confidencePath ?? "").trim(),
      similarityPath: String(map.similarityPath ?? "").trim(),
      explanationPath: String(map.explanationPath ?? "").trim(),
      modelPath: String(map.modelPath ?? "").trim(),
      framesPath: String(map.framesPath ?? "frames").trim(),
      aiLabels: String(map.aiLabels ?? DEFAULT_EXTERNAL_CONFIG.aiLabels),
      realLabels: String(map.realLabels ?? DEFAULT_EXTERNAL_CONFIG.realLabels),
    },
    createdAt: typeof input.createdAt === "number" ? input.createdAt : Date.now(),
    updatedAt: Date.now(),
  };
}

/** Converts legacy flat config to ExternalModelProfile. */
export function configToProfile(
  config: Partial<ExternalProviderConfig>,
  id = "legacy-external-image",
  modality: ExternalModality = "image"
): ExternalModelProfile {
  return validateExternalProfile({
    id,
    name: config.name || "Custom AI Provider",
    providerName: config.name || "Custom AI Provider",
    modality,
    endpoint: config.endpoint || "",
    authType: config.authType ?? "bearer",
    apiKey: config.apiKey ?? "",
    authHeaderName: config.authHeaderName ?? "x-api-key",
    additionalHeaders: config.additionalHeaders ?? "{}",
    modelId: config.modelId ?? "",
    enabled: true,
    verified: false,
    rememberKey: Boolean(config.rememberKey),
    requestConfig: {
      transport: config.imageTransport ?? "multipart",
      mediaField: config.imageField ?? "file",
      modelField: config.modelField ?? "model",
      modelHeaderName: config.modelHeaderName ?? "X-Model-ID",
      videoMode: "direct_video",
    },
    responseMapping: {
      isAIPath: config.isAIPath ?? "isAI",
      labelPath: config.labelPath ?? "label",
      confidencePath: config.confidencePath ?? "confidence",
      similarityPath: config.similarityPath ?? "similarity",
      explanationPath: config.explanationPath ?? "explanation",
      modelPath: config.modelPath ?? "model",
      framesPath: "frames",
      aiLabels: config.aiLabels ?? DEFAULT_EXTERNAL_CONFIG.aiLabels,
      realLabels: config.realLabels ?? DEFAULT_EXTERNAL_CONFIG.realLabels,
    },
  });
}

/** Converts ExternalModelProfile back to legacy flat config shape. */
export function profileToConfig(profile: ExternalModelProfile): ExternalProviderConfig {
  return {
    name: profile.name,
    endpoint: profile.endpoint,
    authType: profile.authType,
    apiKey: profile.apiKey,
    authHeaderName: profile.authHeaderName,
    additionalHeaders: JSON.stringify(profile.additionalHeaders || {}),
    imageTransport: profile.requestConfig.transport,
    imageField: profile.requestConfig.mediaField,
    modelId: profile.modelId,
    modelField: profile.requestConfig.modelField,
    modelHeaderName: profile.requestConfig.modelHeaderName,
    isAIPath: profile.responseMapping.isAIPath,
    labelPath: profile.responseMapping.labelPath,
    confidencePath: profile.responseMapping.confidencePath,
    similarityPath: profile.responseMapping.similarityPath,
    explanationPath: profile.responseMapping.explanationPath,
    modelPath: profile.responseMapping.modelPath,
    aiLabels: profile.responseMapping.aiLabels,
    realLabels: profile.responseMapping.realLabels,
    rememberKey: profile.rememberKey,
  };
}

/**
 * Legacy validator preserved for backward compatibility with existing image config callers & tests.
 */
export function validateExternalConfig(config: Partial<ExternalProviderConfig>): ExternalProviderConfig {
  const settings: ExternalProviderConfig = { ...DEFAULT_EXTERNAL_CONFIG, ...(config || {}) };
  const profile = validateExternalProfile({
    id: "legacy-validation",
    name: settings.name,
    providerName: settings.name,
    modality: "image",
    endpoint: settings.endpoint,
    authType: settings.authType,
    apiKey: settings.apiKey,
    authHeaderName: settings.authHeaderName,
    additionalHeaders: settings.additionalHeaders,
    modelId: settings.modelId,
    rememberKey: settings.rememberKey,
    requestConfig: {
      transport: settings.imageTransport,
      mediaField: settings.imageField,
      modelField: settings.modelField,
      modelHeaderName: settings.modelHeaderName,
      videoMode: "direct_video",
    },
    responseMapping: {
      isAIPath: settings.isAIPath,
      labelPath: settings.labelPath,
      confidencePath: settings.confidencePath,
      similarityPath: settings.similarityPath,
      explanationPath: settings.explanationPath,
      modelPath: settings.modelPath,
      aiLabels: settings.aiLabels,
      realLabels: settings.realLabels,
    },
  });
  return profileToConfig(profile);
}

/**
 * Normalizes a raw external JSON response using an ExternalModelProfile.
 */
export function normalizeExternalProfileResponse(
  raw: unknown,
  profile: ExternalModelProfile,
  processingMs: number,
  fileName?: string
): ExternalAnalysisResult {
  const map = profile.responseMapping;
  const isAIVal = getPath(raw, map.isAIPath);
  let isAI: boolean | null = typeof isAIVal === "boolean" ? isAIVal : null;
  let detectedLabel: string | null = null;

  if (isAI === null && map.labelPath) {
    const labelVal = getPath(raw, map.labelPath);
    if (typeof labelVal === "string" || typeof labelVal === "number") {
      detectedLabel = String(labelVal).trim().toLowerCase();
      if (labelsFrom(map.aiLabels).includes(detectedLabel)) isAI = true;
      else if (labelsFrom(map.realLabels).includes(detectedLabel)) isAI = false;
    }
  }

  const confVal = getPath(raw, map.confidencePath);
  const confidence = normalizeConfidence(confVal);
  const similarityVal = getPath(raw, map.similarityPath);
  const explanationVal = getPath(raw, map.explanationPath);
  const modelVal = getPath(raw, map.modelPath);

  const model =
    typeof modelVal === "string" && modelVal.trim()
      ? modelVal.trim()
      : profile.modelId.trim() || profile.name || "External Model";

  let explanation: string | null = null;
  if (typeof explanationVal === "string" && explanationVal.trim()) {
    explanation = explanationVal.trim();
  } else if (detectedLabel) {
    explanation = `Model classified content with label: '${detectedLabel}'`;
  }

  // Extract optional video frame breakdown if provider returned one on direct upload
  let frameBreakdown: ExternalFrameResult[] | null = null;
  if (profile.modality === "video" && map.framesPath) {
    const rawFrames = getPath(raw, map.framesPath);
    if (Array.isArray(rawFrames) && rawFrames.length > 0) {
      frameBreakdown = rawFrames
        .filter((f): f is Record<string, unknown> => Boolean(f && typeof f === "object"))
        .map((f, idx) => {
          const fConf = normalizeConfidence(f.confidence ?? f.score ?? f.probability);
          const fAi = typeof f.isAI === "boolean" ? f.isAI : typeof f.is_ai === "boolean" ? f.is_ai : null;
          const ts = typeof f.timestamp === "number" && Number.isFinite(f.timestamp) ? f.timestamp : idx;
          return {
            timestamp: ts,
            isAI: fAi,
            confidence: fConf,
            verdict: verdictForExternal(fAi, fConf),
          };
        });
    }
  }

  const verdict = verdictForExternal(isAI, confidence);
  const aiProbability =
    confidence === null
      ? null
      : isAI === true
        ? confidence
        : isAI === false
          ? Number((1 - confidence).toFixed(4))
          : null;

  return {
    id: generateProfileId("res"),
    modality: profile.modality,
    profileId: profile.id,
    providerName: profile.providerName || profile.name || "Custom AI Provider",
    endpoint: profile.endpoint,
    model,
    isAI,
    verdict,
    confidence,
    aiProbability,
    similarity: similarityVal !== undefined && similarityVal !== null ? (similarityVal as string | number) : null,
    explanation,
    processingMs,
    analyzedAt: new Date().toISOString(),
    ...(fileName ? { fileName } : {}),
    ...(profile.modality === "video" ? { videoAnalysisMode: profile.requestConfig.videoMode } : {}),
    ...(frameBreakdown ? { frameBreakdown } : {}),
    rawResponse: typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : undefined,
  };
}

/**
 * Legacy normalizer preserved for existing tests & callers.
 */
export function normalizeExternalResponse(
  raw: unknown,
  config: ExternalProviderConfig,
  processingMs: number
): ExternalAnalysisResult {
  const profile = configToProfile(config);
  return normalizeExternalProfileResponse(raw, profile, processingMs);
}

/**
 * Helper to convert a File/Blob to a Base64 Data URL.
 */
export async function fileToDataUri(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Failed to read file into Base64 format."));
    reader.readAsDataURL(file);
  });
}

async function dispatchSingleExternalRequest(
  file: File,
  profile: ExternalModelProfile,
  timeoutMs = 30000
): Promise<ExternalAnalysisResult> {
  const headers = new Headers();

  for (const [k, v] of Object.entries(profile.additionalHeaders || {})) {
    headers.set(k, String(v));
  }

  if (profile.authType === "bearer" && profile.apiKey.trim()) {
    headers.set("Authorization", `Bearer ${profile.apiKey.trim()}`);
  } else if (profile.authType === "header" && profile.apiKey.trim()) {
    headers.set(profile.authHeaderName.trim(), profile.apiKey.trim());
  }

  const { transport, mediaField, modelField, modelHeaderName } = profile.requestConfig;
  const modelId = profile.modelId.trim();
  let body: BodyInit;

  if (transport === "base64_json") {
    const dataUri = await fileToDataUri(file);
    const payload: Record<string, unknown> = { [mediaField]: dataUri };
    if (modelId && modelField) payload[modelField] = modelId;
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(payload);
  } else if (transport === "multipart") {
    const form = new FormData();
    form.append(mediaField, file, file.name);
    if (modelId && modelField) form.append(modelField, modelId);
    body = form;
  } else if (transport === "binary") {
    headers.set("Content-Type", file.type || "application/octet-stream");
    if (modelId && modelHeaderName) headers.set(modelHeaderName, modelId);
    body = file;
  } else if (transport === "url_json") {
    throw new Error(
      `JSON URL transport requires a public ${profile.modality} URL. For local file uploads, configure 'Multipart form-data', 'Base64 JSON', or 'Raw binary'.`
    );
  } else {
    throw new Error(`Unsupported transport format: ${transport}`);
  }

  const t0 = performance.now();
  let response: Response;

  try {
    response = await fetch(profile.endpoint, {
      method: "POST",
      headers,
      body,
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err: unknown) {
    const errName = err instanceof Error ? err.name : "";
    const msg = err instanceof Error ? err.message : String(err);
    if (errName === "TimeoutError" || errName === "AbortError" || /abort|timeout|timed out/i.test(msg)) {
      throw new Error(
        `The external model '${profile.name}' timed out after ${Math.round(timeoutMs / 1000)} seconds. Check endpoint availability.`
      );
    }
    throw new Error(
      `Could not reach '${profile.name}' (${profile.providerName}). This may be caused by a network failure, redirect block, or browser CORS restriction. Ensure the provider endpoint permits browser requests (CORS).`
    );
  }

  const durationMs = Math.round(performance.now() - t0);

  if (!response.ok) {
    let errBody = "";
    try {
      const errJson = await response.json();
      errBody = errJson?.error?.message || errJson?.error || errJson?.message || JSON.stringify(errJson);
    } catch {
      errBody = await response.text().catch(() => "");
    }

    if (response.status === 401 || response.status === 403) {
      throw new Error(`Authentication failed (${response.status}) with '${profile.name}'. Check your API key.`);
    }
    if (response.status === 429) {
      throw new Error(`Rate limit exceeded (${response.status}) on '${profile.name}'. Try again shortly.`);
    }
    if (response.status >= 500) {
      throw new Error(
        `External provider error (${response.status}): ${errBody ? String(errBody).slice(0, 150) : "Internal Server Error"}`
      );
    }
    throw new Error(
      `External request failed with HTTP ${response.status}: ${errBody ? String(errBody).slice(0, 150) : response.statusText}`
    );
  }

  let rawData: unknown;
  try {
    rawData = await response.json();
  } catch {
    throw new Error(`The external model '${profile.name}' returned an unparseable response that was not valid JSON.`);
  }

  return normalizeExternalProfileResponse(rawData, profile, durationMs, file.name);
}

export interface CallExternalOptions {
  extractFrames?: (file: File) => Promise<ExtractedVideoFrame[]>;
}

/**
 * Dispatches an analysis request directly from the browser using the selected ExternalModelProfile.
 * Supports "image", "audio", and "video" (both direct whole-video upload and explicit extracted-frames mode).
 */
export async function callExternalModel(
  file: File,
  rawProfile: ExternalModelProfileInput,
  options: CallExternalOptions = {}
): Promise<ExternalAnalysisResult> {
  const profile = validateExternalProfile(rawProfile);

  if (!profile.enabled) {
    throw new Error(`The selected model '${profile.name}' is disabled. Enable it in External Model Settings first.`);
  }

  if (profile.modality === "video" && profile.requestConfig.videoMode === "extracted_frames") {
    const t0 = performance.now();
    const extractor = options.extractFrames || extractVideoFramesFromFile;
    const frames = await extractor(file);
    if (!frames.length) {
      throw new Error("No video frames could be extracted for external frame-level analysis.");
    }

    const frameResults: ExternalFrameResult[] = [];
    for (const frame of frames) {
      const frameProfile: ExternalModelProfile = { ...profile, modality: "image" };
      const res = await dispatchSingleExternalRequest(frame.file, frameProfile, 30000);
      frameResults.push({
        timestamp: frame.timestamp,
        isAI: res.isAI,
        confidence: res.confidence,
        verdict: res.verdict,
        explanation: res.explanation,
      });
    }

    const validFrames = frameResults.filter((f) => typeof f.isAI === "boolean");
    const aiFrames = validFrames.filter((f) => f.isAI === true);
    const aggIsAI =
      validFrames.length === 0 ? null : aiFrames.length > 0 ? true : false;
    const confValues = frameResults
      .map((f) => f.confidence)
      .filter((c): c is number => typeof c === "number" && Number.isFinite(c));
    const aggConfidence =
      confValues.length > 0
        ? Number((aggIsAI === true ? Math.max(...confValues) : confValues.reduce((a, b) => a + b, 0) / confValues.length).toFixed(4))
        : null;
    const aggVerdict = verdictForExternal(aggIsAI, aggConfidence);
    const aiProbability =
      aggConfidence === null
        ? null
        : aggIsAI === true
          ? aggConfidence
          : aggIsAI === false
            ? Number((1 - aggConfidence).toFixed(4))
            : null;
    const totalMs = Math.round(performance.now() - t0);

    return {
      id: generateProfileId("res"),
      modality: "video",
      profileId: profile.id,
      providerName: profile.providerName || profile.name,
      endpoint: profile.endpoint,
      model: profile.modelId.trim() || profile.name,
      isAI: aggIsAI,
      verdict: aggVerdict,
      confidence: aggConfidence,
      aiProbability,
      similarity: null,
      explanation: `Analyzed ${frameResults.length} extracted keyframe(s) (${frameResults
        .map((f) => `${f.timestamp.toFixed(1)}s`)
        .join(", ")}). ${aiFrames.length}/${validFrames.length} classified frames flagged as AI.`,
      processingMs: totalMs,
      analyzedAt: new Date().toISOString(),
      fileName: file.name,
      videoAnalysisMode: "extracted_frames",
      frameBreakdown: frameResults,
    };
  }

  // Image, Audio, or Direct Whole-Video upload
  const timeoutMs = profile.modality === "video" ? 120000 : 30000;
  return dispatchSingleExternalRequest(file, profile, timeoutMs);
}

/**
 * Legacy caller preserved for compatibility with existing callers/tests.
 */
export async function callExternalProvider(
  file: File,
  rawConfig: ExternalProviderConfig
): Promise<ExternalAnalysisResult> {
  const validated = validateExternalConfig(rawConfig);
  return callExternalModel(file, configToProfile(validated));
}

function make1x1PngFile(): File {
  const pngBytes = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
    0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
    0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
    0x42, 0x60, 0x82,
  ]);
  return new File([pngBytes], "probe-image.png", { type: "image/png" });
}

/**
 * Performs a connectivity test against any ExternalModelProfile using a modality-appropriate probe payload.
 */
export async function testExternalProfile(
  rawProfile: ExternalModelProfileInput
): Promise<{ ok: boolean; message: string; durationMs: number; result: ExternalAnalysisResult }> {
  const profile = validateExternalProfile({ ...rawProfile, enabled: true });
  const t0 = performance.now();

  let probeFile: File;
  if (profile.modality === "audio") {
    probeFile = createTestWavFile(0.1, 16000);
  } else if (profile.modality === "video" && profile.requestConfig.videoMode === "direct_video") {
    // Minimal MP4 ftyp header bytes for connectivity probing of video endpoints
    const miniMp4 = new Uint8Array([
      0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70,
      0x6d, 0x70, 0x34, 0x32, 0x00, 0x00, 0x00, 0x00,
      0x6d, 0x70, 0x34, 0x32, 0x69, 0x73, 0x6f, 0x6d,
    ]);
    probeFile = new File([miniMp4], "probe-video.mp4", { type: "video/mp4" });
  } else {
    probeFile = make1x1PngFile();
  }

  const result = await dispatchSingleExternalRequest(probeFile, { ...profile, modality: profile.modality }, 20000);
  const durationMs = Math.round(performance.now() - t0);

  return {
    ok: true,
    message: `Connected successfully! Model '${result.model}' returned verdict '${result.verdict}' (${durationMs} ms).`,
    durationMs,
    result,
  };
}

/**
 * Legacy test helper preserved for compatibility.
 */
export async function testExternalProvider(
  config: ExternalProviderConfig
): Promise<{ ok: boolean; message: string; durationMs: number }> {
  const res = await testExternalProfile(configToProfile(config));
  return { ok: res.ok, message: res.message, durationMs: res.durationMs };
}
