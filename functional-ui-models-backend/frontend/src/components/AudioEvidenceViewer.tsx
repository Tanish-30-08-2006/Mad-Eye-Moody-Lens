import { useEffect, useMemo, useRef, useState } from "react";
import { AnalysisResult, AudioSaliencyWindow, getAudioExplanation } from "../api/client";
import { decodeMono16k, envelope, melInverse, melY, mel, peak, SR, spectrogram } from "../lib/spectrogram";
import { verdictFor, VERDICT_TEXT } from "../config/models";
import { useObjectUrl } from "../hooks/useObjectUrl";

/**
 * Audio evidence viewer (Sprint 3, F2 audio + B2).
 *
 * Lanes over one shared time axis:
 *  - waveform and spectrogram, computed IN THE BROWSER from the user's own file (the server
 *    keeps no audio and sends none back);
 *  - the voice model's score per 4 s window (colour + shape + text);
 *  - AudioSeal watermark spans (A2), when found;
 *  - B2 occlusion saliency over the spectrogram: where in time and frequency hiding the sound
 *    lowered the "synthetic" score most.
 * Click any lane to play from that moment. Re-opened from History, the file is gone: the score,
 * watermark and saliency lanes are still drawn, without waveform or spectrogram.
 */

const W = 880;
const WAVE_H = 56;
const SPEC_H = 160;
const TINT = "155, 68, 52"; // --fake
const MAX_HZ = 8000;

const fmt = (t: number) => `${t.toFixed(1)} s`;

interface Props {
  result: AnalysisResult;
  file: File | null;
}

function watermarkSpans(result: AnalysisResult): Array<{ start: number; end: number }> {
  for (const e of result.evidence ?? []) {
    const spans = e.kind === "watermark" ? (e.details?.spans as Array<{ start: number; end: number }> | undefined) : undefined;
    if (spans?.length) return spans;
  }
  return [];
}

