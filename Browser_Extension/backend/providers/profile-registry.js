/**
 * profile-registry.js
 * ===================
 * Multi-provider, multi-model profile registry for Chrome extension storage
 * across image, audio, and video modalities.
 */

import "./provider-engine.js";
import "./video-provider-engine.js";
import "./audio-provider-engine.js";

export const MODALITIES = ["image", "audio", "video"];
export const LEGACY_IMAGE_PROFILE_ID = "legacy-custom-image";
export const LEGACY_VIDEO_PROFILE_ID = "legacy-custom-video";

export function isProfileSelection(value) {
  return typeof value === "string" && value.startsWith("profile:") && value.length > 8;
}

export function profileIdFromSelection(value) {
  return isProfileSelection(value) ? value.slice(8) : "";
}

export function selectionFromProfileId(id) {
  return `profile:${id}`;
}

export function storageKeyForModality(modality) {
  if (modality === "audio") return "audioProfiles";
  if (modality === "video") return "videoProfiles";
  return "imageProfiles";
}

export function activeKeyForModality(modality) {
  if (modality === "audio") return "audioEngineMode";
  if (modality === "video") return "videoActiveProvider";
  return "activeProvider";
}

export function defaultSelectionForModality(modality) {
  return modality === "audio" ? "auto" : "bitmind";
}

