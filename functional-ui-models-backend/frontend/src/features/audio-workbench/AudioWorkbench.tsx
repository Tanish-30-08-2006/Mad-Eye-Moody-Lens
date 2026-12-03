import { type CSSProperties, type PointerEvent, type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { SegmentChart } from "../../components/SegmentChart";
import { Disclosure } from "../../components/ui";
import { type AudioVisuals, loadVisuals, MIN_DB } from "./dsp";
import {
  type AudioReview, type Range, audioPercent, audioTime, audioTimeMatches, bandLabels, clampSample, decodeAudio,
  fractionAt, inspectRange, originalWindows, rankWindows, sampleAt, SAMPLE_RATE, scoreOrNull, selectionRange,
} from "./evidence";
import { FineScanPanel } from "./FineScanPanel";
import { bindAudioPlots } from "./plots";
import "./audio-workbench.css";

export function AudioWorkbench({ review, player, serverAvailable, useSsl }: {
  review: AudioReview;
  player: RefObject<HTMLAudioElement>;
  serverAvailable: boolean;
  useSsl: boolean;
}) {
  const { file, report } = review;
  const [pcm, setPcm] = useState<Float32Array | null>(null);
  const [decodeError, setDecodeError] = useState(false);
  const [selected, setSelected] = useState<Range | null>(null);
  const [focus, setFocus] = useState<Range | null>(null);
  const [fields, setFields] = useState({ start: "", end: "" });
  const [preview, setPreview] = useState<Range | null | undefined>(undefined);
  const [plot, setPlot] = useState<{ start: number; end: number; data: AudioVisuals } | null>(null);
  const [plotError, setPlotError] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [playbackError, setPlaybackError] = useState(false);
  const [includePlots, setIncludePlots] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const waveform = useRef<HTMLCanvasElement>(null);
  const spectrogram = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ id: number; x: number; sample: number } | null>(null);
  const passageEnd = useRef<number | null>(null);
  const length = pcm?.length ?? 0;
  const start = focus?.start ?? 0, end = focus?.end ?? length;
  const range = { start, end };
  const visuals = plot?.start === start && plot.end === end ? plot.data : null;

  useEffect(() => {
    const controller = new AbortController();
    void decodeAudio(file, controller.signal).then(
      decoded => { if (!controller.signal.aborted) setPcm(decoded); },
      () => { if (!controller.signal.aborted) setDecodeError(true); },
    );
    return () => controller.abort();
  }, [file]);

  useEffect(() => {
    if (!pcm) return;
    const controller = new AbortController();
    setPlot(null);
    setPlotError(false);
    void loadVisuals(pcm, { start, end }, controller.signal).then(
      data => { if (!controller.signal.aborted) setPlot({ start, end, data }); },
      () => { if (!controller.signal.aborted) setPlotError(true); },
    );
    return () => controller.abort();
  }, [pcm, start, end]);

  useEffect(() => {
    if (visuals && waveform.current && spectrogram.current) {
      return bindAudioPlots(visuals, waveform.current, spectrogram.current);
    }
  }, [visuals]);

  useEffect(() => {
    const audio = player.current, track = root.current;
    if (!audio || !track || end <= start) return;
    let frame = 0, timer: number | undefined;
    const update = () => {
      const sample = audio.currentTime * SAMPLE_RATE;
      track.style.setProperty("--playhead", `${100 * fractionAt(sample, { start, end })}%`);
      track.toggleAttribute("data-playhead", sample >= start && sample <= end);
    };
    const stopAtEnd = () => {
      window.clearTimeout(timer);
      const boundary = passageEnd.current;
      if (boundary === null || audio.paused || audio.playbackRate <= 0) return;
      const remaining = boundary - audio.currentTime;
      if (remaining <= 0) {
        passageEnd.current = null;
        audio.pause();
        audio.currentTime = boundary;
        update();
      } else {
        timer = window.setTimeout(stopAtEnd, Math.max(10, remaining * 1000 / audio.playbackRate));
      }
    };
    const tick = () => {
      update();
      if (!audio.paused && !audio.ended) frame = requestAnimationFrame(tick);
    };
    const sync = () => {
      cancelAnimationFrame(frame);
      setPlaying(!audio.paused && !audio.ended);
      tick();
      stopAtEnd();
    };
    const events = ["play", "pause", "ended", "seeked", "ratechange"] as const;
    for (const event of events) audio.addEventListener(event, sync);
    audio.addEventListener("timeupdate", update);
    sync();
    return () => {
      for (const event of events) audio.removeEventListener(event, sync);
      audio.removeEventListener("timeupdate", update);
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [player, start, end]);

  useEffect(() => () => {
    if (passageEnd.current !== null) player.current?.pause();
    passageEnd.current = null;
  }, [player]);

  const windows = useMemo(() => pcm ? originalWindows(report, pcm) : [], [report, pcm]);
  const ranked = useMemo(() => rankWindows(windows), [windows]);
  const suspicious = ranked.filter(window => window.band === "fake").slice(0, 3);
  const inspection = selected ? inspectRange(selected, windows) : null;
  const durationMatches = Boolean(pcm) && audioTimeMatches(report, length);
  const timed = report.source === "official";
  let blocked: string | null = null;
  if (!timed) blocked = "Fine Scan requires an original analysis from the Moody Lens server.";
  else if (!serverAvailable) blocked = "Select the Moody Lens audio model and make sure its server is online.";
  else if (!durationMatches || !report.model || !windows.length) blocked = "Fine Scan requires a matching original report with valid detector windows.";

  function stopPassage() {
    if (passageEnd.current !== null) player.current?.pause();
    passageEnd.current = null;
  }
  function choose(selection: Range | null) {
    stopPassage();
    setSelected(selection);
    setFields(selection ? { start: String(selection.start / SAMPLE_RATE), end: String(selection.end / SAMPLE_RATE) }
      : { start: "", end: "" });
    if (!selection) setFocus(null);
  }
  function seek(sample: number) {
    stopPassage();
    if (player.current) player.current.currentTime = clampSample(sample, length) / SAMPLE_RATE;
  }
  function inspect(window: Range) {
    if (window.start < start || window.end > end) setFocus(null);
    choose({ start: window.start, end: window.end });
    seek(window.start);
  }
  async function play(passage: Range | null) {
    const audio = player.current;
    if (!audio) return;
    setPlaybackError(false);
    if (passage) {
      audio.currentTime = passage.start / SAMPLE_RATE;
      passageEnd.current = passage.end / SAMPLE_RATE;
    } else {
      if (!audio.paused) { audio.pause(); return; }
      passageEnd.current = null;
    }
    try { await audio.play(); } catch { setPlaybackError(true); }
  }
  const atPointer = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return sampleAt(event.clientX, rect.left, rect.width, range);
  };
  const pointer = {
    onPointerDown(event: PointerEvent<HTMLDivElement>) {
      if (!event.isPrimary || event.button !== 0) return;
      drag.current = { id: event.pointerId, x: event.clientX, sample: atPointer(event) };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove(event: PointerEvent<HTMLDivElement>) {
      if (drag.current?.id === event.pointerId) setPreview(selectionRange(drag.current.sample, atPointer(event), length));
    },
    onPointerUp(event: PointerEvent<HTMLDivElement>) {
      const current = drag.current;
      if (!current || current.id !== event.pointerId) return;
      const sample = atPointer(event);
      const next = selectionRange(current.sample, sample, length);
      if (next && Math.abs(event.clientX - current.x) >= 4) choose(next);
      else seek(sample);
      drag.current = null;
      setPreview(undefined);
    },
    onPointerCancel() { drag.current = null; setPreview(undefined); },
    onLostPointerCapture() { drag.current = null; setPreview(undefined); },
  };
  const visibleSelection = preview === undefined ? selected : preview;
  const selectionVisible = visibleSelection && visibleSelection.end > start && visibleSelection.start < end;
  const selectionStyle = (selectionVisible ? {
    "--selection-start": `${100 * fractionAt(visibleSelection.start, range)}%`,
    "--selection-end": `${100 * fractionAt(visibleSelection.end, range)}%`,
  } : {}) as CSSProperties;
  const timelineNote = !timed ? "This provider supplies recording-level evidence only."
    : !durationMatches ? "The server and browser decoded different lengths. Timed alignment and Fine Scan are unavailable."
      : windows.length ? "Blank intervals have no valid original score." : "The original report has no valid scored intervals.";

  function download() {
    const plots = includePlots && visuals && waveform.current && spectrogram.current ? {
      sampleRate: SAMPLE_RATE, startSec: start / SAMPLE_RATE, endSec: end / SAMPLE_RATE,
      waveform: waveform.current.toDataURL("image/png"), spectrogram: spectrogram.current.toDataURL("image/png"),
    } : undefined;
    const body = {
      version: 1, provider: report.provider, model: report.model, revision: report.revision,
      verdict: report.verdict, recordingScore: report.recordingScore, confidence: report.confidence,
      durationSec: pcm ? length / SAMPLE_RATE : report.duration,
      originalWindows: windows.map(window => ({ startSec: window.start / SAMPLE_RATE, endSec: window.end / SAMPLE_RATE, score: window.score })),
      plots,
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(body, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url; a.download = "audio-forensic-report.json";
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  return (
    <section className="result audio-workbench" aria-labelledby="audio-workbench-title">
      <header className="result__head"><span className="label">Acoustic evidence</span><span className="label mono">{report.provider}</span></header>
      <div className="result__block audio-workbench__body">
        <h3 id="audio-workbench-title">Audio Forensics Workbench</h3>
        <p className="note">Browser-decoded mono audio at 16 kHz. The spectrogram shows signal magnitude. The player uses the original file.</p>
        {report.model && <p className="note mono">{report.model}</p>}
        {!pcm ? (
          <>
            <p className="note" role="status">{decodeError ? "Acoustic plots are unavailable for this file in this browser." : "Decoding audio locally…"}</p>
            {decodeError && timed && report.segments.length > 1 && (
              <SegmentChart mediaType="audio" segments={report.segments.filter(s => Number.isFinite(s?.start)
                && Number.isFinite(s?.end) && s.end > s.start && scoreOrNull(s.fake_probability) !== null)} />
            )}
          </>
        ) : (
          <>
            <div ref={root} className={`audio-workbench__plots${selectionVisible ? " audio-workbench--selected" : ""}`} style={selectionStyle}>
              <div className="audio-workbench__legend"><strong>Waveform</strong><span>Peak amplitude</span></div>
              <div className="audio-workbench__track" {...pointer}><canvas ref={waveform} className="audio-workbench__wave"
                role="img" aria-label="Minimum and maximum amplitude over time" /></div>
              <div className="audio-workbench__legend"><strong>Spectrogram</strong><span>8 kHz at top · 0 Hz at bottom</span></div>
              <div className="audio-workbench__track" {...pointer}><canvas ref={spectrogram} className="audio-workbench__spectrum"
                role="img" aria-label="Frequency magnitude from 0 to 8 kHz over time" /></div>
              <div className="audio-workbench__legend"><strong>Original detector scores</strong><span>0–100%</span></div>
              <div className="audio-workbench__track audio-workbench__lane" aria-hidden="true" {...pointer}>
                {windows.filter(window => window.start < end && window.end > start).map(window => (
                  <span key={window.start} data-band={window.band} title={`${audioTime(window.start)}–${audioTime(window.end)} · ${audioPercent(window.score)}`}
                    style={{ left: `${100 * fractionAt(window.start, range)}%`,
                      width: `${100 * (fractionAt(window.end, range) - fractionAt(window.start, range))}%`,
                      height: `${Math.max(4, 100 * window.score)}%` }} />
                ))}
              </div>
              <div className="audio-workbench__axis mono"><span>{audioTime(start)}</span><span>{audioTime((start + end) / 2)}</span><span>{audioTime(end)}</span></div>
            </div>
            <p className="note mono" role="status">{plotError ? "Acoustic plots could not be generated." : visuals
              ? `${visuals.framesUsed < visuals.frameCount ? `Sampled overview · ${visuals.framesUsed.toLocaleString()} of ${visuals.frameCount.toLocaleString()} frames` : "8 ms STFT hop"} · ${MIN_DB} to 0 dBFS`
              : "Computing acoustic plots…"}</p>
            <p className="note">{timelineNote} {ranked[0] && `Highest original window score ${audioPercent(ranked[0].score)}.`}</p>
            <p className="note">Click a plot to seek or drag to select a passage.</p>
            <form className="audio-workbench__range" onSubmit={event => {
              event.preventDefault();
              if (fields.start && fields.end) choose(selectionRange(Number(fields.start) * SAMPLE_RATE, Number(fields.end) * SAMPLE_RATE, length));
            }}>
              <label className="label">Start (s)<input aria-label="Start (s)" type="number" min="0" max={length / SAMPLE_RATE} step="any" required
                value={fields.start} onChange={event => setFields({ ...fields, start: event.target.value })} /></label>
              <label className="label">End (s)<input aria-label="End (s)" type="number" min="0" max={length / SAMPLE_RATE} step="any" required
                value={fields.end} onChange={event => setFields({ ...fields, end: event.target.value })} /></label>
              <button className="mml-btn mml-btn--ghost mml-btn--sm" type="submit">Set passage</button>
            </form>
            <div className="audio-workbench__actions">
              <button className="mml-btn mml-btn--ghost mml-btn--sm" type="button" onClick={() => void play(null)}>{playing ? "Pause" : "Play"}</button>
              <button className="mml-btn mml-btn--ghost mml-btn--sm" type="button" disabled={!selected} onClick={() => void play(selected)}>Play passage</button>
              <button className="mml-btn mml-btn--ghost mml-btn--sm" type="button" disabled={!selected} onClick={() => setFocus(selected)}>Focus passage</button>
              <button className="mml-btn mml-btn--ghost mml-btn--sm" type="button" disabled={!focus} onClick={() => setFocus(null)}>Full view</button>
              <button className="mml-btn mml-btn--ghost mml-btn--sm" type="button" disabled={!selected && !fields.start && !fields.end}
                onClick={() => choose(null)}>Clear selection</button>
            </div>
            {playbackError && <p className="note" role="status">This browser could not play the selected file.</p>}
            {selected && inspection && <p className="note mono" role="status">
              {((selected.end - selected.start) / SAMPLE_RATE).toFixed(3)} s selected · {inspection.count} intersecting original windows ·
              highest {audioPercent(inspection.peak)} · {Math.round(100 * inspection.coverage)}% scored coverage
            </p>}
            <div className="audio-workbench__part">
              <h4>Most suspicious passages</h4>
              {suspicious.length ? <ol className="audio-workbench__windows">
                {suspicious.map(window => <li key={window.start}>
                  <button type="button" className="audio-workbench__seek mono" onClick={() => inspect(window)}>
                    {audioTime(window.start)}–{audioTime(window.end)} · {audioPercent(window.score)}
                  </button>
                </li>)}
              </ol> : <p className="note">{windows.length ? "No original window reached the likely synthetic band." : timelineNote}</p>}
              {windows.length > 0 && <Disclosure summary="Read original detector intervals">
                <ul className="audio-workbench__windows">{windows.map(window => <li key={window.start}>
                  <span className="mono">{audioTime(window.start)}–{audioTime(window.end)}</span>
                  <span>{audioPercent(window.score)} · {bandLabels[window.band]}</span>
                </li>)}</ul>
              </Disclosure>}
            </div>
            <FineScanPanel pcm={pcm} report={report} selected={selected} blocked={blocked} onInspect={inspect} useSsl={useSsl} />
          </>
        )}
        <div className="audio-workbench__part audio-workbench__actions">
          <button className="mml-btn mml-btn--ghost mml-btn--sm" type="button" onClick={download}>Download audio report (JSON)</button>
          {visuals && <label className="note"><input type="checkbox" checked={includePlots}
            onChange={event => setIncludePlots(event.target.checked)} /> Include visible acoustic plots</label>}
        </div>
      </div>
    </section>
  );
}
