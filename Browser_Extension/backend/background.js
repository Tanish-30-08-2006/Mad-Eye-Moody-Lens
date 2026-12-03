/**
 * background.js – Mad-Eye Moody Lens unified service worker (Manifest V3, "type": "module").
 * ============================================================================================
 * One extension, three modalities:
 *   IMAGE  providers/provider-engine.js        BitMind detect-image | Custom REST | Moody Lens server
 *   AUDIO  audio/*                             local WebSocket model | ZeroTrue | Moody Lens server
 *   VIDEO  providers/video-provider-engine.js  BitMind detect-video (+ frame fallback) | Custom REST
 *                                              | Moody Lens server
 * The image + audio code is the primary Chrome extension (Browser_Extension-backend); the video
 * engine comes from backend_for_video_testing and lives in the VIDEO section below. Its storage
 * keys are prefixed `video*` so the two engines can never overwrite each other's provider
 * configuration or caches, and its messages answer with the original `{ok, data}` envelope.
 * "moodylens" is the team's own backend (functional-ui-models-backend /api/v1).
 */

import "./providers/provider-engine.js";        // globalThis.ProviderEngine (image)
import "./providers/video-provider-engine.js";  // globalThis.VideoProviderEngine (video); importScripts is unavailable in module workers
import "./providers/audio-provider-engine.js";  // globalThis.AudioProviderEngine (audio)
import * as MoodyLens from "./providers/moodylens-client.js";
import {
  MODALITIES,
  LEGACY_IMAGE_PROFILE_ID,
  LEGACY_VIDEO_PROFILE_ID,
  isProfileSelection,
  profileIdFromSelection,
  selectionFromProfileId,
  storageKeyForModality,
  activeKeyForModality,
  defaultSelectionForModality,
  validateProfileForModality,
  sanitizePublicProfile,
  resolveCustomProfile,
  migrateLegacyProfilesInStore,
} from "./providers/profile-registry.js";
import {
  startMonitoring,
  stopMonitoring,
  getStatus as getAudioStatus,
  forwardAudioChunk,
  triggerDeepAnalysis,
  getLastForensicReport,
  startTabPlaybackCapture,
  stopTabPlaybackCapture,
  handlePlaybackCaptureFinished,
  handlePlaybackCaptureCancelled,
  isMonitoringTab,
  callCustomAudioProvider,
  AUDIO_ENGINE_MODES,
  isValidAudioEngineMode,
} from "./audio/audio-manager.js";
import { pcmToWavBlob } from "./audio/zerotrue-client.js";
import { AudioStorage } from "./audio/audio-storage.js";
import {
  testZeroTrueApiKey,
  callZeroTrueFileApi,
  callZeroTrueUrlApi,
  normalizeZeroTrueImageResponse,
  normalizeZeroTrueVideoResponse,
} from "./audio/zerotrue-client.js";

// Keep provider credentials and configuration out of webpage content scripts.
let storageAccessReady = Promise.resolve();
try {
  if (chrome.storage.local.setAccessLevel) {
    storageAccessReady = chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
    storageAccessReady.catch(error => console.warn("Could not restrict extension storage access:", error));
  }
} catch (error) {
  console.warn("Could not restrict extension storage access:", error);
}

const API_ENDPOINT = "https://api.bitmind.ai/oracle/v1/34/detect-image";
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_MEMORY_CACHE = 250;
const MAX_PERSISTENT_CACHE = 180;
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = 45000;
const cache = new Map();
const inFlight = new Map();
let activeApiRequests = 0;
const apiWaiters = [];

async function withApiConcurrencyLimit(task) {
  if (activeApiRequests >= 3) await new Promise(resolve => apiWaiters.push(resolve));
  activeApiRequests++;
  try { return await task(); }
  finally { activeApiRequests--; apiWaiters.shift()?.(); }
}

function isExtensionPage(sender) {
  return typeof sender?.url === "string" && sender.url.startsWith(chrome.runtime.getURL(""));
}

const IMAGE_PROVIDERS = ["bitmind", "zerotrue", "custom", MoodyLens.PROVIDER_ID];
// Image and video share the BitMind and ZeroTrue credential validation state.
const VIDEO_PROVIDER_DEFAULTS = {
  videoActiveProvider: "bitmind", videoCustomProviderConfig: null,
  bitmindVerificationState: "unverified", bitmindVerificationError: null,
  zeroTrueVerificationState: "unverified", zeroTrueVerificationError: null,
};
const MOODYLENS_DEFAULTS = {
  moodyLensServerUrl: MoodyLens.DEFAULT_SERVER_URL, moodyLensApiKey: "", moodyLensUpdatedAt: 0,
  moodyLensVerificationState: "unverified", moodyLensVerificationError: null,
};

function moodyLensConfig(settings) {
  return {
    baseUrl: settings.moodyLensServerUrl, apiKey: settings.moodyLensApiKey, updatedAt: settings.moodyLensUpdatedAt,
  };
}

function customConfigIsReady(config) {
  try { ProviderEngine.validateCustomConfig(config); return true; }
  catch { return false; }
}

export function getProviderVerificationState(settings, provider) {
  if (provider === "zerotrue") {
    const key = String(settings.zeroTrueApiKey || "").trim();
    if (!key) return { state: "not_configured", label: "Not configured", error: null };
    const state = settings.zeroTrueVerificationState || "unverified";
    const error = settings.zeroTrueVerificationError || null;
    return {
      state,
      label: state === "verified" ? "Verified" : (state === "invalid" ? "Invalid credentials" : "Configured, not verified"),
      error
    };
  }
  if (isProfileSelection(provider) || provider === "custom") {
    const profile = resolveCustomProfile(settings, "image", provider);
    if (!profile || profile.enabled === false) {
      return { state: "not_configured", label: "Not configured", error: null };
    }
    const ready = customConfigIsReady(profile);
    if (!ready) return { state: "not_configured", label: "Not configured", error: null };
    if (profile.verified) return { state: "verified", label: "Verified", error: null };
    const state = provider === "custom" ? (settings.customVerificationState || "unverified") : "unverified";
    const error = provider === "custom" ? (settings.customVerificationError || null) : null;
    return {
      state,
      label: state === "verified" ? "Verified" : (state === "invalid" ? "Invalid credentials" : "Configured, not verified"),
      error
    };
  }
  if (provider === MoodyLens.PROVIDER_ID) {
    const validUrl = MoodyLens.serverUrlIsValid(settings.moodyLensServerUrl);
    if (!validUrl) return { state: "not_configured", label: "Not configured", error: null };
    const state = settings.moodyLensVerificationState || "unverified";
    const error = settings.moodyLensVerificationError || null;
    return {
      state,
      label: state === "verified" ? "Verified" : (state === "invalid" ? "Invalid credentials" : "Configured, not verified"),
      error
    };
  }
  // bitmind
  const key = String(settings.apiKey || "").trim();
  if (!key) return { state: "not_configured", label: "Not configured", error: null };
  const state = settings.bitmindVerificationState || "unverified";
  const error = settings.bitmindVerificationError || null;
  return {
    state,
    label: state === "verified" ? "Verified" : (state === "invalid" ? "Invalid credentials" : "Configured, not verified"),
    error
  };
}

export function isBitMindSupportedVideoUrl(urlStr) {
  if (!urlStr || typeof urlStr !== "string") return false;
  try {
    const url = new URL(urlStr);
    const host = url.hostname.toLowerCase();
    if (/(^|\.)((x\.com)|(twitter\.com)|(tiktok\.com)|(facebook\.com)|(fb\.watch))$/i.test(host)) return true;
    const path = url.pathname.toLowerCase();
    if (/\.(mp4|webm|mov|m4v|avi|mkv)$/i.test(path)) return true;
    return false;
  } catch {
    return false;
  }
}

function providerIsReady(settings, provider = settings.activeProvider) {
  if (provider === "zerotrue") return Boolean(String(settings.zeroTrueApiKey || "").trim());
  if (isProfileSelection(provider) || provider === "custom") {
    const profile = resolveCustomProfile(settings, "image", provider);
    return Boolean(profile && profile.enabled !== false && customConfigIsReady(profile));
  }
  if (provider === MoodyLens.PROVIDER_ID) return MoodyLens.serverUrlIsValid(settings.moodyLensServerUrl);
  return provider === "bitmind" && Boolean(String(settings.apiKey || "").trim());
}

async function providerIsUsable(settings, provider = settings.activeProvider) {
  if (!providerIsReady(settings, provider)) return false;
  const readiness = getProviderVerificationState(settings, provider);
  if (readiness.state === "invalid") return false;
  if (provider === "zerotrue") return true;
  if (provider === MoodyLens.PROVIDER_ID) return MoodyLens.serverIsUsable(moodyLensConfig(settings));
  if (!isProfileSelection(provider) && provider !== "custom") return true;
  try {
    const profile = resolveCustomProfile(settings, "image", provider);
    const endpoint = new URL(profile.endpoint);
    return await chrome.permissions.contains({ origins: [`${endpoint.origin}/*`] });
  } catch (_) {
    return false;
  }
}

function getProviderVersion(settings, provider) {
  if (provider === "zerotrue") return settings.zeroTrueUpdatedAt || (settings.zeroTrueApiKey ? 1 : 0);
  if (isProfileSelection(provider) || provider === "custom") {
    const profile = resolveCustomProfile(settings, "image", provider);
    return `${profile?.id || "custom"}:${profile?.updatedAt || 0}`;
  }
  if (provider === MoodyLens.PROVIDER_ID) return settings.moodyLensUpdatedAt || 0;
  return settings.apiKeyUpdatedAt || 0;
}

function providerSetupMessage(provider, settings) {
  const readiness = settings ? getProviderVerificationState(settings, provider) : null;
  if (readiness?.state === "invalid") {
    const errText = readiness.error ? ` (${readiness.error})` : "";
    if (provider === "zerotrue") return `ZeroTrue API key failed validation${errText}. Update your key in Settings → Providers.`;
    if (provider === "bitmind") return `BitMind API key failed validation${errText}. Update your key in Settings → Providers.`;
    if (provider === MoodyLens.PROVIDER_ID) return `Mad-Eye Moody Lens server failed validation${errText}. Update address in Settings.`;
    return `Custom REST API failed validation${errText}. Update configuration in Settings.`;
  }
  if (provider === "zerotrue") return "ZeroTrue is not configured. Add your API key in Settings → Providers to enable detection.";
  if (provider === "custom") return "Configure the Custom REST API and grant its API host permission in Settings → Providers.";
  if (provider === MoodyLens.PROVIDER_ID) return "Set the Mad-Eye Moody Lens server address in settings and allow the extension to reach it.";
  return "BitMind is not configured. Add your API key in Settings → Providers to enable detection.";
}

// chrome.storage has no transactions: read-modify-write updates (history, caches) go through
// this queue so two scans finishing together cannot drop each other's entries.
let storageQueue = Promise.resolve();
function serializedStorageUpdate(task) {
  const run = storageQueue.then(task, task);
  storageQueue = run.catch(() => {});
  return run;
}

function makeConcurrencyLimiter(limit) {
  let active = 0;
  const waiters = [];
  return async function limited(task) {
    if (active >= limit) await new Promise(resolve => waiters.push(resolve));
    active++;
    try { return await task(); }
    finally { active--; waiters.shift()?.(); }
  };
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
}

export function sanitizeSourceUrl(value) {
  if (typeof value !== "string" || !value) return "";
  try {
    const url = new URL(value);
    if (!/^https?:$/i.test(url.protocol)) return "";
    url.username = "";
    url.password = "";
    url.search = "";
    url.hash = "";

    let pathname = url.pathname.replace(/\/(token|auth|signature|sig|key|access_token|expires)\/[^/]+/gi, "/$1/[redacted]");
    pathname = pathname.split("/").map(seg => {
      if (seg.length >= 32 && /^[a-z0-9_-]+$/i.test(seg)) {
        return "[redacted]";
      }
      return seg;
    }).join("/");

    url.pathname = pathname;
    return url.toString().slice(0, 512);
  } catch (_) {
    return "";
  }
}

function rawHttpSourceUrl(value) {
  if (typeof value !== "string" || !value) return "";
  try {
    const url = new URL(value);
    if (!/^https?:$/i.test(url.protocol)) return "";
    url.username = "";
    url.password = "";
    url.hash = "";
    return url.toString();
  } catch (_) {
    return "";
  }
}

export function safeSourceUrl(value) {
  return sanitizeSourceUrl(value);
}

export async function makeCacheKey(image, settings, provider) {
  const version = getProviderVersion(settings, provider);
  const hash = await sha256Hex(image);
  return `${provider}:${version}:sha256:${hash}`;
}

const STORAGE_SCHEMA_VERSION = 2;

export async function migrateStorageIfNeeded() {
  const data = await chrome.storage.local.get([
    "storageSchemaVersion", "detectionCache", "videoDetectionCache", "recentDetections", "videoDetectionHistory"
  ]);
  const currentVersion = Number(data.storageSchemaVersion || 1);
  if (currentVersion >= STORAGE_SCHEMA_VERSION) return;

  const updates = { storageSchemaVersion: STORAGE_SCHEMA_VERSION };

  if (data.detectionCache && typeof data.detectionCache === "object") {
    const cleaned = {};
    for (const [k, v] of Object.entries(data.detectionCache)) {
      if (/:https?:\/\//i.test(k) || /^https?:\/\//i.test(k)) {
        continue;
      }
      cleaned[k] = v;
    }
    updates.detectionCache = cleaned;
  }

  if (data.videoDetectionCache && typeof data.videoDetectionCache === "object") {
    const cleaned = {};
    for (const [k, v] of Object.entries(data.videoDetectionCache)) {
      if (/:https?:\/\//i.test(k) || /^https?:\/\//i.test(k)) {
        continue;
      }
      cleaned[k] = v;
    }
    updates.videoDetectionCache = cleaned;
  }

  if (Array.isArray(data.recentDetections)) {
    updates.recentDetections = data.recentDetections.map(item => {
      if (item && typeof item.source === "string" && /^https?:\/\//i.test(item.source)) {
        return { ...item, source: sanitizeSourceUrl(item.source) };
      }
      return item;
    });
  }

  if (Array.isArray(data.videoDetectionHistory)) {
    updates.videoDetectionHistory = await Promise.all(data.videoDetectionHistory.map(async item => {
      if (item && typeof item.sourceUrl === "string" && /^https?:\/\//i.test(item.sourceUrl)) {
        const raw = rawHttpSourceUrl(item.sourceUrl);
        const sourceKey = item.sourceKey || (raw ? `sha256:${await sha256Hex(raw)}` : "");
        return { ...item, sourceUrl: sanitizeSourceUrl(item.sourceUrl), ...(sourceKey ? { sourceKey } : {}) };
      }
      return item;
    }));
  }

  await chrome.storage.local.set(updates);
}