export function generateProfileId(modality = "image") {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${modality}-${crypto.randomUUID()}`;
  }
  return `${modality}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function normalizeAdditionalHeadersString(raw) {
  if (!raw) return "{}";
  if (typeof raw === "string") return raw;
  if (typeof raw === "object" && !Array.isArray(raw)) return JSON.stringify(raw);
  return String(raw);
}

/**
 * Validates and normalizes an external model profile for a given modality.
 * Accepts both flat legacy config fields and structured requestConfig/responseMapping fields.
 */
export function validateProfileForModality(rawInput, modality = rawInput?.modality || "image") {
  if (!MODALITIES.includes(modality)) {
    throw new Error("Unsupported modality. Expected image, audio, or video.");
  }
  const input = rawInput && typeof rawInput === "object" ? rawInput : {};
  const req = input.requestConfig && typeof input.requestConfig === "object" ? input.requestConfig : {};
  const map = input.responseMapping && typeof input.responseMapping === "object" ? input.responseMapping : {};
  const headersStr = normalizeAdditionalHeadersString(input.additionalHeaders);

  let validated;
  if (modality === "image") {
    const flat = {
      ...globalThis.ProviderEngine.DEFAULT_CUSTOM_CONFIG,
      ...input,
      imageTransport: input.imageTransport || req.transport || globalThis.ProviderEngine.DEFAULT_CUSTOM_CONFIG.imageTransport,
      imageField: input.imageField ?? req.mediaField ?? globalThis.ProviderEngine.DEFAULT_CUSTOM_CONFIG.imageField,
      modelField: input.modelField ?? req.modelField ?? globalThis.ProviderEngine.DEFAULT_CUSTOM_CONFIG.modelField,
      modelHeaderName: input.modelHeaderName ?? req.modelHeaderName ?? globalThis.ProviderEngine.DEFAULT_CUSTOM_CONFIG.modelHeaderName,
      isAIPath: input.isAIPath ?? map.isAIPath ?? globalThis.ProviderEngine.DEFAULT_CUSTOM_CONFIG.isAIPath,
      labelPath: input.labelPath ?? map.labelPath ?? globalThis.ProviderEngine.DEFAULT_CUSTOM_CONFIG.labelPath,
      confidencePath: input.confidencePath ?? map.confidencePath ?? globalThis.ProviderEngine.DEFAULT_CUSTOM_CONFIG.confidencePath,
      similarityPath: input.similarityPath ?? map.similarityPath ?? globalThis.ProviderEngine.DEFAULT_CUSTOM_CONFIG.similarityPath,
      explanationPath: input.explanationPath ?? map.explanationPath ?? globalThis.ProviderEngine.DEFAULT_CUSTOM_CONFIG.explanationPath,
      modelPath: input.modelPath ?? map.modelPath ?? globalThis.ProviderEngine.DEFAULT_CUSTOM_CONFIG.modelPath,
      aiLabels: input.aiLabels ?? map.aiLabels ?? globalThis.ProviderEngine.DEFAULT_CUSTOM_CONFIG.aiLabels,
      realLabels: input.realLabels ?? map.realLabels ?? globalThis.ProviderEngine.DEFAULT_CUSTOM_CONFIG.realLabels,
      additionalHeaders: headersStr,
    };
    validated = globalThis.ProviderEngine.validateCustomConfig(flat);
  } else if (modality === "video") {
    const flat = {
      ...globalThis.VideoProviderEngine.DEFAULT_CUSTOM_CONFIG,
      ...input,
      videoTransport: input.videoTransport || req.transport || globalThis.VideoProviderEngine.DEFAULT_CUSTOM_CONFIG.videoTransport,
      videoField: input.videoField ?? req.mediaField ?? globalThis.VideoProviderEngine.DEFAULT_CUSTOM_CONFIG.videoField,
      modelField: input.modelField ?? req.modelField ?? globalThis.VideoProviderEngine.DEFAULT_CUSTOM_CONFIG.modelField,
      modelHeaderName: input.modelHeaderName ?? req.modelHeaderName ?? globalThis.VideoProviderEngine.DEFAULT_CUSTOM_CONFIG.modelHeaderName,
      videoMode: input.videoMode || req.videoMode || "direct_video",
      isAIPath: input.isAIPath ?? map.isAIPath ?? globalThis.VideoProviderEngine.DEFAULT_CUSTOM_CONFIG.isAIPath,
      labelPath: input.labelPath ?? map.labelPath ?? globalThis.VideoProviderEngine.DEFAULT_CUSTOM_CONFIG.labelPath,
      confidencePath: input.confidencePath ?? map.confidencePath ?? globalThis.VideoProviderEngine.DEFAULT_CUSTOM_CONFIG.confidencePath,
      similarityPath: input.similarityPath ?? map.similarityPath ?? globalThis.VideoProviderEngine.DEFAULT_CUSTOM_CONFIG.similarityPath,
      explanationPath: input.explanationPath ?? map.explanationPath ?? globalThis.VideoProviderEngine.DEFAULT_CUSTOM_CONFIG.explanationPath,
      modelPath: input.modelPath ?? map.modelPath ?? globalThis.VideoProviderEngine.DEFAULT_CUSTOM_CONFIG.modelPath,
      framesPath: input.framesPath ?? map.framesPath ?? globalThis.VideoProviderEngine.DEFAULT_CUSTOM_CONFIG.framesPath,
      aiLabels: input.aiLabels ?? map.aiLabels ?? globalThis.VideoProviderEngine.DEFAULT_CUSTOM_CONFIG.aiLabels,
      realLabels: input.realLabels ?? map.realLabels ?? globalThis.VideoProviderEngine.DEFAULT_CUSTOM_CONFIG.realLabels,
      additionalHeaders: headersStr,
    };
    validated = globalThis.VideoProviderEngine.validateCustomConfig(flat);
  } else {
    const flat = {
      ...globalThis.AudioProviderEngine.DEFAULT_CUSTOM_CONFIG,
      ...input,
      audioTransport: input.audioTransport || req.transport || globalThis.AudioProviderEngine.DEFAULT_CUSTOM_CONFIG.audioTransport,
      audioField: input.audioField ?? req.mediaField ?? globalThis.AudioProviderEngine.DEFAULT_CUSTOM_CONFIG.audioField,
      modelField: input.modelField ?? req.modelField ?? globalThis.AudioProviderEngine.DEFAULT_CUSTOM_CONFIG.modelField,
      modelHeaderName: input.modelHeaderName ?? req.modelHeaderName ?? globalThis.AudioProviderEngine.DEFAULT_CUSTOM_CONFIG.modelHeaderName,
      isAIPath: input.isAIPath ?? map.isAIPath ?? globalThis.AudioProviderEngine.DEFAULT_CUSTOM_CONFIG.isAIPath,
      labelPath: input.labelPath ?? map.labelPath ?? globalThis.AudioProviderEngine.DEFAULT_CUSTOM_CONFIG.labelPath,
      confidencePath: input.confidencePath ?? map.confidencePath ?? globalThis.AudioProviderEngine.DEFAULT_CUSTOM_CONFIG.confidencePath,
      similarityPath: input.similarityPath ?? map.similarityPath ?? globalThis.AudioProviderEngine.DEFAULT_CUSTOM_CONFIG.similarityPath,
      explanationPath: input.explanationPath ?? map.explanationPath ?? globalThis.AudioProviderEngine.DEFAULT_CUSTOM_CONFIG.explanationPath,
      modelPath: input.modelPath ?? map.modelPath ?? globalThis.AudioProviderEngine.DEFAULT_CUSTOM_CONFIG.modelPath,
      aiLabels: input.aiLabels ?? map.aiLabels ?? globalThis.AudioProviderEngine.DEFAULT_CUSTOM_CONFIG.aiLabels,
      realLabels: input.realLabels ?? map.realLabels ?? globalThis.AudioProviderEngine.DEFAULT_CUSTOM_CONFIG.realLabels,
      additionalHeaders: headersStr,
    };
    validated = globalThis.AudioProviderEngine.validateCustomConfig(flat);
  }

  const providerName = String(input.providerName || validated.providerName || validated.name || "Custom REST API").trim().slice(0, 60);
  const name = String(validated.name || input.name || providerName).trim().slice(0, 60);

  return {
    ...validated,
    id: String(input.id || "").trim() || generateProfileId(modality),
    modality,
    name,
    providerName,
    enabled: input.enabled !== false,
    verified: Boolean(input.verified),
    updatedAt: Number(input.updatedAt) || Date.now(),
  };
}

/**
 * Strips secrets (`apiKey`, `additionalHeaders`, full endpoint path) before sending profile metadata
 * to extension UIs or scanner status messages.
 */
export function sanitizePublicProfile(profile, modality = profile?.modality || "image") {
  let endpointOrigin = "";
  try {
    endpointOrigin = new URL(profile.endpoint).origin;
  } catch {}
  const transport =
    modality === "audio"
      ? profile.audioTransport
      : modality === "video"
        ? profile.videoTransport
        : profile.imageTransport;

  return {
    id: profile.id,
    selectionKey: selectionFromProfileId(profile.id),
    modality,
    name: profile.name || "Custom Model",
    providerName: profile.providerName || profile.name || "Custom REST API",
    modelId: profile.modelId || "",
    endpointOrigin,
    transport,
    videoMode: modality === "video" ? (profile.videoMode || "direct_video") : undefined,
    enabled: profile.enabled !== false,
    verified: Boolean(profile.verified),
    updatedAt: Number(profile.updatedAt || 0),
  };
}

/**
 * Resolves the active custom profile object (with secrets, for service worker internal use ONLY).
 * Supports both `"profile:<id>"` and legacy `"custom"` selection values.
 */
export function resolveCustomProfile(settings, modality, selectionOverride = null) {
  const key = storageKeyForModality(modality);
  const activeKey = activeKeyForModality(modality);
  const selection = selectionOverride || settings?.[activeKey];
  const profiles = Array.isArray(settings?.[key]) ? settings[key] : [];

  if (isProfileSelection(selection)) {
    const id = profileIdFromSelection(selection);
    return profiles.find(p => p && p.id === id) || null;
  }

  if (selection === "custom") {
    const enabledProfile = profiles.find(p => p && p.enabled !== false);
    if (enabledProfile) return enabledProfile;
    if (modality === "image" && settings?.customProviderConfig) {
      return { ...settings.customProviderConfig, id: LEGACY_IMAGE_PROFILE_ID, modality: "image", enabled: true };
    }
    if (modality === "video" && settings?.videoCustomProviderConfig) {
      return { ...settings.videoCustomProviderConfig, id: LEGACY_VIDEO_PROFILE_ID, modality: "video", enabled: true };
    }
  }
  return null;
}

/**
 * Idempotently migrates legacy `customProviderConfig` and `videoCustomProviderConfig` entries
 * into `imageProfiles` / `videoProfiles` without deleting or invalidating existing credentials.
 */
export function migrateLegacyProfilesInStore(existing = {}) {
  const imageProfiles = Array.isArray(existing.imageProfiles) ? [...existing.imageProfiles] : [];
  const videoProfiles = Array.isArray(existing.videoProfiles) ? [...existing.videoProfiles] : [];
  const audioProfiles = Array.isArray(existing.audioProfiles) ? [...existing.audioProfiles] : [];

  let changed = !Array.isArray(existing.imageProfiles)
    || !Array.isArray(existing.videoProfiles)
    || !Array.isArray(existing.audioProfiles);

  const legacyImg = existing.customProviderConfig;
  if (legacyImg && typeof legacyImg === "object" && !("videoTransport" in legacyImg) && legacyImg.endpoint) {
    if (!imageProfiles.some(p => p && p.id === LEGACY_IMAGE_PROFILE_ID)) {
      try {
        const migrated = validateProfileForModality({ ...legacyImg, id: LEGACY_IMAGE_PROFILE_ID }, "image");
        imageProfiles.push(migrated);
        changed = true;
      } catch {}
    }
  }

  const legacyVid = existing.videoCustomProviderConfig;
  if (legacyVid && typeof legacyVid === "object" && legacyVid.endpoint) {
    if (!videoProfiles.some(p => p && p.id === LEGACY_VIDEO_PROFILE_ID)) {
      try {
        const migrated = validateProfileForModality({ ...legacyVid, id: LEGACY_VIDEO_PROFILE_ID }, "video");
        videoProfiles.push(migrated);
        changed = true;
      } catch {}
    }
  }

  return {
    changed,
    imageProfiles,
    videoProfiles,
    audioProfiles,
  };
}