export function AudioEvidenceViewer({ result, file }: Props) {
  const duration = Number(result.details?.duration_s ?? result.segments[result.segments.length - 1]?.end ?? 0) || 1;
  const [samples, setSamples] = useState<Float32Array | null>(null);
  const [decodeError, setDecodeError] = useState("");
  const [saliency, setSaliency] = useState<AudioSaliencyWindow | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const wave = useRef<HTMLCanvasElement>(null);
  const spec = useRef<HTMLCanvasElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const url = useObjectUrl(file);
  const spans = useMemo(() => watermarkSpans(result), [result]);
  const x = (t: number) => (t / duration) * W;

  useEffect(() => {
    let live = true;
    if (!file) return;
    decodeMono16k(file)
      .then((s) => live && setSamples(s))
      .catch(() => live && setDecodeError("This browser can't decode the file, so only the lanes are shown."));
    return () => {
      live = false;
    };
  }, [file]);

  useEffect(() => {
    let live = true;
    if (!result.explanation_available) return;
    getAudioExplanation(result.analysis_id)
      .then((ex) => live && setSaliency(ex.windows[0] ?? null))
      .catch(() => live && setSaliency(null));
    return () => {
      live = false;
    };
  }, [result.analysis_id, result.explanation_available]);

  // Waveform
  useEffect(() => {
    const c = wave.current;
    if (!c || !samples) return;
    const ctx = c.getContext("2d");
    if (!ctx) return; // canvas blocked or unsupported: the lanes below still work
    ctx.clearRect(0, 0, W, WAVE_H);
    ctx.fillStyle = "#6b6a66";
    const scale = 1 / Math.max(peak(samples), 1e-4); // the file's own peak fills the lane
    envelope(samples, W).forEach(([mn, mx], i) => {
      const y0 = WAVE_H / 2 - mx * scale * (WAVE_H / 2);
      const y1 = WAVE_H / 2 - mn * scale * (WAVE_H / 2);
      ctx.fillRect(i, y0, 1, Math.max(1, y1 - y0));
    });
  }, [samples]);

  // Spectrogram + saliency overlay
  useEffect(() => {
    const c = spec.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#f7f6f2";
    ctx.fillRect(0, 0, W, SPEC_H);
    if (samples) {
      const { cols, bins } = spectrogram(samples, W);
      const img = ctx.createImageData(cols.length, SPEC_H);
      for (let cx = 0; cx < cols.length; cx++) {
        for (let y = 0; y < SPEC_H; y++) {
          // Mel axis: row y shows the frequency whose mel value is at that height.
          const hz = melInverse(((SPEC_H - 1 - y) / (SPEC_H - 1)) * mel(MAX_HZ));
          const bin = Math.min(bins - 1, Math.round((hz / MAX_HZ) * (bins - 1)));
          const v = Math.round(247 - cols[cx][bin] * 200); // light = quiet, dark = loud (greyscale)
          const o = (y * cols.length + cx) * 4;
          img.data[o] = img.data[o + 1] = img.data[o + 2] = v;
          img.data[o + 3] = 255;
        }
      }
      const tmp = document.createElement("canvas");
      tmp.width = cols.length;
      tmp.height = SPEC_H;
      const tctx = tmp.getContext("2d");
      if (!tctx) return;
      tctx.putImageData(img, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tmp, 0, 0, (samples.length / SR / duration) * W, SPEC_H);
    }
    if (saliency) {
      for (let r = 0; r < saliency.rows; r++) {
        const yTop = melY(saliency.bands_hz[r + 1], SPEC_H, MAX_HZ);
        const yBot = melY(saliency.bands_hz[r], SPEC_H, MAX_HZ);
        for (let k = 0; k < saliency.cols; k++) {
          const v = saliency.values[r * saliency.cols + k];
          if (v <= 0.02) continue;
          ctx.fillStyle = `rgba(${TINT}, ${(v * 0.7).toFixed(3)})`;
          const x0 = x(saliency.time_edges[k]);
          ctx.fillRect(x0, yTop, x(saliency.time_edges[k + 1]) - x0, yBot - yTop);
        }
      }
      ctx.strokeStyle = "rgba(28, 28, 28, 0.6)";
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(x(saliency.start), 0.5, x(saliency.end) - x(saliency.start), SPEC_H - 1);
      ctx.setLineDash([]);
    }
  }, [samples, saliency, duration]); // x() only reads duration

  const seekTo = (clientX: number, el: HTMLElement) => {
    const rect = el.getBoundingClientRect();
    const t = Math.max(0, Math.min(duration, ((clientX - rect.left) / rect.width) * duration));
    setCursor(t);
    if (audio.current) {
      audio.current.currentTime = t;
      void audio.current.play().catch(() => undefined);
    }
  };

  const saliencyLabel = saliency
    ? saliency.values.some((v) => v > 0)
      ? `Shaded cells between ${fmt(saliency.start)} and ${fmt(saliency.end)} are where hiding the sound lowered the synthetic score most.`
      : `Hiding any one part of ${fmt(saliency.start)}–${fmt(saliency.end)} barely changed the score, so nothing is shaded.`
    : null;

  return (
    <section className="aev" aria-labelledby={`aev-${result.analysis_id}`}>
      <div className="heatmaps__head">
        <span className="label" id={`aev-${result.analysis_id}`}>
          Evidence over time · click to listen
        </span>
        <span className="label">0–8 kHz (mel scale) · {fmt(duration)}</span>
      </div>

      {url && <audio ref={audio} src={url} controls preload="metadata" className="aev__player" />}

      <div className="aev__lanes" style={{ maxWidth: W }}>
        {samples && (
          <canvas
            ref={wave}
            width={W}
            height={WAVE_H}
            className="aev__canvas"
            role="img"
            aria-label="Waveform of your file"
            onClick={(e) => seekTo(e.clientX, e.currentTarget)}
          />
        )}
        <canvas
          ref={spec}
          width={W}
          height={SPEC_H}
          className="aev__canvas"
          role="img"
          aria-label={`Spectrogram from 0 to 8 kHz on a mel scale${saliencyLabel ? `. ${saliencyLabel}` : ""}`}
          onClick={(e) => seekTo(e.clientX, e.currentTarget)}
        />

        <div className="aev__lane" aria-label="Voice model score per window">
          <span className="aev__lane-name label">Model</span>
          <div className="aev__track">
            {result.segments.map((s, i) => {
              const v = verdictFor(s.fake_probability);
              return (
                <button
                  type="button"
                  key={i}
                  className={`aev__seg v-${v}`}
                  style={{ left: `${(s.start / duration) * 100}%`, width: `${((s.end - s.start) / duration) * 100}%` }}
                  title={`${fmt(s.start)}–${fmt(s.end)}: ${Math.round(s.fake_probability * 100)}% · ${VERDICT_TEXT[v].short}`}
                  aria-label={`${fmt(s.start)} to ${fmt(s.end)}: ${Math.round(s.fake_probability * 100)} percent, ${VERDICT_TEXT[v].short}. Play from here.`}
                  onClick={(e) => {
                    setCursor(s.start);
                    if (audio.current) {
                      audio.current.currentTime = s.start;
                      void audio.current.play().catch(() => undefined);
                    }
                    e.currentTarget.blur();
                  }}
                >
                  <span className="vmark" aria-hidden="true" />
                  <span className="aev__pct">{Math.round(s.fake_probability * 100)}%</span>
                </button>
              );
            })}
          </div>
        </div>

        {spans.length > 0 && (
          <div className="aev__lane" aria-label="AudioSeal watermark spans">
            <span className="aev__lane-name label">Watermark</span>
            <div className="aev__track">
              {spans.map((s, i) => (
                <span
                  key={i}
                  className="aev__mark"
                  style={{ left: `${(s.start / duration) * 100}%`, width: `${((s.end - s.start) / duration) * 100}%` }}
                  title={`AudioSeal watermark ${fmt(s.start)}–${fmt(s.end)}`}
                />
              ))}
            </div>
          </div>
        )}

        {cursor !== null && <div className="aev__cursor" style={{ left: `${(cursor / duration) * 100}%` }} aria-hidden="true" />}
      </div>

      {saliencyLabel && <p className="note">{saliencyLabel}</p>}
      {!file && (
        <p className="note">The original file is not kept, so the waveform and spectrogram can't be redrawn; the lanes still show the results.</p>
      )}
      {decodeError && <p className="note">{decodeError}</p>}

      {saliency && saliency.values.some((v) => v > 0) && (
        <details className="aev__table">
          <summary className="label">Saliency values as a table</summary>
          <div className="scroll-x">
            <table>
              <thead>
                <tr>
                  <th scope="col">Band</th>
                  {saliency.time_edges.slice(0, -1).map((t, k) => (
                    <th scope="col" key={k}>
                      {fmt(t)}–{fmt(saliency.time_edges[k + 1])}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: saliency.rows }, (_, r) => saliency.rows - 1 - r).map((r) => (
                  <tr key={r}>
                    <th scope="row">
                      {saliency.bands_hz[r]}–{saliency.bands_hz[r + 1]} Hz
                    </th>
                    {saliency.values.slice(r * saliency.cols, (r + 1) * saliency.cols).map((v, k) => (
                      <td key={k}>{v.toFixed(2)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  );
}
