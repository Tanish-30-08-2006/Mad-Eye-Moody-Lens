import { API_BASE, type BrowserModel } from "../api/client";

/**
 * F3: "check on my device". The int8 image model (D1's export) runs in this browser through
 * Transformers.js / ONNX Runtime Web: the file never leaves the device. The result is
 * *provisional*: int8 can differ from the server's score by a few points (D1 measured up to
 * 0.028 on its fixtures), and the server also runs the face model and forensic checks.
 *
 * Everything is fetched from this site: the model from `browser_model.path`, and ONNX Runtime's
 * WebAssembly from /ort/ (vite.config.ts copies it there). Transformers.js would otherwise fetch
 * it from a CDN, which the Content-Security-Policy forbids. The library itself is only loaded
 * (code-split) when someone opts in.
 */
export const ORT_PATH = "/ort/";

// The server's label rule (app/detectors/base.py): "real" tokens win, then "fake" tokens.
const REAL = ["real", "human", "bonafide", "bona", "authentic", "genuine", "original"];
const FAKE = ["fake", "artificial", "ai", "synthetic", "deepfake", "spoof", "generated", "manipulated"];

export function labelIsFake(label: string): boolean {
  const tokens = label.toLowerCase().split(/[^a-z]+/);
  if (tokens.some((t) => REAL.includes(t))) return false;
  if (tokens.some((t) => FAKE.includes(t))) return true;
  throw new Error(`Cannot map label ${label} to real/fake`);
}

export function fakeProbability(scores: { label: string; score: number }[]): number {
  if (!scores.length || scores.some(({ score }) => !Number.isFinite(score) || score < 0 || score > 1)) {
    throw new Error("Invalid classifier scores");
  }
  const p = scores.filter((s) => labelIsFake(s.label)).reduce((acc, s) => acc + s.score, 0);
  return Math.min(1, Math.max(0, p));
}

export type Progress = (loadedFraction: number | null) => void;

type Classifier = (input: string, options: { top_k: number | null }) => Promise<{ label: string; score: number }[]>;
let cached: { key: string; classifier: Promise<Classifier> } | null = null;

async function classifier(model: BrowserModel, onProgress?: Progress): Promise<Classifier> {
  const key = `${model.path}${model.name}`;
  if (cached?.key === key) return cached.classifier;
  const load = (async () => {
    const { pipeline, env } = await import("@huggingface/transformers");
    env.allowRemoteModels = false; // never the Hugging Face Hub: this site's copy only
    env.allowLocalModels = true;
    env.localModelPath = `${API_BASE}${model.path}`;
    env.useBrowserCache = true; // Cache API: the model downloads once
    env.useWasmCache = false; // load the same-origin module directly under the site's script CSP
    const wasm = env.backends.onnx.wasm!;
    const base = new URL(ORT_PATH, window.location.origin);
    wasm.wasmPaths = {
      mjs: new URL("ort-wasm-simd-threaded.mjs", base).href,
      wasm: new URL("ort-wasm-simd-threaded.wasm", base).href,
    };
    wasm.numThreads = 1; // threads need cross-origin isolation, which this site doesn't enable
    const pipe = await pipeline("image-classification", model.name, {
      dtype: "q8", // onnx/model_quantized.onnx
      device: "wasm",
      progress_callback: (p: { status?: string; loaded?: number; total?: number }) => {
        if (p.status === "progress" && p.total) onProgress?.(Math.min(1, (p.loaded ?? 0) / p.total));
      },
    });
    return pipe as unknown as Classifier;
  })();
  cached = { key, classifier: load };
  load.catch(() => {
    if (cached?.key === key) cached = null; // a failed download can be retried
  });
  return load;
}

/** P(AI-generated) for an image, computed in this browser. */
export async function classifyOnDevice(file: File, model: BrowserModel, onProgress?: Progress): Promise<number> {
  const clf = await classifier(model, onProgress);
  onProgress?.(null);
  const url = URL.createObjectURL(file);
  try {
    return fakeProbability(await clf(url, { top_k: null }));
  } finally {
    URL.revokeObjectURL(url);
  }
}
