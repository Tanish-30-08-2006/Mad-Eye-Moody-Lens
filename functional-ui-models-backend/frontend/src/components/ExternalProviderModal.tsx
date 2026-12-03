import { useEffect, useState } from "react";
import {
  AuthType,
  createDefaultProfile,
  ExternalModality,
  ExternalModelProfile,
  ExternalModelProfileInput,
  MediaTransport,
  testExternalProfile,
  validateExternalProfile,
  VideoExternalMode,
} from "../services/externalProvider";
import { ChevronDownIcon, CloseIcon } from "./Icons";
import { Tag } from "./ui";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  profiles: ExternalModelProfile[];
  initialModality?: ExternalModality;
  onSaveProfile: (profile: ExternalModelProfileInput) => ExternalModelProfile;
  onDeleteProfile: (profileId: string) => void;
  onToggleProfile: (profileId: string, enabled: boolean) => void;
  invitationMessage?: string | null;
}

const MODALITY_LABELS: Record<ExternalModality, string> = {
  image: "Image",
  audio: "Audio",
  video: "Video",
};

function profileToFormInput(profile: ExternalModelProfile) {
  return {
    id: profile.id,
    name: profile.name,
    providerName: profile.providerName,
    modality: profile.modality,
    endpoint: profile.endpoint,
    authType: profile.authType,
    apiKey: profile.apiKey,
    authHeaderName: profile.authHeaderName,
    additionalHeadersText: JSON.stringify(profile.additionalHeaders || {}, null, 2),
    modelId: profile.modelId,
    enabled: profile.enabled,
    verified: profile.verified,
    rememberKey: profile.rememberKey,
    transport: profile.requestConfig.transport,
    mediaField: profile.requestConfig.mediaField,
    modelField: profile.requestConfig.modelField,
    modelHeaderName: profile.requestConfig.modelHeaderName,
    videoMode: profile.requestConfig.videoMode,
    isAIPath: profile.responseMapping.isAIPath,
    labelPath: profile.responseMapping.labelPath,
    confidencePath: profile.responseMapping.confidencePath,
    similarityPath: profile.responseMapping.similarityPath,
    explanationPath: profile.responseMapping.explanationPath,
    modelPath: profile.responseMapping.modelPath,
    framesPath: profile.responseMapping.framesPath,
    aiLabels: profile.responseMapping.aiLabels,
    realLabels: profile.responseMapping.realLabels,
  };
}

type FormState = ReturnType<typeof profileToFormInput>;

