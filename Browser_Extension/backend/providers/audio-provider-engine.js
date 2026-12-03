(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.AudioProviderEngine = api;
})(typeof globalThis !== "undefined" ? globalThis : self, function () {
  "use strict";

  const DEFAULT_CUSTOM_CONFIG = Object.freeze({
    name: "Custom Audio REST API",
    providerName: "Custom Audio REST API",
    endpoint: "",
    authType: "bearer",
    apiKey: "",
    authHeaderName: "x-api-key",
    additionalHeaders: "{}",
    audioTransport: "multipart", // "multipart", "base64_json", "binary"
    audioField: "audio",
    modelId: "",
    modelField: "model",
    modelHeaderName: "X-Model-ID",
    isAIPath: "isAI",
    labelPath: "label",
    confidencePath: "confidence",
    similarityPath: "similarity",
    explanationPath: "explanation",
    modelPath: "model",
    aiLabels: "fake, ai, ai-generated, deepfake, synthetic, spoof, clone",
    realLabels: "real, authentic, human, not-ai, not ai, genuine, bonafide, natural"
  });

  const TRANSPORTS = new Set(["multipart", "base64_json", "binary"]);
  const AUTH_TYPES = new Set(["none", "bearer", "header"]);
  const RESERVED_HEADERS = new Set(["authorization", "content-type", "content-length", "host", "origin", "connection", "cookie"]);
  const SENSITIVE_QUERY_KEYS = /^(?:api[_-]?key|key|token|access[_-]?token|secret|auth|authorization|bearer)$/i;

  function getPath(value, path) {
    if (!path || typeof path !== "string") return undefined;
    return path.split(".").filter(Boolean).reduce((current, key) => {
      if (current == null || typeof current !== "object") return undefined;
      return current[key];
    }, value);
  }

  function normalizeConfidence(value) {
    if (value === null || value === undefined || value === "" || typeof value === "boolean") return null;
    const number = Number(value);
    if (!Number.isFinite(number) || number < 0 || number > 100) return null;
    return number > 1 ? Number((number / 100).toFixed(4)) : Number(number.toFixed(4));
  }

  function labelsFrom(value) {
    return String(value || "")
      .split(",")
      .map(label => label.trim().toLowerCase())
      .filter(Boolean);
  }

  function verdictFor(isAI, confidence) {
    if (typeof isAI !== "boolean") return "unknown";
    if (confidence !== null && confidence < 0.58) return "uncertain";
    return isAI ? "likely_ai" : "likely_not_ai";
  }

  function validateCustomConfig(config) {
    const settings = { ...DEFAULT_CUSTOM_CONFIG, ...(config || {}) };
    if (!settings.endpoint || typeof settings.endpoint !== "string" || !settings.endpoint.trim()) {
      throw new Error("Enter the custom audio API endpoint URL.");
    }

    let endpoint;
    try { endpoint = new URL(settings.endpoint.trim()); }
    catch { throw new Error("The custom audio API endpoint must be a valid absolute URL."); }

    const localHost = ["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname.toLowerCase());
    if (endpoint.protocol !== "https:" && !(endpoint.protocol === "http:" && localHost)) {
      throw new Error("Use an HTTPS endpoint. HTTP is allowed only for localhost development servers.");
    }
    if (endpoint.username || endpoint.password) {
      throw new Error("Do not embed credentials in the endpoint URL; use authentication fields.");
    }
    if (endpoint.hash) throw new Error("The endpoint URL must not contain a fragment.");
    for (const param of endpoint.searchParams.keys()) {
      if (SENSITIVE_QUERY_KEYS.test(param)) {
        throw new Error(`Do not put API keys or tokens in URL parameters ('${param}').`);
      }
    }

    if (!AUTH_TYPES.has(settings.authType)) throw new Error("Choose a supported authentication method.");
    if (settings.authType !== "none" && !String(settings.apiKey || "").trim()) {
      throw new Error("Enter the API token or key for this audio provider.");
    }
    if (settings.authType === "header") {
      const headerName = String(settings.authHeaderName || "").trim();
      if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(headerName)) throw new Error("Enter a valid authentication header name.");
      if (RESERVED_HEADERS.has(headerName.toLowerCase())) throw new Error("That header cannot be used for API-key authentication.");
    }

    if (!TRANSPORTS.has(settings.audioTransport)) throw new Error("Choose a supported audio transport format.");
    if (!String(settings.audioField || "").trim() && settings.audioTransport !== "binary") {
      throw new Error("Enter the request audio field name.");
    }
    if (settings.audioTransport === "binary" && settings.modelId && settings.modelHeaderName) {
      const modelHeader = String(settings.modelHeaderName).trim();
      if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(modelHeader) || RESERVED_HEADERS.has(modelHeader.toLowerCase())) {
        throw new Error("Enter a valid non-reserved model header name.");
      }
    }
    if (settings.audioTransport !== "binary" && settings.modelId && settings.modelField && settings.audioField === settings.modelField) {
      throw new Error("The audio field and model field must be different.");
    }
    if (!String(settings.isAIPath || "").trim() && !String(settings.labelPath || "").trim()) {
      throw new Error("Configure at least one response mapping: a Boolean AI field or a label field.");
    }

    let extraHeaders;
    try {
      extraHeaders = typeof settings.additionalHeaders === "string"
        ? JSON.parse(settings.additionalHeaders || "{}")
        : (settings.additionalHeaders || {});
    } catch {
      throw new Error("Additional headers must be valid JSON.");
    }
    if (!extraHeaders || Array.isArray(extraHeaders) || typeof extraHeaders !== "object") {
      throw new Error("Additional headers must be a JSON object of header names and string values.");
    }
    for (const [name, value] of Object.entries(extraHeaders)) {
      if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(name) || typeof value !== "string" || /[\r\n]/.test(value)) {
        throw new Error("Additional headers must contain valid header names and string values.");
      }
      if (RESERVED_HEADERS.has(name.toLowerCase())) {
        throw new Error(`Do not set the reserved ${name} header in additional headers.`);
      }
      if (settings.authType === "header" && name.toLowerCase() === String(settings.authHeaderName).toLowerCase()) {
        throw new Error("The authentication header must not also be set in additional headers.");
      }
    }

    const cleanName = String(settings.name || settings.providerName || "Custom Audio REST API").trim().slice(0, 60) || "Custom Audio REST API";
    const cleanProviderName = String(settings.providerName || cleanName).trim().slice(0, 60) || cleanName;

    return {
      ...settings,
      name: cleanName,
      providerName: cleanProviderName,
      endpoint: endpoint.toString(),
      additionalHeaders: JSON.stringify(extraHeaders)
    };
  }

  function normalizeCustomResponse(raw, config) {
    const settings = { ...DEFAULT_CUSTOM_CONFIG, ...(config || {}) };
    const isAIValue = getPath(raw, settings.isAIPath);
    let isAI = typeof isAIValue === "boolean" ? isAIValue : null;
    let label = null;

    if (isAI === null && settings.labelPath) {
      const mappedLabel = getPath(raw, settings.labelPath);
      if (typeof mappedLabel === "string" || typeof mappedLabel === "number") {
        label = String(mappedLabel).trim().toLowerCase();
        if (labelsFrom(settings.aiLabels).includes(label)) isAI = true;
        else if (labelsFrom(settings.realLabels).includes(label)) isAI = false;
      }
    }

    const confidence = normalizeConfidence(getPath(raw, settings.confidencePath));
    const similarity = getPath(raw, settings.similarityPath);
    const explanationValue = getPath(raw, settings.explanationPath);
    const model = getPath(raw, settings.modelPath);
    const verdict = verdictFor(isAI, confidence);

    return {
      provider: settings.id ? `profile:${settings.id}` : "custom",
      profileId: settings.id || null,
      providerName: settings.providerName || settings.name || "Custom Audio REST API",
      model: typeof model === "string" && model.trim() ? model.trim() : (settings.modelId || settings.name || "Custom Audio Model"),
      isAI,
      confidence,
      similarity: similarity ?? null,
      verdict,
      explanation: typeof explanationValue === "string" && explanationValue.trim()
        ? explanationValue.trim()
        : (label ? `Provider verdict label: ${label}` : null),
      rawResponse: raw
    };
  }

  function toAudioReport(normalized, durationSec, processingMs = 0, profileMeta = {}) {
    const durNum = typeof durationSec === "number" && Number.isFinite(durationSec) ? durationSec : 0;
    const isSynthetic = normalized.verdict === "likely_ai";
    const isHuman = normalized.verdict === "likely_not_ai";

    const overall_verdict = isSynthetic
      ? "SUSPICIOUS_AUDIO_DETECTED"
      : isHuman
        ? "CLEAN_SPEECH"
        : "UNCERTAIN_AUDIO";

    const verdict = isSynthetic ? "likely_ai" : isHuman ? "likely_human" : "uncertain";
    const verdict_label = isSynthetic
      ? "Synthetic Speech Detected"
      : isHuman
        ? "Verified Genuine Speech"
        : "Inconclusive Audio Analysis";

    const hasConf = typeof normalized.confidence === "number" && Number.isFinite(normalized.confidence);
    const aiProb = !hasConf
      ? null
      : normalized.isAI === true
        ? normalized.confidence
        : normalized.isAI === false
          ? Number((1 - normalized.confidence).toFixed(4))
          : null;
    const humanProb = aiProb !== null ? Number((1 - aiProb).toFixed(4)) : null;

    const timelineCategory = isSynthetic ? "POSSIBLE_SYNTHETIC_SPEECH" : isHuman ? "LIKELY_NATURAL" : "UNCERTAIN";
    const timelineVerdict = isSynthetic ? "Synthetic Speech" : isHuman ? "Verified Genuine" : "Inconclusive";

    const providerLabel = profileMeta.providerName || normalized.providerName || "Custom Audio API";
    const modelLabel = normalized.model || profileMeta.name || "Custom Audio Model";
    const confSummary = hasConf ? `${(normalized.confidence * 100).toFixed(1)}% confidence` : "probability not provided";

    return {
      status: "success",
      source: providerLabel,
      providerName: providerLabel,
      profileId: profileMeta.id || normalized.profileId || null,
      duration_sec: durNum,
      overall_verdict,
      verdict,
      verdict_label,
      is_synthetic: isSynthetic,
      ai_probability: aiProb,
      human_probability: humanProb,
      confidence: hasConf ? normalized.confidence : null,
      cm_score: null,
      incidents_count: isSynthetic ? 1 : 0,
      analyzed_windows: 1,
      total_windows: 1,
      model_name: modelLabel,
      engine: "custom_audio",
      processing_time_ms: processingMs,
      timeline: [
        {
          is_speech: true,
          p_spoof: aiProb,
          p_bonafide: humanProb,
          cm_score: null,
          category: timelineCategory,
          verdict: timelineVerdict,
        }
      ],
      flagged_incidents: isSynthetic
        ? [
            {
              timestamp_range: `00:00.0 - 00:${String(Math.round(durNum)).padStart(2, "0")}.0`,
              description: normalized.explanation || `${providerLabel} classified audio as AI-generated (${confSummary})`,
              max_spoof: aiProb,
              min_cm: null,
            }
          ]
        : [],
    };
  }

  return {
    DEFAULT_CUSTOM_CONFIG,
    getPath,
    normalizeConfidence,
    verdictFor,
    validateCustomConfig,
    normalizeCustomResponse,
    toAudioReport
  };
});
