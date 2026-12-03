import { ForensicLayers } from "./ForensicLayers";
import { VideoEvidenceViewer } from "./VideoEvidenceViewer";
import { AudioEvidenceViewer } from "./AudioEvidenceViewer";
import { PanelBoundary } from "./PanelBoundary";
import { ReportActions } from "./ReportActions";
import { useState } from "react";
import { type AnalysisResult, type Task, getReceipt } from "../api/client";
import { BANDS, MEDIA, VERDICT_TEXT, VIDEO_FRAMES, specForScore, verdictFor } from "../config/models";
import { aggregationText } from "../lib/aggregation";
import { AudioSaliencyPanel } from "./AudioSaliencyPanel";
import { EvidencePanel } from "./EvidencePanel";
import { HeatmapPanel } from "./HeatmapPanel";
import { SegmentChart } from "./SegmentChart";
import { Disclosure, Tag, VerdictBadge } from "./ui";

const pct = (p: number) => `${Math.round(p * 100)}%`;

function detailRows(r: AnalysisResult): [string, string][] {
  const d = r.details ?? {};
  const rows: [string, string][] = [];
  if (r.media_type === "image") {
    rows.push(["Faces found", String(d.faces_found ?? 0)]);
  }
  if (r.media_type === "audio") {
    if (typeof d.duration_s === "number") rows.push(["Duration", `${d.duration_s.toFixed(1)} s`]);
    if (d.provider === "ZeroTrue") rows.push(["Provider", "ZeroTrue cloud"]);
    else rows.push(["Windows scored", String(r.segments.length)]);
  }
  if (r.media_type === "video") {
    if (typeof d.frames_sampled === "number") rows.push(["Frames sampled", `${d.frames_sampled} / ${VIDEO_FRAMES}`]);
    if (typeof d.frames_with_face === "number") rows.push(["Frames with a face", String(d.frames_with_face)]);
    if (typeof d.max_frame_probability === "number") rows.push(["Most suspicious frame", pct(d.max_frame_probability)]);
    if (typeof d.fraction_flagged === "number") rows.push(["Frames above 50%", pct(d.fraction_flagged)]);
    rows.push([
      "Audio track",
      d.audio_checked === true
        ? "Checked"
        : d.audio_checked === false
          ? "Check failed — visual result still valid"
          : "No audio track found",
    ]);
  }
  if (d.cached) rows.push(["Result", "The stored result was reused: identical file, same models"]);
  rows.push(["Analysis ID", r.analysis_id.slice(0, 12)]);
  return rows;
}

function notes(r: AnalysisResult): string[] {
  const out: string[] = [];
  const d = r.details ?? {};
  if (r.media_type === "image" && !d.faces_found) {
    out.push("No face was detected, so only the AI-generated image check ran. Face swaps cannot be assessed on this image.");
  }
  if (r.media_type === "video" && typeof d.frames_with_face === "number" && typeof d.frames_sampled === "number") {
    if (d.frames_with_face < d.frames_sampled / 2) {
      out.push(
        `Only ${d.frames_with_face} of ${d.frames_sampled} sampled frames showed a detectable face, so the visual score rests on few frames.`
      );
    }
  }
  if (d.models_agree === false) {
    out.push("The checks disagree by more than 30 points, so the overall score rests on one of them. Compare the individual checks below.");
  }
  if (d.verdict_override) {
    out.push(`The verdict was set by the ${String(d.verdict_override).replace("_", " ")} evidence, not by the model scores.`);
  }
  if (r.verdict === "uncertain") {
    out.push("The score sits in the uncertain band. Look for visual or audio artefacts yourself before drawing a conclusion.");
  }
  return out;
}

