import { OnDeviceCheck } from "./OnDeviceCheck";
import { kindOf } from "../lib/share";
import { aggregationText } from "../lib/aggregation";
import { KeyboardEvent, ReactNode, useEffect, useRef, useState } from "react";
import type { Features, JobStatus, MediaType, ModelInfo } from "../api/client";
import { MEDIA, MODELS, VIDEO_FRAMES } from "../config/models";
import type { ModalitySelections } from "../hooks/useExternalProviderConfig";
import type { BackendState } from "../hooks/useModels";
import { validateBitMindApiKey } from "../services/bitmind";
import type { ExternalModality, ExternalModelProfile } from "../services/externalProvider";
import { AudioWorkbench } from "../features/audio-workbench/AudioWorkbench";
import type { AudioReview } from "../features/audio-workbench/evidence";
import { MEDIA_ICON, SendIcon } from "./Icons";
import { ScanLine } from "./ScanLine";
import { Disclosure, Dropzone, SectionHeader, Tag } from "./ui";

export type Phase =
  | { stage: "idle" }
  | { stage: "uploading"; fraction: number }
  | { stage: "analysing" }
  | { stage: "fetching" }
  | { stage: "job"; job: JobStatus | null };

interface Props {
  features?: Features | null;
  sharedFile?: File | null;
  onSubmitUrl?: (url: string) => void;
  phase: Phase;
  error: string | null;
  byKey: (key: string) => ModelInfo | undefined;
  backendState?: BackendState;
  onSubmit: (type: MediaType, file: File, useSsl?: boolean) => void;
  onZeroTrueSubmit: (file: File, apiKey: string) => void;
  onBitMindSubmit?: (type: MediaType, file: File, apiKey: string) => void;
  onClearError?: () => void;
  externalProfiles?: ExternalModelProfile[];
  activeSelections?: ModalitySelections;
  onSelectModel?: (modality: ExternalModality, selectionId: string) => void;
  onExternalSubmit?: (file: File, profile: ExternalModelProfile) => void;
  onOpenExternalSettings?: (modality?: ExternalModality, invitation?: string) => void;
  isExternalBusy?: boolean;
  audioReview?: AudioReview | null;
  onAudioSelectionChange?: () => void;
  /** Result card, rendered under the analyser. */
  children?: ReactNode | ((audioWorkbench: ReactNode) => ReactNode);
}

const TYPES: MediaType[] = ["image", "audio", "video"];

const fmtSize = (b: number) =>
  b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(b / 1024)} KB`;

/** Client-side mirror of the backend limits — instant feedback only; the server still enforces them. */
function validate(type: MediaType, f: File): string | null {
  const spec = MEDIA[type];
  if (f.size > spec.maxMb * 1024 * 1024) {
    return `This file is ${fmtSize(f.size)}. ${spec.label} uploads are limited to ${spec.maxMb} MB.`;
  }
  const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
  const mimeOk = f.type ? f.type.startsWith(`${type}/`) : false;
  if (!mimeOk && !spec.extensions.includes(ext)) {
    return `That doesn't look like ${type === "image" ? "an" : "a"} ${type} file. Accepted: ${spec.formatsLabel}.`;
  }
  return null;
}

function statusText(phase: Phase, type: MediaType): string {
  switch (phase.stage) {
    case "fetching": return "Fetching the public link";
    case "uploading":
      return `Uploading · ${Math.round(phase.fraction * 100)}%`;
    case "analysing":
      return type === "image"
        ? "Running SDXL detector and face check"
        : "Scoring 4-second windows with the speech model";
    case "job": {
      const j = phase.job;
      if (!j || j.status === "queued") return "Queued · waiting for a worker";
      if (j.status === "running" && !j.stage) return "Analysing on the server";
      if (j.status === "running" && j.progress < 1) {
        const frames = Math.round(j.progress * VIDEO_FRAMES);
        return `Scoring frames · ${frames}/${VIDEO_FRAMES}`;
      }
      if (j.status === "running" && j.stage === "finalising") return "Frames done · building Grad-CAM heatmaps";
      if (j.status === "running") return "Frames done · checking the audio track";
      return j.status === "done" ? "Done" : "Failed";
    }
    default:
      return "";
  }
}

