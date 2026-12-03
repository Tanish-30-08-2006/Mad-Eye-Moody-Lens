import { useEffect, useMemo, useRef, useState } from "react";
import { AnalysisResult, ForensicLayer, getForensics } from "../api/client";
import { KIND_TEXT } from "./EvidencePanel";
import { Magnifier } from "./Magnifier";

/**
 * Forensic layers (Sprint 3, F2 for images; A3 data).
 *
 * The server returns coarse grids of numbers in [0, 1] (block statistics, never pixels).
 * When the user's own image is still in this tab, the grid is scaled over it, as Grad-CAM
 * is. Re-opened from History, the file is gone and the grid is drawn on its own.
 * Spectrum layers are not image positions (spatial=false), so they are drawn standalone.
 */

const TINT = "155, 68, 52"; // --fake, as an rgba() triple; alpha carries the value
const MAX_W = 640;

function loadImage(file: File): Promise<{ img: HTMLImageElement; url: string }> {
  const url = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ img, url });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not decode image"));
    };
    img.src = url;
  });
}

/** Value at the given quantile (0..1) of a layer's cells. */
function quantile(values: number[], q: number): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];
}

function strongest(layer: ForensicLayer): { row: number; col: number; value: number } {
  let best = 0;
  layer.values.forEach((v, i) => {
    if (v > layer.values[best]) best = i;
  });
  return { row: Math.floor(best / layer.cols), col: best % layer.cols, value: layer.values[best] ?? 0 };
}

function draw(
  canvas: HTMLCanvasElement,
  layer: ForensicLayer,
  source: HTMLImageElement | null,
  opacity: number,
  topOnly: boolean,
) {
  const spatial = layer.spatial && source !== null;
  const aspect = spatial ? source!.naturalHeight / source!.naturalWidth : layer.rows / layer.cols;
  const w = Math.min(MAX_W, spatial ? source!.naturalWidth : MAX_W);
  const h = Math.round(w * aspect);
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return; // canvas blocked (privacy settings) or unsupported: the description still shows
  ctx.fillStyle = "#f7f6f2";
  ctx.fillRect(0, 0, w, h);
  if (spatial) {
    ctx.filter = "grayscale(1)"; // design: source imagery in greyscale, findings in colour
    ctx.drawImage(source!, 0, 0, w, h);
    ctx.filter = "none";
  }
  const cutoff = topOnly ? quantile(layer.values, 0.9) : 0;
  const cw = w / layer.cols;
  const ch = h / layer.rows;
  for (let r = 0; r < layer.rows; r++) {
    for (let c = 0; c < layer.cols; c++) {
      const v = layer.values[r * layer.cols + c] ?? 0;
      if (topOnly && v < cutoff) continue;
      // Without the photo underneath, a standalone grid needs full strength to be readable.
      const alpha = spatial ? v * opacity : v;
      if (alpha <= 0.02) continue;
      ctx.fillStyle = `rgba(${TINT}, ${alpha.toFixed(3)})`;
      ctx.fillRect(Math.floor(c * cw), Math.floor(r * ch), Math.ceil(cw), Math.ceil(ch));
    }
  }
}

interface Props {
  result: AnalysisResult;
  /** The user's original file, when still in this tab (not after reload/History). */
  file: File | null;
}

export function ForensicLayers({ result, file }: Props) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [layers, setLayers] = useState<ForensicLayer[]>([]);
  const [active, setActive] = useState(0);
  const [opacity, setOpacity] = useState(0.7);
  const [topOnly, setTopOnly] = useState(false);
  const [magnify, setMagnify] = useState(false);
  const [message, setMessage] = useState("");
  const [source, setSource] = useState<HTMLImageElement | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let live = true;
    setState("loading");
    getForensics(result.analysis_id)
      .then((view) => {
        if (!live) return;
        setLayers(view.layers);
        setActive(0);
        setState("ready");
      })
      .catch((e: unknown) => {
        if (!live) return;
        setMessage(e instanceof Error ? e.message : String(e));
        setState("error");
      });
    return () => {
      live = false;
    };
  }, [result.analysis_id]);

  useEffect(() => {
    if (!file || result.media_type !== "image") {
      setSource(null);
      return;
    }
    let url: string | null = null;
    let live = true;
    loadImage(file)
      .then((loaded) => {
        url = loaded.url;
        if (live) setSource(loaded.img);
      })
      .catch(() => live && setSource(null));
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file, result.media_type]);

  const layer = layers[active];
  useEffect(() => {
    if (state === "ready" && layer && canvas.current) draw(canvas.current, layer, source, opacity, topOnly);
  }, [state, layer, source, opacity, topOnly]);

  const peak = useMemo(() => (layer ? strongest(layer) : null), [layer]);
  const id = `fl-${result.analysis_id}`;

  return (
    <section className="layers" aria-labelledby={id}>
      <div className="heatmaps__head">
        <span className="label" id={id}>
          Forensic layers · areas to inspect, not proof
        </span>
        {layer && <span className="label">{layer.rows}×{layer.cols} grid</span>}
      </div>

      {state === "loading" && <p className="note">Loading forensic layers…</p>}
      {state === "error" && (
        <p className="note" role="alert">
          Forensic layers unavailable: {message}
        </p>
      )}

      {state === "ready" && layer && (
        <>
          <div className="layers__controls">
            <div className="seg" role="radiogroup" aria-label="Layer">
              {layers.map((l, i) => (
                <button
                  type="button"
                  role="radio"
                  aria-checked={i === active}
                  className={`seg__btn${i === active ? " is-on" : ""}`}
                  key={`${l.kind}-${i}`}
                  onClick={() => setActive(i)}
                >
                  {KIND_TEXT[l.kind] ?? l.name}
                </button>
              ))}
            </div>
            <label className="layers__opt">
              <span className="label">Opacity</span>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={opacity}
                disabled={!layer.spatial || !source}
                onChange={(e) => setOpacity(Number(e.target.value))}
              />
              <span className="mono">{Math.round(opacity * 100)}%</span>
            </label>
            <label className="layers__opt">
              <input type="checkbox" checked={topOnly} onChange={(e) => setTopOnly(e.target.checked)} />
              <span className="label">Top 10% only</span>
            </label>
            <label className="layers__opt">
              <input type="checkbox" checked={magnify} onChange={(e) => setMagnify(e.target.checked)} />
              <span className="label">Magnifier</span>
            </label>
          </div>

          <figure className="layers__figure">
            <Magnifier target={canvas} on={magnify} version={`${active}-${opacity}-${topOnly}-${source ? 1 : 0}`}>
              <canvas
                ref={canvas}
                role="img"
                aria-label={`${layer.name}. ${layer.description}${
                  peak && layer.spatial
                    ? ` Strongest area: ${Math.round(((peak.col + 0.5) / layer.cols) * 100)}% from the left, ${Math.round(((peak.row + 0.5) / layer.rows) * 100)}% from the top.`
                    : ""
                }`}
              />
            </Magnifier>
            <figcaption className="note">
              {layer.description}
              {layer.spatial && !source && " The original file is not kept, so the grid is shown on its own."}
              {!layer.spatial && " This layer is a frequency map, not a position in the image."}
            </figcaption>
          </figure>
        </>
      )}
    </section>
  );
}
