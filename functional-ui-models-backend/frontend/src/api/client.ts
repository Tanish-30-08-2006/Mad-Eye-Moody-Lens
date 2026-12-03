/**
 * Typed client for the Mad-Eye Moody Lens API (/api/v1).
 * Mirrors backend/app/schemas.py field for field — treat it as the contract.
 * If you change a Pydantic model, change the matching interface here (or
 * regenerate with: npx openapi-typescript http://localhost:8000/openapi.json -o src/api/schema.ts).
 */

export type Verdict = "likely_real" | "uncertain" | "likely_fake";
export type MediaType = "image" | "audio" | "video";

/** Task strings emitted by backend/app/services/analysis.py */
export type Task = "ai_generated_image" | "face_manipulation" | "synthetic_speech";

export interface Segment {
  start: number;
  end: number;
  fake_probability: number;
}

export interface ModelScore {
  model: string;
  task: Task | string;
  fake_probability: number;
}

/**
 * Keys the backend puts in `details`, per media type:
 *  image: faces_found
 *  audio: duration_s
 *  video: frames_sampled, frames_with_face, max_frame_probability,
 *         fraction_flagged, audio_checked (absent = no audio track),
 *         tracks (API 1.3)
 */
export interface AnalysisDetails {
  faces_found?: number;
  duration_s?: number;
  frames_sampled?: number;
  frames_with_face?: number;
  max_frame_probability?: number;
  fraction_flagged?: number;
  audio_checked?: boolean;
  /** API 1.2: evidence extractors that could not run (missing library, time budget). */
  evidence_skipped?: string[];
  /** API 1.2: set when MML_EVIDENCE_POLICY=provenance_override changed the verdict. */
  verdict_override?: EvidenceKind;
  /** API 1.2 (D2): true when this result was reused for identical bytes and unchanged models. */
  cached?: boolean;
  /** API 1.3 (A7, video): each face followed across the sampled frames; absent when switched off. */
  tracks?: FaceTrack[];
  /** API 1.4 (A5): how the per-check scores became the overall score (MML_AGGREGATION). */
  aggregation?: Aggregation;
  /** API 1.4 (A5): false when two checks are more than 0.3 apart; absent with a single check. */
  models_agree?: boolean;
  [key: string]: unknown;
}

export interface TrackPoint {
  time_s: number;
  fake_probability: number;
}

/**
 * API 1.3 (A7): one face followed across a video's sampled frames, linked by box overlap
 * (no identity model). `flicker` (mean change between consecutive frames) is what the
 * temporal evidence judges; the rest is for display.
 */
export interface FaceTrack {
  /** 1..n in order of first appearance. */
  track_id: number;
  frames: number;
  start_s: number;
  end_s: number;
  mean: number;
  max: number;
  volatility: number;
  flicker: number;
  max_jump: number;
  /** Median centre shift between observations, relative to the box diagonal. */
  box_jitter: number;
  points: TrackPoint[];
}

/**
 * API 1.2 (area A): independent evidence next to the model scores.
 * Must equal backend/app/schemas.py EvidenceKind / Strength / Direction (check_parity).
 */
export type EvidenceKind =
  | "c2pa"
  | "watermark"
  | "ela"
  | "noise_residual"
  | "spectrum"
  | "jpeg"
  | "metadata"
  | "container"
  | "detector"
  | "temporal"
  | "lip_sync"
  | "rppg"
  | "known_match";
export type Strength = "strong" | "moderate" | "weak" | "none";
export type Direction = "fake" | "real" | "neutral";

/**
 * One finding from an evidence extractor. Shown next to the verdict; it changes the
 * verdict only under MML_EVIDENCE_POLICY=provenance_override (details.verdict_override).
 * `details` holds derived flags and numbers only, never pixels, prompts or raw EXIF.
 */