/** Same rule as the server (core/fetch.py): https only. The server checks everything else. */
export function linkProblem(value: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(value.trim());
  } catch {
    return "That doesn't look like a web link.";
  }
  return parsed.protocol === "https:" ? null : "Only https:// links can be analysed.";
}

function LinkForm({ busy, onSubmit }: { busy: boolean; onSubmit: (url: string) => void }) {
  const [value, setValue] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <form
      className="linkform"
      onSubmit={(e) => {
        e.preventDefault();
        const p = linkProblem(value);
        setProblem(p);
        if (!p) onSubmit(value.trim());
      }}
    >
      <label className="linkform__field">
        <span className="label">Or analyse a link · the server downloads it, then deletes it</span>
        <input
          type="url"
          inputMode="url"
          placeholder="https://example.com/photo.jpg"
          value={value}
          disabled={busy}
          onChange={(e) => {
            setValue(e.target.value);
            setProblem(null);
          }}
        />
      </label>
      <button className="mml-btn mml-btn--ghost" type="submit" disabled={busy || !value.trim()}>
        <span>Analyse link</span>
      </button>
      {problem && (
        <p className="note" role="alert">
          {problem}
        </p>
      )}
    </form>
  );
}

export function Analyser({
  phase,
  features, sharedFile, onSubmitUrl,
  error,
  byKey,
  backendState,
  onSubmit,
  onZeroTrueSubmit,
  onBitMindSubmit,
  onClearError,
  externalProfiles = [],
  activeSelections = { image: "native", audio: "ssl", video: "native" },
  onSelectModel,
  onExternalSubmit,
  onOpenExternalSettings,
  isExternalBusy = false,
  audioReview,
  onAudioSelectionChange,
  children,
}: Props) {
  const [type, setType] = useState<MediaType>("image");
  const [file, setFile] = useState<File | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [bitMindKey, setBitMindKey] = useState("");
  const [showBitMindKey, setShowBitMindKey] = useState(false);
  const [zeroTrueKey, setZeroTrueKey] = useState("");
  const [audioDuration, setAudioDuration] = useState<number | null>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const audioPlayer = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (!sharedFile) return;
    const kind = kindOf(sharedFile);
    if (!kind) { setLocalError("That file type can't be analysed."); return; }
    const problem = validate(kind, sharedFile);
    setType(kind);
    setFile(problem ? null : sharedFile);
    setLocalError(problem);
  }, [sharedFile]);

  const busy = phase.stage !== "idle" || isExternalBusy;
  const spec = MEDIA[type];
  const sslAudio = byKey("audio_ssl");
  const Icon = MEDIA_ICON[type];

  const enabledModalityProfiles = externalProfiles.filter((p) => p.modality === type && p.enabled);
  const rawSelection = activeSelections[type] || (type === "audio" ? "ssl" : "native");
  const selectedExternalProfile = rawSelection.startsWith("ext:")
    ? enabledModalityProfiles.find((p) => p.id === rawSelection.slice(4)) ?? null
    : null;
  let effectiveSelection =
    rawSelection.startsWith("ext:") && !selectedExternalProfile
      ? type === "audio"
        ? "local"
        : "native"
      : rawSelection;
  if (effectiveSelection === "bitmind" && type === "audio") {
    effectiveSelection = "local";
  } else if ((effectiveSelection === "zerotrue" || effectiveSelection === "ssl") && type !== "audio") {
    effectiveSelection = "native";
  }
  if (type === "audio" && effectiveSelection === "local") {
    effectiveSelection = "ssl";
  }
  if (type === "audio" && effectiveSelection === "ssl" && !sslAudio?.loaded && byKey("audio")?.loaded) {
    effectiveSelection = "standard";
  }
  const isBitMindSelected = (type === "image" || type === "video") && effectiveSelection === "bitmind";

  useEffect(() => {
    if (!file) {
      setUrl(null);
      return;
    }
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  useEffect(() => {
    setAudioDuration(null);
    if (!file || type !== "audio" || !url) return;
    const audio = new Audio();
    audio.preload = "metadata";
    audio.onloadedmetadata = () => setAudioDuration(Number.isFinite(audio.duration) ? audio.duration : null);
    audio.src = url;
    return () => { audio.onloadedmetadata = null; audio.removeAttribute("src"); audio.load(); };
  }, [file, type, url]);

  const switchType = (t: MediaType) => {
    if (busy) return;
    if (type === "audio" && t !== type) onAudioSelectionChange?.();
    setType(t);
    setFile(null);
    setLocalError(null);
    onClearError?.();
  };

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next = (i + (e.key === "ArrowRight" ? 1 : TYPES.length - 1)) % TYPES.length;
    switchType(TYPES[next]);
    tabRefs.current[next]?.focus();
  };

  const choose = (f: File | undefined) => {
    setLocalError(null);
    onClearError?.();
    if (!f) return;
    if (type === "audio" && f !== file) onAudioSelectionChange?.();
    const problem = validate(type, f);
    if (problem) {
      setFile(null);
      setLocalError(problem);
      return;
    }
    setFile(f);
  };

  const handleAnalyse = () => {
    if (!file || busy) return;
    setLocalError(null);
    onClearError?.();
    if (selectedExternalProfile) {
      onExternalSubmit?.(file, selectedExternalProfile);
      return;
    }
    if (isBitMindSelected) {
      try {
        const validKey = validateBitMindApiKey(bitMindKey);
        onBitMindSubmit?.(type, file, validKey);
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : String(err));
      }
      return;
    }
    if (type === "audio" && effectiveSelection === "zerotrue") {
      onZeroTrueSubmit(file, zeroTrueKey.trim());
      return;
    }
    if (type === "audio" && effectiveSelection === "ssl" && sslAudio?.max_duration_s != null &&
        audioDuration != null && audioDuration > sslAudio.max_duration_s) {
      setLocalError(`SSL audio clips must be at most ${sslAudio.max_duration_s} seconds.`);
      return;
    }
    onSubmit(type, file, type === "audio" && effectiveSelection === "ssl");
  };

  const shownError = localError ?? error;
  const progressValue =
    phase.stage === "uploading" ? phase.fraction : phase.stage === "job" ? phase.job?.progress ?? 0 : undefined;

  let externalHost = "";
  if (selectedExternalProfile) {
    try {
      externalHost = new URL(selectedExternalProfile.endpoint).hostname;
    } catch {
      externalHost = selectedExternalProfile.endpoint;
    }
  }

  const workbench = type === "audio" && file && url && audioReview?.file === file ? (
    <AudioWorkbench key={audioReview.id} review={audioReview} player={audioPlayer}
      serverAvailable={backendState !== "offline" &&
        ((effectiveSelection === "ssl" && Boolean(sslAudio?.loaded) && audioReview.report.model === sslAudio?.name) ||
         (effectiveSelection === "standard" && Boolean(byKey("audio")?.loaded) && audioReview.report.model === byKey("audio")?.name))}
      useSsl={effectiveSelection === "ssl"} />
  ) : null;

  return (
    <section className="home-section" id="analyse" aria-labelledby="analyse-h">
      <div className="container">
        <SectionHeader
          eyebrow="Analyse"
          headingId="analyse-h"
          title="Check a file."
          lede={
            <>
              <strong>Uploaded files are removed once processing finishes.</strong> Results stay in this browser.
            </>
          }
        />

        <div className="mml-tabs" role="tablist" aria-label="Media type">
          {TYPES.map((t, i) => {
            const active = t === type;
            return (
              <button
                key={t}
                ref={(el) => (tabRefs.current[i] = el)}
                type="button"
                className={`mml-tab ${active ? "is-active" : ""}`}
                role="tab"
                id={`tab-${t}`}
                aria-selected={active}
                aria-controls="analyser-panel"
                tabIndex={active ? 0 : -1}
                disabled={busy && !active}
                onClick={() => switchType(t)}
                onKeyDown={(e) => onTabKey(e, i)}
              >
                {MEDIA[t].label}
              </button>
            );
          })}
        </div>

        <div id="analyser-panel" role="tabpanel" aria-labelledby={`tab-${type}`}>
          <div className="analyser-shell">
            <div className="analyser-card">
              {/* Unified per-modality model selector */}
              <div className="form-group">
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <label className="label" htmlFor={`${type}-model-select`} style={{ marginBottom: 0 }}>
                    {spec.label} detection model
                  </label>
                  <button
                    type="button"
                    className="mml-btn mml-btn--ghost mml-btn--sm"
                    onClick={() => onOpenExternalSettings?.(type)}
                  >
                    Manage {spec.label} Models
                  </button>
                </div>

                <select
                  id={`${type}-model-select`}
                  className="form-input"
                  value={effectiveSelection}
                  disabled={busy}
                  onChange={(event) => {
                    const next = event.target.value;
                    onSelectModel?.(type, next);
                    if (next !== "bitmind") setShowBitMindKey(false);
                    setLocalError(null);
                    onClearError?.();
                  }}
                >
                  {type === "image" && (
                    <>
                      <option value="native">Built-in pipeline (SDXL Detector + Face CNN)</option>
                      <option value="bitmind">BitMind Oracle (API key)</option>
                    </>
                  )}
                  {type === "audio" && (
                    <>
                      <option value="ssl" disabled={!sslAudio?.loaded}>
                        SSL Anti-Spoofing (local){!sslAudio?.loaded ? " — unavailable" : ""}
                      </option>
                      <option value="standard" disabled={!byKey("audio")?.loaded}>Standard audio model</option>
                      <option value="zerotrue">ZeroTrue cloud API</option>
                    </>
                  )}
                  {type === "video" && (
                    <>
                      <option value="native">Built-in pipeline (24 frames + soundtrack)</option>
                      <option value="bitmind">BitMind Video Oracle (API key)</option>
                    </>
                  )}
                  {enabledModalityProfiles.length > 0 && (
                    <optgroup label={`External ${spec.label} Models`}>
                      {enabledModalityProfiles.map((p) => {
                        const showVendor =
                          p.providerName &&
                          p.providerName !== p.name &&
                          !/^External (Image|Audio|Video) Provider$/i.test(p.providerName);
                        const suffixParts = [showVendor ? p.providerName : "", p.modelId ? p.modelId : ""].filter(Boolean);
                        const optionLabel = suffixParts.length > 0 ? `${p.name} (${suffixParts.join(" · ")})` : p.name;
                        return (
                          <option key={p.id} value={`ext:${p.id}`}>
                            {optionLabel}
                          </option>
                        );
                      })}
                    </optgroup>
                  )}
                </select>

                {isBitMindSelected && (
                  <div style={{ marginTop: 10 }}>
                    <label className="label" htmlFor="bitmind-api-key">
                      BitMind API key
                    </label>
                    <div className="input-with-button">
                      <input
                        id="bitmind-api-key"
                        className="form-input mono"
                        type={showBitMindKey ? "text" : "password"}
                        placeholder="Enter your BitMind API key"
                        autoComplete="off"
                        spellCheck={false}
                        value={bitMindKey}
                        disabled={busy}
                        onChange={(event) => {
                          setBitMindKey(event.target.value);
                          setLocalError(null);
                          onClearError?.();
                        }}
                      />
                      <button
                        type="button"
                        className="mml-btn mml-btn--ghost mml-btn--sm"
                        disabled={busy}
                        onClick={() => setShowBitMindKey((prev) => !prev)}
                        aria-label={showBitMindKey ? "Hide BitMind API key" : "Show BitMind API key"}
                      >
                        {showBitMindKey ? "Hide" : "Show"}
                      </button>
                    </div>
                    <span className="form-help">
                      Predefined BitMind Oracle configuration is applied automatically. The key stays in this page until
                      it is closed or refreshed and is sent through this server to BitMind for this scan only.
                    </span>
                  </div>
                )}

                {type === "audio" && effectiveSelection === "zerotrue" && (
                  <div style={{ marginTop: 10 }}>
                    <label className="label" htmlFor="zerotrue-audio-key">
                      ZeroTrue API key
                    </label>
                    <input
                      id="zerotrue-audio-key"
                      className="form-input mono"
                      type="password"
                      autoComplete="off"
                      value={zeroTrueKey}
                      disabled={busy}
                      onChange={(event) => setZeroTrueKey(event.target.value)}
                    />
                    <span className="form-help">
                      The key stays in this page until it is closed or refreshed. The audio and key are sent through
                      this server to ZeroTrue for this scan.
                    </span>
                  </div>
                )}

                {selectedExternalProfile && (
                  <p className="form-help" style={{ marginTop: 6 }}>
                    Direct browser upload to <strong>{externalHost}</strong> ({selectedExternalProfile.requestConfig.transport}
                    {type === "video"
                      ? ` · ${selectedExternalProfile.requestConfig.videoMode === "extracted_frames" ? "browser keyframe extraction" : "direct video upload"}`
                      : ""}
                    {selectedExternalProfile.verified ? " · Verified" : " · Configured, not yet tested"}
                    ). Credentials stay in your browser and never pass through Mad-Eye Moody Lens servers.
                  </p>
                )}
              </div>

              <Dropzone
                inputRef={fileInputRef}
                accept={spec.accept}
                disabled={busy}
                ariaLabel={`Upload ${type} file`}
                prompt={
                  file
                    ? `Selected: ${file.name} — choose another file to replace it.`
                    : `Drop an image, audio clip or video here, or choose a file.`
                }
                hint={`${spec.label}: ${spec.formatsLabel} · max ${spec.maxMb} MB`}
                onFilesSelected={(files) => choose(files[0])}
              >
                {file && url && (
                  <figure className="analyser-preview" style={{ width: "100%" }}>
                    {type === "image" && <img src={url} alt="Preview of the selected image" />}
                    {type === "audio" && <audio ref={audioPlayer} src={url} controls preload="metadata" aria-label="Play original audio" />}
                    {type === "video" && <video src={url} controls muted preload="metadata" />}
                    <figcaption className="analyser-preview__meta">
                      <span>{file.name}</span>
                      <span className="mono">{fmtSize(file.size)}</span>
                    </figcaption>
                  </figure>
                )}

                <div className="mml-dropzone__actions">
                  <button
                    type="button"
                    className="mml-btn mml-btn--ghost mml-btn--sm"
                    disabled={busy}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Icon width={16} height={16} />
                    <span>{file ? "Change file" : "Choose file"}</span>
                  </button>
                </div>
              </Dropzone>
              {type === "image" && features?.browser_model && (
                <OnDeviceCheck file={file} model={features.browser_model} busy={busy} />
              )}
              {features?.url_analysis && onSubmitUrl && (
                <LinkForm busy={busy} onSubmit={onSubmitUrl} />
              )}

              {shownError && (
                <div className="mml-alert mml-alert--error" role="alert">
                  <strong>Could not analyse.</strong> {shownError}
                </div>
              )}

              {!shownError && backendState === "offline" && !selectedExternalProfile && effectiveSelection !== "zerotrue" && (
                <div className="mml-alert mml-alert--warning" role="status">
                  <strong>Backend API offline.</strong> Start the FastAPI service on{" "}
                  <span className="mono">http://localhost:8000</span> to run local media detection. Client-side
                  forensic utilities and external browser APIs remain usable.
                </div>
              )}

              {busy && (
                <div className="analyser-status" aria-live="polite">
                  <div className="analyser-status__row">
                    <span>
                      {selectedExternalProfile
                        ? `Analysing externally with ${selectedExternalProfile.name}`
                        : isBitMindSelected && phase.stage === "analysing"
                          ? "Analysing with BitMind"
                          : type === "audio" && effectiveSelection === "zerotrue" && phase.stage === "analysing"
                            ? "Analysing with ZeroTrue"
                            : type === "audio" && effectiveSelection === "ssl" && phase.stage === "analysing"
                              ? "Analysing with SSL Anti-Spoofing"
                              : statusText(phase, type)}
                    </span>
                    {typeof progressValue === "number" && (
                      <span className="mono">{Math.round(progressValue * 100)}%</span>
                    )}
                  </div>
                  <ScanLine running value={progressValue} label="Analysis progress" />
                </div>
              )}

              <div className="analyser-actions">
                <button
                  type="button"
                  className="mml-btn mml-btn--pill"
                  disabled={
                    !file ||
                    busy ||
                    (type === "audio" && effectiveSelection === "ssl" && !sslAudio?.loaded) ||
                    (type === "audio" && effectiveSelection === "zerotrue" && !zeroTrueKey.trim())
                  }
                  onClick={handleAnalyse}
                >
                  <SendIcon width={17} height={17} />
                  <span>
                    {busy
                      ? "Analysing"
                      : selectedExternalProfile
                        ? `Analyse with ${selectedExternalProfile.name}`
                        : isBitMindSelected
                          ? "Analyse with BitMind"
                          : type === "audio" && effectiveSelection === "zerotrue"
                            ? "Analyse with ZeroTrue"
                            : "Analyse"}
                  </span>
                </button>
                {file && !busy && (
                  <button
                    type="button"
                    className="mml-btn mml-btn--ghost mml-btn--sm"
                    onClick={() => {
                      if (type === "audio") onAudioSelectionChange?.();
                      setFile(null);
                      setLocalError(null);
                      onClearError?.();
                    }}
                  >
                    Clear file
                  </button>
                )}
              </div>
            </div>

            <aside className="analyser-aside">
              {selectedExternalProfile ? (
                <div className="mml-card">
                  <span className="label">Selected external model</span>
                  <div className="pipeline-list__name" style={{ marginTop: 10 }}>
                    {selectedExternalProfile.name}
                  </div>
                  <p className="note" style={{ marginTop: 6 }}>
                    Provider: <strong>{selectedExternalProfile.providerName}</strong>
                    {selectedExternalProfile.modelId ? (
                      <>
                        {" "}
                        · Model ID: <span className="mono">{selectedExternalProfile.modelId}</span>
                      </>
                    ) : null}
                  </p>
                  <p className="note" style={{ marginTop: 8 }}>
                    Media is sent directly from this browser tab to <span className="mono">{externalHost}</span>. The
                    local detector pipeline is not used for this scan.
                  </p>
                </div>
              ) : isBitMindSelected ? (
                <div className="mml-card">
                  <span className="label">Selected provider</span>
                  <div className="pipeline-list__name" style={{ marginTop: 10 }}>
                    {type === "video" ? "BitMind Video Oracle (Subnet 34)" : "BitMind Oracle (Subnet 34)"}
                  </div>
                  <p className="note" style={{ marginTop: 8 }}>
                    {type === "video"
                      ? "Uses the predefined BitMind video detection endpoint with your API key. Local video models are not used for this scan."
                      : "Uses the predefined BitMind image detection endpoint with your API key. Local image models are not used for this scan."}
                  </p>
                </div>
              ) : type === "audio" && effectiveSelection === "zerotrue" ? (
                <div className="mml-card">
                  <span className="label">Selected provider</span>
                  <div className="pipeline-list__name" style={{ marginTop: 10 }}>
                    ZeroTrue cloud audio detection
                  </div>
                  <p className="note" style={{ marginTop: 8 }}>
                    ZeroTrue analyses the uploaded clip and returns an overall score. The local model is not used for
                    this scan.
                  </p>
                </div>
              ) : type === "audio" && effectiveSelection === "ssl" ? (
                <div className="mml-card">
                  <span className="label">Selected model</span>
                  <div className="pipeline-list__name" style={{ marginTop: 10 }}>
                    {sslAudio?.name ?? "SSL Anti-Spoofing"}
                  </div>
                  <p className="note" style={{ marginTop: 8 }}>
                    Checks synthetic speech in approximately 4-second windows, weighted by duration.
                    Maximum clip duration: {sslAudio?.max_duration_s ?? "unknown"} seconds (server enforced).
                  </p>
                </div>
              ) : (
                <>
                  <span className="label">Active pipeline</span>
                  <ol className="pipeline-list">
                    {spec.pipeline.map((k, i) => {
                      const m = MODELS[k];
                      const live = byKey(k);
                      return (
                        <li key={k} className="pipeline-list__item">
                          <span className="pipeline-list__idx">{String(i + 1).padStart(2, "0")}</span>
                          <div>
                            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                              <span className="pipeline-list__name">{m.checkName}</span>
                              <Tag accent={Boolean(live?.loaded)}>
                                {live?.loaded ? "Loaded" : live ? "Loading" : backendState === "offline" ? "Offline" : "Unknown"}
                              </Tag>
                            </div>
                            <div className="pipeline-list__desc">{m.architecture}</div>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                  <Disclosure
                    box
                    summary="Pipeline specifications & limits"
                    meta={`${spec.pipeline.length} stage${spec.pipeline.length > 1 ? "s" : ""}`}
                  >
                    <div style={{ display: "grid", gap: 10 }}>
                      {spec.pipeline.map((k) => {
                        const m = MODELS[k];
                        const live = byKey(k);
                        return (
                          <div key={k} style={{ fontSize: 13 }}>
                            <strong style={{ color: "var(--ink)" }}>{live?.name ?? m.id}</strong> — {m.input}
                          </div>
                        );
                      })}
                      <p className="note" style={{ fontSize: 13 }}>
                        {spec.pipelineNote}
                      </p>
                      <div className="note" style={{ fontSize: 13 }}>
                        <strong>Scoring:</strong> overall score equals the highest individual check (
                        {type === "image"
                          ? "face check runs only when a face is detected"
                          : type === "video"
                            ? `sampled across ${VIDEO_FRAMES} frames + soundtrack`
                            : "clips under 0.5 s are rejected"}
                        ).
                      </div>
                    </div>
                  </Disclosure>
                </>
              )}
            </aside>
          </div>

          <div className="analyser-benefits">
            <div className="analyser-benefit">
              <span className="label">Checks</span>
              <span className="analyser-benefit__value">
                {selectedExternalProfile
                  ? `${selectedExternalProfile.name} (${selectedExternalProfile.providerName})`
                  : isBitMindSelected
                    ? type === "video"
                      ? "BitMind Video Oracle (Subnet 34)"
                      : "BitMind Oracle (Subnet 34)"
                    : type === "audio" && effectiveSelection === "zerotrue"
                      ? "ZeroTrue Cloud Voice Detector"
                      : spec.pipeline.map((k) => MODELS[k].checkName.replace(" check", "")).join(" + ")}
              </span>
              <p className="note">
                {selectedExternalProfile
                  ? `Dispatches to ${externalHost}${selectedExternalProfile.modelId ? ` using model ${selectedExternalProfile.modelId}` : ""}.`
                  : isBitMindSelected
                    ? "Dispatches through this server using your ephemeral BitMind API key."
                    : type === "image"
                      ? "Face check runs only when a face is detected."
                      : type === "video"
                        ? "Audio check is skipped if the video has no sound."
                        : effectiveSelection === "zerotrue"
                          ? "Clips shorter than 0.5 s are rejected; evaluated via ZeroTrue API."
                          : "Clips shorter than 0.5 s are rejected."}
              </p>
            </div>
            <div className="analyser-benefit">
              <span className="label">Output</span>
              <span className="analyser-benefit__value">
                {selectedExternalProfile
                  ? type === "video" && selectedExternalProfile.requestConfig.videoMode === "extracted_frames"
                    ? "Timeline over extracted frames"
                    : "External verdict & confidence"
                  : isBitMindSelected
                    ? "External verdict & confidence"
                    : type === "image"
                      ? "Score per check"
                      : type === "audio"
                        ? effectiveSelection === "zerotrue"
                          ? "Overall cloud score"
                          : "Timeline per 4 s window"
                        : `Timeline over ${VIDEO_FRAMES} frames`}
              </span>
              <p className="note">
                {selectedExternalProfile
                  ? "Normalized from your profile's JSON response mapping paths."
                  : isBitMindSelected
                    ? "Normalized from BitMind Oracle's response verdict and confidence."
                    : aggregationText(features?.aggregation).sentence}
              </p>
            </div>
            <div className="analyser-benefit">
              <span className="label">Speed</span>
              <span className="analyser-benefit__value">
                {selectedExternalProfile
                  ? type === "video" && selectedExternalProfile.requestConfig.videoMode === "extracted_frames"
                    ? "Browser frame sampling"
                    : "Direct API request"
                  : isBitMindSelected
                    ? type === "video"
                      ? "Background job"
                      : "Direct proxy request"
                    : spec.mode === "job"
                      ? "Background job"
                      : "Seconds"}
              </span>
              <p className="note">
                {selectedExternalProfile
                  ? "Sent directly from this browser; credentials never hit our server."
                  : isBitMindSelected && type === "video"
                    ? "Video uploads and runs in the background while this page polls for completion."
                    : isBitMindSelected
                      ? "Returned in a single request; API key is discarded after the scan."
                      : spec.mode === "job"
                        ? "Video runs on the server while this page polls for progress."
                        : "Returned in a single request."}
              </p>
            </div>
          </div>
        </div>

        {typeof children === "function" ? children(workbench) : <>{children}{workbench}</>}
      </div>
    </section>
  );
}