chrome.runtime.onInstalled.addListener(async () => {
  try { await storageAccessReady; } catch (_) {}
  try { await chrome.storage.local.setAccessLevel?.({ accessLevel: "TRUSTED_CONTEXTS" }); } catch (_) {}
  try { await migrateStorageIfNeeded(); } catch (err) { console.warn("Storage migration error:", err); }
  const existing = await chrome.storage.local.get([
    "apiKey", "apiKeyUpdatedAt", "scanEnabled", "videoScanEnabled", "recentDetections", "scanThreshold",
    "detectionCache", "activeProvider", "customProviderConfig",
    "imageProfiles", "videoProfiles", "audioProfiles",
    "audioServerToken", "audioServerUrl", "zeroTrueApiKey", "audioEngineMode",
    "videoActiveProvider", "videoCustomProviderConfig", "videoDetectionCache", "videoDetectionHistory",
    "hoverScanEnabled", "autoScanOnHover", "hoverDelayMs",
    "moodyLensServerUrl", "moodyLensApiKey", "moodyLensUpdatedAt",
  ]);

  // Migration from the standalone video extension, which used the same un-prefixed keys:
  // a custom config with `videoTransport` is a video config and moves to the video engine.
  let imageCustom = existing.customProviderConfig ?? null;
  let videoCustom = existing.videoCustomProviderConfig ?? null;
  let imageProvider = existing.activeProvider;
  let videoProvider = existing.videoActiveProvider;
  if (imageCustom && typeof imageCustom === "object" && "videoTransport" in imageCustom) {
    if (!videoCustom) videoCustom = imageCustom;
    if (imageProvider === "custom" && videoProvider === undefined) videoProvider = "custom";
    imageCustom = null;
    if (imageProvider === "custom") imageProvider = "bitmind";
  }

  const migratedProfiles = migrateLegacyProfilesInStore({
    ...existing,
    customProviderConfig: imageCustom,
    videoCustomProviderConfig: videoCustom,
  });

  const validImageSelection =
    IMAGE_PROVIDERS.includes(imageProvider) || isProfileSelection(imageProvider);
  const validVideoSelection =
    VIDEO_PROVIDERS.includes(videoProvider) || isProfileSelection(videoProvider);
  const validAudioSelection =
    isValidAudioEngineMode(existing.audioEngineMode);

  await chrome.storage.local.set({
    apiKey: existing.apiKey ?? "",                     // BitMind key: shared by image and video
    apiKeyUpdatedAt: existing.apiKeyUpdatedAt ?? (existing.apiKey ? 1 : 0),
    activeProvider: validImageSelection ? imageProvider : "bitmind",
    customProviderConfig: imageCustom,
    imageProfiles: migratedProfiles.imageProfiles,
    videoProfiles: migratedProfiles.videoProfiles,
    audioProfiles: migratedProfiles.audioProfiles,
    scanEnabled: existing.scanEnabled ?? false,
    videoScanEnabled: typeof existing.videoScanEnabled === "boolean" ? existing.videoScanEnabled : false,
    recentDetections: existing.recentDetections ?? [],
    scanThreshold: existing.scanThreshold ?? "standard",
    detectionCache: existing.detectionCache ?? {},
    scanDiagnostics: null,
    audioServerToken: existing.audioServerToken ?? "madeye-local-dev-token-change-me",
    audioServerUrl:   existing.audioServerUrl   ?? "ws://127.0.0.1:8765",
    zeroTrueApiKey:   existing.zeroTrueApiKey   ?? "",
    audioEngineMode:  validAudioSelection ? existing.audioEngineMode : "auto",
    videoActiveProvider: validVideoSelection ? videoProvider : "bitmind",
    videoCustomProviderConfig: videoCustom,
    videoDetectionCache: existing.videoDetectionCache ?? {},
    videoDetectionHistory: existing.videoDetectionHistory ?? [],
    hoverScanEnabled: existing.hoverScanEnabled ?? true,
    autoScanOnHover: existing.autoScanOnHover ?? true,
    hoverDelayMs: existing.hoverDelayMs ?? 400,
    moodyLensServerUrl: existing.moodyLensServerUrl ?? MoodyLens.DEFAULT_SERVER_URL,
    moodyLensApiKey: existing.moodyLensApiKey ?? "",
    moodyLensUpdatedAt: existing.moodyLensUpdatedAt ?? 0,
  });
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: IMAGE_MENU_ID,
      title: "Analyze image with Mad Eye Moody Lens",
      contexts: ["image"]
    });
    chrome.contextMenus.create({
      id: VIDEO_MENU_ID,
      title: "Analyze video with Mad Eye Moody Lens",
      contexts: ["video", "link"]
    });
  });
  try { await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }); } catch (_) {}
  if (existing.scanEnabled || existing.videoScanEnabled === true) await restoreScanner();
});

chrome.runtime.onStartup.addListener(restoreScanner);
async function restoreScanner() {
  const settings = await getStored();
  if (!settings.scanEnabled && !settings.videoScanEnabled) return;
  const imageUsable = await providerIsUsable(settings);
  const videoProvider = settings.videoActiveProvider || "bitmind";
  const videoReadiness = getVideoProviderVerificationState(settings, videoProvider);
  const videoUsable = videoReadiness.state !== "not_configured" && videoReadiness.state !== "invalid";
  if (!imageUsable && !videoUsable) {
    await chrome.storage.local.set({ scanEnabled: false, videoScanEnabled: false });
    return;
  }
  const granted = await chrome.permissions.contains({ origins: ["http://*/*", "https://*/*"] });
  if (granted) {
    try { await registerScanner(); }
    catch (error) { console.warn("Could not restore scanner registration:", error); }
  } else {
    await chrome.storage.local.set({ scanEnabled: false, videoScanEnabled: false });
  }
}

const IMAGE_MENU_ID = "detection-studio-analyze-image";
const VIDEO_MENU_ID = "bitmind-detect-video";  // id kept from the video extension

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  let pending = null;
  if (info.menuItemId === IMAGE_MENU_ID && info.srcUrl) pending = { pendingReviewImage: info.srcUrl };
  if (info.menuItemId === VIDEO_MENU_ID && (info.srcUrl || info.linkUrl)) {
    pending = { pendingReviewVideo: info.srcUrl || info.linkUrl };
  }
  if (!pending) return;
  // Issue the write first (the panel reads it on load), but call sidePanel.open in the same
  // tick: it is only allowed while the click's user gesture is still live.
  const written = chrome.storage.local.set(pending);
  if (tab?.id) {
    try { await chrome.sidePanel.open({ tabId: tab.id }); }
    catch (error) { console.warn("Could not open side panel:", error); }
  }
  await written;
});

async function getStored() {
  return chrome.storage.local.get({
    apiKey: "", apiKeyUpdatedAt: 0, activeProvider: "bitmind", customProviderConfig: null,
    imageProfiles: [], videoProfiles: [], audioProfiles: [],
    audioEngineMode: "auto",
    scanEnabled: false, recentDetections: [], scanThreshold: "standard",
    zeroTrueApiKey: "", zeroTrueUpdatedAt: 0,
    customVerificationState: "unverified", customVerificationError: null,
    videoScanEnabled: false,
    ...VIDEO_PROVIDER_DEFAULTS,
    ...MOODYLENS_DEFAULTS,
  });
}

async function registerScanner() {
  const scripts = await chrome.scripting.getRegisteredContentScripts();
  if (scripts.some(s => s.id === "detection-studio-scanner")) {
    await chrome.scripting.unregisterContentScripts({ ids: ["detection-studio-scanner"] });
  }
  await chrome.scripting.registerContentScripts([{
    id: "detection-studio-scanner",
    matches: ["http://*/*", "https://*/*"],
    js: ["frontend/content.js"], css: ["frontend/overlay.css"],
    runAt: "document_idle", persistAcrossSessions: true
  }]);
}

async function unregisterScanner() {
  const scripts = await chrome.scripting.getRegisteredContentScripts();
  if (scripts.some(s => s.id === "detection-studio-scanner")) {
    await chrome.scripting.unregisterContentScripts({ ids: ["detection-studio-scanner"] });
  }
}

async function injectAndPing(tabId) {
  await chrome.scripting.insertCSS({ target: { tabId }, files: ["frontend/overlay.css"] });
  await chrome.scripting.executeScript({ target: { tabId }, files: ["frontend/content.js"] });
  const scannerSettings = await getScannerSettings();
  await chrome.tabs.sendMessage(tabId, { type: "DS_SETTINGS_CHANGED", settings: scannerSettings });
  const pong = await chrome.tabs.sendMessage(tabId, { type: "DS_PING" });
  if (!pong?.alive) throw new Error("The scanner did not respond. Refresh this webpage and try again.");
  return pong;
}

function trimMemoryCache() {
  const now = Date.now();
  for (const [key, entry] of cache) if (now - entry.time > CACHE_TTL_MS) cache.delete(key);
  while (cache.size > MAX_MEMORY_CACHE) cache.delete(cache.keys().next().value);
}

function cacheable(image, cacheKey) {
  return (image.startsWith("https://") || image.startsWith("http://")) && image.length <= 4096 && cacheKey.length <= 8192;
}

async function readPersistentCache(image, cacheKey) {
  if (!cacheable(image, cacheKey)) return null;
  const saved = await chrome.storage.local.get("detectionCache");
  const all = saved.detectionCache || {};
  const entry = all[cacheKey];
  if (!entry) return null;
  if (Date.now() - entry.time > CACHE_TTL_MS) {
    delete all[cacheKey];
    await chrome.storage.local.set({ detectionCache: all });
    return null;
  }
  return { ok: true, response: entry.response, durationMs: entry.durationMs || 0, cached: true, source: "24-hour local cache" };
}

async function writePersistentCache(image, cacheKey, result) {
  if (!cacheable(image, cacheKey)) return;
  const saved = await chrome.storage.local.get("detectionCache");
  const all = saved.detectionCache || {};
  all[cacheKey] = { time: Date.now(), response: result.response, durationMs: result.durationMs };
  const now = Date.now();
  const entries = Object.entries(all)
    .filter(([, value]) => value && now - value.time <= CACHE_TTL_MS)
    .sort((a, b) => b[1].time - a[1].time)
    .slice(0, MAX_PERSISTENT_CACHE);
  await chrome.storage.local.set({ detectionCache: Object.fromEntries(entries) });
}

async function readJsonResponse(response, providerName) {
  const raw = await response.text();
  let data;
  try { data = raw ? JSON.parse(raw) : {}; }
  catch { data = { raw: raw.slice(0, 2000) }; }
  if (!response.ok) {
    const message = data?.error?.message || data?.message || data?.detail || `${providerName} returned HTTP ${response.status}.`;
    throw new Error(String(message).slice(0, 500));
  }
  if (!data || typeof data !== "object") throw new Error(`${providerName} returned an unsupported response. Expected a JSON object or array.`);
  return data;
}

async function callBitMind(image, apiKey) {
  // Preserve the original extension behaviour: BitMind receives either a
  // webpage image URL or a data URI created by the manual upload panel.
  const response = await fetch(API_ENDPOINT, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "x-bitmind-application": "oracle-api",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ image, rich: true }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });
  const data = await readJsonResponse(response, "BitMind");
  if (typeof data?.isAI !== "boolean") throw new Error("BitMind response did not contain the expected Boolean isAI field.");
  return ProviderEngine.normalizeBitMindResponse(data);
}

function isPrivateOrLocalHostname(hostname) {
  const host = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host === "::1" || host === "::") return true;
  if (host.includes(":")) {
    return host.startsWith("fc") || host.startsWith("fd") || /^fe[89ab]/i.test(host) || host.startsWith("::ffff:");
  }
  const parts = host.split(".");
  if (parts.length === 4 && parts.every(part => /^\d+$/.test(part) && Number(part) <= 255)) {
    const [a, b] = parts.map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }
  return false;
}

function parseDataImage(dataUrl) {
  const match = /^data:(image\/[a-z0-9.+-]+);base64,([a-z0-9+/=\s]+)$/i.exec(dataUrl);
  if (!match) throw new Error("The supplied data URL is not a valid Base64 image.");
  const binary = atob(match[2].replace(/\s/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  if (bytes.byteLength > MAX_UPLOAD_BYTES) throw new Error("Image exceeds the 8 MB upload limit.");
  return new Blob([bytes], { type: match[1].toLowerCase() });
}

export async function readBoundedStreamToBlob(response, maxBytes, sizeExceededMessage, fallbackType = "application/octet-stream") {
  const declaredLength = Number(response.headers.get("content-length") || 0);
  if (declaredLength > maxBytes) throw new Error(sizeExceededMessage);

  const rawType = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  const finalType = rawType || fallbackType;

  if (response.body && typeof response.body.getReader === "function") {
    const reader = response.body.getReader();
    const chunks = [];
    let receivedBytes = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          receivedBytes += value.byteLength;
          if (receivedBytes > maxBytes) {
            try { await reader.cancel(); } catch (_) {}
            throw new Error(sizeExceededMessage);
          }
          chunks.push(value);
        }
      }
    } catch (err) {
      try { await reader.cancel(); } catch (_) {}
      throw err;
    } finally {
      try { reader.releaseLock?.(); } catch (_) {}
    }
    if (receivedBytes === 0) throw new Error("The media URL returned an empty response.");
    return new Blob(chunks, { type: finalType });
  }

  // Fallback for mocked or non-stream responses
  const blob = await response.blob();
  if (blob.size > maxBytes) throw new Error(sizeExceededMessage);
  if (blob.size === 0) throw new Error("The media URL returned an empty response.");
  return finalType ? (blob.type === finalType ? blob : blob.slice(0, blob.size, finalType)) : blob;
}