export function ExternalProviderModal({
  isOpen,
  onClose,
  profiles,
  initialModality = "image",
  onSaveProfile,
  onDeleteProfile,
  onToggleProfile,
  invitationMessage,
}: Props) {
  const [filterModality, setFilterModality] = useState<ExternalModality | "all">(initialModality);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(() => profileToFormInput(createDefaultProfile(initialModality)));
  const [showKey, setShowKey] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const targetModality = initialModality;
      setFilterModality(targetModality);
      const firstMatch = profiles.find((p) => p.modality === targetModality);
      if (firstMatch) {
        setEditingId(firstMatch.id);
        setForm(profileToFormInput(firstMatch));
      } else {
        setEditingId(null);
        setForm(profileToFormInput(createDefaultProfile(targetModality)));
      }
      setError(null);
      setTestResult(null);
      setStatusNote(null);
      setShowKey(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialModality]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const CONNECTION_FIELDS = new Set<keyof FormState>([
    "modality",
    "endpoint",
    "authType",
    "apiKey",
    "authHeaderName",
    "additionalHeadersText",
    "modelId",
    "transport",
    "mediaField",
    "modelField",
    "modelHeaderName",
    "videoMode",
  ]);

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({
      ...prev,
      [key]: value,
      ...(CONNECTION_FIELDS.has(key) ? { verified: false } : {}),
    }));
    setError(null);
    setTestResult(null);
    setStatusNote(null);
  };

  const handleStartNew = (modality: ExternalModality = filterModality === "all" ? initialModality : filterModality) => {
    const fresh = createDefaultProfile(modality);
    setEditingId(null);
    setForm(profileToFormInput(fresh));
    setError(null);
    setTestResult(null);
    setStatusNote(null);
    setShowKey(false);
  };

  const handleSelectEdit = (profile: ExternalModelProfile) => {
    setEditingId(profile.id);
    setForm(profileToFormInput(profile));
    setError(null);
    setTestResult(null);
    setStatusNote(null);
    setShowKey(false);
  };

  const buildProfileInput = (): ExternalModelProfileInput => ({
    ...(editingId ? { id: editingId } : {}),
    name: form.name,
    providerName: form.providerName,
    modality: form.modality,
    endpoint: form.endpoint,
    authType: form.authType,
    apiKey: form.apiKey,
    authHeaderName: form.authHeaderName,
    additionalHeaders: form.additionalHeadersText,
    modelId: form.modelId,
    enabled: form.enabled,
    verified: form.verified,
    rememberKey: form.rememberKey,
    requestConfig: {
      transport: form.transport,
      mediaField: form.mediaField,
      modelField: form.modelField,
      modelHeaderName: form.modelHeaderName,
      videoMode: form.videoMode,
    },
    responseMapping: {
      isAIPath: form.isAIPath,
      labelPath: form.labelPath,
      confidencePath: form.confidencePath,
      similarityPath: form.similarityPath,
      explanationPath: form.explanationPath,
      modelPath: form.modelPath,
      framesPath: form.framesPath,
      aiLabels: form.aiLabels,
      realLabels: form.realLabels,
    },
  });

  const handleTest = async () => {
    setError(null);
    setTestResult(null);
    setTesting(true);
    try {
      const validated = validateExternalProfile(buildProfileInput());
      const res = await testExternalProfile(validated);
      setForm((prev) => ({ ...prev, verified: true }));
      if (editingId) {
        onSaveProfile({ ...buildProfileInput(), verified: true });
      }
      setTestResult({ ok: true, message: res.message });
    } catch (e) {
      setForm((prev) => ({ ...prev, verified: false }));
      setTestResult({
        ok: false,
        message: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = () => {
    setError(null);
    try {
      const saved = onSaveProfile(buildProfileInput());
      setEditingId(saved.id);
      setForm(profileToFormInput(saved));
      setStatusNote(`Saved '${saved.name}' (${MODALITY_LABELS[saved.modality]}).`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleDelete = (profile: ExternalModelProfile) => {
    if (!window.confirm(`Delete external model '${profile.name}' (${profile.providerName})?`)) return;
    onDeleteProfile(profile.id);
    if (editingId === profile.id) {
      handleStartNew(profile.modality);
    }
    setStatusNote(`Deleted '${profile.name}'.`);
  };

  const visibleProfiles =
    filterModality === "all" ? profiles : profiles.filter((p) => p.modality === filterModality);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="modal-card" style={{ maxWidth: 860 }}>
        <header className="modal-card__head">
          <div>
            <h3 id="modal-title" className="modal-card__title">
              External AI Models &amp; Providers
            </h3>
            <p className="note" style={{ marginTop: 4 }}>
              Configure multiple image, audio, or video models. <strong>API keys remain in this browser</strong> and are
              never sent through our backend.
            </p>
          </div>
          <button type="button" className="modal-card__close" onClick={onClose} aria-label="Close modal">
            <CloseIcon width={18} height={18} />
          </button>
        </header>

        <div className="modal-card__body">
          {invitationMessage && (
            <div className="mml-alert" role="status">
              <strong>Note:</strong> {invitationMessage}
            </div>
          )}

          {/* Configured Model List */}
          <div style={{ display: "grid", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }} role="tablist" aria-label="Filter models by modality">
                {(["all", "image", "audio", "video"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="tab"
                    aria-selected={filterModality === m}
                    className={`mml-btn mml-btn--sm ${filterModality === m ? "mml-btn--primary" : "mml-btn--ghost"}`}
                    onClick={() => setFilterModality(m)}
                  >
                    {m === "all" ? `All (${profiles.length})` : `${MODALITY_LABELS[m]} (${profiles.filter((p) => p.modality === m).length})`}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="mml-btn mml-btn--secondary mml-btn--sm"
                onClick={() => handleStartNew(filterModality === "all" ? initialModality : filterModality)}
              >
                + Add new model
              </button>
            </div>

            {visibleProfiles.length === 0 ? (
              <p className="note" style={{ padding: "10px 12px", border: "1px dashed var(--hairline)", borderRadius: 8 }}>
                No external {filterModality === "all" ? "" : `${MODALITY_LABELS[filterModality].toLowerCase()} `}models configured yet. Fill in the form below to add one.
              </p>
            ) : (
              <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8, maxHeight: 200, overflowY: "auto" }}>
                {visibleProfiles.map((p) => {
                  let host = p.endpoint;
                  try {
                    host = new URL(p.endpoint).hostname;
                  } catch {
                    // keep fallback
                  }
                  const isEditing = editingId === p.id;
                  return (
                    <li
                      key={p.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 10,
                        padding: "10px 12px",
                        border: isEditing ? "1.5px solid var(--ink)" : "1px solid var(--hairline)",
                        borderRadius: 8,
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                          <strong>{p.name}</strong>
                          <Tag>{MODALITY_LABELS[p.modality]}</Tag>
                          {p.verified && <Tag accent>Verified</Tag>}
                          {!p.enabled && <Tag>Disabled</Tag>}
                        </div>
                        <div className="note mono" style={{ fontSize: 12, marginTop: 2 }}>
                          {p.providerName} · {host}
                          {p.modelId ? ` · model: ${p.modelId}` : ""}
                        </div>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                        <label style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12, cursor: "pointer" }}>
                          <input
                            type="checkbox"
                            checked={p.enabled}
                            onChange={(e) => onToggleProfile(p.id, e.target.checked)}
                            aria-label={`Enable ${p.name}`}
                          />
                          <span>Enabled</span>
                        </label>
                        <button type="button" className="mml-btn mml-btn--ghost mml-btn--sm" onClick={() => handleSelectEdit(p)}>
                          Edit
                        </button>
                        <button
                          type="button"
                          className="mml-btn mml-btn--ghost mml-btn--sm"
                          style={{ color: "var(--fake)" }}
                          onClick={() => handleDelete(p)}
                        >
                          Delete
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <hr style={{ border: 0, borderTop: "1px solid var(--hairline)", margin: "4px 0" }} />

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <strong>{editingId ? `Editing: ${form.name || "External Model"}` : "Add New External Model"}</strong>
            {editingId && (
              <span className="note mono" style={{ fontSize: 12 }}>
                ID: {editingId}
              </span>
            )}
          </div>

          {error && (
            <div className="mml-alert mml-alert--error" role="alert">
              <strong>Configuration error:</strong> {error}
            </div>
          )}

          {statusNote && (
            <div className="mml-alert" role="status">
              <strong>Saved:</strong> {statusNote}
            </div>
          )}

          {testResult && (
            <div className={`mml-alert ${testResult.ok ? "" : "mml-alert--error"}`} role="status">
              <strong>{testResult.ok ? "Connection verified: " : "Connection failed: "}</strong>
              {testResult.message}
            </div>
          )}

          <div className="form-row">
            <div className="form-group">
              <label className="label" htmlFor="prov-modality">
                Modality
              </label>
              <select
                id="prov-modality"
                className="form-input"
                value={form.modality}
                onChange={(e) => {
                  const nextMod = e.target.value as ExternalModality;
                  const nextDefaultField = nextMod === "audio" ? "audio" : nextMod === "video" ? "video" : "file";
                  setForm((prev) => ({
                    ...prev,
                    modality: nextMod,
                    verified: false,
                    mediaField:
                      prev.mediaField === "file" || prev.mediaField === "audio" || prev.mediaField === "video"
                        ? nextDefaultField
                        : prev.mediaField,
                  }));
                  setError(null);
                  setTestResult(null);
                }}
              >
                <option value="image">Image Detection</option>
                <option value="audio">Audio Detection</option>
                <option value="video">Video Detection</option>
              </select>
            </div>

            <div className="form-group">
              <label className="label" htmlFor="prov-provider-name">
                Provider Name
              </label>
              <input
                id="prov-provider-name"
                className="form-input"
                type="text"
                placeholder="e.g. BitMind, HuggingFace, Custom"
                value={form.providerName}
                onChange={(e) => setField("providerName", e.target.value)}
              />
            </div>

            <div className="form-group">
              <label className="label" htmlFor="prov-name">
                Model Display Name
              </label>
              <input
                id="prov-name"
                className="form-input"
                type="text"
                placeholder="e.g. BitMind SDXL v2 or VoiceGuard"
                value={form.name}
                onChange={(e) => setField("name", e.target.value)}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="label" htmlFor="prov-endpoint">
              API Endpoint URL (HTTPS)
            </label>
            <input
              id="prov-endpoint"
              className="form-input"
              type="url"
              placeholder="https://api.your-provider.com/v1/detect"
              value={form.endpoint}
              onChange={(e) => setField("endpoint", e.target.value)}
            />
            <span className="form-help">
              Must be an absolute HTTPS URL (or HTTP localhost for local development). Do not put API keys in query parameters.
            </span>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="label" htmlFor="prov-auth">
                Authentication Type
              </label>
              <select
                id="prov-auth"
                className="form-input"
                value={form.authType}
                onChange={(e) => setField("authType", e.target.value as AuthType)}
              >
                <option value="bearer">Bearer Token (Authorization: Bearer ...)</option>
                <option value="header">Custom API-Key Header</option>
                <option value="none">No Authentication (Public API)</option>
              </select>
            </div>

            {form.authType === "header" && (
              <div className="form-group">
                <label className="label" htmlFor="prov-auth-header">
                  Header Name
                </label>
                <input
                  id="prov-auth-header"
                  className="form-input"
                  type="text"
                  placeholder="x-api-key"
                  value={form.authHeaderName}
                  onChange={(e) => setField("authHeaderName", e.target.value)}
                />
              </div>
            )}
          </div>

          {form.authType !== "none" && (
            <div className="form-group">
              <label className="label" htmlFor="prov-key">
                API Key / Token
              </label>
              <div className="input-with-button">
                <input
                  id="prov-key"
                  className="form-input mono"
                  type={showKey ? "text" : "password"}
                  placeholder="Enter your provider API key"
                  value={form.apiKey}
                  onChange={(e) => setField("apiKey", e.target.value)}
                  autoComplete="off"
                  spellCheck={false}
                />
                <button
                  type="button"
                  className="mml-btn mml-btn--ghost mml-btn--sm"
                  onClick={() => setShowKey(!showKey)}
                  aria-label={showKey ? "Hide API key" : "Show API key"}
                >
                  {showKey ? "Hide" : "Show"}
                </button>
              </div>
            </div>
          )}

          {form.modality === "video" && (
            <div className="form-group">
              <label className="label" htmlFor="prov-video-mode">
                External Video Submission Mode
              </label>
              <select
                id="prov-video-mode"
                className="form-input"
                value={form.videoMode}
                onChange={(e) => setField("videoMode", e.target.value as VideoExternalMode)}
              >
                <option value="direct_video">Direct whole-video upload (video endpoints)</option>
                <option value="extracted_frames">Explicit frame extraction (send keyframes to frame/image endpoint)</option>
              </select>
              <span className="form-help">
                Direct mode uploads the video file itself; Extracted Frames samples keyframes with timestamps in the browser.
              </span>
            </div>
          )}

          <div>
            <button
              type="button"
              className="accordion-toggle"
              onClick={() => setAdvancedOpen(!advancedOpen)}
              aria-expanded={advancedOpen}
            >
              <ChevronDownIcon
                width={16}
                height={16}
                style={{
                  transform: advancedOpen ? "rotate(180deg)" : "rotate(0deg)",
                  transition: "transform var(--t-fast) var(--ease)",
                }}
              />
              <span>Payload Format, Model ID &amp; Response Mapping</span>
            </button>

            {advancedOpen && (
              <div className="accordion-content">
                <div className="form-row">
                  <div className="form-group">
                    <label className="label" htmlFor="prov-transport">
                      Request Transport Format
                    </label>
                    <select
                      id="prov-transport"
                      className="form-input"
                      value={form.transport}
                      onChange={(e) => setField("transport", e.target.value as MediaTransport)}
                    >
                      <option value="multipart">Multipart Form-Data (Recommended)</option>
                      <option value="base64_json">Base64 Data URI in JSON</option>
                      <option value="binary">Raw Binary Media Stream</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="label" htmlFor="prov-imgfield">
                      Media Field Name
                    </label>
                    <input
                      id="prov-imgfield"
                      className="form-input"
                      type="text"
                      placeholder="file, image, audio, or video"
                      value={form.mediaField}
                      onChange={(e) => setField("mediaField", e.target.value)}
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="label" htmlFor="prov-model">
                      Model ID (Optional)
                    </label>
                    <input
                      id="prov-model"
                      className="form-input"
                      type="text"
                      placeholder="e.g. Organika/sdxl-detector or bitmind-v1"
                      value={form.modelId}
                      onChange={(e) => setField("modelId", e.target.value)}
                    />
                  </div>

                  <div className="form-group">
                    <label className="label" htmlFor="prov-modelfield">
                      Model Field Name
                    </label>
                    <input
                      id="prov-modelfield"
                      className="form-input"
                      type="text"
                      placeholder="model"
                      value={form.modelField}
                      onChange={(e) => setField("modelField", e.target.value)}
                    />
                  </div>
                </div>

                {form.transport === "binary" && (
                  <div className="form-group">
                    <label className="label" htmlFor="prov-modelheader">
                      Model Header (Raw Binary Only)
                    </label>
                    <input
                      id="prov-modelheader"
                      className="form-input mono"
                      type="text"
                      placeholder="X-Model-ID"
                      value={form.modelHeaderName}
                      onChange={(e) => setField("modelHeaderName", e.target.value)}
                    />
                  </div>
                )}

                <div className="form-row">
                  <div className="form-group">
                    <label className="label" htmlFor="path-isai">
                      Boolean AI Path (JSON)
                    </label>
                    <input
                      id="path-isai"
                      className="form-input mono"
                      type="text"
                      placeholder="isAI or data.is_fake"
                      value={form.isAIPath}
                      onChange={(e) => setField("isAIPath", e.target.value)}
                    />
                  </div>

                  <div className="form-group">
                    <label className="label" htmlFor="path-label">
                      Label Path (JSON)
                    </label>
                    <input
                      id="path-label"
                      className="form-input mono"
                      type="text"
                      placeholder="label or predictions.0.label"
                      value={form.labelPath}
                      onChange={(e) => setField("labelPath", e.target.value)}
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="label" htmlFor="labels-ai">
                      AI-indicating Labels
                    </label>
                    <input
                      id="labels-ai"
                      className="form-input"
                      type="text"
                      placeholder="fake, ai, synthetic"
                      value={form.aiLabels}
                      onChange={(e) => setField("aiLabels", e.target.value)}
                    />
                  </div>

                  <div className="form-group">
                    <label className="label" htmlFor="labels-real">
                      Authentic-indicating Labels
                    </label>
                    <input
                      id="labels-real"
                      className="form-input"
                      type="text"
                      placeholder="real, human, genuine"
                      value={form.realLabels}
                      onChange={(e) => setField("realLabels", e.target.value)}
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="label" htmlFor="path-conf">
                      Confidence Path (JSON)
                    </label>
                    <input
                      id="path-conf"
                      className="form-input mono"
                      type="text"
                      placeholder="confidence or score"
                      value={form.confidencePath}
                      onChange={(e) => setField("confidencePath", e.target.value)}
                    />
                  </div>

                  <div className="form-group">
                    <label className="label" htmlFor="path-exp">
                      Explanation Path (JSON)
                    </label>
                    <input
                      id="path-exp"
                      className="form-input mono"
                      type="text"
                      placeholder="explanation or reasoning"
                      value={form.explanationPath}
                      onChange={(e) => setField("explanationPath", e.target.value)}
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="label" htmlFor="path-sim">
                      Similarity Path (Optional)
                    </label>
                    <input
                      id="path-sim"
                      className="form-input mono"
                      type="text"
                      placeholder="similarity"
                      value={form.similarityPath}
                      onChange={(e) => setField("similarityPath", e.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label className="label" htmlFor="path-model">
                      Response Model Path (Optional)
                    </label>
                    <input
                      id="path-model"
                      className="form-input mono"
                      type="text"
                      placeholder="model"
                      value={form.modelPath}
                      onChange={(e) => setField("modelPath", e.target.value)}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="label" htmlFor="extra-headers">
                    Additional Request Headers (JSON)
                  </label>
                  <textarea
                    id="extra-headers"
                    className="form-input mono"
                    rows={2}
                    placeholder='{"X-Client-ID": "custom-app"}'
                    value={form.additionalHeadersText}
                    onChange={(e) => setField("additionalHeadersText", e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="form-group">
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={Boolean(form.rememberKey)}
                onChange={(e) => setField("rememberKey", e.target.checked)}
              />
              <span>Remember this model and API key in this browser (localStorage)</span>
            </label>
            <span className="form-help">
              If unchecked, this model and its credentials persist only in this tab session and clear when closed.
            </span>
          </div>
        </div>

        <footer className="modal-card__foot">
          <button
            type="button"
            className="mml-btn mml-btn--ghost mml-btn--sm"
            onClick={handleTest}
            disabled={testing || !form.endpoint}
          >
            {testing ? "Testing..." : "Test connection"}
          </button>

          <div style={{ marginLeft: "auto", display: "flex", gap: 10 }}>
            <button type="button" className="mml-btn mml-btn--secondary mml-btn--sm" onClick={onClose}>
              Done
            </button>
            <button type="button" className="mml-btn mml-btn--primary mml-btn--sm" onClick={handleSave}>
              {editingId ? "Update model" : "Save new model"}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
