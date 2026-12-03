import { useEffect, useRef, useState } from "react";
import {
  AnalysisResult,
  ExplainMethod,
  ExplainTarget,
  Explanation,
  ExplanationRef,
  FaceHeatmap,
  Faithfulness,
  MethodName,
  getExplanation,
} from "../api/client";
import { MODELS } from "../config/models";

/**
 * Class-activation heatmaps (B1): the EfficientNet-B0 face model on each face, or the Swin
 * image model over the whole image, with Grad-CAM, Grad-CAM++ or Eigen-CAM. The pickers list
 * only the (target, method) pairs the server stored for this analysis (`available`).
 *
 * The server returns attention maps and face boxes only — it never keeps or
 * sends image pixels. When the user's own file is still in this browser tab,
 * we cut the face out of it (images directly, video by seeking to the frame
 * time) and lay the attention over it. Re-opened from History, the file is
 * gone, so the map is drawn on its own.
 */

// Muted crimson from the design system (--fake); alpha carries the intensity.
const TINT: [number, number, number] = [163, 58, 42];
const SIZE = 224;

const pct = (p: number) => `${Math.round(p * 100)}%`;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not decode image"));
    img.src = src;
  });
}

/** Greyscale attention PNG -> tinted RGBA canvas (weak attention fully transparent). */
async function tintedHeatmap(item: FaceHeatmap): Promise<HTMLCanvasElement> {
  const img = await loadImage(`data:image/png;base64,${item.heatmap_png}`);
  const c = document.createElement("canvas");
  c.width = SIZE;
  c.height = SIZE;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable in this browser.");
  ctx.drawImage(img, 0, 0, SIZE, SIZE);
  const data = ctx.getImageData(0, 0, SIZE, SIZE);
  for (let i = 0; i < data.data.length; i += 4) {
    const v = data.data[i] / 255; // greyscale: R = G = B
    data.data[i] = TINT[0];
    data.data[i + 1] = TINT[1];
    data.data[i + 2] = TINT[2];
    data.data[i + 3] = v < 0.2 ? 0 : Math.round(v * 0.75 * 255);
  }
  ctx.putImageData(data, 0, 0);
  return c;
}

/** Seek a <video> to a time and resolve once that frame is decodable. */
function seek(video: HTMLVideoElement, t: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      video.removeEventListener("seeked", done);
      resolve();
    };
    video.addEventListener("seeked", done);
    video.currentTime = Math.max(0, t);
  });
}

async function videoElement(url: string): Promise<HTMLVideoElement> {
  const v = document.createElement("video");
  v.muted = true;
  v.preload = "auto";
  v.src = url;
  await new Promise<void>((resolve, reject) => {
    v.onloadeddata = () => resolve();
    v.onerror = () => reject(new Error("Could not decode video"));
  });
  return v;
}

interface Tile {
  item: FaceHeatmap;
  dataUrl: string;
  withSource: boolean;
}