export interface Evidence {
  kind: EvidenceKind;
  /** Tool or model id + version. */
  source: string;
  /** Plain language; shown verbatim. */
  summary: string;
  strength: Strength;
  direction: Direction;
  /** Only when the signal is a calibrated probability; null for indicators. */
  score?: number | null;
  details?: Record<string, unknown>;
}

/** One "why this verdict" line (B3). Template-based; `id` is a stable i18n key. */
export interface SummaryItem {
  id: string;
  text: string;
  strength: Strength;
  source: string;
}

export interface AnalysisResult {
  analysis_id: string;
  media_type: MediaType;
  verdict: Verdict;
  fake_probability: number;
  scores: ModelScore[];
  segments: Segment[];
  details: AnalysisDetails;
  processing_ms: number;
  disclaimer: string;
  /** API 1.1: model id -> pinned revision used for this result. */
  model_versions?: Record<string, string>;
  /** API 1.1: true when GET /analyses/{id}/explanation has Grad-CAM heatmaps. */
  explanation_available?: boolean;
  api_version?: string;
  /** API 1.2: provenance, watermark, metadata and forensic findings. */
  evidence?: Evidence[];
  /** API 1.2: ordered "why this verdict" lines, strongest first. */
  summary?: SummaryItem[];
  /** API 1.2: true when GET /analyses/{id}/forensics has layers. */
  forensics_available?: boolean;
}

export type JobStage = "queued" | "frames" | "audio" | "finalising";

/** API 1.4 (A5): must equal backend/app/schemas.py Aggregation (check_parity). */
export type Aggregation = "max" | "weighted" | "mean_logit";

export interface JobStatus {
  job_id: string;
  status: "queued" | "running" | "done" | "failed";
  progress: number;
  result?: AnalysisResult | null;
  error?: string | null;
  /** API 1.1: what a running video job is doing (progress holds at 1.0 after "frames"). */
  stage?: JobStage | null;
}

export interface BitMindVideoJobStatus {
  job_id: string;
  status: "queued" | "running" | "done" | "failed";
  stage?: "queued" | "uploading" | "analysing" | null;
  result?: Record<string, unknown> | null;
  error?: string | null;
  status_code?: number | null;
}

/** API 1.2 (B1): ?method= values and the display name Explanation.method carries. */
export type ExplainMethod = "gradcam" | "gradcampp" | "eigencam" | "scorecam";
/** face = the face model on each crop; image = the Swin image model over the whole image. */
export type ExplainTarget = "face" | "image";
export type MethodName = "grad-cam" | "grad-cam++" | "eigen-cam" | "score-cam";

/**
 * Deletion check: hiding the map's top pixels must lower P(fake) more than hiding as many
 * random pixels. `low` = the map may not reflect what the model used. Only judged when the
 * model leaned fake (`applicable`).
 */
export interface Faithfulness {
  fraction: number;
  original: number;
  deletion_drop: number;
  random_drop: number;
  applicable: boolean;
  low: boolean;
}

export interface ExplanationRef {
  target: ExplainTarget;
  method: ExplainMethod;
}

/** One explained face (or the whole image for target "image"): attention + where it sits; never pixels. */
export interface FaceHeatmap {
  source: "image" | "frame";
  time_s?: number | null;
  face_index: number;
  /** x0, y0, x1, y1 in the original image/frame pixels (crop incl. 25% margin). */
  box: [number, number, number, number];
  fake_probability: number;
  /** base64 PNG, 224×224 8-bit greyscale: 0 = no attention, 255 = most. */
  heatmap_png: string;
  /** API 1.2: null when the check was switched off. */
  faithfulness?: Faithfulness | null;
}

/** GET /api/v1/analyses/{id}/explanation[?method=&target=] — class-activation maps. */
export interface Explanation {
  analysis_id: string;
  model: string;
  method: MethodName;
  target_class: "fake";
  layer: string;
  items: FaceHeatmap[];
  /** API 1.2 */
  target?: ExplainTarget;
  /** API 1.2: every (target, method) stored for this analysis. */
  available?: ExplanationRef[];
}