export async function loadImageBlob(image) {
  if (image.startsWith("data:")) return parseDataImage(image);
  let url;
  try { url = new URL(image); }
  catch { throw new Error("Enter a valid HTTP(S) image URL or upload an image file."); }
  if (!/^https?:$/i.test(url.protocol) || url.username || url.password || isPrivateOrLocalHostname(url.hostname)) {
    throw new Error("For security, image uploads can only fetch public HTTP(S) image URLs. Upload a local file directly instead.");
  }

  let response;
  try {
    response = await fetch(url.toString(), {
      method: "GET", credentials: "omit", cache: "no-store", redirect: "error",
      headers: { "Accept": "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
  } catch (error) {
    if (/redirect/i.test(error?.message || "")) {
      throw new Error("The image URL returned a redirect, which is blocked for security. Upload the image directly instead.");
    }
    throw new Error(`Could not fetch image bytes. Grant access to the image host or upload the image directly. (${error.message})`);
  }
  if (response.redirected || (response.url && !isPublicHttpUrl(response.url))) {
    throw new Error("The image URL redirected to a private or unsupported address.");
  }
  if (!response.ok) throw new Error(`Image host returned HTTP ${response.status}.`);
  let type = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (type === "text/html" || type === "text/plain" || type === "application/json") {
    throw new Error(`The URL returned ${type}, not an image file.`);
  }

  // If content-type is generic, infer from URL pathname
  if (!type || !type.startsWith("image/")) {
    const finalUrl = new URL(response.url || url);
    const pathname = finalUrl.pathname.toLowerCase();
    if (pathname.endsWith(".png")) type = "image/png";
    else if (pathname.endsWith(".webp")) type = "image/webp";
    else if (pathname.endsWith(".gif")) type = "image/gif";
    else type = "image/jpeg";
  }

  return readBoundedStreamToBlob(response, MAX_UPLOAD_BYTES, "Image exceeds the 8 MB upload limit.", type);
}

function blobToDataUri(blob) {
  return blob.arrayBuffer().then(buffer => {
    const bytes = new Uint8Array(buffer);
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return `data:${blob.type || "application/octet-stream"};base64,${btoa(binary)}`;
  });
}

async function callCustomProvider(image, rawConfig) {
  const config = ProviderEngine.validateCustomConfig(rawConfig);
  const headers = new Headers(JSON.parse(config.additionalHeaders || "{}"));
  if (config.authType === "bearer") headers.set("Authorization", `Bearer ${config.apiKey.trim()}`);
  if (config.authType === "header") headers.set(config.authHeaderName.trim(), config.apiKey.trim());

  const modelId = String(config.modelId || "").trim();
  let body;
  let method = "POST";

  if (config.imageTransport === "url_json") {
    if (!/^https?:\/\//i.test(image)) throw new Error("JSON image URL mode requires a public HTTP(S) image URL. Choose another transport for uploaded files.");
    const url = new URL(image);
    if (isPrivateOrLocalHostname(url.hostname)) throw new Error("Private/local image URLs cannot be sent to a remote provider.");
    const payload = { [config.imageField]: image };
    if (modelId && config.modelField) payload[config.modelField] = modelId;
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(payload);
  } else {
    const blob = await loadImageBlob(image);
    const filename = `image.${(blob.type.split("/")[1] || "bin").replace(/[^a-z0-9.+-]/gi, "")}`;
    if (config.imageTransport === "base64_json") {
      const payload = { [config.imageField]: await blobToDataUri(blob) };
      if (modelId && config.modelField) payload[config.modelField] = modelId;
      headers.set("Content-Type", "application/json");
      body = JSON.stringify(payload);
    } else if (config.imageTransport === "multipart") {
      const form = new FormData();
      form.append(config.imageField, blob, filename);
      if (modelId && config.modelField) form.append(config.modelField, modelId);
      body = form;
    } else if (config.imageTransport === "binary") {
      headers.set("Content-Type", blob.type || "application/octet-stream");
      if (modelId && config.modelHeaderName) headers.set(config.modelHeaderName, modelId);
      body = blob;
    }
  }

  const response = await fetch(config.endpoint, {
    method, headers, body, credentials: "omit", redirect: "error",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });
  const raw = await readJsonResponse(response, config.name || "Custom provider");
  const normalized = ProviderEngine.normalizeCustomResponse(raw, config);
  return {
    ...normalized,
    provider: rawConfig?.id ? selectionFromProfileId(rawConfig.id) : normalized.provider,
    profileId: rawConfig?.id || null,
    providerName: rawConfig?.providerName || normalized.providerName,
  };
}

async function callMoodyLensImage(image, settings) {
  // Same byte loading as the Custom provider: data URIs from uploads, public HTTP(S) URLs only.
  const blob = await loadImageBlob(image);
  const result = await MoodyLens.analyzeBlob("image", blob, moodyLensConfig(settings));
  return MoodyLens.toImageResponse(result);
}

async function prepareZeroTrueImageBlob(blob) {
  if (!(blob instanceof Blob) || blob.size === 0) {
    throw new Error("The webpage did not provide a usable image file.");
  }
  if (blob.size > MAX_UPLOAD_BYTES) {
    throw new Error("Image exceeds the 8 MB ZeroTrue upload limit.");
  }

  const mime = String(blob.type || "").toLowerCase();
  if (mime === "image/jpeg" || mime === "image/png") return { blob, extension: mime === "image/png" ? "png" : "jpg" };
  if (!mime.startsWith("image/")) {
    throw new Error(`The webpage URL did not return image content (received ${mime || "unknown content type"}).`);
  }

  // ZeroTrue's public image detector documents JPG/PNG input. Webpages commonly
  // serve WebP, AVIF, GIF or SVG thumbnails, so rasterize those to JPEG before
  // falling back to file upload. This also avoids misleading MIME/filename pairs.
  if (typeof createImageBitmap !== "function" || typeof OffscreenCanvas !== "function") {
    throw new Error(`The image format ${mime} needs browser image conversion, which is unavailable in this context.`);
  }
  let bitmap;
  try {
    bitmap = await createImageBitmap(blob);
    if (!bitmap.width || !bitmap.height) throw new Error("The image has no decodable dimensions.");
    const maxDimension = 2560;
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("Could not create an image conversion canvas.");
    context.drawImage(bitmap, 0, 0, width, height);
    const jpeg = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.92 });
    if (!jpeg.size) throw new Error("Image conversion produced an empty file.");
    if (jpeg.size > MAX_UPLOAD_BYTES) throw new Error("Converted image exceeds the 8 MB ZeroTrue upload limit.");
    return { blob: jpeg, extension: "jpg" };
  } catch (error) {
    throw new Error(`Could not prepare this webpage image for ZeroTrue: ${error.message || "Image conversion failed"}`);
  } finally {
    bitmap?.close?.();
  }
}

async function callZeroTrueImage(image, apiKey) {
  if (!apiKey || !String(apiKey).trim()) {
    throw new Error("Add your ZeroTrue API key in settings first.");
  }

  // Automatic webpage detections and manual uploads now share the same official
  // /analyze/file multipart API. Do not send `input.type: image` to /check: that
  // endpoint rejects it (HTTP 422). Download the public page image, normalize
  // unsupported web formats to JPEG, then upload the actual image bytes.
  const blob = await loadImageBlob(image);
  const prepared = await prepareZeroTrueImageBlob(blob);
  const { data, latencyMs } = await callZeroTrueFileApi(
    prepared.blob,
    apiKey,
    `image.${prepared.extension}`
  );
  return normalizeZeroTrueImageResponse(data, latencyMs);
}

async function analyzeImage(image, source, requestedProvider) {
  if (!image || typeof image !== "string") throw new Error("No image URL or image data was supplied.");
  const settings = await getStored();
  const provider = (requestedProvider && (IMAGE_PROVIDERS.includes(requestedProvider) || isProfileSelection(requestedProvider)))
    ? requestedProvider
    : (settings.activeProvider || "bitmind");
  if (!(await providerIsUsable(settings, provider))) throw new Error(providerSetupMessage(provider, settings));

  trimMemoryCache();
  const cacheKey = await makeCacheKey(image, settings, provider);
  const useCache = cacheable(image, cacheKey);
  const memory = useCache ? cache.get(cacheKey) : null;
  if (memory && Date.now() - memory.time < CACHE_TTL_MS) return { ...memory.result, cached: true };
  if (inFlight.has(cacheKey)) return await inFlight.get(cacheKey);

  const task = (async () => {
    const persisted = useCache ? await readPersistentCache(image, cacheKey) : null;
    if (persisted) {
      cache.set(cacheKey, { time: Date.now(), result: persisted });
      return persisted;
    }
    const start = Date.now();
    let activeProfile = null;
    const response = await withApiConcurrencyLimit(() => {
      if (provider === "zerotrue") return callZeroTrueImage(image, settings.zeroTrueApiKey);
      if (isProfileSelection(provider) || provider === "custom") {
        activeProfile = resolveCustomProfile(settings, "image", provider);
        if (!activeProfile) throw new Error("The selected custom image model is not configured.");
        return callCustomProvider(image, activeProfile);
      }
      if (provider === MoodyLens.PROVIDER_ID) return callMoodyLensImage(image, settings);
      return callBitMind(image, settings.apiKey);
    });
    const result = { ok: true, response, durationMs: Date.now() - start, cached: false, source, provider };
    await markRuntimeVerification("image", provider, activeProfile);
    if (useCache) {
      cache.set(cacheKey, { time: Date.now(), result });
      await writePersistentCache(image, cacheKey, result);
    }

    const sanitizedSource = (typeof source === "string" && /^https?:\/\//i.test(source))
      ? sanitizeSourceUrl(source)
      : (image.startsWith("data:") ? "Uploaded image" : String(source || "").slice(0, 100));
    const item = {
      time: Date.now(), provider: response.provider, providerName: response.providerName,
      model: response.model, isAI: response.isAI, verdict: response.verdict,
      confidence: response.confidence, similarity: response.similarity, source: sanitizedSource
    };
    await serializedStorageUpdate(async () => {
      const { recentDetections } = await getStored();
      const history = Array.isArray(recentDetections) ? recentDetections : [];
      await chrome.storage.local.set({ recentDetections: [item, ...history].slice(0, 30) });
    });
    return result;
  })();
  inFlight.set(cacheKey, task);
  try { return await task; }
  finally { inFlight.delete(cacheKey); }
}

function getAudioProviderVerificationState(settings, selection) {
  const mode = selection || settings.audioEngineMode || "auto";
  if (mode === "zerotrue") return getProviderVerificationState(settings, "zerotrue");
  if (mode === MoodyLens.PROVIDER_ID) return getProviderVerificationState(settings, MoodyLens.PROVIDER_ID);
  if (isProfileSelection(mode) || mode === "custom") {
    const profile = resolveCustomProfile(settings, "audio", mode);
    if (!profile || profile.enabled === false) return { state: "not_configured", label: "Not configured", error: null };
    try {
      globalThis.AudioProviderEngine.validateCustomConfig(profile);
      return profile.verified
        ? { state: "verified", label: "Verified", error: null }
        : { state: "unverified", label: "Configured, not verified", error: null };
    } catch {
      return { state: "not_configured", label: "Not configured", error: null };
    }
  }
  return { state: "unverified", label: "Local / Auto", error: null };
}

async function getProviderPublicStatus(settings) {
  const activeProvider = settings.activeProvider || "bitmind";
  const videoActiveProvider = settings.videoActiveProvider || "bitmind";
  const audioEngineMode = settings.audioEngineMode || "auto";
  const imageReadiness = getProviderVerificationState(settings, activeProvider);
  const videoReadiness = getVideoProviderVerificationState(settings, videoActiveProvider);
  const audioReadiness = getAudioProviderVerificationState(settings, audioEngineMode);
  const bitmindReadiness = getProviderVerificationState(settings, "bitmind");
  const zeroTrueReadiness = getProviderVerificationState(settings, "zerotrue");
  const customReadiness = getProviderVerificationState(settings, "custom");
  const moodyLensReadiness = getProviderVerificationState(settings, MoodyLens.PROVIDER_ID);

  const imageProfiles = (settings.imageProfiles || []).map(p => sanitizePublicProfile(p, "image"));
  const videoProfiles = (settings.videoProfiles || []).map(p => sanitizePublicProfile(p, "video"));
  const audioProfiles = (settings.audioProfiles || []).map(p => sanitizePublicProfile(p, "audio"));

  const profileReadinessById = {};
  for (const p of imageProfiles) {
    profileReadinessById[p.selectionKey] = getProviderVerificationState(settings, p.selectionKey);
  }
  for (const p of videoProfiles) {
    profileReadinessById[p.selectionKey] = getVideoProviderVerificationState(settings, p.selectionKey);
  }
  for (const p of audioProfiles) {
    profileReadinessById[p.selectionKey] = getAudioProviderVerificationState(settings, p.selectionKey);
  }

  const activeImgProfile = isProfileSelection(activeProvider) ? resolveCustomProfile(settings, "image", activeProvider) : null;
  const activeVidProfile = isProfileSelection(videoActiveProvider) ? resolveCustomProfile(settings, "video", videoActiveProvider) : null;

  return {
    activeProvider,
    videoActiveProvider,
    audioEngineMode,
    imageReadiness,
    videoReadiness,
    audioReadiness,
    bitmindReadiness,
    zeroTrueReadiness,
    customReadiness,
    moodyLensReadiness,
    imageProfiles,
    videoProfiles,
    audioProfiles,
    profileReadinessById,
    activeImageProfileName: activeImgProfile?.name || null,
    activeVideoProfileName: activeVidProfile?.name || null,
    activeProviderConfigured: imageReadiness.state !== "not_configured" && imageReadiness.state !== "invalid",
    activeProviderVerified: imageReadiness.state === "verified",
    videoProviderConfigured: videoReadiness.state !== "not_configured" && videoReadiness.state !== "invalid",
    videoProviderVerified: videoReadiness.state === "verified",
    bitmindConfigured: bitmindReadiness.state !== "not_configured",
    zeroTrueConfigured: zeroTrueReadiness.state !== "not_configured",
    customConfigured: customReadiness.state !== "not_configured",
    customProviderName: activeImgProfile?.name || settings.customProviderConfig?.name || "Custom REST API",
    moodyLensConfigured: moodyLensReadiness.state !== "not_configured",
    scanEnabled: Boolean(settings.scanEnabled),
    videoScanEnabled: Boolean(settings.videoScanEnabled),
    scanThreshold: settings.scanThreshold || "standard"
  };
}

async function getScannerSettings() {
  const settings = await getStored();
  const activeProvider = settings.activeProvider || "bitmind";
  const videoActiveProvider = settings.videoActiveProvider || "bitmind";
  const imageReadiness = getProviderVerificationState(settings, activeProvider);
  const videoReadiness = getVideoProviderVerificationState(settings, videoActiveProvider);
  return {
    scanEnabled: Boolean(settings.scanEnabled),
    videoScanEnabled: Boolean(settings.videoScanEnabled),
    scanThreshold: settings.scanThreshold || "standard",
    activeProvider,
    videoActiveProvider,
    imageReadiness,
    videoReadiness,
    providerConfigured: imageReadiness.state !== "not_configured" && imageReadiness.state !== "invalid",
    providerVerified: imageReadiness.state === "verified",
    videoProviderConfigured: videoReadiness.state !== "not_configured" && videoReadiness.state !== "invalid",
    videoProviderVerified: videoReadiness.state === "verified",
    providerVersion: getProviderVersion(settings, activeProvider)
  };
}

async function broadcastScannerSettings() {
  const scannerSettings = await getScannerSettings();
  const tabs = await chrome.tabs.query({});
  await Promise.all(tabs.filter(tab => tab.id && /^https?:/.test(tab.url || "")).map(tab =>
    chrome.tabs.sendMessage(tab.id, { type: "DS_SETTINGS_CHANGED", settings: scannerSettings }).catch(() => null)
  ));
}

// A key test can finish after the user saves a different key.
async function recordSavedKeyVerification(keyField, testedKey, verification) {
  const applied = await serializedStorageUpdate(async () => {
    const saved = await chrome.storage.local.get(keyField);
    if (String(saved[keyField] || "").trim() !== testedKey) return false;
    await chrome.storage.local.set(verification);
    return true;
  });
  if (applied) await broadcastScannerSettings();
}

async function markRuntimeVerification(modality, provider, matchedProfile = null) {
  let changed = false;
  if (provider === MoodyLens.PROVIDER_ID) {
    changed = await serializedStorageUpdate(async () => {
      const saved = await chrome.storage.local.get({ moodyLensVerificationState: "unverified" });
      if (saved.moodyLensVerificationState === "verified") return false;
      await chrome.storage.local.set({ moodyLensVerificationState: "verified", moodyLensVerificationError: null });
      return true;
    });
  } else if (provider === "bitmind") {
    changed = await serializedStorageUpdate(async () => {
      const saved = await chrome.storage.local.get({ apiKey: "", bitmindVerificationState: "unverified" });
      if (!String(saved.apiKey || "").trim() || saved.bitmindVerificationState === "verified") return false;
      await chrome.storage.local.set({ bitmindVerificationState: "verified", bitmindVerificationError: null });
      return true;
    });
  } else if (provider === "zerotrue") {
    changed = await serializedStorageUpdate(async () => {
      const saved = await chrome.storage.local.get({ zeroTrueApiKey: "", zeroTrueVerificationState: "unverified" });
      if (!String(saved.zeroTrueApiKey || "").trim() || saved.zeroTrueVerificationState === "verified") return false;
      await chrome.storage.local.set({ zeroTrueVerificationState: "verified", zeroTrueVerificationError: null });
      return true;
    });
  } else if (isProfileSelection(provider) || provider === "custom" || matchedProfile) {
    const listKey = storageKeyForModality(modality);
    const targetId = matchedProfile?.id || (isProfileSelection(provider) ? profileIdFromSelection(provider) : "");
    changed = await serializedStorageUpdate(async () => {
      const stored = await chrome.storage.local.get({ [listKey]: [], customVerificationState: "unverified" });
      const list = Array.isArray(stored[listKey]) ? [...stored[listKey]] : [];
      const idx = list.findIndex(p =>
        (targetId && p.id === targetId) ||
        (matchedProfile && p.endpoint === matchedProfile.endpoint && (p.modelId || "") === (matchedProfile.modelId || ""))
      );
      let didUpdate = false;
      const updates = {};
      if (idx >= 0 && !list[idx].verified) {
        list[idx] = { ...list[idx], verified: true, verifiedAt: Date.now() };
        updates[listKey] = list;
        didUpdate = true;
      }
      if (modality === "image" && provider === "custom" && stored.customVerificationState !== "verified") {
        updates.customVerificationState = "verified";
        updates.customVerificationError = null;
        didUpdate = true;
      }
      if (didUpdate) await chrome.storage.local.set(updates);
      return didUpdate;
    });
  }
  if (changed) await broadcastScannerSettings();
}

// ==================================================================
// VIDEO DEEPFAKE DETECTION (from backend_for_video_testing)
// ==================================================================
// Storage: videoActiveProvider, videoCustomProviderConfig, videoDetectionCache,
// videoDetectionHistory, hoverScanEnabled, autoScanOnHover, hoverDelayMs, pendingReviewVideo.
// Shared with image: apiKey / apiKeyUpdatedAt (one BitMind key) and the moodyLens* server config.

const VIDEO_PROVIDERS = ["bitmind", "zerotrue", "custom", MoodyLens.PROVIDER_ID];
const BITMIND_VIDEO_ENDPOINT = "https://api.bitmind.ai/oracle/v1/34/detect-video";
const BITMIND_VIDEO_UPLOAD_URL_ENDPOINT = "https://api.bitmind.ai/oracle/v1/34/get-video-upload-url";
const BITMIND_VIDEO_DIRECT_UPLOAD_MAX_BYTES = 10 * 1024 * 1024; // API Gateway direct-upload limit
const BITMIND_VIDEO_MAX_BYTES = 200 * 1024 * 1024; // documented presigned-upload limit
const VIDEO_REQUEST_TIMEOUT_MS = 60000;
const VIDEO_MAX_FRAMES = 3;
const VIDEO_MAX_CACHE = 150;
const VIDEO_MAX_HISTORY = 250;
// chrome.storage.local holds ~10 MB for image + audio + video together: frame thumbnails
// (data URIs) are kept only for the newest history items, and never in the result cache.
const VIDEO_HISTORY_THUMBNAILS = 50;
const VIDEO_MAX_THUMBNAIL_CHARS = 48 * 1024;
const videoMemoryCache = new Map();
const videoInFlight = new Map();
const withVideoConcurrencyLimit = makeConcurrencyLimiter(3);

async function getVideoSettings() {
  return chrome.storage.local.get({
    apiKey: "", apiKeyUpdatedAt: 0,
    zeroTrueApiKey: "", zeroTrueUpdatedAt: 0,
    imageProfiles: [], videoProfiles: [], audioProfiles: [],
    ...VIDEO_PROVIDER_DEFAULTS,
    hoverScanEnabled: true, autoScanOnHover: true, hoverDelayMs: 400,
    ...MOODYLENS_DEFAULTS,
  });
}

function videoProviderVersion(settings, provider) {
  if (provider === "zerotrue") return settings.zeroTrueUpdatedAt || (settings.zeroTrueApiKey ? 1 : 0);
  if (isProfileSelection(provider) || provider === "custom") {
    const profile = resolveCustomProfile(settings, "video", provider);
    return profile?.updatedAt || settings.videoCustomProviderConfig?.updatedAt || 0;
  }
  if (provider === MoodyLens.PROVIDER_ID) return settings.moodyLensUpdatedAt || 0;
  return settings.apiKeyUpdatedAt || 0;
}

function getVideoProviderVerificationState(settings, provider) {
  if (!isProfileSelection(provider) && provider !== "custom") return getProviderVerificationState(settings, provider);
  const profile = resolveCustomProfile(settings, "video", provider);
  if (!profile || profile.enabled === false) return { state: "not_configured", label: "Not configured", error: null };
  try {
    VideoProviderEngine.validateCustomConfig(profile);
    return profile.verified
      ? { state: "verified", label: "Verified", error: null }
      : { state: "unverified", label: "Configured, not verified", error: null };
  } catch {
    return { state: "not_configured", label: "Not configured", error: null };
  }
}

async function videoProviderIsUsable(settings, provider = settings.videoActiveProvider) {
  const readiness = getVideoProviderVerificationState(settings, provider);
  if (readiness.state === "not_configured" || readiness.state === "invalid") return false;
  if (provider === "zerotrue") return true;
  if (provider === "bitmind") return true;
  if (provider === MoodyLens.PROVIDER_ID) return MoodyLens.serverIsUsable(moodyLensConfig(settings));
  if (isProfileSelection(provider) || provider === "custom") {
    try {
      const profile = resolveCustomProfile(settings, "video", provider);
      if (!profile || profile.enabled === false) return false;
      const endpoint = new URL(profile.endpoint);
      return await chrome.permissions.contains({ origins: [`${endpoint.origin}/*`] });
    } catch (_) {
      return false;
    }
  }
  return false;
}

function videoSetupMessage(provider, settings) {
  const readiness = getVideoProviderVerificationState(settings, provider);
  if (readiness.state === "invalid") {
    const errText = readiness.error ? ` (${readiness.error})` : "";
    if (provider === "zerotrue") return `ZeroTrue API key failed validation${errText}. Update your key in Settings → Providers.`;
    if (provider === "bitmind") return `BitMind API key failed validation${errText}. Update your key in Settings → Providers.`;
    if (provider === MoodyLens.PROVIDER_ID) return `Mad-Eye Moody Lens server failed validation${errText}. Update address in Settings.`;
    const profileName = resolveCustomProfile(settings, "video", provider)?.name || "Custom Video REST API";
    return `${profileName} failed validation${errText}. Update configuration in Settings.`;
  }
  if (provider === "zerotrue") return "ZeroTrue is not configured. Add your API key in Settings → Providers to enable detection.";
  if (isProfileSelection(provider) || provider === "custom") {
    const profileName = resolveCustomProfile(settings, "video", provider)?.name || "Custom Video REST API";
    return `Configure ${profileName} and grant its API host permission in settings.`;
  }
  if (provider === MoodyLens.PROVIDER_ID) return "Set the Mad-Eye Moody Lens server address in settings and allow the extension to reach it.";
  return "BitMind is not configured. Add your API key in Settings → Providers to enable detection.";
}

function isPublicHttpUrl(value) {
  try {
    const url = new URL(value);
    return /^https?:$/.test(url.protocol) && !url.username && !url.password && !isPrivateOrLocalHostname(url.hostname);
  } catch (_) {
    return false;
  }
}

/** Captured frames as [{dataUri, timestamp}], newest API first: payload.frames, else payload.frameDataUri. */
function videoFrames(payload) {
  const isImageData = value => typeof value === "string" && value.startsWith("data:image/");
  const frames = Array.isArray(payload.frames)
    ? payload.frames.filter(frame => isImageData(frame?.dataUri))
    : [];
  if (!frames.length && isImageData(payload.frameDataUri)) {
    frames.push({ dataUri: payload.frameDataUri, timestamp: payload.timestamp ?? 0 });
  }
  const limit = payload.explicitFrameExtraction ? 8 : VIDEO_MAX_FRAMES;
  return frames.slice(0, limit);
}

function dataUriToBlob(dataUri, maxBytes) {
  const match = /^data:([a-z0-9.+-]+\/[a-z0-9.+-]+);base64,([a-z0-9+/=\s]+)$/i.exec(dataUri);
  if (!match) throw new Error("The captured frame is not a valid Base64 data URL.");
  const binary = atob(match[2].replace(/\s/g, ""));
  if (binary.length > maxBytes) throw new Error(`The captured frame exceeds the ${Math.round(maxBytes / 1048576)} MB limit.`);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: match[1].toLowerCase() });
}

/** Stable cache identity: the public URL, a caller-supplied hash, or a SHA-256 of the frames. */
async function videoCacheIdentity(payload) {
  if (typeof payload.videoUrl === "string" && /^https?:\/\//i.test(payload.videoUrl) && payload.videoUrl.length <= 4096) {
    return `url:sha256:${await sha256Hex(payload.videoUrl)}`;
  }
  if (typeof payload.cacheHash === "string" && /^[\w:.-]{8,128}$/.test(payload.cacheHash)) return `hash:${payload.cacheHash}`;
  // Hash ALL frame bytes. The old key (the first 100 characters of the data URI) is the same
  // JPEG header for almost every frame, so different videos collided and got each other's verdict.
  const frames = videoFrames(payload);
  if (frames.length) return `frames:${await sha256Hex(frames.map(frame => frame.dataUri).join("|"))}`;
  return null;
}

async function callCustomVideoProvider(payload, rawConfig, selectionId = "custom") {
  const config = VideoProviderEngine.validateCustomConfig(rawConfig);
  const videoMode = config.videoMode || "auto";
  const modelFields = config.modelId && config.modelField ? { [config.modelField]: config.modelId } : {};

  async function postCustomVideoRequest(body, contentType = null, withModelHeader = false) {
    const headers = new Headers(JSON.parse(config.additionalHeaders || "{}"));
    if (config.authType === "bearer") headers.set("Authorization", `Bearer ${config.apiKey.trim()}`);
    if (config.authType === "header") headers.set(config.authHeaderName.trim(), config.apiKey.trim());
    if (contentType) headers.set("Content-Type", contentType);
    if (withModelHeader && config.modelId && config.modelHeaderName) {
      headers.set(config.modelHeaderName, config.modelId);
    }
    const response = await fetch(config.endpoint, {
      method: "POST", headers, body, credentials: "omit", redirect: "error",
      signal: AbortSignal.timeout(VIDEO_REQUEST_TIMEOUT_MS)
    });
    const rawData = await readJsonResponse(response, config.name);
    const normalized = VideoProviderEngine.normalizeCustomResponse(rawData, config);
    return {
      ...normalized,
      provider: selectionId || "custom",
      providerName: config.name,
    };
  }

  async function sendBlobOrFrame(blob, filename = "frame.jpg") {
    if (config.videoTransport === "base64_json") {
      const dataUri = await blobToDataUri(blob);
      return postCustomVideoRequest(JSON.stringify({ [config.videoField]: dataUri, ...modelFields }), "application/json");
    }
    if (config.videoTransport === "multipart") {
      const form = new FormData();
      form.append(config.videoField, blob, filename);
      for (const [name, value] of Object.entries(modelFields)) form.append(name, value);
      return postCustomVideoRequest(form, null, true);
    }
    if (config.videoTransport === "binary") {
      return postCustomVideoRequest(blob, blob.type || "application/octet-stream", true);
    }
    throw new Error(`Provider "${config.name}" is configured for URL JSON and cannot upload a binary video file.`);
  }

  const frames = videoFrames(payload);
  const publicUrl = payload.videoUrl && isPublicHttpUrl(payload.videoUrl) ? payload.videoUrl : null;
  const hasVideoFile = Boolean(payload.videoFileIsVideo && payload.videoFile instanceof Blob);

  // Explicit direct-video mode never silently substitutes extracted frames.
  if (videoMode === "direct_video") {
    if (config.videoTransport === "url_json") {
      if (!publicUrl) throw new Error(`Provider "${config.name}" requires a public video URL in direct-video mode.`);
      const res = await postCustomVideoRequest(JSON.stringify({ [config.videoField]: publicUrl, ...modelFields }), "application/json");
      return { ...res, evidenceSource: "whole_video" };
    }
    if (hasVideoFile) {
      const res = await sendBlobOrFrame(payload.videoFile, payload.videoFileName || "video.mp4");
      return { ...res, evidenceSource: "whole_video" };
    }
    if (publicUrl) {
      const blob = await fetchPublicVideo(publicUrl, { referrerUrl: payload.referrerUrl, includeSession: true });
      const res = await sendBlobOrFrame(blob, "video.mp4");
      return { ...res, evidenceSource: "whole_video" };
    }
    throw new Error(`Provider "${config.name}" is set to direct-video mode and requires a video file or public video URL.`);
  }

  // Direct uploaded file in auto mode (when transport supports files).
  if (hasVideoFile && videoMode === "auto" && (!payload.explicitFrameExtraction || !frames.length)) {
    const res = await sendBlobOrFrame(payload.videoFile, payload.videoFileName || "video.mp4");
    return { ...res, evidenceSource: "whole_video" };
  }

  // Explicit extracted-frames or multi-frame fallback.
  if (frames.length > 1 || (videoMode === "extracted_frames" && frames.length >= 1)) {
    if (config.videoTransport === "url_json" && videoMode === "extracted_frames") {
      throw new Error(`Provider "${config.name}" uses URL JSON transport and cannot analyse extracted frames as URLs.`);
    }
    if (frames.length === 1) {
      const frame = frames[0];
      let res;
      if (config.videoTransport === "base64_json") {
        res = await postCustomVideoRequest(JSON.stringify({ [config.videoField]: frame.dataUri, ...modelFields }), "application/json");
      } else {
        res = await sendBlobOrFrame(dataUriToBlob(frame.dataUri, MAX_UPLOAD_BYTES), "frame.jpg");
      }
      return {
        ...res,
        frameBreakdown: [{ timestamp: frame.timestamp ?? 0, isAI: res.isAI, confidence: res.confidence }],
        evidenceSource: "captured_frames",
        evidenceTimeUnit: "seconds",
        evidenceScoreType: "provider_score",
      };
    }

    const frameResults = [];
    for (const frame of frames) {
      try {
        let norm;
        if (config.videoTransport === "base64_json") {
          norm = await postCustomVideoRequest(JSON.stringify({ [config.videoField]: frame.dataUri, ...modelFields }), "application/json");
        } else {
          norm = await sendBlobOrFrame(dataUriToBlob(frame.dataUri, MAX_UPLOAD_BYTES), "frame.jpg");
        }
        frameResults.push({ timestamp: frame.timestamp ?? 0, isAI: norm.isAI, confidence: norm.confidence });
      } catch (err) {
        console.warn("Error scanning frame with custom provider at " + frame.timestamp, err);
      }
    }
    if (!frameResults.length) {
      throw new Error(`Provider "${config.name}" failed to analyse any captured video frames.`);
    }
    const aiCount = frameResults.filter(f => f.isAI).length;
    const avgConfidence = Number((frameResults.reduce((acc, f) => acc + (f.confidence ?? 0.5), 0) / frameResults.length).toFixed(4));
    const isAI = aiCount >= (frameResults.length / 2);
    return {
      provider: selectionId || "custom",
      providerName: config.name,
      model: config.modelId || config.name,
      isAI,
      confidence: avgConfidence,
      similarity: null,
      verdict: avgConfidence < 0.58 ? "uncertain" : (isAI ? "likely_ai" : "likely_not_ai"),
      frameBreakdown: frameResults,
      evidenceSource: "captured_frames",
      evidenceTimeUnit: "seconds",
      evidenceScoreType: "provider_score",
      explanation: isAI
        ? `${config.name} detected deepfake artifacts across ${aiCount}/${frameResults.length} analyzed frames.`
        : `${config.name} evaluated the video as authentic across ${frameResults.length} analyzed frames.`,
      rawResponse: { frameResults },
    };
  }

  const frameUri = frames[0]?.dataUri || null;
  if (config.videoTransport === "url_json" || config.videoTransport === "base64_json") {
    const target = config.videoTransport === "url_json" ? (publicUrl || frameUri) : (frameUri || publicUrl);
    if (!target) throw new Error("This video has no public URL or captured frame to send to the provider.");
    return postCustomVideoRequest(JSON.stringify({ [config.videoField]: target, ...modelFields }), "application/json");
  }
  if (config.videoTransport === "multipart") {
    if (frameUri) return sendBlobOrFrame(dataUriToBlob(frameUri, MAX_UPLOAD_BYTES), "frame.jpg");
    if (publicUrl) {
      const form = new FormData();
      form.append(config.videoField, publicUrl);
      for (const [name, value] of Object.entries(modelFields)) form.append(name, value);
      return postCustomVideoRequest(form, null, true);
    }
    throw new Error("This video has no public URL or captured frame to send to the provider.");
  }
  if (!frameUri) throw new Error("Binary transport needs a captured frame. Play the video for a moment and scan again.");
  return sendBlobOrFrame(dataUriToBlob(frameUri, MAX_UPLOAD_BYTES), "frame.jpg");
}

function safeVideoReferrer(value) {
  if (!isPublicHttpUrl(value)) return "";
  try {
    const referrer = new URL(value);
    referrer.username = "";
    referrer.password = "";
    referrer.hash = "";
    // Only the origin is sent cross-site by the policy below. Strip query strings
    // up front as an additional privacy guard for signed/player-page URLs.
    referrer.search = "";
    return referrer.href;
  } catch (_) {
    return "";
  }
}

export async function fetchPublicVideo(url, options = {}) {
  if (!isPublicHttpUrl(url)) throw new Error("Enter a public HTTP or HTTPS video URL.");
  let response;
  const useBrowserSession = options.includeSession === true;
  const referrer = useBrowserSession ? safeVideoReferrer(options.referrerUrl) : "";
  try {
    // BitMind URL uploads may point to sources that require the user's signed-in
    // browser session or an originating-page referrer. Only the BitMind path opts
    // into credentials, after the user grants permission for this exact media host.
    // Cookies are sent only to that host; cross-site referrers are reduced to origin.
    response = await fetch(url, {
      method: "GET", credentials: useBrowserSession ? "include" : "omit", cache: "no-store", redirect: "error",
      ...(referrer ? { referrer, referrerPolicy: "strict-origin-when-cross-origin" } : { referrerPolicy: "no-referrer" }),
      signal: AbortSignal.timeout(180000)
    });
  } catch (error) {
    const detail = error?.message || String(error);
    if (/redirect/i.test(detail)) {
      throw new Error("The video URL returned a redirect, which is blocked for security. Download the video from its source while signed in, then drop the saved video file into the extension.");
    }
    if (/permission|host permission|access.*denied|failed to fetch/i.test(detail)) {
      throw new Error(`Chrome could not download this video from ${new URL(url).origin}. Grant access to that site and retry. (${detail})`);
    }
    throw new Error(`Could not download the video URL: ${detail}`);
  }
  if (response.redirected || (response.url && !isPublicHttpUrl(response.url))) {
    throw new Error("The video URL redirected to a private or unsupported address.");
  }
  if (response.status === 401 || response.status === 403) {
    throw new Error(`The video host denied the download (HTTP ${response.status}). The URL may require a signed-in browser session, a valid download token, or an originating-page referrer. Chrome site permission cannot override a server-side denial. Download the video from its source while signed in, then drop the saved video file into the extension.`);
  }
  if (!response.ok) throw new Error(`Video host returned HTTP ${response.status}.`);
  const type = (response.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  const path = new URL(response.url || url).pathname.toLowerCase();
  const hasVideoExtension = /\.(mp4|m4v|mov|avi|mkv|webm|wmv)$/.test(path);
  if (type === "text/html" || type === "text/plain" || type === "application/json") {
    throw new Error("The video URL returned an HTML or text page, not a video file.");
  }
  if (!type.startsWith("video/") && !["application/octet-stream", "application/mp4", "binary/octet-stream"].includes(type) && !hasVideoExtension) {
    throw new Error(`The URL returned ${type || "an unknown content type"}, not a video file. Use a direct downloadable MP4, MOV, AVI, MKV, WebM, or WMV URL.`);
  }
  return readBoundedStreamToBlob(response, BITMIND_VIDEO_MAX_BYTES, "The video is larger than BitMind's 200 MB upload limit.", type || "video/mp4");
}

function bitMindVideoFileInfo(filename, blob) {
  const cleanName = String(filename || "video.mp4").split(/[\\/]/).pop().replace(/[^a-z0-9._-]/gi, "_").slice(0, 120) || "video.mp4";
  let ext = (cleanName.split(".").pop() || "").toLowerCase();
  const mimeByExt = {
    mp4: "video/mp4", m4v: "video/x-m4v", mov: "video/quicktime", avi: "video/x-msvideo",
    mkv: "video/x-matroska", webm: "video/webm", wmv: "video/x-ms-wmv"
  };
  if (!mimeByExt[ext]) {
    const mime = String(blob?.type || "").toLowerCase();
    const match = Object.entries(mimeByExt).find(([, value]) => value === mime);
    ext = match?.[0] || "mp4";
  }
  return { filename: /\.[a-z0-9]{2,5}$/i.test(cleanName) ? cleanName : `${cleanName}.${ext}`, ext, contentType: mimeByExt[ext] || blob?.type || "video/mp4" };
}

function bitMindAuthHeaders(apiKey, contentType = "") {
  const headers = {
    Authorization: `Bearer ${String(apiKey || "").trim()}`,
    "x-bitmind-application": "oracle-api"
  };
  if (contentType) headers["Content-Type"] = contentType;
  return headers;
}

function requireBitMindVideoVerdict(raw, sourceLabel) {
  const normalized = VideoProviderEngine.normalizeBitMindResponse(raw);
  if (typeof normalized.isAI !== "boolean") {
    throw new Error(`${sourceLabel} succeeded but did not return a Boolean AI verdict. The result was not classified as authentic or AI-generated.`);
  }
  return normalized;
}

async function callBitMindVideoUrl(videoUrl, apiKey) {
  const response = await fetch(BITMIND_VIDEO_ENDPOINT, {
    method: "POST", headers: bitMindAuthHeaders(apiKey, "application/json"), credentials: "omit", redirect: "error",
    body: JSON.stringify({ video: videoUrl, rich: true }),
    signal: AbortSignal.timeout(180000)
  });
  const data = await readJsonResponse(response, "BitMind Video URL");
  return { ...requireBitMindVideoVerdict(data, "BitMind Video URL analysis"), evidenceSource: "whole_video" };
}

async function callBitMindVideoBlob(blob, filename, apiKey) {
  if (!(blob instanceof Blob)) throw new Error("The selected video could not be read as a file.");
  if (!blob.size) throw new Error("The selected video file is empty.");
  if (blob.size > BITMIND_VIDEO_MAX_BYTES) throw new Error("BitMind supports video uploads up to 200 MB.");
  const fileInfo = bitMindVideoFileInfo(filename, blob);
  const authHeaders = bitMindAuthHeaders(apiKey);

  // BitMind documents direct multipart uploads for files up to 10 MB.
  if (blob.size <= BITMIND_VIDEO_DIRECT_UPLOAD_MAX_BYTES) {
    const form = new FormData();
    form.append("video", blob, fileInfo.filename);
    form.append("rich", "true");
    const response = await fetch(BITMIND_VIDEO_ENDPOINT, {
      method: "POST", headers: authHeaders, body: form, credentials: "omit", redirect: "error",
      signal: AbortSignal.timeout(180000)
    });
    const data = await readJsonResponse(response, "BitMind Video Upload");
    return { ...requireBitMindVideoVerdict(data, "BitMind video upload"), evidenceSource: "whole_video" };
  }

  // Larger videos use BitMind's documented three-stage S3 flow:
  // request a presigned upload, POST its exact fields + file to S3, then detect the S3 videoUrl.
  const presignResponse = await fetch(BITMIND_VIDEO_UPLOAD_URL_ENDPOINT, {
    method: "POST", headers: bitMindAuthHeaders(apiKey, "application/json"), credentials: "omit", redirect: "error",
    body: JSON.stringify({ filename: fileInfo.filename, contentType: fileInfo.contentType }),
    signal: AbortSignal.timeout(60000)
  });
  const presign = await readJsonResponse(presignResponse, "BitMind Video Upload Setup");
  if (!presign?.url || !presign?.videoUrl || !presign?.fields || typeof presign.fields !== "object") {
    throw new Error("BitMind returned incomplete presigned-upload details.");
  }
  const s3Form = new FormData();
  for (const [name, value] of Object.entries(presign.fields)) {
    if (value !== undefined && value !== null) s3Form.append(name, String(value));
  }
  s3Form.append("file", blob, fileInfo.filename);
  const uploadResponse = await fetch(presign.url, {
    method: "POST", body: s3Form, credentials: "omit", redirect: "error",
    signal: AbortSignal.timeout(180000)
  });
  if (!uploadResponse.ok) {
    const detail = (await uploadResponse.text().catch(() => "")).slice(0, 350);
    throw new Error(`BitMind's temporary video upload failed (HTTP ${uploadResponse.status})${detail ? `: ${detail}` : "."}`);
  }

  const detectResponse = await fetch(BITMIND_VIDEO_ENDPOINT, {
    method: "POST", headers: bitMindAuthHeaders(apiKey, "application/json"), credentials: "omit", redirect: "error",
    body: JSON.stringify({ video: presign.videoUrl, rich: true, startTime: 0, fps: 30 }),
    signal: AbortSignal.timeout(180000)
  });
  const data = await readJsonResponse(detectResponse, "BitMind Video Detection");
  return { ...requireBitMindVideoVerdict(data, "BitMind video detection"), evidenceSource: "whole_video" };
}

async function callBitMindVideo(payload, apiKey) {
  if (!String(apiKey || "").trim()) throw new Error("BitMind API key is not configured.");

  let lastWholeVideoError = null;
  const frames = videoFrames(payload);

  // Local File/Blob payloads are supported for direct upload. If the runtime message
  // cannot carry the File object, the captured-frame path below remains available.
  if (payload.videoFileIsVideo && payload.videoFile instanceof Blob) {
    try {
      return await callBitMindVideoBlob(payload.videoFile, payload.videoFileName || "video.mp4", apiKey);
    } catch (error) {
      lastWholeVideoError = error;
      if (!frames.length) throw error;
      console.warn("BitMind whole-video upload failed; trying captured frames:", error.message);
    }
  }

  if (payload.videoUrl && isPublicHttpUrl(payload.videoUrl)) {
    if (!isBitMindSupportedVideoUrl(payload.videoUrl) && !frames.length) {
      throw new Error("BitMind video detection currently supports X/Twitter, TikTok, Facebook video URLs, and uploaded video files. Other video URLs are not supported.");
    }
    let videoBlob = null;
    try {
      videoBlob = await fetchPublicVideo(payload.videoUrl, { referrerUrl: payload.referrerUrl, includeSession: true });
    } catch (downloadError) {
      lastWholeVideoError = downloadError;
      console.warn("Could not download the video in the extension:", downloadError.message);

      // This can work when the URL is already a provider-accessible/presigned object URL.
      // It is not the primary path for arbitrary media links; those are uploaded as bytes.
      try { return await callBitMindVideoUrl(payload.videoUrl, apiKey); }
      catch (providerUrlError) {
        const isForbidden = /HTTP 403|HTTP 401|denied the download/i.test(downloadError.message);
        lastWholeVideoError = new Error(isForbidden
          ? `${downloadError.message} BitMind's server-side URL analysis also failed: ${providerUrlError.message}`
          : `Video download failed: ${downloadError.message}. BitMind's URL request also failed: ${providerUrlError.message}`);
      }
    }

    if (videoBlob) {
      const filename = bitMindVideoFileInfo(new URL(payload.videoUrl).pathname, videoBlob).filename;
      try {
        return await callBitMindVideoBlob(videoBlob, filename, apiKey);
      } catch (uploadError) {
        lastWholeVideoError = uploadError;
        if (!frames.length) throw uploadError;
        console.warn("BitMind file upload failed; trying captured frames:", uploadError.message);
      }
    }
  }

  if (!frames.length) {
    if (lastWholeVideoError) {
      const isForbidden = /HTTP 403|HTTP 401|denied the download/i.test(lastWholeVideoError.message);
      throw new Error(isForbidden
        ? `${lastWholeVideoError.message} This is an access restriction at the video source, not a BitMind detection result. Download the video from the original website using your browser session, then drag the saved file into the Video tab.`
        : `${lastWholeVideoError.message} For direct video URLs, allow Chrome site access when prompted and use a publicly downloadable video file (not a watch/player page).`);
    }
    throw new Error("No video file or captured frame was available. Enter a direct downloadable video URL, upload a video, or scan while the video is playing in a tab.");
  }

  const postFrame = async frameDataUri => {
    const response = await fetch(API_ENDPOINT, {
      method: "POST", headers: bitMindAuthHeaders(apiKey, "application/json"), credentials: "omit", redirect: "error",
      body: JSON.stringify({ image: frameDataUri, rich: true }),
      signal: AbortSignal.timeout(VIDEO_REQUEST_TIMEOUT_MS)
    });
    const normalized = VideoProviderEngine.normalizeBitMindResponse(await readJsonResponse(response, "BitMind Frame"));
    if (typeof normalized.isAI !== "boolean") throw new Error("BitMind frame response did not contain a Boolean isAI result.");
    return normalized;
  };

  if (frames.length > 1) {
    const frameResults = [];
    for (const frame of frames) {
      try {
        const norm = await postFrame(frame.dataUri);
        frameResults.push({ timestamp: frame.timestamp, isAI: norm.isAI, confidence: norm.confidence });
      } catch (err) {
        console.warn("Error scanning frame at " + frame.timestamp, err);
      }
    }
    if (frameResults.length > 0) {
      const aiCount = frameResults.filter(f => f.isAI).length;
      const avgConfidence = frameResults.reduce((acc, f) => acc + (f.confidence ?? 0.5), 0) / frameResults.length;
      const isAI = aiCount >= (frameResults.length / 2);
      return {
        provider: "bitmind", providerName: "BitMind Video Oracle", model: "BitMind Video Multi-Frame Analysis",
        isAI, confidence: Number(avgConfidence.toFixed(4)), similarity: null,
        evidenceSource: "captured_frames", evidenceTimeUnit: "seconds", evidenceScoreType: "provider_score",
        verdict: VideoProviderEngine.verdictFor(isAI, avgConfidence), frameBreakdown: frameResults,
        explanation: isAI
          ? `Deepfake artifacts detected across ${aiCount}/${frameResults.length} analyzed video frames.`
          : `Video evaluated as authentic across ${frameResults.length} sampled frames.`,
        rawResponse: { frameResults }
      };
    }
  }

  if (frames.length === 1) {
    const response = await postFrame(frames[0].dataUri);
    return capturedFrameResponse(response, frames[0].timestamp);
  }
  throw new Error(lastWholeVideoError?.message || "BitMind could not analyse the video. No video file or usable frame was available.");
}

async function callMoodyLensVideo(payload, settings) {
  const cfg = moodyLensConfig(settings);
  const frames = videoFrames(payload);
  // Whole file first (24 frames + soundtrack on the server); captured frames as the fallback.
  if (payload.videoUrl && isPublicHttpUrl(payload.videoUrl)) {
    try {
      const blob = await fetchPublicVideo(payload.videoUrl);
      return MoodyLens.toVideoResponse(await MoodyLens.analyzeVideoBlob(blob, cfg));
    } catch (error) {
      if (!frames.length) throw error;
      console.warn("Whole-video analysis unavailable, using captured frames:", error.message);
    }
  }
  if (!frames.length) {
    throw new Error("No downloadable video or captured frame to analyse. Play the video for a moment and scan again.");
  }
  const results = [];
  for (const frame of frames) {
    const blob = dataUriToBlob(frame.dataUri, MoodyLens.MAX_BYTES.image);
    results.push({ timestamp: frame.timestamp, result: await MoodyLens.analyzeBlob("image", blob, cfg) });
  }
  return MoodyLens.framesToVideoResponse(results);
}

function capturedFrameResponse(response, timestamp) {
  return {
    ...response,
    evidenceSource: "captured_frames", evidenceTimeUnit: "seconds", evidenceScoreType: "provider_score",
    frameBreakdown: [{ timestamp, isAI: response.isAI, confidence: response.confidence }],
  };
}

async function callZeroTrueVideo(payload, apiKey) {
  if (!apiKey || !String(apiKey).trim()) {
    throw new Error("Add your ZeroTrue API key in settings first.");
  }
  const cleanKey = String(apiKey).trim();

  // Uploaded side-panel files use the documented /analyze/file route.
  if (payload.videoFileIsVideo && payload.videoFile instanceof Blob) {
    const fileBlob = payload.videoFile;
    if (fileBlob.size > MoodyLens.MAX_BYTES.video) throw new Error("Video exceeds the 100 MB upload limit.");
    const filename = String(payload.videoFileName || "video.mp4").replace(/[^a-z0-9._-]/gi, "_");
    const ext = (filename.split(".").pop() || "mp4").toLowerCase();
    const { data, latencyMs } = await callZeroTrueFileApi(fileBlob, cleanKey, `video.${ext}`, 300000);
    return { ...normalizeZeroTrueVideoResponse(data, latencyMs), evidenceSource: "whole_video" };
  }

  let urlAnalysisError = null;
  // For a public URL, let ZeroTrue fetch the original media using its documented
  // /analyze/url route. This avoids browser CORS, redirects, range-request, and
  // cross-origin download failures common with CDN/video hosts.
  if (payload.videoUrl && isPublicHttpUrl(payload.videoUrl)) {
    try {
      const { data, latencyMs } = await callZeroTrueUrlApi(payload.videoUrl, cleanKey, 300000);
      return { ...normalizeZeroTrueVideoResponse(data, latencyMs), evidenceSource: "whole_video" };
    } catch (error) {
      urlAnalysisError = error;
      console.warn("ZeroTrue URL analysis failed; trying browser download + file upload:", error.message);
    }

    // Fallback for valid downloadable video URLs if ZeroTrue's URL fetcher cannot
    // retrieve the source. File uploads still use the known-working file endpoint.
    try {
      const blob = await fetchPublicVideo(payload.videoUrl);
      const path = new URL(payload.videoUrl).pathname;
      const pathExt = (path.split(".").pop() || "").toLowerCase();
      const mimeExt = (blob.type.split("/")[1] || "").toLowerCase();
      const ext = (/^(mp4|mov|avi|mkv|webm)$/.test(pathExt) ? pathExt : mimeExt)
        .replace(/[^a-z0-9.+-]/gi, "") || "mp4";
      const { data, latencyMs } = await callZeroTrueFileApi(blob, cleanKey, `video.${ext}`, 300000);
      return { ...normalizeZeroTrueVideoResponse(data, latencyMs), evidenceSource: "whole_video" };
    } catch (error) {
      urlAnalysisError = new Error(`URL analysis failed (${urlAnalysisError.message}); browser download/upload fallback failed (${error.message}).`);
      console.warn("ZeroTrue video URL fallback failed:", error.message);
    }
  }

  // When the user is scanning a video playing in a tab, frame-based analysis is
  // still available. A pasted webpage URL cannot produce frames by itself.
  const frames = videoFrames(payload);
  if (!frames.length) {
    if (urlAnalysisError) {
      throw new Error(`${urlAnalysisError.message} ZeroTrue URL scans require a direct, publicly accessible media-file URL with a supported extension (MP4, MOV, AVI, MKV, or WebM). Streaming/watch-page URLs must be scanned from their playing video instead.`);
    }
    throw new Error("Enter a direct public video-file URL (MP4, MOV, AVI, MKV, or WebM), or scan a video while it is playing in a webpage so frames can be captured.");
  }

  if (frames.length > 1) {
    const frameResults = [];
    for (const frame of frames) {
      try {
        const frameBlob = dataUriToBlob(frame.dataUri, MAX_UPLOAD_BYTES);
        const { data, latencyMs } = await callZeroTrueFileApi(frameBlob, cleanKey, "frame.jpg");
        const norm = normalizeZeroTrueImageResponse(data, latencyMs);
        frameResults.push({ timestamp: frame.timestamp, isAI: norm.isAI, confidence: norm.confidence });
      } catch (err) {
        console.warn("Error scanning frame with ZeroTrue at " + frame.timestamp, err);
      }
    }
    if (frameResults.length > 0) {
      const aiCount = frameResults.filter(f => f.isAI).length;
      const avgConfidence = frameResults.reduce((acc, f) => acc + (f.confidence ?? 0.5), 0) / frameResults.length;
      const isAI = aiCount >= (frameResults.length / 2);
      const confidence = Number(avgConfidence.toFixed(4));
      return {
        provider: "zerotrue",
        providerName: "ZeroTrue Video AI",
        model: "ZeroTrue Multi-Frame AI Detector",
        isAI,
        confidence,
        similarity: null,
        verdict: confidence < 0.58 ? "uncertain" : (isAI ? "likely_ai" : "likely_not_ai"),
        frameBreakdown: frameResults,
        evidenceSource: "captured_frames", evidenceTimeUnit: "seconds", evidenceScoreType: "provider_score",
        explanation: isAI
          ? `Deepfake artifacts detected across ${aiCount}/${frameResults.length} analyzed video frames.`
          : `Video evaluated as authentic across ${frameResults.length} sampled frames.`,
        rawResponse: { frameResults }
      };
    }
    if (urlAnalysisError) throw new Error(`${urlAnalysisError.message} Frame-based fallback also failed: no frames could be analysed.`);
    throw new Error("ZeroTrue could not analyse any captured video frames. Try scanning again while the video is playing.");
  }

  const singleBlob = dataUriToBlob(frames[0].dataUri, MAX_UPLOAD_BYTES);
  const { data, latencyMs } = await callZeroTrueFileApi(singleBlob, cleanKey, "frame.jpg");
  return capturedFrameResponse(normalizeZeroTrueVideoResponse(data, latencyMs), frames[0].timestamp);
}

export async function saveVideoHistory(record) {
  return serializedStorageUpdate(async () => {
    try {
      const { videoDetectionHistory = [] } = await chrome.storage.local.get("videoDetectionHistory");
      const thumbnail = typeof record.thumbnail === "string" && record.thumbnail.length <= VIDEO_MAX_THUMBNAIL_CHARS
        ? record.thumbnail : "";
      const rawUrl = rawHttpSourceUrl(record.rawSourceUrl) || rawHttpSourceUrl(record.sourceUrl);
      const sourceUrl = sanitizeSourceUrl(rawUrl || record.sourceUrl);
      const sourceKey = record.sourceKey || (rawUrl ? `sha256:${await sha256Hex(rawUrl)}` : "");
      let hasQuery = false;
      if (rawUrl) {
        try { hasQuery = Boolean(new URL(rawUrl).search); } catch (_) {}
      }
      const item = {
        id: "scan_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
        timestamp: Date.now(),
        dateFormatted: new Date().toLocaleString(),
        title: record.title || "Web Video",
        sourceUrl,
        ...(sourceKey ? { sourceKey } : {}),
        thumbnail,
        verdict: record.verdict,
        isAI: record.isAI,
        confidence: record.confidence,
        model: record.model,
        provider: record.provider,
        providerName: record.providerName,
        type: record.scanType || "hover_scan",
        duration: record.videoDuration || null,
        explanation: record.explanation || ""
      };
      const matchesSameSource = h => {
        if (sourceKey && h.sourceKey) return h.sourceKey === sourceKey;
        if (!sourceKey && !h.sourceKey) return Boolean(sourceUrl) && h.sourceUrl === sourceUrl;
        if (sourceKey && !h.sourceKey && !hasQuery) return Boolean(sourceUrl) && h.sourceUrl === sourceUrl;
        return false;
      };
      const updated = [item, ...videoDetectionHistory.filter(h => !matchesSameSource(h))]
        .slice(0, VIDEO_MAX_HISTORY)
        .map((h, i) => (i < VIDEO_HISTORY_THUMBNAILS || !h.thumbnail ? h : { ...h, thumbnail: "" }));
      await chrome.storage.local.set({ videoDetectionHistory: updated });
      return item;
    } catch (err) {
      console.warn("Could not save to history:", err);
      return null;
    }
  });
}

async function writeVideoCache(cacheKey, result) {
  // The cache stores the verdict only: no thumbnail, no raw provider response.
  const { thumbnail: _thumbnail, rawResponse: _raw, ...data } = result;
  const entry = { data, cachedAt: Date.now() };
  videoMemoryCache.set(cacheKey, entry);
  while (videoMemoryCache.size > VIDEO_MAX_CACHE) videoMemoryCache.delete(videoMemoryCache.keys().next().value);
  return serializedStorageUpdate(async () => {
    const { videoDetectionCache = {} } = await chrome.storage.local.get("videoDetectionCache");
    const now = Date.now();
    const kept = Object.entries({ ...videoDetectionCache, [cacheKey]: entry })
      .filter(([, value]) => value && now - value.cachedAt <= CACHE_TTL_MS)
      .sort((a, b) => b[1].cachedAt - a[1].cachedAt)
      .slice(0, VIDEO_MAX_CACHE);
    await chrome.storage.local.set({ videoDetectionCache: Object.fromEntries(kept) });
  });
}

async function readVideoCache(cacheKey) {
  const memory = videoMemoryCache.get(cacheKey);
  if (memory && Date.now() - memory.cachedAt < CACHE_TTL_MS) return memory;
  const { videoDetectionCache = {} } = await chrome.storage.local.get("videoDetectionCache");
  const saved = videoDetectionCache[cacheKey];
  if (saved && Date.now() - saved.cachedAt < CACHE_TTL_MS) {
    videoMemoryCache.set(cacheKey, saved);
    return saved;
  }
  return null;
}

async function scanVideo(payload, sender) {
  if (!payload || typeof payload !== "object") throw new Error("No video was supplied for analysis.");
  const settings = await getVideoSettings();
  const isAllowedVideoProvider = p => VIDEO_PROVIDERS.includes(p) || isProfileSelection(p);
  const provider = (payload?.provider && isAllowedVideoProvider(payload.provider))
    ? payload.provider
    : settings.videoActiveProvider;
  if (!(await videoProviderIsUsable(settings, provider))) throw new Error(videoSetupMessage(provider, settings));

  const identity = await videoCacheIdentity(payload);
  const cacheKey = identity ? `${provider}:${videoProviderVersion(settings, provider)}:${identity}` : null;
  if (cacheKey) {
    const cached = await readVideoCache(cacheKey);
    if (cached) return { ...cached.data, fromCache: true };
    if (videoInFlight.has(cacheKey)) return await videoInFlight.get(cacheKey);
  }

  // The limiter wraps the provider call itself (it used to wrap an already-started promise,
  // so it never limited anything).
  const task = withVideoConcurrencyLimit(async () => {
    const startTime = Date.now();
    let result;
    let activeVideoProfile = null;
    if (provider === "zerotrue") result = await callZeroTrueVideo(payload, settings.zeroTrueApiKey);
    else if (provider === "custom" || isProfileSelection(provider)) {
      activeVideoProfile = resolveCustomProfile(settings, "video", provider);
      result = await callCustomVideoProvider(payload, activeVideoProfile, provider);
    }
    else if (provider === MoodyLens.PROVIDER_ID) result = await callMoodyLensVideo(payload, settings);
    else result = await callBitMindVideo(payload, settings.apiKey);

    await markRuntimeVerification("video", provider, activeVideoProfile);

    // Provider indexes and arbitrary model names never establish media positions.
    result.evidenceSource ||= "provider_breakdown";
    if (payload.scanType === "drag_drop" && !payload.videoFileIsVideo) result.evidenceSource = "still_image";
    result.durationMs = Date.now() - startTime;
    result.title = String(payload.title || sender?.tab?.title || "Web Video").slice(0, 300);
    // blob:/data: player URLs are meaningless later; record the page instead.
    const rawSourceUrl = rawHttpSourceUrl(payload.videoUrl) || rawHttpSourceUrl(sender?.tab?.url);
    result.sourceUrl = sanitizeSourceUrl(rawSourceUrl);
    result.thumbnail = payload.thumbnail || payload.frameDataUri || "";
    result.scanType = payload.scanType || "hover_scan";
    result.videoDuration = payload.videoDuration;

    await saveVideoHistory({ ...result, rawSourceUrl });
    if (cacheKey) await writeVideoCache(cacheKey, result);
    return result;
  });

  if (cacheKey) videoInFlight.set(cacheKey, task);
  try {
    return await task;
  } finally {
    if (cacheKey) videoInFlight.delete(cacheKey);
  }
}

async function loadBundledTestFrame() {
  // The video extension shipped assets/test-frame.png; the image extension assets/provider-test-image.png.
  for (const path of ["assets/test-frame.png", "assets/provider-test-image.png"]) {
    try {
      const asset = await fetch(chrome.runtime.getURL(path));
      if (asset.ok) return await blobToDataUri(await asset.blob());
    } catch (_) {}
  }
  throw new Error("Could not load the bundled provider test image.");
}

function requireExtensionPage(sender) {
  if (!isExtensionPage(sender)) throw new Error("This action is available only inside the extension.");
}

// Sprint 3 H2: who may send each message. "page" = also web-page contexts (content scripts and
// the media listener injected into tabs); "extension" = extension pages only (popup, side panel,
// options, offscreen document). Content scripts process page-controlled DOM, so a bug in one
// must not inherit the power to change settings, start capture or read history (which holds
// page URLs). Unknown types are not in the map and fall through unanswered (other listeners,
// such as the offscreen document, own them). tests/background.test.mjs fails if a handled type
// is missing here, so every new message must be classified.
export const MESSAGE_ACCESS = Object.freeze({
  // web-page contexts
  ANALYZE_IMAGE: "page", SCAN_VIDEO: "page", SCAN_DIAGNOSTICS: "page", TAB_MEDIA_ENDED: "page",
  GET_SCANNER_SETTINGS: "page", GET_PUBLIC_STATUS: "page",
  VIDEO_PING: "page", VIDEO_CHECK_PROVIDER_CONFIG: "page", VIDEO_OPEN_SIDEPANEL: "page",
  GET_MOODYLENS_EXPLANATION: "extension", GET_EXTERNAL_PROFILES: "extension",
  SAVE_EXTERNAL_PROFILE: "extension", DELETE_EXTERNAL_PROFILE: "extension",
  TOGGLE_EXTERNAL_PROFILE: "extension", TEST_EXTERNAL_PROFILE: "extension",
  // extension pages only: settings and secrets
  SAVE_API_KEY: "extension", TEST_API_KEY: "extension", SET_ACTIVE_PROVIDER: "extension",
  GET_CUSTOM_PROVIDER_CONFIG: "extension", SAVE_CUSTOM_PROVIDER_CONFIG: "extension", TEST_CUSTOM_PROVIDER: "extension",
  GET_MOODYLENS_SERVER_CONFIG: "extension", SAVE_MOODYLENS_SERVER_CONFIG: "extension", TEST_MOODYLENS_SERVER: "extension",
  GET_AUDIO_CONFIG: "extension", AUDIO_SAVE_SERVER_CONFIG: "extension",
  SAVE_ZEROTRUE_CONFIG: "extension", TEST_ZEROTRUE_KEY: "extension", SET_SCAN_THRESHOLD: "extension",
  VIDEO_TEST_PROVIDER_KEY: "extension", VIDEO_SET_ACTIVE_PROVIDER: "extension",
  VIDEO_GET_CUSTOM_PROVIDER_CONFIG: "extension", VIDEO_SAVE_CUSTOM_PROVIDER_CONFIG: "extension",
  ENABLE_VIDEO_SCANNING: "extension", DISABLE_VIDEO_SCANNING: "extension", SET_VIDEO_SCAN_ENABLED: "extension",
  // extension pages only: scanning and capture control
  ENABLE_SCANNING: "extension", DISABLE_SCANNING: "extension", SCAN_CURRENT_TAB: "extension",
  AUDIO_START_MONITORING: "extension", AUDIO_STOP_MONITORING: "extension", AUDIO_GET_STATUS: "extension",
  AUDIO_CHUNK_DATA: "extension", AUDIO_START_PLAYBACK_CAPTURE: "extension", AUDIO_STOP_PLAYBACK_CAPTURE: "extension",
  PLAYBACK_CAPTURE_CANCELLED: "extension", AUDIO_GET_HISTORY: "extension",
  PLAYBACK_CAPTURE_FINISHED: "extension", AUDIO_TRIGGER_DEEP_ANALYSIS: "extension",
  // extension pages only: history and reports (they hold page URLs)
  CLEAR_DETECTION_HISTORY: "extension", GET_HISTORY: "extension", VIDEO_GET_HISTORY: "extension", VIDEO_CLEAR_HISTORY: "extension",
  VIDEO_DELETE_HISTORY_ITEM: "extension", AUDIO_GET_SESSIONS: "extension", AUDIO_CLEAR_SESSIONS: "extension",
  AUDIO_GET_FORENSIC_REPORT: "extension",
  // the in-page audio alert (audio-alert.js) opens the side panel report; it reads nothing back
  OPEN_AUDIO_REPORT: "page",
});

const PAGE_DENIED = "This action is available only inside the extension.";

// Old names from the standalone video extension still work, except GET_HISTORY, which is the
// image history: video UIs must use VIDEO_GET_HISTORY.
const VIDEO_MESSAGE_ALIASES = {
  PING: "VIDEO_PING",
  CHECK_PROVIDER_CONFIG: "VIDEO_CHECK_PROVIDER_CONFIG",
  TEST_PROVIDER_KEY: "VIDEO_TEST_PROVIDER_KEY",
  CLEAR_HISTORY: "VIDEO_CLEAR_HISTORY",
  DELETE_HISTORY_ITEM: "VIDEO_DELETE_HISTORY_ITEM",
  OPEN_SIDEPANEL: "VIDEO_OPEN_SIDEPANEL",
};

// Every handler answers {ok: true, data} or {ok: false, error}, as the video UI expects.
const VIDEO_HANDLERS = {
  async VIDEO_PING() {
    const settings = await getVideoSettings();
    return {
      status: "ready",
      hoverScanEnabled: settings.hoverScanEnabled,
      autoScanOnHover: settings.autoScanOnHover,
      hoverDelayMs: settings.hoverDelayMs,
      activeProvider: settings.videoActiveProvider,
      hasKey: Boolean(String(settings.apiKey || "").trim())
    };
  },

  async VIDEO_CHECK_PROVIDER_CONFIG() {
    const settings = await getVideoSettings();
    const videoProfiles = (settings.videoProfiles || []).map(p => sanitizePublicProfile(p, "video"));
    const profileReadinessById = {};
    for (const p of videoProfiles) {
      profileReadinessById[p.selectionKey] = getVideoProviderVerificationState(settings, p.selectionKey);
    }
    const anyCustomProfileUsable = await (async () => {
      if (await videoProviderIsUsable(settings, "custom")) return true;
      for (const p of videoProfiles) {
        if (p.enabled && await videoProviderIsUsable(settings, p.selectionKey)) return true;
      }
      return false;
    })();
    return {
      activeProvider: settings.videoActiveProvider,
      isConfigured: await videoProviderIsUsable(settings),
      bitmindConfigured: await videoProviderIsUsable(settings, "bitmind"),
      zeroTrueConfigured: await videoProviderIsUsable(settings, "zerotrue"),
      customConfigured: anyCustomProfileUsable,
      moodyLensConfigured: await videoProviderIsUsable(settings, MoodyLens.PROVIDER_ID),
      videoProfiles,
      profileReadinessById,
    };
  },

  async VIDEO_TEST_PROVIDER_KEY(message, sender) {
    requireExtensionPage(sender);
    const keyToTest = String(message.apiKey || "").trim();
    if (!keyToTest) throw new Error("Please enter an API key to test.");
    const testRes = await callBitMindVideo({ frameDataUri: await loadBundledTestFrame() }, keyToTest);
    return { success: true, result: testRes };
  },

  async SCAN_VIDEO(message, sender) {
    return scanVideo(message.payload, sender);
  },

  async VIDEO_GET_HISTORY() {
    const { videoDetectionHistory = [] } = await chrome.storage.local.get("videoDetectionHistory");
    return videoDetectionHistory;
  },

  async VIDEO_CLEAR_HISTORY() {
    await serializedStorageUpdate(() => chrome.storage.local.set({ videoDetectionHistory: [] }));
    return { success: true };
  },

  async VIDEO_DELETE_HISTORY_ITEM(message) {
    await serializedStorageUpdate(async () => {
      const { videoDetectionHistory = [] } = await chrome.storage.local.get("videoDetectionHistory");
      await chrome.storage.local.set({ videoDetectionHistory: videoDetectionHistory.filter(h => h.id !== message.id) });
    });
    return { success: true };
  },

  async VIDEO_OPEN_SIDEPANEL(message, sender) {
    const pending = message.payload?.videoUrl
      ? chrome.storage.local.set({ pendingReviewVideo: message.payload.videoUrl })
      : Promise.resolve();
    let opened = false;
    if (sender.tab?.id && chrome.sidePanel?.open) {
      try {
        await chrome.sidePanel.open({ tabId: sender.tab.id });
        opened = true;
      } catch (err) {
        console.warn("Could not open side panel directly:", err);
      }
    }
    await pending;
    return { opened };
  },

  async VIDEO_SET_ACTIVE_PROVIDER(message, sender) {
    requireExtensionPage(sender);
    const provider = message.provider;
    if (!VIDEO_PROVIDERS.includes(provider) && !isProfileSelection(provider)) {
      throw new Error("Choose a supported video detection provider.");
    }
    if (isProfileSelection(provider)) {
      const settings = await getVideoSettings();
      const profile = resolveCustomProfile(settings, "video", provider);
      if (!profile || profile.enabled === false) {
        throw new Error("The selected video model profile is missing or disabled.");
      }
    }
    await chrome.storage.local.set({ videoActiveProvider: provider });
    await broadcastScannerSettings();
    return { provider };
  },

  async VIDEO_GET_CUSTOM_PROVIDER_CONFIG(message, sender) {
    requireExtensionPage(sender);
    const settings = await getVideoSettings();
    const profile = resolveCustomProfile(settings, "video", settings.videoActiveProvider);
    return { config: profile || settings.videoCustomProviderConfig || VideoProviderEngine.DEFAULT_CUSTOM_CONFIG };
  },

  async VIDEO_SAVE_CUSTOM_PROVIDER_CONFIG(message, sender) {
    requireExtensionPage(sender);
    const config = VideoProviderEngine.validateCustomConfig(message.config);
    const granted = await chrome.permissions.contains({ origins: [`${new URL(config.endpoint).origin}/*`] });
    if (!granted) throw new Error("API host permission is missing. Save the provider from its settings page and approve access.");
    await serializedStorageUpdate(async () => {
      const stored = await chrome.storage.local.get({ videoCustomProviderConfig: null, videoProfiles: [] });
      const updatedAt = Math.max(Date.now(), Number(stored.videoCustomProviderConfig?.updatedAt || 0) + 1);
      const savedConfig = { ...config, updatedAt };
      const list = Array.isArray(stored.videoProfiles) ? [...stored.videoProfiles] : [];
      const idx = list.findIndex(p => p.id === LEGACY_VIDEO_PROFILE_ID);
      const profileEntry = validateProfileForModality({
        ...(idx >= 0 ? list[idx] : {}),
        ...savedConfig,
        id: LEGACY_VIDEO_PROFILE_ID,
        modality: "video",
        enabled: true,
        updatedAt,
      }, "video");
      if (idx >= 0) list[idx] = profileEntry;
      else list.unshift(profileEntry);
      await chrome.storage.local.set({ videoCustomProviderConfig: savedConfig, videoProfiles: list });
    });
    return { saved: true };
  },
};

function validateAudioServerUrl(raw) {
  // The live meeting-audio stream must stay on this computer (audio-manager.js security note).
  let url;
  try { url = new URL(String(raw || "ws://127.0.0.1:8765")); }
  catch { throw new Error("Enter the local audio model address, e.g. ws://127.0.0.1:8765"); }
  if (!["ws:", "wss:"].includes(url.protocol) || !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) {
    throw new Error("The local audio model must run on this computer: use ws://127.0.0.1:<port>.");
  }
  return url.toString().replace(/\/$/, "");
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== "string") return;

  const videoType = Object.hasOwn(VIDEO_MESSAGE_ALIASES, message.type) ? VIDEO_MESSAGE_ALIASES[message.type] : message.type;
  if (MESSAGE_ACCESS[videoType] === "extension" && !isExtensionPage(sender)) {
    // Same shapes the handlers use: {ok, error}; GET_HISTORY callers read `items`.
    sendResponse({ ok: false, error: PAGE_DENIED, ...(videoType === "GET_HISTORY" ? { items: [] } : {}) });
    return false;
  }
  if (Object.hasOwn(VIDEO_HANDLERS, videoType)) {
    VIDEO_HANDLERS[videoType](message, sender)
      .then(data => sendResponse({ ok: true, data }))
      .catch(error => sendResponse({ ok: false, error: error?.message || String(error) }));
    return true;
  }

  if (message.type === "GET_SCANNER_SETTINGS") {
    storageAccessReady.then(getScannerSettings).then(sendResponse)
      .catch(error => sendResponse({ scanEnabled: false, error: error.message }));
    return true;
  }

  if (message.type === "GET_PUBLIC_STATUS") {
    Promise.all([
      getStored(),
      chrome.permissions.contains({ origins: ["http://*/*", "https://*/*"] }),
      chrome.storage.local.get("scanDiagnostics")
    ]).then(async ([settings, hasPermission, diag]) => sendResponse({
      ...(await getProviderPublicStatus(settings)), hostPermission: hasPermission,
      diagnostics: diag.scanDiagnostics || null
    })).catch(error => sendResponse({ error: error.message }));
    return true;
  }

  if (message.type === "GET_CUSTOM_PROVIDER_CONFIG") {
    if (!isExtensionPage(sender)) { sendResponse({ ok: false, error: "Provider settings are available only inside the extension." }); return false; }
    getStored().then(settings => sendResponse({ ok: true, config: settings.customProviderConfig || ProviderEngine.DEFAULT_CUSTOM_CONFIG }))
      .catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "SAVE_API_KEY") {
    if (!isExtensionPage(sender)) { sendResponse({ ok: false, error: "This action is available only inside the extension." }); return false; }
    const apiKey = String(message.apiKey || "").trim();
    const bitmindVerificationState = apiKey ? "unverified" : "not_configured";
    serializedStorageUpdate(async () => {
      const { apiKeyUpdatedAt } = await chrome.storage.local.get({ apiKeyUpdatedAt: 0 });
      await chrome.storage.local.set({
        apiKey,
        apiKeyUpdatedAt: Math.max(Date.now(), Number(apiKeyUpdatedAt || 0) + 1),
        bitmindVerificationState,
        bitmindVerificationError: null
      });
    })
      .then(() => broadcastScannerSettings())
      .then(() => sendResponse({ ok: true, state: bitmindVerificationState })).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "SAVE_CUSTOM_PROVIDER_CONFIG") {
    if (!isExtensionPage(sender)) { sendResponse({ ok: false, error: "This action is available only inside the extension." }); return false; }
    (async () => {
      const config = ProviderEngine.validateCustomConfig(message.config);
      const endpoint = new URL(config.endpoint);
      const originPattern = `${endpoint.origin}/*`;
      const granted = await chrome.permissions.contains({ origins: [originPattern] });
      if (!granted) throw new Error("API host permission is missing. Save the provider from its settings page and approve access.");
      await serializedStorageUpdate(async () => {
        const current = await getStored();
        const updatedAt = Math.max(Date.now(), Number(current.customProviderConfig?.updatedAt || 0) + 1);
        const savedConfig = { ...config, updatedAt };
        const list = Array.isArray(current.imageProfiles) ? [...current.imageProfiles] : [];
        const idx = list.findIndex(p => p.id === LEGACY_IMAGE_PROFILE_ID);
        const profileEntry = validateProfileForModality({
          ...(idx >= 0 ? list[idx] : {}),
          ...savedConfig,
          id: LEGACY_IMAGE_PROFILE_ID,
          modality: "image",
          enabled: true,
          updatedAt,
        }, "image");
        if (idx >= 0) list[idx] = profileEntry;
        else list.unshift(profileEntry);
        await chrome.storage.local.set({ customProviderConfig: savedConfig, imageProfiles: list });
      });
      await broadcastScannerSettings();
      return { ok: true };
    })().then(sendResponse).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "SET_ACTIVE_PROVIDER") {
    if (!isExtensionPage(sender)) { sendResponse({ ok: false, error: "This action is available only inside the extension." }); return false; }
    (async () => {
      const provider = message.provider;
      if (!IMAGE_PROVIDERS.includes(provider) && !isProfileSelection(provider)) {
        throw new Error("Choose a supported detection provider.");
      }
      if (isProfileSelection(provider)) {
        const settings = await getStored();
        const profile = resolveCustomProfile(settings, "image", provider);
        if (!profile || profile.enabled === false) {
          throw new Error("The selected image model profile is missing or disabled.");
        }
      }
      await chrome.storage.local.set({ activeProvider: provider });
      await broadcastScannerSettings();
      return { ok: true, provider };
    })().then(sendResponse).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "SET_SCAN_THRESHOLD") {
    const value = ["standard", "large", "xlarge"].includes(message.value) ? message.value : "standard";
    chrome.storage.local.set({ scanThreshold: value })
      .then(() => broadcastScannerSettings())
      .then(() => sendResponse({ ok: true, value }))
      .catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "ENABLE_SCANNING") {
    (async () => {
      const settings = await getStored();
      if (!(await providerIsUsable(settings))) throw new Error("Configure the selected detection provider and approve its API host permission before enabling scanning.");
      const granted = await chrome.permissions.contains({ origins: ["http://*/*", "https://*/*"] });
      if (!granted) throw new Error("Website access permission is missing. Enable scanning again and approve access.");
      await registerScanner();
      await chrome.storage.local.set({ scanEnabled: true });
      await broadcastScannerSettings();
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      let ping = null;
      if (tab?.id && /^https?:/.test(tab.url || "")) ping = await injectAndPing(tab.id);
      return { ok: true, ping };
    })().then(sendResponse).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "SCAN_CURRENT_TAB") {
    (async () => {
      const settings = await getStored();
      if (!(await providerIsUsable(settings))) throw new Error("Configure the selected detection provider and approve its API host permission before scanning.");
      const granted = await chrome.permissions.contains({ origins: ["http://*/*", "https://*/*"] });
      if (!granted) throw new Error("Website access permission is missing. Enable automatic scanning first.");
      await chrome.storage.local.set({ scanEnabled: true });
      await registerScanner();
      const tab = await chrome.tabs.get(message.tabId);
      if (!/^https?:/.test(tab.url || "")) throw new Error("Chrome does not allow scanning this type of page.");
      await injectAndPing(message.tabId);
      return await chrome.tabs.sendMessage(message.tabId, { type: "DS_SCAN_NOW" });
    })().then(result => sendResponse({ ok: true, ping: result })).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "DISABLE_SCANNING") {
    (async () => {
      await chrome.storage.local.set({ scanEnabled: false });
      const settings = await getStored();
      if (!settings.videoScanEnabled) {
        await unregisterScanner();
      }
      await broadcastScannerSettings();
      const tabs = await chrome.tabs.query({});
      await Promise.all(tabs.filter(tab => tab.id && /^https?:/.test(tab.url || "")).map(tab =>
        chrome.tabs.sendMessage(tab.id, { type: "DS_STOP_IMAGE" }).catch(() => null)
      ));
      return { ok: true };
    })().then(sendResponse).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "ENABLE_VIDEO_SCANNING") {
    (async () => {
      const settings = await getStored();
      const videoProvider = settings.videoActiveProvider || "bitmind";
      const readiness = getVideoProviderVerificationState(settings, videoProvider);
      if (readiness.state === "not_configured" || readiness.state === "invalid") {
        throw new Error("Configure your video detection provider in Settings > Providers to enable video auto-scan.");
      }
      const granted = await chrome.permissions.contains({ origins: ["http://*/*", "https://*/*"] });
      if (!granted) throw new Error("Website access permission is missing. Enable scanning again and approve access.");
      await registerScanner();
      await chrome.storage.local.set({ videoScanEnabled: true });
      await broadcastScannerSettings();
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      let ping = null;
      if (tab?.id && /^https?:/.test(tab.url || "")) ping = await injectAndPing(tab.id);
      return { ok: true, ping };
    })().then(sendResponse).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "DISABLE_VIDEO_SCANNING") {
    (async () => {
      await chrome.storage.local.set({ videoScanEnabled: false });
      const settings = await getStored();
      if (!settings.scanEnabled) {
        await unregisterScanner();
      }
      await broadcastScannerSettings();
      const tabs = await chrome.tabs.query({});
      await Promise.all(tabs.filter(tab => tab.id && /^https?:/.test(tab.url || "")).map(tab =>
        chrome.tabs.sendMessage(tab.id, { type: "DS_STOP_VIDEO" }).catch(() => null)
      ));
      return { ok: true };
    })().then(sendResponse).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "SET_VIDEO_SCAN_ENABLED") {
    (async () => {
      const enable = Boolean(message.enabled);
      if (enable) {
        const settings = await getStored();
        const videoProvider = settings.videoActiveProvider || "bitmind";
        const readiness = getVideoProviderVerificationState(settings, videoProvider);
        if (readiness.state === "not_configured" || readiness.state === "invalid") {
          throw new Error("Configure your video detection provider in Settings > Providers to enable video auto-scan.");
        }
        const granted = await chrome.permissions.contains({ origins: ["http://*/*", "https://*/*"] });
        if (!granted) throw new Error("Website access permission is missing. Enable scanning again and approve access.");
        await registerScanner();
      }
      await chrome.storage.local.set({ videoScanEnabled: enable });
      const settings = await getStored();
      if (!enable && !settings.scanEnabled) {
        await unregisterScanner();
      }
      await broadcastScannerSettings();
      if (!enable) {
        const tabs = await chrome.tabs.query({});
        await Promise.all(tabs.filter(tab => tab.id && /^https?:/.test(tab.url || "")).map(tab =>
          chrome.tabs.sendMessage(tab.id, { type: "DS_STOP_VIDEO" }).catch(() => null)
        ));
      }
      return { ok: true, videoScanEnabled: enable };
    })().then(sendResponse).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "SCAN_DIAGNOSTICS") {
    if (sender?.tab?.id) {
      chrome.storage.local.set({ scanDiagnostics: {
        ...message.stats, tabId: sender.tab.id, url: sender.tab.url || "", updatedAt: Date.now()
      }}).catch(() => {});
    }
    return false;
  }

  if (message.type === "ANALYZE_IMAGE") {
    analyzeImage(String(message.image || ""), message.source || "manual", message.provider)
      .then(sendResponse).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "TEST_API_KEY") {
    if (!isExtensionPage(sender)) { sendResponse({ ok: false, error: "This action is available only inside the extension." }); return false; }
    (async () => {
      const { apiKey: storedKey } = await getStored();
      const apiKey = String(message.apiKey || storedKey || "").trim();
      if (!apiKey) throw new Error("Save or enter your BitMind API key first.");
      let response;
      try {
        response = await callBitMind("https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=480", apiKey);
      } catch (err) {
        await recordSavedKeyVerification("apiKey", apiKey, {
          bitmindVerificationState: "invalid", bitmindVerificationError: err.message,
        });
        throw err;
      }
      await recordSavedKeyVerification("apiKey", apiKey, {
        bitmindVerificationState: "verified", bitmindVerificationError: null,
      });
      return response;
    })().then(response => sendResponse({ ok: true, response, state: "verified" }))
      .catch(error => sendResponse({ ok: false, error: error.message, state: "invalid" }));
    return true;
  }

  if (message.type === "TEST_CUSTOM_PROVIDER") {
    if (!isExtensionPage(sender)) { sendResponse({ ok: false, error: "This action is available only inside the extension." }); return false; }
    (async () => {
      const settings = await getStored();
      const targetSelection = message.provider || "custom";
      if (!(await providerIsUsable(settings, targetSelection))) {
        throw new Error("Save a valid Custom REST API configuration and approve its API host permission first.");
      }
      const profile = resolveCustomProfile(settings, "image", targetSelection);
      let testImage;
      if (profile.imageTransport === "url_json") {
        testImage = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=480";
      } else {
        const asset = await fetch(chrome.runtime.getURL("assets/provider-test-image.png"));
        if (!asset.ok) throw new Error("Could not load the bundled provider test image.");
        testImage = await blobToDataUri(await asset.blob());
      }
      const start = Date.now();
      const response = await withApiConcurrencyLimit(() => callCustomProvider(testImage, profile, targetSelection));
      await markRuntimeVerification("image", targetSelection, profile);
      return { ok: true, response, durationMs: Date.now() - start };
    })().then(sendResponse).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  // ------------------------------------------------------------------
  // MAD-EYE MOODY LENS SERVER (team backend; provider "moodylens" for image, video and audio)
  // ------------------------------------------------------------------

  if (message.type === "SAVE_MOODYLENS_SERVER_CONFIG") {
    if (!isExtensionPage(sender)) { sendResponse({ ok: false, error: "This action is available only inside the extension." }); return false; }
    (async () => {
      const url = MoodyLens.validateServerUrl(message.url);
      // Like the Custom provider: the settings page requests the host permission (user gesture) first.
      const granted = await chrome.permissions.contains({ origins: [MoodyLens.originPattern(url)] });
      if (!granted) throw new Error("Server access permission is missing. Save the server from the settings page and approve access.");
      const current = await chrome.storage.local.get(MOODYLENS_DEFAULTS);
      const update = {
        moodyLensServerUrl: url,
        moodyLensUpdatedAt: Math.max(Date.now(), Number(current.moodyLensUpdatedAt || 0) + 1),
        moodyLensVerificationState: "unverified",
        moodyLensVerificationError: null,
      };
      if (typeof message.apiKey === "string") update.moodyLensApiKey = message.apiKey.trim();
      await chrome.storage.local.set(update);
      await broadcastScannerSettings();
      return { ok: true, url };
    })().then(sendResponse).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "GET_MOODYLENS_SERVER_CONFIG") {
    if (!isExtensionPage(sender)) { sendResponse({ ok: false, error: "Server settings are available only inside the extension." }); return false; }
    (async () => {
      const settings = await chrome.storage.local.get(MOODYLENS_DEFAULTS);
      return {
        ok: true,
        url: settings.moodyLensServerUrl,
        apiKeySet: Boolean(settings.moodyLensApiKey),   // the key itself never leaves storage
        usable: await MoodyLens.serverIsUsable(moodyLensConfig(settings)),
      };
    })().then(sendResponse).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "TEST_MOODYLENS_SERVER") {
    if (!isExtensionPage(sender)) { sendResponse({ ok: false, error: "This action is available only inside the extension." }); return false; }
    (async () => {
      const stored = await chrome.storage.local.get(MOODYLENS_DEFAULTS);
      const hasOverrideUrl = typeof message.url === "string" && message.url.trim().length > 0;
      const cfg = hasOverrideUrl
        ? {
            baseUrl: MoodyLens.validateServerUrl(message.url),
            apiKey: typeof message.apiKey === "string" ? message.apiKey.trim() : (stored.moodyLensApiKey || ""),
            updatedAt: stored.moodyLensUpdatedAt || 0,
          }
        : moodyLensConfig(stored);
      if (!(await MoodyLens.serverIsUsable(cfg))) throw new Error(providerSetupMessage(MoodyLens.PROVIDER_ID));
      const check = await MoodyLens.checkServer(cfg);
      if (!hasOverrideUrl || cfg.baseUrl === stored.moodyLensServerUrl) {
        await serializedStorageUpdate(() =>
          chrome.storage.local.set({
            moodyLensVerificationState: check.ready ? "verified" : "invalid",
            moodyLensVerificationError: check.ready ? null : (check.error || "Server is not ready."),
          })
        );
        if (check.ready) await markRuntimeVerification("image", MoodyLens.PROVIDER_ID);
        else await broadcastScannerSettings();
      }
      return { ok: Boolean(check.ready), ...check, state: check.ready ? "verified" : "invalid" };
    })().then(sendResponse).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "GET_MOODYLENS_EXPLANATION") {
    if (!isExtensionPage(sender)) { sendResponse({ ok: false, error: "This action is available only inside the extension." }); return false; }
    (async () => {
      const cfg = moodyLensConfig(await chrome.storage.local.get(MOODYLENS_DEFAULTS));
      if (!(await MoodyLens.serverIsUsable(cfg))) throw new Error(providerSetupMessage(MoodyLens.PROVIDER_ID));
      const explanation = await MoodyLens.fetchExplanation(message.analysisId, cfg);
      return { ok: true, explanation };
    })().then(sendResponse).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "GET_HISTORY") {
    getStored().then(settings => sendResponse({ items: settings.recentDetections || [] }))
      .catch(error => sendResponse({ items: [], error: error.message }));
    return true;
  }

  if (message.type === "AUDIO_GET_HISTORY") {
    AudioStorage.getDetections().then(items => sendResponse({ ok: true, items }))
      .catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "CLEAR_DETECTION_HISTORY") {
    // Content scripts can share the extension ID, so require an extension document URL.
    if (typeof sender?.url !== "string" || !sender.url.startsWith(chrome.runtime.getURL(""))) {
      sendResponse({ ok: false, error: "Open the extension to clear detection history." });
      return false;
    }
    Promise.all([
      serializedStorageUpdate(() => chrome.storage.local.set({ recentDetections: [], videoDetectionHistory: [] })),
      AudioStorage.clearDetections(),
    ])
      .then(() => sendResponse({ ok: true }))
      .catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  // ==================================================================
  // AUDIO DEEPFAKE DETECTION (TAB MEDIA & ONLINE ZERO TRUE API)
  // ==================================================================

  if (message.type === "AUDIO_START_MONITORING") {
    startMonitoring(message.tabId)
      .then(result => sendResponse({ ok: true, ...result }))
      .catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "AUDIO_STOP_MONITORING") {
    stopMonitoring()
      .then(result => sendResponse({ ok: true, ...result }))
      .catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "AUDIO_GET_STATUS") {
    Promise.resolve(getAudioStatus())
      .then(status => sendResponse({ ok: true, status }))
      .catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "AUDIO_CHUNK_DATA") {
    if (sender?.url !== chrome.runtime.getURL("frontend/audio/offscreen.html")) return false;
    forwardAudioChunk({
      pcm_b64:     message.pcm_b64,
      sample_rate: message.sample_rate,
      channels:    message.channels,
      num_samples: message.num_samples,
    });
    return false;
  }

  if (message.type === "AUDIO_GET_SESSIONS") {
    AudioStorage.getSessions()
      .then(data => sendResponse({ ok: true, ...data }))
      .catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "AUDIO_CLEAR_SESSIONS") {
    AudioStorage.clearSessions()
      .then(() => sendResponse({ ok: true }))
      .catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "AUDIO_SAVE_SERVER_CONFIG") {
    if (!isExtensionPage(sender)) { sendResponse({ ok: false, error: "This action is available only inside the extension." }); return false; }
    (async () => {
      await chrome.storage.local.set({
        audioServerToken: message.token || "madeye-local-dev-token-change-me",
        audioServerUrl:   validateAudioServerUrl(message.url),
      });
      return { ok: true };
    })().then(sendResponse).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "OPEN_AUDIO_REPORT") {
    (async () => {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.id) await chrome.sidePanel.open({ tabId: tab.id }).catch(() => {});
    })();
    return false;
  }

  if (message.type === "AUDIO_TRIGGER_DEEP_ANALYSIS") {
    triggerDeepAnalysis(message.payload || message.durationSec || 30)
      .then(report => sendResponse({ ok: true, report }))
      .catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "AUDIO_GET_FORENSIC_REPORT") {
    getLastForensicReport()
      .then(report => sendResponse({ ok: true, report }))
      .catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  // ------------------------------------------------------------------
  // TAB AUDIO PLAYBACK CAPTURE & AUTO DEEPFAKE ANALYSIS (FINISHED OR 30s)
  // ------------------------------------------------------------------

  if (message.type === "AUDIO_START_PLAYBACK_CAPTURE") {
    startTabPlaybackCapture(message.tabId, message.maxDurationSec || 30)
      .then(result => sendResponse({ ok: true, ...result }))
      .catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "AUDIO_STOP_PLAYBACK_CAPTURE") {
    stopTabPlaybackCapture(message.reason)
      .then(result => sendResponse({ ok: true, ...result }))
      .catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "PLAYBACK_CAPTURE_FINISHED") {
    if (sender?.url !== chrome.runtime.getURL("frontend/audio/offscreen.html")) return false;
    handlePlaybackCaptureFinished(message)
      .then(result => sendResponse({ ok: true, ...result }))
      .catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "PLAYBACK_CAPTURE_CANCELLED" && sender?.url === chrome.runtime.getURL("frontend/audio/offscreen.html")) {
    handlePlaybackCaptureCancelled();
    return false;
  }

  if (message.type === "TAB_MEDIA_ENDED") {
    if (!sender?.tab?.id || !isMonitoringTab(sender.tab.id)) return false;
    chrome.runtime.sendMessage({
      target: "offscreen-audio",
      type:   "TAB_MEDIA_ENDED",
    }).catch(() => {});
    return false;
  }

  // ------------------------------------------------------------------
  // ZEROTRUE ONLINE API CONFIGURATION & TESTING (https://zerotrue.app)
  // ------------------------------------------------------------------

  if (message.type === "SAVE_ZEROTRUE_CONFIG") {
    if (!isExtensionPage(sender)) { sendResponse({ ok: false, error: "This action is available only inside the extension." }); return false; }
    if (message.engineMode && !isValidAudioEngineMode(message.engineMode)) {
      sendResponse({ ok: false, error: "Choose a supported audio engine." });
      return false;
    }
    (async () => {
      if (message.engineMode && isProfileSelection(message.engineMode)) {
        const settings = await getStored();
        const profile = resolveCustomProfile(settings, "audio", message.engineMode);
        if (!profile || profile.enabled === false) {
          throw new Error("The selected audio model profile is missing or disabled.");
        }
      }
      const toSave = {};
      let zeroTrueVerificationState = "unverified";
      if (message.apiKey != null) {
        const cleanKey = String(message.apiKey).trim();
        toSave.zeroTrueApiKey = cleanKey;
        toSave.zeroTrueUpdatedAt = Date.now();
        zeroTrueVerificationState = cleanKey ? "unverified" : "not_configured";
        toSave.zeroTrueVerificationState = zeroTrueVerificationState;
        toSave.zeroTrueVerificationError = null;
      }
      if (message.engineMode) toSave.audioEngineMode = message.engineMode;
      await serializedStorageUpdate(() => chrome.storage.local.set(toSave));
      await getAudioStatus().catch(() => {});
      await broadcastScannerSettings();
      return { ok: true, state: zeroTrueVerificationState };
    })().then(sendResponse).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "TEST_ZEROTRUE_KEY") {
    if (!isExtensionPage(sender)) { sendResponse({ ok: false, error: "This action is available only inside the extension." }); return false; }
    (async () => {
      let key = String(message.apiKey || "").trim();
      if (!key) {
        const stored = await chrome.storage.local.get("zeroTrueApiKey");
        key = String(stored.zeroTrueApiKey || "").trim();
      }
      if (!key) throw new Error("Please enter or save your ZeroTrue API key first.");
      let result;
      try {
        result = await testZeroTrueApiKey(key);
      } catch (err) {
        await recordSavedKeyVerification("zeroTrueApiKey", key, {
          zeroTrueVerificationState: "invalid", zeroTrueVerificationError: err.message,
        });
        throw err;
      }
      await recordSavedKeyVerification("zeroTrueApiKey", key, {
        zeroTrueVerificationState: "verified", zeroTrueVerificationError: null,
      });
      return result;
    })().then(res => sendResponse({ ok: true, ...res, state: "verified" }))
      .catch(error => sendResponse({ ok: false, error: error.message, state: "invalid" }));
    return true;
  }

  if (message.type === "GET_AUDIO_CONFIG") {
    // Returns the ZeroTrue key: extension pages only (storage is TRUSTED_CONTEXTS for this reason).
    if (!isExtensionPage(sender)) { sendResponse({ ok: false, error: "Audio settings are available only inside the extension." }); return false; }
    Promise.all([chrome.storage.local.get(["zeroTrueApiKey", "audioEngineMode"]), getStored()])
      .then(async ([cfg, settings]) => sendResponse({
        ok: true,
        zeroTrueConfigured: Boolean(cfg.zeroTrueApiKey),
        audioEngineMode: cfg.audioEngineMode || "auto",
        zeroTrueApiKey: cfg.zeroTrueApiKey || "",
        moodyLensConfigured: await providerIsUsable(settings, MoodyLens.PROVIDER_ID),
        audioProfiles: (settings.audioProfiles || []).map(p => sanitizePublicProfile(p, "audio")),
      }))
      .catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  // ------------------------------------------------------------------
  // MULTI-MODEL EXTERNAL API REGISTRY (Image, Audio, Video profiles)
  // ------------------------------------------------------------------

  if (message.type === "GET_EXTERNAL_PROFILES") {
    if (!isExtensionPage(sender)) { sendResponse({ ok: false, error: "Provider settings are available only inside the extension." }); return false; }
    getStored().then(settings => {
      const mapProfile = (p, modality) => message.includeSecrets ? { ...p, modality } : sanitizePublicProfile(p, modality);
      sendResponse({
        ok: true,
        imageProfiles: (settings.imageProfiles || []).map(p => mapProfile(p, "image")),
        audioProfiles: (settings.audioProfiles || []).map(p => mapProfile(p, "audio")),
        videoProfiles: (settings.videoProfiles || []).map(p => mapProfile(p, "video")),
        activeProvider: settings.activeProvider || "bitmind",
        videoActiveProvider: settings.videoActiveProvider || "bitmind",
        audioEngineMode: settings.audioEngineMode || "auto",
      });
    }).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "SAVE_EXTERNAL_PROFILE") {
    if (!isExtensionPage(sender)) { sendResponse({ ok: false, error: "This action is available only inside the extension." }); return false; }
    (async () => {
      const modality = String(message.profile?.modality || message.modality || "image").toLowerCase();
      if (!MODALITIES.includes(modality)) throw new Error("Choose a valid modality (image, audio, or video).");
      const profile = validateProfileForModality(message.profile, modality);
      const endpointUrl = new URL(profile.endpoint);
      const granted = await chrome.permissions.contains({ origins: [`${endpointUrl.origin}/*`] });
      if (!granted) throw new Error("API host permission is missing. Save from Settings and approve host access.");
      const listKey = storageKeyForModality(modality);
      const saved = await serializedStorageUpdate(async () => {
        const stored = await chrome.storage.local.get({
          [listKey]: [],
          customProviderConfig: null,
          videoCustomProviderConfig: null,
        });
        const list = Array.isArray(stored[listKey]) ? [...stored[listKey]] : [];
        const existingIdx = list.findIndex(item => item.id === profile.id);
        const now = Date.now();
        const existingItem = existingIdx >= 0 ? list[existingIdx] : null;
        const prevUpdatedAt = existingItem ? Number(existingItem?.updatedAt || 0) : 0;
        const sameConfig = Boolean(
          existingItem &&
          existingItem.endpoint === profile.endpoint &&
          existingItem.authType === profile.authType &&
          (existingItem.modelId || "") === (profile.modelId || "") &&
          (existingItem.apiKey || "") === (profile.apiKey || "")
        );
        const verified = Boolean(message.profile?.verified) || (sameConfig && Boolean(existingItem?.verified));
        const entry = {
          ...profile,
          verified,
          ...(verified ? { verifiedAt: existingItem?.verifiedAt || now } : {}),
          updatedAt: Math.max(now, prevUpdatedAt + 1),
        };
        if (existingIdx >= 0) list[existingIdx] = entry;
        else list.push(entry);
        const updates = { [listKey]: list };
        if (modality === "image" && (entry.id === LEGACY_IMAGE_PROFILE_ID || !stored.customProviderConfig)) {
          updates.customProviderConfig = entry;
        }
        if (modality === "video" && (entry.id === LEGACY_VIDEO_PROFILE_ID || !stored.videoCustomProviderConfig)) {
          updates.videoCustomProviderConfig = entry;
        }
        if (message.setActive && entry.enabled !== false) {
          updates[activeKeyForModality(modality)] = selectionFromProfileId(entry.id);
        }
        await chrome.storage.local.set(updates);
        return entry;
      });
      await broadcastScannerSettings();
      return { ok: true, profile: sanitizePublicProfile(saved, modality) };
    })().then(sendResponse).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "DELETE_EXTERNAL_PROFILE") {
    if (!isExtensionPage(sender)) { sendResponse({ ok: false, error: "This action is available only inside the extension." }); return false; }
    (async () => {
      const modality = String(message.modality || "").toLowerCase();
      const id = String(message.id || "").trim();
      if (!MODALITIES.includes(modality) || !id) throw new Error("Specify a valid profile modality and id.");
      const listKey = storageKeyForModality(modality);
      const activeKey = activeKeyForModality(modality);
      const result = await serializedStorageUpdate(async () => {
        const stored = await chrome.storage.local.get({
          [listKey]: [],
          [activeKey]: defaultSelectionForModality(modality),
        });
        const list = (Array.isArray(stored[listKey]) ? stored[listKey] : []).filter(p => p.id !== id);
        const updates = { [listKey]: list };
        if (stored[activeKey] === selectionFromProfileId(id)) {
          updates[activeKey] = defaultSelectionForModality(modality);
        }
        if (modality === "image" && id === LEGACY_IMAGE_PROFILE_ID) updates.customProviderConfig = null;
        if (modality === "video" && id === LEGACY_VIDEO_PROFILE_ID) updates.videoCustomProviderConfig = null;
        await chrome.storage.local.set(updates);
        return { deleted: true, activeSelection: updates[activeKey] || stored[activeKey] };
      });
      await broadcastScannerSettings();
      return { ok: true, ...result };
    })().then(sendResponse).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "TOGGLE_EXTERNAL_PROFILE") {
    if (!isExtensionPage(sender)) { sendResponse({ ok: false, error: "This action is available only inside the extension." }); return false; }
    (async () => {
      const modality = String(message.modality || "").toLowerCase();
      const id = String(message.id || "").trim();
      const enabled = Boolean(message.enabled);
      if (!MODALITIES.includes(modality) || !id) throw new Error("Specify a valid profile modality and id.");
      const listKey = storageKeyForModality(modality);
      const activeKey = activeKeyForModality(modality);
      const updated = await serializedStorageUpdate(async () => {
        const stored = await chrome.storage.local.get({
          [listKey]: [],
          [activeKey]: defaultSelectionForModality(modality),
        });
        const list = Array.isArray(stored[listKey]) ? [...stored[listKey]] : [];
        const idx = list.findIndex(p => p.id === id);
        if (idx < 0) throw new Error("Model profile not found.");
        list[idx] = { ...list[idx], enabled, updatedAt: Math.max(Date.now(), Number(list[idx].updatedAt || 0) + 1) };
        const updates = { [listKey]: list };
        if (!enabled && stored[activeKey] === selectionFromProfileId(id)) {
          updates[activeKey] = defaultSelectionForModality(modality);
        }
        await chrome.storage.local.set(updates);
        return list[idx];
      });
      await broadcastScannerSettings();
      return { ok: true, profile: sanitizePublicProfile(updated, modality) };
    })().then(sendResponse).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message.type === "TEST_EXTERNAL_PROFILE") {
    if (!isExtensionPage(sender)) { sendResponse({ ok: false, error: "This action is available only inside the extension." }); return false; }
    (async () => {
      const modality = String(message.profile?.modality || message.modality || "image").toLowerCase();
      if (!MODALITIES.includes(modality)) throw new Error("Specify a valid profile modality.");
      const settings = await getStored();
      let profile;
      if (message.profile && typeof message.profile === "object") {
        profile = validateProfileForModality(message.profile, modality);
      } else {
        profile = resolveCustomProfile(settings, modality, message.id ? selectionFromProfileId(message.id) : null);
      }
      if (!profile) throw new Error("Model profile not found.");
      const originPattern = `${new URL(profile.endpoint).origin}/*`;
      const granted = await chrome.permissions.contains({ origins: [originPattern] });
      if (!granted) throw new Error("API host permission is missing. Save/test from Settings and approve host access.");

      const start = Date.now();
      let response;
      if (modality === "image") {
        let testImage;
        if (profile.imageTransport === "url_json") {
          testImage = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=480";
        } else {
          const asset = await fetch(chrome.runtime.getURL("assets/provider-test-image.png"));
          if (!asset.ok) throw new Error("Could not load the bundled provider test image.");
          testImage = await blobToDataUri(await asset.blob());
        }
        response = await withApiConcurrencyLimit(() => callCustomProvider(testImage, profile, selectionFromProfileId(profile.id)));
      } else if (modality === "audio") {
        const silentWav = pcmToWavBlob(new Float32Array(16000), 16000);
        response = await callCustomAudioProvider(silentWav, profile, 1.0);
      } else {
        const frameDataUri = await loadBundledTestFrame();
        if (profile.videoMode === "direct_video" && profile.videoTransport === "url_json") {
          throw new Error("Direct-video URL endpoints cannot be verified with a bundled local frame; configure url_json auto mode or test on a live video URL.");
        }
        response = await callCustomVideoProvider({
          frameDataUri,
          timestamp: 0,
          videoFileIsVideo: false,
        }, { ...profile, videoMode: profile.videoTransport === "url_json" ? "auto" : "extracted_frames" }, selectionFromProfileId(profile.id));
      }

      await markRuntimeVerification(modality, profile.id ? selectionFromProfileId(profile.id) : "custom", profile);
      return { ok: true, response, durationMs: Date.now() - start, verified: true };
    })().then(sendResponse).catch(error => sendResponse({ ok: false, error: error.message }));
    return true;
  }
});
