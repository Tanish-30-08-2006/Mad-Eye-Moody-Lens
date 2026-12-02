/**
 * audio-manager.js
 * ================
 * Core audio monitoring controller for the background service worker.
 *
 * Responsibilities:
 *   - Manage the offscreen document lifecycle (create / destroy).
 *   - Manage the WebSocket connection to the local Python inference server.
 *   - Receive audio PCM chunks from the offscreen document.
 *   - Forward chunks to the WebSocket server.
 *   - Receive inference results and dispatch them to:
 *       (a) the meeting tab (audio-alert.js overlay)
 *       (b) audio-session.js for session tracking
 *       (c) any open popup/sidepanel for live status updates
 *
 * Security:
 *   - WebSocket connects to ws://127.0.0.1:8765 ONLY.
 *   - Auth token is kept in chrome.storage.local (never committed).
 *   - Duplicate monitoring sessions are prevented.
 */

"use strict";

import { AudioSession } from "./audio-session.js";
import { AudioRiskEngine } from "./audio-risk-engine.js";
import { AudioStorage } from "./audio-storage.js";
import {
  pcmToWavBlob,
  base64ToFloat32Array,
  callZeroTrueAudioApi,
} from "./zerotrue-client.js";
import * as MoodyLens from "../providers/moodylens-client.js";
import "../providers/audio-provider-engine.js";
import { isProfileSelection, resolveCustomProfile } from "../providers/profile-registry.js";

// Deep-analysis engines: local WebSocket model, ZeroTrue cloud, Mad-Eye Moody Lens server, or Custom REST API.
export const AUDIO_ENGINE_MODES = ["auto", "local", "zerotrue", "moodylens", "custom"];

export function isValidAudioEngineMode(mode) {
  return AUDIO_ENGINE_MODES.includes(mode) || mode === "custom" || isProfileSelection(mode);
}

const WS_URL_DEFAULT = "ws://127.0.0.1:8765";
const OFFSCREEN_URL  = "frontend/audio/offscreen.html";
const OFFSCREEN_REASON = chrome.offscreen?.Reason?.USER_MEDIA ?? "USER_MEDIA";

// ---------------------------------------------------------------------------
// Module state  (service-worker lifetime; re-initialised on each SW startup)
// ---------------------------------------------------------------------------
let _ws           = null;
let _wsReady      = false;
let _wsConnecting = false;
let _wsAuthOk     = false;
let _monitoringTab  = null;   // { tabId, url, platform }
let _session      = null;
let _riskEngine   = null;
let _reconnectTimer = null;
let _reconnectAttempts = 0;
const _pendingDeepAnalysisResolvers = new Map();
let _deepAnalysisCounter = 0;
let _playbackCaptureRunning = false;
let _playbackSourceUrl = "";
let _modelMetadata = {
  modelName:    "SSL Anti-Spoofing (wav2vec 2.0 + AASIST)",
  modelVersion: "1.0",
  device:       "cuda",
  modelReady:   false,
};

// ---------------------------------------------------------------------------
// Platform detection
// ---------------------------------------------------------------------------
function detectPlatform(url) {
  try {
    return new URL(url).hostname;
  } catch {}
  return "Unknown";
}

// ---------------------------------------------------------------------------
// Offscreen document helpers
// ---------------------------------------------------------------------------
async function ensureOffscreenDocument() {
  if (typeof chrome.offscreen === "undefined") {
    throw new Error("chrome.offscreen API is not available in this Chrome version.");
  }
  const existing = await chrome.offscreen.hasDocument?.() ?? false;
  if (!existing) {
    await chrome.offscreen.createDocument({
      url:    chrome.runtime.getURL(OFFSCREEN_URL),
      reasons: [OFFSCREEN_REASON],
      justification: "Capture and process meeting tab audio for local deepfake detection.",
    });
  }
}

async function closeOffscreenDocument() {
  try {
    if (typeof chrome.offscreen !== "undefined") {
      await chrome.offscreen.closeDocument();
    }
  } catch {}
}

// ---------------------------------------------------------------------------
// WebSocket management
// ---------------------------------------------------------------------------
async function getWsConfig() {
  const data = await chrome.storage.local.get(["audioServerUrl", "audioServerToken"]);
  return {
    url:   data.audioServerUrl  || WS_URL_DEFAULT,
    token: data.audioServerToken || "madeye-local-dev-token-change-me",
  };
}

async function connectWebSocket() {
  if (_ws && (_ws.readyState === WebSocket.OPEN || _ws.readyState === WebSocket.CONNECTING)) {
    return;
  }

  _wsConnecting = true;
  _wsReady  = false;
  _wsAuthOk = false;

  const { url, token } = await getWsConfig();

  try {
    _ws = new WebSocket(url);
  } catch (err) {
    _wsConnecting = false;
    _wsReady = false;
    _wsAuthOk = false;
    broadcastStatus();
    return;
  }

  _ws.onopen = () => {
    _wsReady = true;
    _wsConnecting = false;
    _reconnectAttempts = 0;
    if (_reconnectTimer) {
      clearTimeout(_reconnectTimer);
      _reconnectTimer = null;
    }
    // Authenticate immediately
    _ws.send(JSON.stringify({ type: "auth", token }));
    broadcastStatus();
  };

  _ws.onmessage = (event) => {
    let msg;
    try { msg = JSON.parse(event.data); } catch { return; }
    handleServerMessage(msg);
  };

  _ws.onerror = (err) => {
    _wsConnecting = false;
    console.warn("[audio-manager] WebSocket connection failed to 127.0.0.1:8765");
  };

  _ws.onclose = () => {
    _wsReady  = false;
    _wsAuthOk = false;
    _wsConnecting = false;
    _modelMetadata.modelReady = false;
    broadcastStatus();

    // Background reconnection check: auto-detect when local Python service starts
    if (!_reconnectTimer) {
      _reconnectAttempts++;
      const delay = _monitoringTab ? 2000 : 5000;
      _reconnectTimer = setTimeout(() => {
        _reconnectTimer = null;
        connectWebSocket().catch(() => {});
      }, delay);
    }
  };
}

