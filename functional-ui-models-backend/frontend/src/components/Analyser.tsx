import { KeyboardEvent, ReactNode, useEffect, useRef, useState } from "react";
import type { JobStatus, MediaType, ModelInfo } from "../api/client";
import { MEDIA, MODELS, VIDEO_FRAMES } from "../config/models";
import type { BackendState } from "../hooks/useModels";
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
  const [audioProvider, setAudioProvider] = useState<"local" | "zerotrue">("local");
  const [zeroTrueKey, setZeroTrueKey] = useState("");
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const busy = phase.stage !== "idle";
  const spec = MEDIA[type];
  const Icon = MEDIA_ICON[type];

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
    if (!f) return;
    const problem = validate(type, f);
    if (problem) {
      setFile(null);
      setLocalError(problem);
      return;
    }
    setFile(f);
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
                      {type === "audio" && audioProvider === "zerotrue" && phase.stage === "analysing"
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
                <div className="provider-bar">
                  <span>
                    External AI provider:{" "}
                    <strong>{isExternalConfigured ? externalConfig?.name || "Configured" : "Not configured"}</strong>
                  </span>
                  <button
                    type="button"
                    className="mml-btn mml-btn--ghost mml-btn--sm"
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
                    onChange={(event) => setAudioProvider(event.target.value as "local" | "zerotrue")}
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
                    isExternalBusy ||
                    (type === "audio" && audioProvider === "zerotrue" && !zeroTrueKey.trim())
                  }
                  onClick={() =>
                    file &&
                    (type === "audio" && audioProvider === "zerotrue"
                      ? onZeroTrueSubmit(file, zeroTrueKey.trim())
                      : onSubmit(type, file))
                  }
                >
                  <SendIcon width={17} height={17} />
                  <span>
                    {busy
                      ? "Analysing"
                      : type === "audio" && audioProvider === "zerotrue"
                        ? "Analyse with ZeroTrue"
                        : "Analyse"}
                  </span>
                </button>

                {type === "image" && (
                  <button
                    type="button"
                    className="mml-btn mml-btn--secondary"
                    disabled={!file || busy || isExternalBusy}
                    onClick={() => {
                      if (!file) return;
                      if (!isExternalConfigured) {
                        onOpenExternalSettings?.(
                          "Please configure your external API endpoint and credentials before analyzing."
                        );
                      } else {
                        onExternalSubmit?.(file);
                      }
                    }}
                  >
                    <span>{isExternalBusy ? "Analysing externally" : "Analyse with External API"}</span>
                  </button>
                )}
              </div>
            </div>

            <aside className="analyser-aside">
              {type === "audio" && audioProvider === "zerotrue" ? (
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