/**
 * A coarse grid of numbers in [0, 1], row-major (block statistics, never pixels).
 * The browser scales it over the user's own file. `spatial=false` (spectrum) is not
 * an image position and is drawn on its own.
 */
export interface ForensicLayer {
  name: string;
  kind: EvidenceKind;
  rows: number;
  cols: number;
  values: number[];
  spatial: boolean;
  description: string;
}

/** GET /api/v1/analyses/{id}/forensics (API 1.2). */
export interface ForensicsView {
  analysis_id: string;
  layers: ForensicLayer[];
}

/**
 * API 1.2 (B2): occlusion saliency for one audio window — a bands × seconds grid of numbers,
 * never audio. The browser draws it over the user's own spectrogram. Values are all 0 when
 * nothing in particular drives the score (see the "audio.diffuse" summary line).
 */
export interface AudioSaliencyWindow {
  start: number;
  end: number;
  fake_probability: number;
  /** rows + 1 frequency edges in Hz, low to high. */
  bands_hz: number[];
  /** cols + 1 edges in seconds, absolute in the file. */
  time_edges: number[];
  rows: number;
  cols: number;
  /** rows × cols, row-major, lowest band first, in [0, 1]. */
  values: number[];
  /** Largest fall in the log-odds of "synthetic" when one patch is hidden. */
  max_drop: number;
}

/** GET /api/v1/analyses/{id}/audio-explanation (API 1.2). */
export interface AudioExplanation {
  analysis_id: string;
  model: string;
  method: "occlusion";
  windows: AudioSaliencyWindow[];
}

/**
 * API 1.3 (B4): GET /api/v1/analyses/{id}/receipt — the verdict, scores and model revisions,
 * HMAC-signed by the server. Embedded in the browser-built report; POST it to
 * /api/v1/receipts/verify to check nothing was edited. It holds no file name or file hash.
 */
export interface Receipt {
  receipt_version: 1;
  analysis_id: string;
  media_type: MediaType;
  verdict: Verdict;
  fake_probability: number;
  scores: ModelScore[];
  model_versions: Record<string, string>;
  created_at: string;
  expires_at: string;
  api_version: string;
  algorithm: "HMAC-SHA256";
  key_id: string;
  signature: string;
}

export interface ReceiptCheck {
  valid: boolean;
  /** Plain language; shown verbatim. */
  message: string;
}

/**
 * API 1.4 (E4): one file of a batch, in request order. A file refused at upload has an
 * error and no job. File names are never kept: match results by `index`.
 */
export interface BatchItem {
  index: number;
  media_type?: MediaType | null;
  job_id?: string | null;
  status: JobStatus["status"];
  progress: number;
  stage?: JobStage | null;
  error?: string | null;
  result?: AnalysisResult | null;
}

/** POST /api/v1/analyze/batch (202) and GET /api/v1/batches/{id}. */
export interface BatchStatus {
  batch_id: string;
  status: "running" | "done";
  total: number;
  done: number;
  failed: number;
  progress: number;
  items: BatchItem[];
}

/** POST /api/v1/analyze/url body (E4). The server never stores or logs the URL. */
export interface UrlRequest {
  url: string;
  /** Omit to detect the kind from the downloaded bytes. */
  media_type?: MediaType | null;
}

/** GET /api/v1/features (E4): what this deployment allows. */
export interface Features {
  api_version: string;
  url_analysis: boolean;
  batch_max: number;
  /** How this server combines the checks into the overall score. */
  aggregation: Aggregation;
  max_mb: Record<string, number>;
  /** API 1.5 (E2): POST /analyze/video accepts callback_url for API-key clients. */
  webhooks?: boolean;
  /** API 1.8 (F3): the int8 image model a browser may run itself; absent = option hidden. */
  browser_model?: BrowserModel | null;
}