function handleServerMessage(msg) {
  switch (msg.type) {
    case "auth_ok":
      _wsAuthOk = true;
      _modelMetadata = {
        modelName:    msg.model   || _modelMetadata.modelName,
        modelVersion: msg.version || _modelMetadata.modelVersion,
        device:       msg.device  || _modelMetadata.device,
        modelReady:   msg.ready   ?? true,
      };
      broadcastStatus();
      break;

    case "auth_fail":
      console.error("[audio-manager] Auth failed:", msg.reason);
      _wsAuthOk = false;
      _modelMetadata.modelReady = false;
      broadcastStatus({ error: "Auth failed: " + msg.reason });
      break;

    case "inference_result":
      handleInferenceResult(msg);
      break;

    case "deep_analysis_result":
      handleDeepAnalysisResult(msg).catch(error => console.error("[audio-manager] Could not save audio result:", error));
      break;

    case "buffering":
      // Server is accumulating; no action needed
      break;

    case "skipped_silence":
      // VAD skipped chunk; no action needed
      break;

    case "error":
      console.warn("[audio-manager] Server error:", msg.message);
      if (_session) _session.recordError(msg.message);
      break;

    case "status":
      if (msg.model)  _modelMetadata.modelName = msg.model;
      if (msg.device) _modelMetadata.device = msg.device;
      if (msg.ready != null) _modelMetadata.modelReady = msg.ready;
      broadcastStatus();
      break;
  }
}

function handleInferenceResult(result) {
  if (!_session || !_monitoringTab) return;

  _session.recordWindow(result);
  const evaluation = _riskEngine ? _riskEngine.evaluate(result) : { shouldAlert: false };
  const shouldAlert = Boolean(evaluation.shouldAlert);

  // Attach multi-window risk metrics
  result.ema_spoof    = evaluation.emaSpoof ?? result.p_spoof;
  result.risk_level   = evaluation.riskLevel ?? "LOW";
  result.alert_reason = evaluation.reason ?? null;

  // Forward result and alert decision to meeting tab overlay
  chrome.tabs.sendMessage(_monitoringTab.tabId, {
    type:        "AUDIO_INFERENCE_RESULT",
    result,
    shouldAlert,
    reason:      evaluation.reason,
  }).catch(() => {});

  // Record alert if multi-window risk engine triggered or high confidence synthetic detected
  if (shouldAlert) {
    _session.recordAlert({
      ...result,
      reason: evaluation.reason,
    });
  } else if (result.category === "POSSIBLE_SYNTHETIC_SPEECH") {
    _session.recordAlert({
      ...result,
      reason: `Synthetic speech interval detected: ${result.timestamp_range || "Active segment"}`,
    });
  }

  // Update session summary in storage
  AudioStorage.updateSession(_session.toSummary()).catch(() => {});

  // Broadcast live stats to popup/sidepanel
  broadcastStatus();
}

// ---------------------------------------------------------------------------
// Broadcast current status to any open extension UI
// ---------------------------------------------------------------------------
let _cachedConfigState = {
  audioEngineMode: "auto",
  zeroTrueConfigured: false,
  moodyLensConfigured: false,
  customAudioConfigured: false,
  audioProfileName: null,
  audioProfileModelId: null,
  audioProfileProviderName: null,
};

function broadcastStatus(extra = {}) {
  const status = buildStatusPayload({ ..._cachedConfigState, ...extra });
  chrome.runtime.sendMessage({ type: "AUDIO_STATUS_UPDATE", status }).catch(() => {});
  getStatus(false).then(full => {
    chrome.runtime.sendMessage({ type: "AUDIO_STATUS_UPDATE", status: { ...full, ...extra } }).catch(() => {});
  }).catch(() => {});
}

function buildStatusPayload(extra = {}) {
  const isReady = _wsAuthOk && (_modelMetadata.modelReady ?? true);
  return {
    monitoring:             Boolean(_monitoringTab),
    playbackCaptureActive:  _playbackCaptureRunning,
    tabId:                  _monitoringTab?.tabId ?? null,
    platform:               _monitoringTab?.platform ?? null,
    audioSource:            _monitoringTab?.audioSource ?? "tab",
    wsConnected:            _wsReady,
    wsConnecting:           _wsConnecting,
    wsAuthenticated:        _wsAuthOk,
    modelReady:             isReady,
    modelName:              _modelMetadata.modelName,
    modelVersion:           _modelMetadata.modelVersion,
    device:                 _modelMetadata.device,
    session:                _session?.toSummary() ?? null,
    ...extra,
  };
}

