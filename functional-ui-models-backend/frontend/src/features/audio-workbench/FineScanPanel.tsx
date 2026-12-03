import { useEffect, useRef, useState } from "react";
import { analyzeAudio } from "../../api/client";
import { audioPercent, SAMPLE_RATE, type AudioReport, type Range } from "./evidence";
import { planFineScan, RETRY_BUDGET, runFineScan, type ScanProgress } from "./fine-scan";

const times = ({ start, end }: Range) => `${start / SAMPLE_RATE}–${end / SAMPLE_RATE} s`;

export function FineScanPanel({ pcm, report, selected, blocked, onInspect, useSsl }: {
  pcm: Float32Array;
  report: AudioReport;
  selected: Range | null;
  blocked: string | null;
  onInspect: (range: Range) => void;
  useSsl: boolean;
}) {
  const [confirmation, setConfirmation] = useState<Range | null>(null);
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  const [running, setRunning] = useState(false);
  const active = useRef<AbortController | null>(null);
  const count = planFineScan(selected, pcm.length).length;
  const planned = planFineScan(confirmation, pcm.length).length;

  useEffect(() => () => {
    const controller = active.current;
    active.current = null;
    controller?.abort();
  }, []);
  useEffect(() => {
    if (blocked) {
      active.current?.abort();
      setConfirmation(null);
    }
  }, [blocked]);

  async function start() {
    if (blocked || !report.model || !confirmation || !planned || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setConfirmation(null);
    setProgress(null);
    setRunning(true);
    try {
      await runFineScan({
        pcm, selection: confirmation, model: report.model, revision: report.revision, signal: controller.signal,
        analyze: (file, signal) => analyzeAudio(file, undefined, { signal, timeoutMs: 45_000 }, useSsl),
        onProgress: value => { if (active.current === controller) setProgress(value); },
      });
    } catch (error) {
      if (active.current === controller) {
        setProgress({ windows: [], requests: 0, state: "stopped", reason: error instanceof Error ? error.message : "Fine Scan failed." });
      }
    } finally {
      if (active.current === controller) {
        active.current = null;
        setRunning(false);
      }
    }
  }

  const rows = progress?.windows ?? [];
  const completed = rows.filter(row => row.status === "scored");
  const failed = rows.filter(row => row.status === "failed").length;
  const remaining = rows.filter(row => ["waiting", "sending", "retrying"].includes(row.status)).length;
  const peak = completed.reduce<typeof rows[number] | null>((best, row) =>
    best === null || (row.score ?? 0) > (best.score ?? 0) ? row : best, null);

  return (
    <section className="audio-workbench__part" aria-label="Fine Scan">
      <h4>Fine Scan</h4>
      <p className="note">The same model scores overlapping four-second excerpts, normally one second apart. The last excerpt can start closer to the previous one.</p>
      <p className="note">
        {blocked ?? (count > 0 ? `${count} initial server ${count === 1 ? "request" : "requests"} · ${report.model}`
          : "Select a passage of four to twelve seconds.")}
      </p>
      <div className="audio-workbench__actions">
        <button type="button" className="mml-btn mml-btn--ghost mml-btn--sm" disabled={Boolean(blocked || !count || running || confirmation)}
          onClick={() => setConfirmation(selected)}>Fine Scan selection</button>
        {running && <button type="button" className="mml-btn mml-btn--ghost mml-btn--sm"
          onClick={() => active.current?.abort()}>Cancel scan</button>}
      </div>
      {confirmation && !blocked && (
        <div className="audio-workbench__confirm" role="group" aria-label="Confirm excerpt upload">
          <p>Send {planned} audio {planned === 1 ? "excerpt" : "excerpts"} from {times(confirmation)} to the Moody Lens server? Up to {RETRY_BUDGET} retries may occur.</p>
          <div className="audio-workbench__actions">
            <button type="button" className="mml-btn mml-btn--ghost mml-btn--sm" onClick={() => setConfirmation(null)}>Keep local</button>
            <button type="button" className="mml-btn mml-btn--pill mml-btn--sm" onClick={() => void start()}>Send excerpts</button>
          </div>
        </div>
      )}
      {progress && (
        <>
          <p className="note mono" role="status">
            {completed.length} completed · {failed} failed · {remaining} remaining · {progress.requests} requests
            {progress.reason ? ` · ${progress.reason}` : progress.state === "finished" ? " · Scan finished" : ""}
          </p>
          {peak && <p className="note">Highest Fine Scan score {audioPercent(peak.score ?? null)} at {times(peak.scoredRange ?? peak)}.</p>}
          <ol className="audio-workbench__windows" aria-label="Overlapping Fine Scan excerpts">
            {rows.map(row => (
              <li key={row.start}>
                <button className="audio-workbench__seek mono" type="button" onClick={() => onInspect(row)}
                  aria-label={`Seek to excerpt ${times(row)}`}>{times(row)}</button>
                <span>{row.status === "scored" ? `${audioPercent(row.score ?? null)} · ${row.source}` : row.status}
                  {row.reason ? ` · ${row.reason}` : ""}</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