/** Compose one 224×224 tile: the face crop (if available) + tinted attention. */
async function composeTiles(items: FaceHeatmap[], file: File | null, mediaType: string): Promise<Tile[]> {
  const url = file ? URL.createObjectURL(file) : null;
  try {
    let source: CanvasImageSource | null = null;
    let video: HTMLVideoElement | null = null;
    if (url && mediaType === "image") source = await loadImage(url).catch(() => null);
    if (url && mediaType === "video") video = await videoElement(url).catch(() => null);

    const tiles: Tile[] = [];
    for (const item of items) {
      const canvas = document.createElement("canvas");
      canvas.width = SIZE;
      canvas.height = SIZE;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas is unavailable in this browser.");
      ctx.fillStyle = "#f4f4f1";
      ctx.fillRect(0, 0, SIZE, SIZE);

      let drawn = false;
      if (video && typeof item.time_s === "number") {
        await seek(video, item.time_s);
        source = video;
      }
      if (source) {
        const [x0, y0, x1, y1] = item.box;
        ctx.filter = "grayscale(1)"; // design: source imagery in greyscale, attention in colour
        ctx.drawImage(source, x0, y0, x1 - x0, y1 - y0, 0, 0, SIZE, SIZE);
        ctx.filter = "none";
        drawn = true;
      }
      ctx.drawImage(await tintedHeatmap(item), 0, 0);
      tiles.push({ item, dataUrl: canvas.toDataURL("image/png"), withSource: drawn });
    }
    return tiles;
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
}

const pts = (p: number) => `${Math.round(p * 100)} points`;
/** Plain-language verdict of the deletion check, shown under each map. */
export function faithfulnessText(f: Faithfulness | null | undefined): { tone: "low" | "ok" | "na"; text: string } | null {
  if (!f) return null;
  if (!f.applicable) {
    return { tone: "na", text: "Not checked: the model rated this real, so hiding areas can't test the map." };
  }
  if (f.low) {
    return {
      tone: "low",
      text: `May not reflect what the model used: hiding these areas changed the score by ${pts(f.deletion_drop)}, about as much as hiding random ones (${pts(f.random_drop)}).`,
    };
  }
  return {
    tone: "ok",
    text: `Checked: hiding these areas lowered the score by ${pts(f.deletion_drop)}, more than hiding random ones (${pts(f.random_drop)}).`,
  };
}

interface Props {
  result: AnalysisResult;
  /** The user's original file, when still in this tab (not after reload/History). */
  file: File | null;
}

const METHOD_LABEL: Record<ExplainMethod, string> = {
  gradcam: "Grad-CAM",
  gradcampp: "Grad-CAM++",
  eigencam: "Eigen-CAM",
  scorecam: "Score-CAM",
};
const METHOD_FROM_NAME: Record<MethodName, ExplainMethod> = {
  "grad-cam": "gradcam",
  "grad-cam++": "gradcampp",
  "eigen-cam": "eigencam",
  "score-cam": "scorecam",
};
const TARGET_LABEL: Record<ExplainTarget, string> = { face: "Face model", image: "Whole-image model" };

/** Keyed by analysis id in ResultCard, so a new result starts with fresh picker state. */
export function HeatmapPanel({ result, file }: Props) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [tiles, setTiles] = useState<Tile[]>([]);
  const [message, setMessage] = useState("");
  const [choice, setChoice] = useState<Partial<ExplanationRef>>({});
  const [shown, setShown] = useState<ExplanationRef>({ target: "face", method: "gradcam" });
  const [available, setAvailable] = useState<ExplanationRef[]>([]);
  const run = useRef(0);

  useEffect(() => {
    const id = ++run.current;
    setState("loading");
    setTiles([]);
    getExplanation(result.analysis_id, choice)
      .then(async (ex: Explanation) => {
        const t = await composeTiles(ex.items, file, result.media_type);
        return { ex, t };
      })
      .then(({ ex, t }) => {
        if (run.current !== id) return;
        setShown({ target: ex.target ?? "face", method: METHOD_FROM_NAME[ex.method] ?? "gradcam" });
        if (ex.available?.length) setAvailable(ex.available);
        setTiles(t);
        setState("ready");
      })
      .catch((e: unknown) => {
        if (run.current !== id) return;
        setMessage(e instanceof Error ? e.message : String(e));
        setState("error");
      });
  }, [result.analysis_id, result.media_type, file, choice]);

  const onlyMaps = tiles.length > 0 && tiles.every((t) => !t.withSource);
  const lowFaith = tiles.some((t) => t.item.faithfulness?.applicable && t.item.faithfulness.low);
  const targets = [...new Set(available.map((a) => a.target))];
  const methods = available.filter((a) => a.target === shown.target).map((a) => a.method);
  const pick = (next: Partial<ExplanationRef>) => {
    const target = next.target ?? shown.target;
    const wanted = next.method ?? shown.method;
    const ok = available.some((a) => a.target === target && a.method === wanted);
    setChoice({ target, method: ok ? wanted : available.find((a) => a.target === target)?.method });
  };
  const arch = MODELS[shown.target === "image" ? "image" : "face"].architecture;

  return (
    <section className="heatmaps" aria-labelledby={`hm-${result.analysis_id}`}>
      <div className="heatmaps__head">
        <span className="label" id={`hm-${result.analysis_id}`}>
          Where the {shown.target === "image" ? "image" : "face"} model looked · {METHOD_LABEL[shown.method]}
        </span>
        <span className="label">{arch}</span>
      </div>

      {(targets.length > 1 || methods.length > 1) && (
        <div className="heatmaps__controls">
          {targets.length > 1 && (
            <label className="label">
              Model
              <select
                className="form-input"
                value={shown.target}
                disabled={state === "loading"}
                onChange={(e) => pick({ target: e.target.value as ExplainTarget })}
              >
                {targets.map((t) => (
                  <option key={t} value={t}>
                    {TARGET_LABEL[t]}
                  </option>
                ))}
              </select>
            </label>
          )}
          {methods.length > 1 && (
            <label className="label">
              Method
              <select
                className="form-input"
                value={shown.method}
                disabled={state === "loading"}
                onChange={(e) => pick({ method: e.target.value as ExplainMethod })}
              >
                {methods.map((m) => (
                  <option key={m} value={m}>
                    {METHOD_LABEL[m]}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}

      {state === "loading" && <p className="note">Loading heatmaps…</p>}
      {state === "error" && (
        <p className="note" role="alert">
          Heatmaps unavailable: {message}
        </p>
      )}

      {state === "ready" && (
        <>
          <ul className="heatmaps__grid">
            {tiles.map(({ item, dataUrl }) => (
              <li key={`${item.time_s ?? "img"}-${item.face_index}`}>
                <figure>
                  <img
                    src={dataUrl}
                    width={SIZE}
                    height={SIZE}
                    alt={`Attention map for ${item.source === "frame" ? `the face at ${item.time_s?.toFixed(1)} seconds` : shown.target === "image" ? "the whole image" : `face ${item.face_index + 1}`}, score ${pct(item.fake_probability)}`}
                  />
                  <figcaption>
                    <span>
                      {item.source === "frame"
                        ? `Frame ${item.time_s?.toFixed(1)} s`
                        : shown.target === "image"
                          ? "Whole image"
                          : `Face ${item.face_index + 1}`}
                    </span>
                    <span>{pct(item.fake_probability)}</span>
                  </figcaption>
                  {faithfulnessText(item.faithfulness) && <p className="note">{faithfulnessText(item.faithfulness)!.text}</p>}
                </figure>
              </li>
            ))}
          </ul>
          {lowFaith && (
            <p className="note" role="note">
              <strong>Low faithfulness:</strong> hiding the highlighted area lowered the score no more than hiding random
              pixels, so this map may not show what the model really used.
            </p>
          )}
          <p className="note">
            <strong>Shaded regions pushed the model toward &ldquo;manipulated&rdquo;;</strong> darker means stronger.
            {onlyMaps && " The original file is not kept, so only the attention map is shown."} Attention maps show
            where the model looked, not proof of editing.
          </p>
        </>
      )}
    </section>
  );
}