// ---------------------------------------------------------------------------
// Public API  (called from background.js message handler)
// ---------------------------------------------------------------------------
export async function startMonitoring(tabId) {
  if (_monitoringTab) {
    throw new Error("Monitoring is already active on " + (_monitoringTab.platform || "current session"));
  }

  let tab = null;
  if (tabId) {
    try { tab = await chrome.tabs.get(tabId); } catch {}
  }

  if (!tab || !/^https?:/.test(tab.url || "")) {
    throw new Error("Please open an HTTP or HTTPS tab first.");
  }
  const platform = detectPlatform(tab.url);

  // Create offscreen document
  await ensureOffscreenDocument();

  try {
  // Capture tab audio stream (meeting sound or media playback)
  const streamId = await new Promise((resolve, reject) => {
    chrome.tabCapture.getMediaStreamId({ targetTabId: tabId }, (id) => {
      if (chrome.runtime.lastError) {
        const message = chrome.runtime.lastError.message || "Could not capture this tab.";
        if (/not been invoked|activeTab permission/i.test(message)) {
          reject(new Error("Open the page you want to record, click the Mad Eye Moody Lens toolbar icon on that tab, then start capture again."));
        } else {
          reject(new Error(message));
        }
      }
      else resolve(id);
    });
  });

  // Start audio processing in offscreen document
  const { audioEngineMode = "auto" } = await chrome.storage.local.get("audioEngineMode");
  const captureResponse = await chrome.runtime.sendMessage({
    target:        "offscreen-audio",
    type:          "AUDIO_START",
    streamId,
    streamLocalAudio: audioEngineMode === "auto" || audioEngineMode === "local",
  });
  if (!captureResponse?.ok) throw new Error(captureResponse?.error || "Could not start audio capture.");

  // Initialise session and risk engine
  _session     = new AudioSession({ tabId: tabId || 0, platform, url: tab?.url || "" });
  _riskEngine  = new AudioRiskEngine();
  _monitoringTab = { tabId, url: tab?.url || "", platform };

  await AudioStorage.saveSession(_session.toSummary());
  } catch (error) {
    await chrome.runtime.sendMessage({ target: "offscreen-audio", type: "AUDIO_STOP" }).catch(() => {});
    await closeOffscreenDocument();
    _session = null;
    _riskEngine = null;
    _monitoringTab = null;
    throw error;
  }

  // Connect WebSocket if local server is available (do not block for ZeroTrue online users)
  if (!_ws || _ws.readyState === WebSocket.CLOSED || _ws.readyState === WebSocket.CLOSING) {
    connectWebSocket().catch(() => {});
  }

  // Inject alert script into meeting tab
  if (tabId && tab && /^https?:/.test(tab.url || "")) {
    await chrome.scripting.executeScript({
      target: { tabId },
      files:  ["frontend/audio/audio-alert.js"],
    }).catch(() => {});
    await chrome.scripting.insertCSS({
      target: { tabId },
      files:  ["frontend/audio/audio-alert.css"],
    }).catch(() => {});
  }

  broadcastStatus();
  console.info(`[audio-manager] Deep audio monitoring started on tab ${tabId} – ${platform}`);
  return { ok: true, platform, sessionId: _session.id };
}

export async function stopMonitoring() {
  if (!_monitoringTab) return { ok: true };

  const { tabId } = _monitoringTab;

  // Notify meeting tab overlay
  chrome.tabs.sendMessage(tabId, { type: "AUDIO_MONITORING_STOPPED" }).catch(() => {});

  // Stop offscreen audio capture
  await chrome.runtime.sendMessage({ target: "offscreen-audio", type: "AUDIO_STOP" })
    .catch(() => {});

  // Close offscreen document
  await closeOffscreenDocument();

  // Reset server buffer for next session (keep WebSocket open and ready!)
  if (_ws && _ws.readyState === WebSocket.OPEN) {
    _ws.send(JSON.stringify({ type: "reset_buffer" }));
  }

  // Finalise session
  if (_session) {
    _session.end();
    await AudioStorage.finaliseSession(_session.toSummary());
  }

  _monitoringTab = null;
  _session       = null;
  _riskEngine    = null;
  _playbackCaptureRunning = false;

  broadcastStatus();
  console.info("[audio-manager] Monitoring stopped (local WebSocket connection remains active).");
  return { ok: true };
}

