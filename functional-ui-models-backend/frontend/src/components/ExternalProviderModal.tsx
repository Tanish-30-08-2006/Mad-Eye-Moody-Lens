import { useEffect, useState } from "react";
import {
  AuthType,
  ExternalProviderConfig,
  ImageTransport,
  testExternalProvider,
} from "../services/externalProvider";
import { ChevronDownIcon, CloseIcon } from "./Icons";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  config: ExternalProviderConfig;
  onSave: (config: ExternalProviderConfig) => void;
  onClear: () => void;
  invitationMessage?: string | null;
}

export function ExternalProviderModal({
  isOpen,
  onClose,
  config,
  onSave,
  onClear,
  invitationMessage,
}: Props) {
  const [form, setForm] = useState<ExternalProviderConfig>(config);
  const [showKey, setShowKey] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setForm(config);
      setError(null);
      setTestResult(null);
      setShowKey(false);
    }
  }, [isOpen, config]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleChange = <K extends keyof ExternalProviderConfig>(
    key: K,
    value: ExternalProviderConfig[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setError(null);
    setTestResult(null);
  };

  const handleTest = async () => {
    setError(null);
    setTestResult(null);
    setTesting(true);
    try {
      const res = await testExternalProvider(form);
      setTestResult({ ok: true, message: res.message });
    } catch (e) {
      setTestResult({
        ok: false,
        message: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = () => {
    try {
      onSave(form);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleClear = () => {
    if (window.confirm("Remove your external provider credentials and reset settings?")) {
      onClear();
      onClose();
    }
  };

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
      <div className="modal-card">
        <header className="modal-card__head">
          <div>
            <h3 id="modal-title" className="modal-card__title">
              External AI Provider
            </h3>
            <p className="note" style={{ marginTop: 4 }}>
              <strong>Your API key remains in this browser</strong> and is never sent to our backend.
            </p>
          </div>
          <button
            type="button"
            className="modal-card__close"
            onClick={onClose}
            aria-label="Close modal"
          >
            <CloseIcon width={18} height={18} />
          </button>
        </header>

        <div className="modal-card__body">
          {invitationMessage && (
            <div className="mml-alert" role="status">
              <strong>Required:</strong> {invitationMessage}
            </div>
          )}

          {error && (
            <div className="mml-alert mml-alert--error" role="alert">
              <strong>Configuration error:</strong> {error}
            </div>
          )}

          {testResult && (
            <div className={`mml-alert ${testResult.ok ? "" : "mml-alert--error"}`} role="status">
              <strong>{testResult.ok ? "Connection verified: " : "Connection failed: "}</strong>
              {testResult.message}
            </div>
          )}

          <div className="form-group">
            <label className="label" htmlFor="prov-name">
              Provider Display Name
            </label>
            <input
              id="prov-name"
              className="form-input"
              type="text"
              placeholder="e.g. BitMind Oracle or Custom Detector"
              value={form.name}
              onChange={(e) => handleChange("name", e.target.value)}
            />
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
              onChange={(e) => handleChange("endpoint", e.target.value)}
            />
            <span className="form-help">
              Must be an absolute HTTPS URL (or HTTP localhost for local development).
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
                onChange={(e) => handleChange("authType", e.target.value as AuthType)}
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
                  onChange={(e) => handleChange("authHeaderName", e.target.value)}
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
                  onChange={(e) => handleChange("apiKey", e.target.value)}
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
              <span>Payload Format, Model &amp; Response Mapping</span>
            </button>

            {advancedOpen && (
              <div className="accordion-content">
                <div className="form-row">
                  <div className="form-group">
                    <label className="label" htmlFor="prov-transport">
                      Image Transport Format
                    </label>
                    <select
                      id="prov-transport"
                      className="form-input"
                      value={form.imageTransport}
                      onChange={(e) => handleChange("imageTransport", e.target.value as ImageTransport)}
                    >
                      <option value="multipart">Multipart Form-Data (Recommended)</option>
                      <option value="base64_json">Base64 Data URI in JSON</option>
                      <option value="binary">Raw Binary Image Stream</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="label" htmlFor="prov-imgfield">
                      Image Field Name
                    </label>
                    <input
                      id="prov-imgfield"
                      className="form-input"
                      type="text"
                      placeholder="file or image"
                      value={form.imageField}
                      onChange={(e) => handleChange("imageField", e.target.value)}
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
                      placeholder="e.g. bitmind-v1"
                      value={form.modelId}
                      onChange={(e) => handleChange("modelId", e.target.value)}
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
                      placeholder="model or X-Model-ID"
                      value={form.modelField}
                      onChange={(e) => handleChange("modelField", e.target.value)}
                    />
                  </div>
                </div>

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
                      onChange={(e) => handleChange("isAIPath", e.target.value)}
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
                      placeholder="label or prediction.label"
                      value={form.labelPath}
                      onChange={(e) => handleChange("labelPath", e.target.value)}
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
                      onChange={(e) => handleChange("aiLabels", e.target.value)}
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
                      onChange={(e) => handleChange("realLabels", e.target.value)}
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
                      onChange={(e) => handleChange("confidencePath", e.target.value)}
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
                      onChange={(e) => handleChange("explanationPath", e.target.value)}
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
                    value={form.additionalHeaders}
                    onChange={(e) => handleChange("additionalHeaders", e.target.value)}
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
                onChange={(e) => handleChange("rememberKey", e.target.checked)}
              />
              <span>Remember configuration in this browser (localStorage)</span>
            </label>
            <span className="form-help">
              If unchecked, credentials persist only in this session/tab and clear when the tab closes.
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

          {config.endpoint && (
            <button
              type="button"
              className="mml-btn mml-btn--ghost mml-btn--sm"
              onClick={handleClear}
              style={{ color: "var(--fake)" }}
            >
              Clear credentials
            </button>
          )}

          <div style={{ marginLeft: "auto", display: "flex", gap: 10 }}>
            <button type="button" className="mml-btn mml-btn--secondary mml-btn--sm" onClick={onClose}>
              Cancel
            </button>
            <button type="button" className="mml-btn mml-btn--primary mml-btn--sm" onClick={handleSave}>
              Save configuration
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