/** API 1.8 (F3): served under `path` in Transformers.js' local layout (`<path><name>/onnx/...`). */
export interface BrowserModel {
  model_id: string;
  name: string;
  path: string;
  precision: "int8";
  size_mb: number;
  licence: string;
}

/**
 * GET /api/v1/webhooks/secret — API 1.5 (E2), API-key clients only. The web app never calls
 * it (it has no key); typed here because client.ts mirrors the whole contract (check_parity).
 */
export interface WebhookSecret {
  secret: string;
  signature_header: string;
  timestamp_header: string;
  scheme: string;
  tolerance_s: number;
}

/** GET /api/v1/models — registry keys are image | face | audio | video, plus "aasist" (API 1.9, A6) when enabled */
export interface ModelInfo {
  key: string;
  name: string;
  media_type: string;
  loaded: boolean;
  max_duration_s?: number | null;
  /** API 1.4 (F1): pinned revision a worker reports; null until a worker is up. */
  revision?: string | null;
  /** API 1.5 (D3): in memory right now. `loaded` stays "can serve" (an idle lazy model loads on use). */
  resident?: boolean | null;
  /** API 1.5 (D3): listed in MML_LAZY_MODELS (loaded on first use, unloaded when idle). */
  lazy?: boolean;
}

// ------------------------------------------------ duplicate image detection
export interface DuplicateGroup {
  group_id: string;
  sha256: string;
  files: string[];
  count: number;
}

export interface SimilarMatch {
  file_a: string;
  file_b: string;
  hamming_distance: number;
  similarity_percent: number;
  classification: "very_similar" | "potentially_similar";
}

export interface NoStrongMatch {
  file_a: string;
  file_b: string;
  hamming_distance: number;
  similarity_percent: number;
}

export interface FailedFile {
  filename: string;
  error: string;
}

export interface DuplicateSummary {
  total_images: number;
  valid_images: number;
  failed_images: number;
  total_comparisons: number;
  exact_duplicate_groups: number;
  exact_duplicate_pairs: number;
  very_similar_pairs: number;
  potentially_similar_pairs: number;
  no_match_pairs: number;
}

export interface DuplicateCompareResponse {
  success: boolean;
  total_images: number;
  valid_images: number;
  failed_images: number;
  total_comparisons: number;
  exact_duplicate_groups: DuplicateGroup[];
  similar_matches: SimilarMatch[];
  no_strong_matches: NoStrongMatch[];
  failed_files: FailedFile[];
  summary: DuplicateSummary;
  disclaimer: string;
}

/**
 * "" (empty) = same origin: the production build is served by nginx next to /api,
 * so calls go to relative /api/v1/... paths and no CORS is needed.
 */
export const API_BASE: string = import.meta.env.VITE_API_URL ?? "";

export class ApiError extends Error {
  constructor(message: string, public status: number, public retryAfter: string | null = null) {
    super(message);
  }
}

/** AnalysisError -> {error}; HTTPException -> {detail: str}; validation -> {detail: [...]}. */
function messageFrom(status: number, body: unknown): string {
  if (body && typeof body === "object") {
    const b = body as Record<string, unknown>;
    if (typeof b.error === "string") return b.error;
    if (typeof b.detail === "string") return b.detail;
    if (Array.isArray(b.detail) && b.detail[0]?.msg) return String(b.detail[0].msg);
  }
  if (status === 413) return "File is too large for the server.";
  if (status === 415) return "Unsupported file format.";
  return `Request failed (${status}).`;
}

const unreachable = () =>
  new ApiError(`Cannot reach the analysis server at ${API_BASE || window.location.origin}. Is the backend running?`, 0);

async function getJson<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, init);
  } catch (err) {
    if (init?.signal?.aborted) throw err;
    throw unreachable();
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(messageFrom(res.status, body), res.status);
  return body as T;
}