export async function getStatus(allowConnect = true) {
  const cfg = await chrome.storage.local.get(["audioEngineMode", "zeroTrueApiKey", "audioProfiles"]);
  const mode = cfg.audioEngineMode || "auto";
  // Proactively ensure WebSocket is connected to local model service if using auto or local
  if (allowConnect && (mode === "auto" || mode === "local")) {
    if (!_ws || _ws.readyState === WebSocket.CLOSED || _ws.readyState === WebSocket.CLOSING) {
      connectWebSocket().catch(() => {});
    }
    // If connection is in progress, wait briefly for auth_ok so frontend sees READY immediately
    if (!_wsAuthOk && (_wsConnecting || (_ws && _ws.readyState === WebSocket.CONNECTING))) {
      for (let i = 0; i < 6; i++) {
        if (_wsAuthOk) break;
        await new Promise(r => setTimeout(r, 50));
      }
    }
  }
  const activeCustom = (isProfileSelection(mode) || mode === "custom")
    ? resolveCustomProfile(cfg, "audio", mode)
    : null;
  let customAudioUsable = false;
  if (activeCustom && activeCustom.enabled !== false) {
    try {
      const origin = `${new URL(activeCustom.endpoint).origin}/*`;
      customAudioUsable = await chrome.permissions.contains({ origins: [origin] });
    } catch {}
  }
  _cachedConfigState = {
    audioEngineMode: mode,
    zeroTrueConfigured: Boolean(cfg.zeroTrueApiKey),
    moodyLensConfigured: await MoodyLens.serverIsUsable(await MoodyLens.getServerConfig()),
    customAudioConfigured: Boolean(activeCustom && activeCustom.enabled !== false),
    customAudioUsable,
    audioProfileName: activeCustom ? (activeCustom.name || activeCustom.providerName) : null,
    audioProfileModelId: activeCustom ? (activeCustom.modelId || null) : null,
    audioProfileProviderName: activeCustom ? activeCustom.providerName : null,
    customAudioName: activeCustom ? (activeCustom.name || activeCustom.providerName) : null,
    customAudioProviderName: activeCustom ? activeCustom.providerName : null,
  };
  return buildStatusPayload(_cachedConfigState);
}

export function isMonitoringTab(tabId) {
  return _monitoringTab?.tabId === tabId;
}

// ---------------------------------------------------------------------------
// Timed Tab Playback Capture API (Play audio until finished or 30s cap)
// ---------------------------------------------------------------------------
export async function startTabPlaybackCapture(tabId, maxDurationSec = 30) {
  if (_playbackCaptureRunning) throw new Error("An audio capture is already running.");
  if (!tabId) {
    const [active] = await chrome.tabs.query({ active: true, currentWindow: true });
    tabId = active?.id;
  }
  if (!tabId) throw new Error("No active tab found for audio playback capture.");

  // If tab audio monitoring is not active, initialize it
  if (!_monitoringTab) {
    await startMonitoring(tabId);
  } else if (_monitoringTab.tabId !== tabId) {
    if (_playbackCaptureRunning) throw new Error("A capture is already running on another tab.");
    await stopMonitoring();
    await startMonitoring(tabId);
  }

  // Capture the page URL now, so later tab changes cannot change this scan's source.
  const captureTab = await chrome.tabs.get(tabId);
  _playbackSourceUrl = captureTab.url || "";

  // Inject ended/pause media listeners into the tab
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        if (window.__tabMediaListenerAttached) return;
        window.__tabMediaListenerAttached = true;
        const notifyEnded = () => {
          chrome.runtime.sendMessage({ type: "TAB_MEDIA_ENDED" }).catch(() => {});
        };
        document.querySelectorAll("audio, video").forEach(el => {
          el.addEventListener("ended", notifyEnded, { once: true });
          el.addEventListener("pause", () => {
            if (el.duration && el.currentTime >= el.duration - 0.5) {
              notifyEnded();
            }
          });
        });
        const observer = new MutationObserver((mutations) => {
          for (const m of mutations) {
            for (const node of m.addedNodes) {
              if (node.tagName === "AUDIO" || node.tagName === "VIDEO") {
                node.addEventListener("ended", notifyEnded, { once: true });
              } else if (node.querySelectorAll) {
                node.querySelectorAll("audio, video").forEach(el => {
                  el.addEventListener("ended", notifyEnded, { once: true });
                });
              }
            }
          }
        });
        observer.observe(document.body || document.documentElement, { childList: true, subtree: true });
      }
    });
  } catch (e) {
    console.warn("[audio-manager] Could not inject media ended listeners into tab:", e);
  }

  // Notify offscreen to start capturing playback
  await chrome.runtime.sendMessage({
    target: "offscreen-audio",
    type:   "START_PLAYBACK_CAPTURE",
    maxDurationSec: maxDurationSec || 30,
  });

  _playbackCaptureRunning = true;
  broadcastStatus();
  console.info(`[audio-manager] Tab playback capture started on tab ${tabId} (max ${maxDurationSec}s).`);
  return { ok: true, playbackCaptureActive: true, tabId };
}

export async function stopTabPlaybackCapture(reason = "user_stopped") {
  _playbackCaptureRunning = false;
  try {
    await chrome.runtime.sendMessage({
      target: "offscreen-audio",
      type:   "STOP_PLAYBACK_CAPTURE",
      reason,
    });
  } catch {}
  broadcastStatus();
  console.info(`[audio-manager] Tab playback capture stop requested (${reason}).`);
  return { ok: true, playbackCaptureActive: false };
}

export function handlePlaybackCaptureCancelled() {
  _playbackCaptureRunning = false;
  broadcastStatus();
}

export async function handlePlaybackCaptureFinished(data) {
  const sourceUrl = _playbackSourceUrl;
  _playbackSourceUrl = "";
  _playbackCaptureRunning = false;
  broadcastStatus();

  chrome.runtime.sendMessage({
    type: "PLAYBACK_ANALYZING",
    durationSec: data.duration_sec,
    reason: data.reason,
  }).catch(() => {});

  console.info(`[audio-manager] Playback capture finished (${data.reason}, ${data.duration_sec}s). Dispatched for deep analysis.`);

  try {
    const report = await triggerDeepAnalysis({
      pcm_b64: data.pcm_b64,
      sample_rate: data.sample_rate,
      duration_sec: data.duration_sec,
      audioSource: "Tab capture",
      sourceUrl,
    });
    if (report?.status === "error" || report?.overall_verdict === "ANALYSIS_FAILED") {
      chrome.runtime.sendMessage({
        type: "AUDIO_DEEP_ANALYSIS_COMPLETE",
        report,
      }).catch(() => {});
    }
    return { ok: true, report };
  } catch (err) {
    console.error("[audio-manager] Playback deep analysis failed:", err);
    chrome.runtime.sendMessage({
      type: "PLAYBACK_ANALYSIS_ERROR",
      error: err.message,
    }).catch(() => {});
    throw err;
  }
}

