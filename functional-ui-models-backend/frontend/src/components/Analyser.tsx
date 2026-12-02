import { KeyboardEvent, ReactNode, useEffect, useRef, useState } from "react";
import type { JobStatus, MediaType, ModelInfo } from "../api/client";
import { MEDIA, MODELS, VIDEO_FRAMES } from "../config/models";
import type { BackendState } from "../hooks/useModels";
import { validateBitMindApiKey } from "../services/bitmind";
import type { ExternalProviderConfig } from "../services/externalProvider";
import { MEDIA_ICON, SendIcon } from "./Icons";
import { ScanLine } from "./ScanLine";
import { Disclosure, Dropzone, SectionHeader, Tag } from "./ui";

export type Phase =
  | { stage: "idle" }
  | { stage: "uploading"; fraction: number }
  | { stage: "analysing" }
  | { stage: "job"; job: JobStatus | null };

interface Props {
  phase: Phase;
  error: string | null;
  byKey: (key: string) => ModelInfo | undefined;
  backendState?: BackendState;
  onSubmit: (type: MediaType, file: File) => void;
  onZeroTrueSubmit: (file: File, apiKey: string) => void;
  onBitMindSubmit: (type: MediaType, file: File, apiKey: string) => void;
  onClearError?: () => void;
  externalConfig?: ExternalProviderConfig;
  isExternalConfigured?: boolean;
  onExternalSubmit?: (file: File) => void;
  onOpenExternalSettings?: (invitation?: string) => void;
  isExternalBusy?: boolean;
  /** Result card, rendered under the analyser. */
  children?: ReactNode;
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
    case "uploading":
      return `Uploading · ${Math.round(phase.fraction * 100)}%`;
    case "analysing":
      return type === "image"
        ? "Running SDXL detector and face check"
        : "Scoring 4-second windows with the speech model";
    case "job": {
      const j = phase.job;
      if (!j || j.status === "queued") return "Queued · waiting for a worker";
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

export function Analyser({
  phase,
  error,
  byKey,
  backendState,
  onSubmit,
  onZeroTrueSubmit,
  onBitMindSubmit,
  onClearError,
  externalConfig,
  isExternalConfigured = false,
  onExternalSubmit,
  onOpenExternalSettings,
  isExternalBusy = false,
  children,
}: Props) {
  const [type, setType] = useState<MediaType>("image");
  const [file, setFile] = useState<File | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [imageProvider, setImageProvider] = useState<"local" | "bitmind" | "custom">("local");
  const [videoProvider, setVideoProvider] = useState<"local" | "bitmind">("local");
  const [audioProvider, setAudioProvider] = useState<"local" | "zerotrue">("local");
  const [bitMindKey, setBitMindKey] = useState("");
  const [showBitMindKey, setShowBitMindKey] = useState(false);
  const [zeroTrueKey, setZeroTrueKey] = useState("");
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const busy = phase.stage !== "idle" || isExternalBusy;
  const spec = MEDIA[type];
  const Icon = MEDIA_ICON[type];
  const isBitMindSelected =
    (type === "image" && imageProvider === "bitmind") ||
    (type === "video" && videoProvider === "bitmind");

  useEffect(() => {
    if (!file) {
      setUrl(null);
      return;
    }
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);

  const switchType = (t: MediaType) => {
    if (busy) return;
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
    const problem = validate(type, f);
    if (problem) {
      setFile(null);
      setLocalError(problem);
      return;
    }
    setFile(f);
  };

  const handlePrimaryAnalyze = () => {
    if (!file || busy) return;
    setLocalError(null);
    onClearError?.();

    if (isBitMindSelected) {
      try {
        const validKey = validateBitMindApiKey(bitMindKey);
        onBitMindSubmit(type, file, validKey);
      } catch (err) {
        setLocalError(err instanceof Error ? err.message : String(err));
      }
      return;
    }

    if (type === "image" && imageProvider === "custom") {
      if (!isExternalConfigured) {
        onOpenExternalSettings?.(
          "Please configure your external API endpoint and credentials before analyzing."
        );
      } else {
        onExternalSubmit?.(file);
      }
      return;
    }

    if (type === "audio" && audioProvider === "zerotrue") {
      onZeroTrueSubmit(file, zeroTrueKey.trim());
      return;
    }

    onSubmit(type, file);
  };

  const shownError = localError ?? error;
  const progressValue =
    phase.stage === "uploading" ? phase.fraction : phase.stage === "job" ? phase.job?.progress ?? 0 : undefined;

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
                    {type === "audio" && <audio src={url} controls preload="metadata" />}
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

              {shownError && (
                <div className="mml-alert mml-alert--error" role="alert">
                  <strong>Could not analyse.</strong> {shownError}
                </div>
              )}

              {!shownError && backendState === "offline" && (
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
                      {isExternalBusy
                        ? "Analysing with External API"
                        : isBitMindSelected && phase.stage === "analysing"
                          ? "Analysing with BitMind"
                          : type === "audio" && audioProvider === "zerotrue" && phase.stage === "analysing"
                            ? "Analysing with ZeroTrue"
                            : statusText(phase, type)}
                    </span>
                    {typeof progressValue === "number" && (
                      <span className="mono">{Math.round(progressValue * 100)}%</span>
                    )}
                  </div>
                  <ScanLine running value={progressValue} label="Analysis progress" />
                </div>
              )}

              {type === "image" && (
                <div className="form-group">
                  <label className="label" htmlFor="image-provider">
                    Image detection
                  </label>
                  <select
                    id="image-provider"
                    className="form-input"
                    value={imageProvider}
                    disabled={busy}
                    onChange={(event) => {
                      const next = event.target.value as "local" | "bitmind" | "custom";
                      setImageProvider(next);
                      if (next !== "bitmind") setShowBitMindKey(false);
                      setLocalError(null);
                      onClearError?.();
                    }}
                  >
                    <option value="local">Local models (SDXL + Face)</option>
                    <option value="bitmind">BitMind API Key</option>
                    <option value="custom">Custom External API (manual config)</option>
                  </select>
                </div>
              )}

              {type === "video" && (
                <div className="form-group">
                  <label className="label" htmlFor="video-provider">
                    Video detection
                  </label>
                  <select
                    id="video-provider"
                    className="form-input"
                    value={videoProvider}
                    disabled={busy}
                    onChange={(event) => {
                      const next = event.target.value as "local" | "bitmind";
                      setVideoProvider(next);
                      if (next !== "bitmind") setShowBitMindKey(false);
                      setLocalError(null);
                      onClearError?.();
                    }}
                  >
                    <option value="local">Local models (EfficientNet + Speech)</option>
                    <option value="bitmind">BitMind API Key</option>
                  </select>
                </div>
              )}

              {isBitMindSelected && (
                <div className="form-group">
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

              {type === "image" && imageProvider === "custom" && (
                <div className="provider-bar">
                  <span>
                    External AI provider:{" "}
                    <strong>{isExternalConfigured ? externalConfig?.name || "Configured" : "Not configured"}</strong>
                  </span>
                  <button
                    type="button"
                    className="mml-btn mml-btn--ghost mml-btn--sm"
                    disabled={busy}
                    onClick={() => onOpenExternalSettings?.()}
                  >
                    {isExternalConfigured ? "Provider settings" : "Configure provider"}
                  </button>
                </div>
              )}

              {type === "audio" && (
                <div className="form-group">
                  <label className="label" htmlFor="audio-provider">
                    Audio detection
                  </label>
                  <select
                    id="audio-provider"
                    className="form-input"
                    value={audioProvider}
                    disabled={busy}
                    onChange={(event) => {
                      setAudioProvider(event.target.value as "local" | "zerotrue");
                      setLocalError(null);
                      onClearError?.();
                    }}
                  >
                    <option value="local">Local model</option>
                    <option value="zerotrue">ZeroTrue cloud API</option>
                  </select>
                  {audioProvider === "zerotrue" && (
                    <>
                      <label className="label" htmlFor="zerotrue-audio-key" style={{ marginTop: 8 }}>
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
                    </>
                  )}
                </div>
              )}

              <div className="analyser-actions">
                <button
                  type="button"
                  className="mml-btn mml-btn--pill"
                  disabled={
                    !file ||
                    busy ||
                    (type === "audio" && audioProvider === "zerotrue" && !zeroTrueKey.trim())
                  }
                  onClick={handlePrimaryAnalyze}
                >
                  <SendIcon width={17} height={17} />
                  <span>
                    {busy
                      ? "Analysing"
                      : isBitMindSelected
                        ? "Analyse with BitMind"
                        : type === "image" && imageProvider === "custom"
                          ? "Analyse with External API"
                          : type === "audio" && audioProvider === "zerotrue"
                            ? "Analyse with ZeroTrue"
                            : "Analyse"}
                  </span>
                </button>
              </div>
            </div>

            <aside className="analyser-aside">
              {isBitMindSelected ? (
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
              ) : type === "image" && imageProvider === "custom" ? (
                <div className="mml-card">
                  <span className="label">Selected provider</span>
                  <div className="pipeline-list__name" style={{ marginTop: 10 }}>
                    {isExternalConfigured ? externalConfig?.name || "Custom AI Provider" : "Custom REST API"}
                  </div>
                  <p className="note" style={{ marginTop: 8 }}>
                    Sends your image directly from the browser using your configured custom REST endpoint and headers.
                  </p>
                </div>
              ) : type === "audio" && audioProvider === "zerotrue" ? (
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
        </div>

        {children}
      </div>
    </section>
  );
}