/** B4: the server-signed receipt as a JSON file; POST it to /api/v1/receipts/verify to check it. */
function ReceiptButton({ analysisId }: { analysisId: string }) {
  const [state, setState] = useState<"idle" | "busy" | "error">("idle");
  const [message, setMessage] = useState("");
  const download = async () => {
    setState("busy");
    try {
      const receipt = await getReceipt(analysisId);
      const url = URL.createObjectURL(new Blob([JSON.stringify(receipt, null, 2)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `mad-eye-receipt-${analysisId.slice(0, 8)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setState("idle");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : String(e));
      setState("error");
    }
  };
  return (
    <>
      <button type="button" className="mml-btn mml-btn--ghost mml-btn--sm" onClick={download} disabled={state === "busy"}>
        {state === "busy" ? "Preparing…" : "Download signed receipt"}
      </button>
      {state === "error" && (
        <span className="note" role="alert">
          {message}
        </span>
      )}
    </>
  );
}

/** The probability scale in words (it is aria-hidden: a picture of three bands). */
export function scaleText(p: number): string {
  return (
    `Estimated probability of manipulation ${Math.round(p * 100)} percent. ` +
    `Up to ${pct(BANDS.low)} counts as likely authentic, ${pct(BANDS.high)} or more as likely manipulated, ` +
    "and anything between as uncertain."
  );
}

export function ResultCard({
  result,
  fileName,
  file = null,
  showSegmentChart = true,
}: {
  result: AnalysisResult;
  fileName?: string;
  /** Original file, if still in this tab: lets the heatmaps sit over the real face. */
  file?: File | null;
  showSegmentChart?: boolean;
}) {
  const v = VERDICT_TEXT[result.verdict];
  const rows = detailRows(result);
  const extra = notes(result);

  return (
    <article className="result" aria-labelledby="result-title">
      <header className="result__head">
        <span className="label">
          Result · {MEDIA[result.media_type].label}
          {fileName ? ` · ${fileName}` : ""}
        </span>
        <span className="label mono">Processed in {(result.processing_ms / 1000).toFixed(1)} s</span>
      </header>

      <div className="result__hero">
        <div>
          <VerdictBadge band={result.verdict} label={v.short} />
          <h3 id="result-title" className="result__title" tabIndex={-1} data-result-focus aria-describedby="result-summary">
            {v.title}
          </h3>
          <p id="result-summary" className="sr-only">{scaleText(result.fake_probability)}</p>
          {extra.length > 0 && (
            <div className="result__notes">
              {extra.map((n) => (
                <p className="note" key={n}>
                  {n}
                </p>
              ))}
            </div>
          )}
        </div>

        <div className="result__prob">
          <span className="label">Estimated probability of manipulation</span>
          <div className="big-num mono">
            {Math.round(result.fake_probability * 100)}
            <small>%</small>
          </div>
          <div className="scale" aria-hidden="true">
            <span className="scale__tick" style={{ left: pct(BANDS.low) }}>
              {pct(BANDS.low)}
            </span>
            <span className="scale__tick" style={{ left: pct(BANDS.high) }}>
              {pct(BANDS.high)}
            </span>
            <div className="scale__track">
              <div
                className="scale__band"
                style={{ left: pct(BANDS.low), width: pct(BANDS.high - BANDS.low) }}
              />
              <div className={`scale__fill v-${result.verdict}`} style={{ width: pct(result.fake_probability) }} />
            </div>
            <div className="scale__legend">
              <span>Authentic</span>
              <span>Uncertain</span>
              <span>Manipulated</span>
            </div>
          </div>
        </div>
      </div>

      <div className="result__block" style={{ borderBottom: "1px solid var(--hairline)" }}>
        <span className="label">Individual checks · {aggregationText(result.details?.aggregation).short}</span>
      </div>
      <ul className="checks">
        {result.scores.map((s) => {
          const spec = specForScore(s.task as Task, s.model);
          const sv = verdictFor(s.fake_probability);
          return (
            <li className="check" key={`${s.task}-${s.model}`}>
              <div>
                <div className="check__name">{spec?.checkName ?? s.task}</div>
                <div className="check__model">
                  <span className="mono">{s.model}</span>
                  {spec && result.details?.provider !== "ZeroTrue" && (
                    <Tag>{s.model === "SSL Anti-Spoofing (XLS-R + AASIST)" ? "XLS-R + AASIST" : spec.architecture}</Tag>
                  )}
                </div>
              </div>
              <div className="mini-bar" aria-hidden="true">
                <div className={`v-${sv}`} style={{ width: pct(s.fake_probability) }} />
              </div>
              <div className="check__pct">
                <VerdictBadge band={sv} label={VERDICT_TEXT[sv].short} />
                <span>{pct(s.fake_probability)}</span>
              </div>
            </li>
          );
        })}
      </ul>

      {showSegmentChart && result.segments.length > 1 && (
        <div className="result__block" style={{ borderBottom: "1px solid var(--hairline)" }}>
          <span className="label">
            Over time · {result.media_type === "audio" ? "audio windows" : "sampled frames with a face"}
          </span>
          <SegmentChart segments={result.segments} mediaType={result.media_type} />
        </div>
      )}

      <EvidencePanel result={result} />
      {result.media_type === "image" && <PanelBoundary key={`layers-${result.analysis_id}`} name="Forensic layers"><ForensicLayers result={result} file={file} /></PanelBoundary>}
      {result.media_type === "video" && <PanelBoundary key={`video-${result.analysis_id}`} name="Video evidence"><VideoEvidenceViewer result={result} file={file} /></PanelBoundary>}
      {result.media_type === "audio" && showSegmentChart && <PanelBoundary key={`audio-${result.analysis_id}`} name="Audio evidence"><AudioEvidenceViewer result={result} file={file} /></PanelBoundary>}


      {result.explanation_available && result.media_type !== "audio" && (
        <HeatmapPanel key={result.analysis_id} result={result} file={file} />
      )}
      {result.explanation_available && result.media_type === "audio" && result.details?.provider !== "ZeroTrue" && (
        <AudioSaliencyPanel analysisId={result.analysis_id} />
      )}

      <div className="result__block" style={{ borderBottom: "1px solid var(--hairline)", paddingBlock: 14 }}>
        <Disclosure summary="Technical run details" meta={`ID ${result.analysis_id.slice(0, 8)}`}>
          <dl className="kv" style={{ marginTop: 4 }}>
            {rows.map(([k, val]) => (
              <div key={k} style={{ display: "contents" }}>
                <dt>{k}</dt>
                <dd>{val}</dd>
              </div>
            ))}
          </dl>
        </Disclosure>
      </div>

      <p className="disclaimer">
        <strong>Analysis disclaimer:</strong>
        {result.disclaimer}
      </p>

      <footer className="result__foot">
        <span className="label">Scores are model confidence, not calibrated probability</span>
        {result.details?.provider !== "ZeroTrue" && <><ReceiptButton analysisId={result.analysis_id} /><ReportActions key={result.analysis_id} result={result} file={file} /></>}
        <a className="mml-btn mml-btn--ghost mml-btn--sm" href="#limitations">
          Known limitations
        </a>
      </footer>
    </article>
  );
}