async function blobToDataUri(blob) {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:${blob.type || "audio/wav"};base64,${btoa(binary)}`;
}

export async function callCustomAudioProvider(wavBlob, rawProfile, durNum) {
  const config = globalThis.AudioProviderEngine.validateCustomConfig(rawProfile);
  const endpointUrl = new URL(config.endpoint);
  const originPattern = `${endpointUrl.origin}/*`;
  const granted = await chrome.permissions.contains({ origins: [originPattern] });
  if (!granted) {
    throw new Error(`API host permission is missing for ${endpointUrl.origin}. Save the audio model in Settings and grant access.`);
  }

  const headers = new Headers(JSON.parse(config.additionalHeaders || "{}"));
  if (config.authType === "bearer" && config.apiKey?.trim()) {
    headers.set("Authorization", `Bearer ${config.apiKey.trim()}`);
  } else if (config.authType === "header" && config.apiKey?.trim()) {
    headers.set(config.authHeaderName.trim(), config.apiKey.trim());
  }

  const modelId = String(config.modelId || "").trim();
  let body;
  if (config.audioTransport === "base64_json") {
    const payload = { [config.audioField]: await blobToDataUri(wavBlob) };
    if (modelId && config.modelField) payload[config.modelField] = modelId;
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(payload);
  } else if (config.audioTransport === "multipart") {
    const form = new FormData();
    form.append(config.audioField, wavBlob, "audio.wav");
    if (modelId && config.modelField) form.append(config.modelField, modelId);
    body = form;
  } else if (config.audioTransport === "binary") {
    headers.set("Content-Type", wavBlob.type || "audio/wav");
    if (modelId && config.modelHeaderName) headers.set(config.modelHeaderName, modelId);
    body = wavBlob;
  } else {
    throw new Error(`Unsupported audio transport '${config.audioTransport}' for captured/uploaded audio bytes.`);
  }

  const startedAt = Date.now();
  let response;
  try {
    response = await fetch(config.endpoint, {
      method: "POST",
      headers,
      body,
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.timeout(45000),
    });
  } catch (err) {
    const errName = err?.name || "";
    const msg = err?.message || String(err);
    if (errName === "TimeoutError" || errName === "AbortError" || /abort|timeout|timed out/i.test(msg)) {
      throw new Error(`External audio model '${config.name}' timed out after 45 seconds.`);
    }
    throw new Error(`Could not reach '${config.name}' (${config.providerName}). Check endpoint availability or CORS settings.`);
  }

  const elapsedMs = Date.now() - startedAt;
  const rawText = await response.text();
  let rawJson = null;
  try {
    rawJson = rawText ? JSON.parse(rawText) : {};
  } catch {
    if (!response.ok) {
      throw new Error(`${config.name} returned HTTP ${response.status}.`);
    }
    throw new Error(`The external audio model '${config.name}' returned invalid JSON.`);
  }

  if (!response.ok) {
    const errMsg = rawJson?.error?.message || rawJson?.error || rawJson?.message || rawJson?.detail || `HTTP ${response.status}`;
    if (response.status === 401 || response.status === 403) {
      throw new Error(`Authentication failed (${response.status}) with '${config.name}'. Check your API key.`);
    }
    if (response.status === 429) {
      throw new Error(`Rate limit exceeded (${response.status}) on '${config.name}'. Try again shortly.`);
    }
    throw new Error(`${config.name} returned an error: ${String(errMsg).slice(0, 180)}`);
  }

  const normalized = globalThis.AudioProviderEngine.normalizeCustomResponse(rawJson, { ...config, id: rawProfile.id });
  return globalThis.AudioProviderEngine.toAudioReport(normalized, durNum, elapsedMs, {
    id: rawProfile.id,
    name: config.name,
    providerName: config.providerName,
  });
}

// ---------------------------------------------------------------------------
// Deep Forensic Analysis API (Local GPU Model, ZeroTrue, Moody Lens, or Custom Audio Profile)
// ---------------------------------------------------------------------------
export async function triggerDeepAnalysis(params = 30) {
  let pcm_b64, sample_rate, duration_sec;
  const historySource = {
    fileName: typeof params?.fileName === "string" ? params.fileName.slice(0, 255) : "",
    audioSource: params?.audioSource === "Tab capture" || typeof params !== "object" ? "Tab capture" : "",
    sourceUrl: params?.audioSource === "Tab capture" ? params.sourceUrl :
      typeof params !== "object" ? _monitoringTab?.url : "",
  };
  if (typeof params === "object" && params?.pcm_b64) {
    // Direct audio file payload (from tab playback capture or file drop)
    pcm_b64 = params.pcm_b64;
    sample_rate = params.sample_rate || 16000;
    duration_sec = params.duration_sec || "file";
  } else {
    // Screen share / tab audio ring buffer
    if (!_monitoringTab) {
      throw new Error("No live audio session is active. Play tab audio or drop an audio file.");
    }
    const bufferResponse = await chrome.runtime.sendMessage({
      target: "offscreen-audio",
      type:   "AUDIO_GET_BUFFER",
    });
    if (!bufferResponse || !bufferResponse.ok) {
      throw new Error(bufferResponse?.error || "Could not retrieve audio ring buffer. Allow audio to accumulate.");
    }
    pcm_b64 = bufferResponse.pcm_b64;
    sample_rate = bufferResponse.sample_rate;
    duration_sec = bufferResponse.duration_sec;
  }

  // Check Engine Mode configuration (Local vs ZeroTrue vs Mad-Eye Moody Lens vs Custom Audio Profile)
  const cfg = await chrome.storage.local.get(["audioEngineMode", "zeroTrueApiKey", "audioProfiles"]);
  const mode = (typeof params === "object" && params?.provider) ? params.provider : (cfg.audioEngineMode || "auto");
  const ztKey = String(cfg.zeroTrueApiKey || "").trim();

  if (isProfileSelection(mode) || mode === "custom") {
    const profile = resolveCustomProfile(cfg, "audio", mode);
    if (!profile || profile.enabled === false) {
      throw new Error("The selected custom audio model is missing or disabled. Configure it in Provider Settings.");
    }
    const float32Data = base64ToFloat32Array(pcm_b64);
    const rate = sample_rate || 16000;
    const durNum = typeof duration_sec === "number" ? duration_sec : Number((float32Data.length / rate).toFixed(2));
    console.info(`[audio-manager] Dispatching ${durNum}s audio to custom audio model '${profile.name}'...`);
    const wavBlob = pcmToWavBlob(float32Data, rate);
    const report = await callCustomAudioProvider(wavBlob, profile, durNum);
    if (profile.id) {
      try {
        const stored = await chrome.storage.local.get({ audioProfiles: [] });
        const list = Array.isArray(stored.audioProfiles) ? [...stored.audioProfiles] : [];
        const idx = list.findIndex(p => p.id === profile.id);
        if (idx >= 0 && !list[idx].verified) {
          list[idx] = { ...list[idx], verified: true, verifiedAt: Date.now() };
          await chrome.storage.local.set({ audioProfiles: list });
        }
      } catch {}
    }
    await handleDeepAnalysisResult(report, historySource);
    return report;
  }

  const isLocalReady = Boolean(_ws && _ws.readyState === WebSocket.OPEN && _wsAuthOk);
  // auto: local model if connected, else ZeroTrue if a key is saved, else the team's server if configured.
  const serverCfg = await MoodyLens.getServerConfig();
  const serverReady = await MoodyLens.serverIsUsable(serverCfg);
  const useServer = mode === "moodylens" ||
    (mode === "auto" && !isLocalReady && !ztKey && serverReady);

  if (useServer) {
    if (!serverReady) {
      throw new Error("Set the Mad-Eye Moody Lens server address in settings and allow the extension to reach it.");
    }
    const float32Data = base64ToFloat32Array(pcm_b64);
    const rate = sample_rate || 16000;
    const durNum = typeof duration_sec === "number" ? duration_sec : Number((float32Data.length / rate).toFixed(2));
    console.info(`[audio-manager] Dispatching ${durNum}s audio to the Mad-Eye Moody Lens server...`);
    const result = await MoodyLens.analyzeBlob("audio", pcmToWavBlob(float32Data, rate), serverCfg);
    const report = MoodyLens.toAudioReport(result, durNum);
    try {
      await chrome.storage.local.set({ moodyLensVerificationState: "verified", moodyLensVerificationError: null });
    } catch {}
    await handleDeepAnalysisResult(report, historySource);
    return report;
  }

  const useCustom = mode === "custom" || (mode === "auto" && !isLocalReady && !ztKey && !serverReady && customReady);
  if (useCustom) {
    if (!customReady) {
      throw new Error("Custom REST API is not configured. Open Provider Settings to configure an endpoint.");
    }
    const endpoint = new URL(customCfg.endpoint);
    const granted = await chrome.permissions.contains({ origins: [`${endpoint.origin}/*`] });
    if (!granted) {
      throw new Error("Host permission for the Custom REST API is missing. Save it in Provider Settings.");
    }
    const float32Data = base64ToFloat32Array(pcm_b64);
    const rate = sample_rate || 16000;
    const wavBlob = pcmToWavBlob(float32Data, rate);
    const durNum = typeof duration_sec === "number" ? duration_sec : Number((float32Data.length / rate).toFixed(2));
    const headers = ProviderEngine.parseAdditionalHeaders(customCfg.additionalHeaders);
    if (customCfg.authType === "bearer" && customCfg.apiKey) {
      headers.Authorization = `Bearer ${customCfg.apiKey}`;
    } else if (customCfg.authType === "header" && customCfg.apiKey) {
      headers[customCfg.authHeaderName || "x-api-key"] = customCfg.apiKey;
    }
    let body;
    if (customCfg.imageTransport === "raw_bytes") {
      headers["Content-Type"] = "audio/wav";
      body = wavBlob;
    } else {
      const form = new FormData();
      form.append(customCfg.imageField || "file", wavBlob, "audio.wav");
      if (customCfg.modelField && customCfg.modelId) form.append(customCfg.modelField, customCfg.modelId);
      body = form;
    }
    const startMs = Date.now();
    const res = await fetch(customCfg.endpoint, { method: "POST", headers, body, signal: AbortSignal.timeout(45000) });
    if (!res.ok) throw new Error(`Custom REST API returned HTTP ${res.status}.`);
    const rawJson = await res.json();
    const norm = ProviderEngine.normalizeCustomResponse(rawJson, customCfg);
    const prob = norm.confidence ?? (norm.isAI ? 0.85 : 0.15);
    const isAi = norm.verdict === "likely_ai" || norm.isAI === true;
    const report = {
      status: "success",
      source: customCfg.name || "Custom REST API",
      duration_sec: durNum,
      overall_verdict: isAi ? "SUSPICIOUS_AUDIO_DETECTED" : (norm.verdict === "likely_not_ai" ? "CLEAN_SPEECH" : "UNCERTAIN"),
      verdict_label: isAi ? "Synthetic Speech Detected" : (norm.verdict === "likely_not_ai" ? "Verified Genuine Speech" : "Inconclusive"),
      incidents_count: isAi ? 1 : 0,
      analyzed_windows: 1,
      total_windows: 1,
      model_name: norm.model || customCfg.modelId || "Custom REST API",
      engine: "custom",
      processing_time_ms: Date.now() - startMs,
      ai_probability: prob,
      timeline: [{
        window_index: 0, start_sec: 0, end_sec: durNum,
        timestamp_range: `00:00.0 - 00:${String(Math.round(durNum)).padStart(2, "0")}.0`,
        is_speech: true,
        category: isAi ? "POSSIBLE_SYNTHETIC_SPEECH" : (norm.verdict === "likely_not_ai" ? "LIKELY_NATURAL" : "UNCERTAIN"),
        verdict: isAi ? "Synthetic Speech" : (norm.verdict === "likely_not_ai" ? "Verified Genuine" : "Uncertain"),
        p_spoof: prob, p_bonafide: 1 - prob, cm_score: null,
      }],
      flagged_incidents: isAi ? [{
        timestamp_range: `00:00.0 - 00:${String(Math.round(durNum)).padStart(2, "0")}.0`,
        description: norm.explanation || `Custom REST API classified audio as synthetic (${(prob * 100).toFixed(1)}%).`,
        max_spoof: prob, min_cm: null,
      }] : [],
    };
    await handleDeepAnalysisResult(report, historySource);
    return report;
  }

  const useZeroTrue = mode === "zerotrue" || (mode === "auto" && !isLocalReady);

  // If using ZeroTrue Cloud API (for users without local GPU model)
  if (useZeroTrue) {
    if (!ztKey) {
      throw new Error(
        "Local inference model is offline and no ZeroTrue API key was found. " +
        "Please start your local Python service, enter your ZeroTrue API key (from https://zerotrue.app), " +
        "or set up the Mad-Eye Moody Lens server in extension settings."
      );
    }

    console.info(`[audio-manager] Dispatching ${duration_sec}s audio to ZeroTrue Online API (https://zerotrue.app)...`);
    const float32Data = base64ToFloat32Array(pcm_b64);
    const wavBlob = pcmToWavBlob(float32Data, sample_rate || 16000);
    const durNum = typeof duration_sec === "number" ? duration_sec : Number((float32Data.length / (sample_rate || 16000)).toFixed(2));

    const ztRes = await callZeroTrueAudioApi(wavBlob, ztKey);
    const hasAiProb = typeof ztRes.ai_probability === "number" && Number.isFinite(ztRes.ai_probability);
    const pBonafide = typeof ztRes.human_probability === "number" && Number.isFinite(ztRes.human_probability)
      ? ztRes.human_probability
      : (hasAiProb ? Number(Math.max(0, Math.min(1, 1.0 - ztRes.ai_probability)).toFixed(4)) : null);
    const isFailed = ztRes.status === "error" || ztRes.overall_verdict === "ANALYSIS_FAILED";
    const isNoSpeech = ztRes.overall_verdict === "NO_SPEECH" || ztRes.verdict === "no_speech";
    const isSynthetic = ztRes.is_synthetic === true;
    const isSpeechWindow = !isFailed && !isNoSpeech;

    const timelineMeta = ztRes.overall_verdict === "SUSPICIOUS_AUDIO_DETECTED"
      ? { category: "POSSIBLE_SYNTHETIC_SPEECH", verdict: "Synthetic Speech" }
      : ztRes.overall_verdict === "CLEAN_SPEECH"
        ? { category: "LIKELY_NATURAL", verdict: "Verified Genuine" }
        : isNoSpeech
          ? { category: "NO_SPEECH", verdict: "No Speech" }
          : isFailed
            ? { category: "ANALYSIS_FAILED", verdict: "Analysis Failed" }
            : { category: "UNCERTAIN", verdict: "Inconclusive" };

    const probSummary = hasAiProb
      ? `${(ztRes.ai_probability * 100).toFixed(1)}% AI probability`
      : (typeof ztRes.confidence === "number" && Number.isFinite(ztRes.confidence)
          ? `${(ztRes.confidence * 100).toFixed(1)}% confidence`
          : "probability not provided");

    const report = {
      status:             ztRes.status || "success",
      source:             ztRes.source || "ZeroTrue Cloud API (https://zerotrue.app)",
      duration_sec:       durNum,
      overall_verdict:    ztRes.overall_verdict,
      verdict:            ztRes.verdict,
      verdict_label:      ztRes.verdict_label,
      is_synthetic:       ztRes.is_synthetic,
      ai_probability:     hasAiProb ? ztRes.ai_probability : null,
      human_probability:  pBonafide,
      confidence:         ztRes.confidence,
      cm_score:           ztRes.cm_score,
      incidents_count:    isSynthetic ? 1 : 0,
      analyzed_windows:   isSpeechWindow ? 1 : 0,
      total_windows:      isFailed ? 0 : 1,
      model_name:         ztRes.model_name || "ZeroTrue Voice AI Detector (zerotrue.app)",
      engine:             "cloud_zerotrue",
      processing_time_ms: ztRes.processing_time_ms,
      timeline: isFailed ? [] : [
        {
          is_speech:  isSpeechWindow,
          p_spoof:    hasAiProb ? ztRes.ai_probability : null,
          p_bonafide: pBonafide,
          cm_score:   ztRes.cm_score,
          category:   timelineMeta.category,
          verdict:    timelineMeta.verdict,
        }
      ],
      flagged_incidents: isSynthetic ? [
        {
          timestamp_range: `00:00.0 - 00:${String(Math.round(durNum)).padStart(2, "0")}.0`,
          description:     ztRes.signals?.length > 0
            ? ztRes.signals.map(s => s.description || s.category).filter(Boolean).join("; ") || `ZeroTrue classified audio as AI-generated (${probSummary})`
            : `ZeroTrue classified audio as AI-generated (${probSummary})`,
          max_spoof:       hasAiProb ? ztRes.ai_probability : null,
          min_cm:          ztRes.cm_score,
        }
      ] : [],
    };

    await handleDeepAnalysisResult(report, historySource);
    return report;
  }

  // Local GPU WebSocket Engine (127.0.0.1:8765)
  if (!_ws || _ws.readyState !== WebSocket.OPEN || !_wsAuthOk) {
    throw new Error(
      "Local inference service is not running on 127.0.0.1:8765. " +
      "Start the local server or switch to ZeroTrue API (https://zerotrue.app) in extension settings."
    );
  }

  const requestId = `deep-scan-${Date.now()}-${++_deepAnalysisCounter}`;

  // Send deep_analysis request over WebSocket
  const promise = new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      _pendingDeepAnalysisResolvers.delete(requestId);
      reject(new Error("Deep forensic analysis timed out after 90 seconds."));
    }, 90000);

    _pendingDeepAnalysisResolvers.set(requestId, { resolve, reject, timer, historySource });
  });

  _ws.send(JSON.stringify({
    type:        "deep_analysis",
    requestId,
    pcm_b64,
    sample_rate,
    step_sec:    2.0,
  }));

  console.info("[audio-manager] Deep forensic scan dispatched to local model for", duration_sec, "seconds of audio.");
  return promise;
}

async function handleDeepAnalysisResult(msg, historySource = {}) {
  const reqId = msg.requestId;
  const pending = reqId && _pendingDeepAnalysisResolvers.get(reqId);
  if (pending) {
    const { reject, timer } = pending;
    clearTimeout(timer);
    _pendingDeepAnalysisResolvers.delete(reqId);
    if (msg.status === "error") {
      reject(new Error(msg.message || "Deep analysis failed on server"));
      return;
    }
  }

  if (msg.status === "error") return;
  try {
    await AudioStorage.addDetection(msg, pending?.historySource || historySource);
  } catch (error) {
    if (pending) pending.reject(error);
    throw error;
  }
  if (pending) pending.resolve(msg);

  // Store last report in storage for sidepanel forensic review
  chrome.storage.local.set({ lastAudioForensicReport: msg }).catch(() => {});

  // Broadcast to open popup or sidepanel
  chrome.runtime.sendMessage({
    type:   "AUDIO_DEEP_ANALYSIS_COMPLETE",
    report: msg,
  }).catch(() => {});

  // If synthetic speech incidents were found, record incident in session
  if (msg.incidents_count > 0 && _session) {
    for (const inc of msg.flagged_incidents) {
      _session.recordAlert({
        category: "POSSIBLE_SYNTHETIC_SPEECH",
        p_spoof:  inc.max_spoof,
        cm_score: inc.min_cm,
        reason:   inc.description,
      });
    }
    AudioStorage.updateSession(_session.toSummary()).catch(() => {});
  }
}

export async function getLastForensicReport() {
  const data = await chrome.storage.local.get("lastAudioForensicReport");
  return data.lastAudioForensicReport || null;
}

// ---------------------------------------------------------------------------
// Forward PCM chunks from offscreen document to WebSocket server
// ---------------------------------------------------------------------------
export function forwardAudioChunk(payload) {
  if (!_ws || _ws.readyState !== WebSocket.OPEN || !_wsAuthOk) return;
  _ws.send(JSON.stringify({
    type:        "audio_chunk",
    pcm_b64:     payload.pcm_b64,
    sample_rate: payload.sample_rate,
    channels:    payload.channels,
    num_samples: payload.num_samples,
  }));
}

// ---------------------------------------------------------------------------
// Proactively connect to the local inference server at startup
// ---------------------------------------------------------------------------
connectWebSocket().catch(() => {});
