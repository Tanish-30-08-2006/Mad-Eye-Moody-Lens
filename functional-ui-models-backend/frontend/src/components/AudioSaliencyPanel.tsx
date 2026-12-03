import { useEffect, useState } from "react";
import { type AudioSaliencyWindow, getAudioExplanation } from "../api/client";
import { MODELS } from "../config/models";

/**
 * B2 audio explanation: occlusion saliency for the most suspicious 4 s window.
 *
 * The server sends a small bands × seconds grid of numbers (never audio). A darker cell
 * means hiding that slice of sound lowered the "synthetic" score the most. All-zero means
 * no single slice drives the score, which is common for clips the model rates authentic.
 */

const pct = (p: number) => `${Math.round(p * 100)}%`;
const hz = (v: number) => (v >= 1000 ? `${v / 1000} kHz` : `${v} Hz`);

function Grid({ w }: { w: AudioSaliencyWindow }) {
  const cellW = 100 / w.cols;
  const cellH = 100 / w.rows;
  return (
    <figure className="saliency">
      <div className="saliency__plot">
        <div className="saliency__axis" aria-hidden="true">
          {[...w.bands_hz].reverse().map((b) => (
            <span key={b}>{hz(b)}</span>
          ))}
        </div>
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          role="img"
          aria-label={`Saliency grid, ${w.rows} frequency bands by ${w.cols} time slots, from ${w.start.toFixed(1)} to ${w.end.toFixed(1)} seconds`}
        >
          {w.values.map((v, i) => {
            const row = Math.floor(i / w.cols); // 0 = lowest band: draw it at the bottom
            const col = i % w.cols;
            return (
              <rect
                key={i}
                x={col * cellW}
                y={100 - (row + 1) * cellH}
                width={cellW}
                height={cellH}
                fill="var(--fake)"
                fillOpacity={v < 0.05 ? 0 : 0.12 + v * 0.7}
                stroke="var(--hairline)"
                strokeWidth={0.3}
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
        </svg>
      </div>
      <figcaption className="saliency__time mono">
        {w.time_edges.map((t) => (
          <span key={t}>{t.toFixed(1)} s</span>
        ))}
      </figcaption>
    </figure>
  );
}

export function AudioSaliencyPanel({ analysisId }: { analysisId: string }) {
  const [win, setWin] = useState<AudioSaliencyWindow | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let live = true;
    setWin(null);
    setError("");
    getAudioExplanation(analysisId)
      .then((ex) => live && setWin(ex.windows[0] ?? null))
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      live = false;
    };
  }, [analysisId]);

  const diffuse = win !== null && win.values.every((v) => v < 0.05);

  return (
    <section className="audio-saliency" aria-labelledby={`sal-${analysisId}`}>
      <div className="heatmaps__head">
        <span className="label" id={`sal-${analysisId}`}>
          Which sounds drove the speech score · occlusion
        </span>
        <span className="label">{MODELS.audio.architecture}</span>
      </div>
      {!win && !error && <p className="note">Loading the audio explanation…</p>}
      {error && (
        <p className="note" role="alert">
          Audio explanation unavailable: {error}
        </p>
      )}
      {win && (
        <>
          <Grid w={win} />
          <p className="note">
            Most suspicious window: {win.start.toFixed(1)}–{win.end.toFixed(1)} s, scored{" "}
            <span className="mono">{pct(win.fake_probability)}</span>.{" "}
            {diffuse ? (
              <strong>No single band or moment drives the score; it comes from the clip as a whole.</strong>
            ) : (
              <strong>Darker cells: hiding that slice of sound lowered the score the most.</strong>
            )}{" "}
            This shows what the model reacted to, not proof of editing.
          </p>
        </>
      )}
    </section>
  );
}