/**
 * Multipart upload via XHR so the UI can show real upload progress
 * (fetch has no upload progress events) — matters for 100 MB videos.
 */
type UploadOptions = { signal?: AbortSignal; timeoutMs?: number };

function upload<T>(path: string, file: File, onProgress?: (fraction: number) => void,
  headers?: Record<string, string>, { signal, timeoutMs }: UploadOptions = {}): Promise<T> {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_BASE}${path}`);
    if (timeoutMs !== undefined) xhr.timeout = timeoutMs;
    for (const [name, value] of Object.entries(headers ?? {})) xhr.setRequestHeader(name, value);
    xhr.responseType = "json";
    if (onProgress) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress(e.loaded / e.total);
      };
    }
    xhr.onload = () => {
      const body = xhr.response ?? {};
      if (xhr.status >= 200 && xhr.status < 300) resolve(body as T);
      else reject(new ApiError(messageFrom(xhr.status, body), xhr.status, xhr.getResponseHeader("Retry-After")));
    };
    xhr.onerror = () => reject(unreachable());
    xhr.ontimeout = () => reject(new ApiError("The analysis server timed out.", 0));
    xhr.onabort = () => reject(signal?.reason ?? new DOMException("Upload cancelled.", "AbortError"));
    const abort = () => xhr.abort();
    signal?.addEventListener("abort", abort, { once: true });
    xhr.addEventListener("loadend", () => signal?.removeEventListener("abort", abort), { once: true });
    const form = new FormData();
    form.append("file", file);
    try {
      xhr.send(form);
    } catch (error) {
      signal?.removeEventListener("abort", abort);
      reject(error);
    }
  });
}

type Progress = (fraction: number) => void;

export const analyzeImage = (f: File, p?: Progress) =>
  upload<AnalysisResult>("/api/v1/analyze/image", f, p);
export const analyzeBitMindImage = (f: File, apiKey: string, p?: Progress, options?: UploadOptions) =>
  upload<unknown>("/api/v1/analyze/image/bitmind", f, p, { "X-BitMind-Key": apiKey }, options);
export const analyzeAudio = (f: File, p?: Progress, options?: UploadOptions, useSsl = false) =>
  upload<AnalysisResult>(useSsl ? "/api/v1/analyze/audio/ssl" : "/api/v1/analyze/audio", f, p, undefined, options);
export const analyzeZeroTrueAudio = (f: File, apiKey: string, p?: Progress, options?: UploadOptions) =>
  upload<unknown>("/api/v1/analyze/audio/zerotrue", f, p, { "X-ZeroTrue-Key": apiKey }, options);
/** 202 Accepted — poll getJob() until status is done or failed. */
export const startVideoJob = (f: File, p?: Progress) =>
  upload<JobStatus>("/api/v1/analyze/video", f, p);
export const startBitMindVideoJob = (f: File, apiKey: string, p?: Progress, options?: UploadOptions) =>
  upload<BitMindVideoJobStatus>("/api/v1/analyze/video/bitmind", f, p, { "X-BitMind-Key": apiKey }, options);
export const getBitMindVideoJob = (id: string, signal?: AbortSignal) =>
  getJson<BitMindVideoJobStatus>(`/api/v1/analyze/video/bitmind/jobs/${encodeURIComponent(id)}`, { signal });

export async function analyzeBitMindVideo(
  f: File,
  apiKey: string,
  p?: Progress,
  options?: UploadOptions,
  pollIntervalMs = 1200,
): Promise<unknown> {
  const signal = options?.signal;
  let current = await startBitMindVideoJob(f, apiKey, p, options);
  while (current.status === "queued" || current.status === "running") {
    signal?.throwIfAborted();
    await new Promise<void>((resolve, reject) => {
      const onAbort = () => {
        globalThis.clearTimeout(timer);
        reject(signal?.reason ?? new DOMException("Upload cancelled.", "AbortError"));
      };
      const timer = globalThis.setTimeout(() => {
        signal?.removeEventListener("abort", onAbort);
        resolve();
      }, pollIntervalMs);
      signal?.addEventListener("abort", onAbort, { once: true });
    });
    current = await getBitMindVideoJob(current.job_id, signal);
  }
  if (current.status === "failed") {
    throw new ApiError(current.error ?? "BitMind video analysis failed.", current.status_code ?? 502);
  }
  return current.result ?? {};
}

export const getJob = (id: string) => getJson<JobStatus>(`/api/v1/jobs/${encodeURIComponent(id)}`);
/**
 * API 1.2 (E1): Server-Sent Events for a job: events "progress" | "done" | "failed",
 * each carrying a JobStatus as JSON. Polling getJob() stays the fallback.
 */
export const jobEventsUrl = (id: string) => `${API_BASE}/api/v1/jobs/${encodeURIComponent(id)}/events`;
export const getAnalysis = (id: string) =>
  getJson<AnalysisResult>(`/api/v1/analyses/${encodeURIComponent(id)}`);
export const getExplanation = (id: string, opts: { method?: ExplainMethod; target?: ExplainTarget } = {}) => {
  const q = new URLSearchParams();
  if (opts.method) q.set("method", opts.method);
  if (opts.target) q.set("target", opts.target);
  const qs = q.toString();
  return getJson<Explanation>(`/api/v1/analyses/${encodeURIComponent(id)}/explanation${qs ? `?${qs}` : ""}`);
};
export const getAudioExplanation = (id: string) =>
  getJson<AudioExplanation>(`/api/v1/analyses/${encodeURIComponent(id)}/audio-explanation`);
export const getForensics = (id: string) =>
  getJson<ForensicsView>(`/api/v1/analyses/${encodeURIComponent(id)}/forensics`);
export const getReceipt = (id: string) =>
  getJson<Receipt>(`/api/v1/analyses/${encodeURIComponent(id)}/receipt`);
export const verifyReceipt = (receipt: unknown) =>
  getJson<ReceiptCheck>("/api/v1/receipts/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(receipt),
  });
export const listModels = () => getJson<ModelInfo[]>("/api/v1/models");
export const getFeatures = () => getJson<Features>("/api/v1/features");
/** E4: 202 with a job (any kind); follow it like a video job. */
export const analyzeUrl = (body: UrlRequest) =>
  getJson<JobStatus>("/api/v1/analyze/url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
/**
 * E4: up to Features.batch_max files in one request (repeated "file" field), 202 with every
 * item's job. Follow it with getBatch(); items[].index is the file's position (no names kept).
 */
export function analyzeBatch(files: File[]): Promise<BatchStatus> {
  const form = new FormData();
  for (const f of files) form.append("file", f);
  return getJson<BatchStatus>("/api/v1/analyze/batch", { method: "POST", body: form });
}
export const getBatch = (id: string) => getJson<BatchStatus>(`/api/v1/batches/${encodeURIComponent(id)}`);
export const health = () => getJson<{ status: string }>("/api/v1/health");

/**
 * Compare a batch of 2-20 images for exact byte duplicates (SHA-256) and perceptual similarity (pHash).
 */
export function compareDuplicates(
  files: File[],
  onProgress?: Progress,
): Promise<DuplicateCompareResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${API_BASE}/api/v1/duplicate-detection/compare`);
    xhr.responseType = "json";
    if (onProgress) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress(e.loaded / e.total);
      };
    }
    xhr.onload = () => {
      const body = xhr.response ?? {};
      if (xhr.status >= 200 && xhr.status < 300) resolve(body as DuplicateCompareResponse);
      else reject(new ApiError(messageFrom(xhr.status, body), xhr.status));
    };
    xhr.onerror = () => reject(unreachable());
    const form = new FormData();
    for (const f of files) {
      form.append("files", f);
    }
    xhr.send(form);
  });
}
