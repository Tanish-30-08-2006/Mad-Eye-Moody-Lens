const $ = id => document.getElementById(id);
const send = message => chrome.runtime.sendMessage(message);

// ─────────────────────────────────────────────────────────────────────────────
// BITMIND ORACLE CONFIGURATION (Show/Hide, Save, Remove, Test)
// ─────────────────────────────────────────────────────────────────────────────

$("optToggleBitmindKey")?.addEventListener("click", () => {
  const input = $("optBitmindKey");
  const btn = $("optToggleBitmindKey");
  if (input.type === "password") {
    input.type = "text";
    btn.textContent = "Hide";
  } else {
    input.type = "password";
    btn.textContent = "Show";
  }
});

function showBitmindMsg(msg, kind = "") {
  const el = $("optBitmindMsg");
  if (!el) return;
  el.style.display = "block";
  el.textContent = msg;
  el.className = kind ? `message ${kind}` : "message";
}

async function loadBitmindConfig() {
  try {
    const res = await send({ type: "GET_PUBLIC_STATUS" });
    if (res && $("optBitmindState")) {
      $("optBitmindState").textContent = res.bitmindConfigured ? "Configured" : "Not configured";
      $("optBitmindState").className = `pill ${res.bitmindConfigured ? "good" : "muted"}`;
    }
  } catch {}
}

$("optSaveBitmindKey")?.addEventListener("click", async () => {
  const key = $("optBitmindKey")?.value?.trim() || "";
  if (!key) { showBitmindMsg("Please paste your BitMind API key.", "error"); return; }
  const btn = $("optSaveBitmindKey");
  btn.disabled = true;
  showBitmindMsg("Saving BitMind key…");
  try {
    const res = await send({ type: "SAVE_API_KEY", apiKey: key });
    showBitmindMsg(res.ok ? "BitMind API key saved." : ("Error: " + res.error), res.ok ? "good" : "error");
    $("optBitmindKey").value = "";
    await loadBitmindConfig();
  } catch (err) {
    showBitmindMsg("Save error: " + err.message, "error");
  } finally { btn.disabled = false; }
});

$("optRemoveBitmindKey")?.addEventListener("click", async () => {
  const btn = $("optRemoveBitmindKey");
  btn.disabled = true;
  try {
    await chrome.storage.local.set({ apiKey: "", apiKeyUpdatedAt: Date.now() });
    showBitmindMsg("BitMind API key removed.", "good");
    $("optBitmindKey").value = "";
    await loadBitmindConfig();
  } catch (err) {
    showBitmindMsg("Remove error: " + err.message, "error");
  } finally { btn.disabled = false; }
});

$("optTestBitmindKey")?.addEventListener("click", async () => {
  const btn = $("optTestBitmindKey");
  btn.disabled = true;
  showBitmindMsg("Sending a test request to BitMind…");
  try {
    const res = await send({ type: "TEST_API_KEY" });
    if (!res?.ok) throw new Error(res?.error || "BitMind test failed.");
    showBitmindMsg(`BitMind connection verified! isAI=${res.response.isAI}, confidence=${res.response.confidence ?? "N/A"}.`, "good");
  } catch (err) {
    showBitmindMsg(`Test error: ${err.message}`, "error");
  } finally { btn.disabled = false; }
});

// ─────────────────────────────────────────────────────────────────────────────
// ZEROTRUE ONLINE API & AUDIO ENGINE (Show/Hide, Save, Remove, Test, Mode)
// ─────────────────────────────────────────────────────────────────────────────

$("optToggleZeroTrueKey")?.addEventListener("click", () => {
  const input = $("optZeroTrueKey");
  const btn = $("optToggleZeroTrueKey");
  if (input.type === "password") {
    input.type = "text";
    btn.textContent = "Hide";
  } else {
    input.type = "password";
    btn.textContent = "Show";
  }
});

function showZeroTrueMsg(msg, kind = "") {
  const el = $("optZeroTrueMsg");
  if (!el) return;
  el.style.display = "block";
  el.textContent = msg;
  el.className = kind ? `message ${kind}` : "message";
}

async function loadZeroTrueConfig() {
  try {
    const res = await send({ type: "GET_AUDIO_CONFIG" });
    if (res?.ok) {
      const modeEl = $("optAudioEngineSelect");
      if (modeEl) {
        modeEl.querySelectorAll('option[data-custom-profile="1"]').forEach(opt => opt.remove());
        const profiles = Array.isArray(res.audioProfiles) ? res.audioProfiles.filter(p => p.enabled !== false) : [];
        for (const profile of profiles) {
          const opt = document.createElement("option");
          opt.value = profile.selectionKey || `profile:${profile.id}`;
          opt.dataset.customProfile = "1";
          opt.textContent = `${profile.name}${profile.modelId ? ` (${profile.modelId})` : ""} — Custom Audio API`;
          modeEl.appendChild(opt);
        }
        if (res.audioEngineMode) modeEl.value = res.audioEngineMode;
      }
      if ($("optZeroTrueState")) {
        $("optZeroTrueState").textContent = res.zeroTrueConfigured ? "Configured" : "Not configured";
        $("optZeroTrueState").className = `pill ${res.zeroTrueConfigured ? "good" : "muted"}`;
      }
    }
  } catch {}
}

$("optAudioEngineSelect")?.addEventListener("change", async () => {
  const mode = $("optAudioEngineSelect").value;
  const res = await send({ type: "SAVE_ZEROTRUE_CONFIG", engineMode: mode });
  if (!res?.ok && res?.error) showZeroTrueMsg(res.error, "error");
  await loadZeroTrueConfig();
});

$("optSaveZeroTrueKey")?.addEventListener("click", async () => {
  const key = $("optZeroTrueKey")?.value?.trim() || "";
  if (!key) { showZeroTrueMsg("Please paste your ZeroTrue API key.", "error"); return; }
  const btn = $("optSaveZeroTrueKey");
  btn.disabled = true;
  showZeroTrueMsg("Saving ZeroTrue key…");
  try {
    const res = await send({ type: "SAVE_ZEROTRUE_CONFIG", apiKey: key });
    showZeroTrueMsg(res.ok ? "ZeroTrue API key saved." : ("Error: " + res.error), res.ok ? "good" : "error");
    $("optZeroTrueKey").value = "";
    await loadZeroTrueConfig();
  } catch (err) {
    showZeroTrueMsg("Save error: " + err.message, "error");
  } finally { btn.disabled = false; }
});

$("optRemoveZeroTrueKey")?.addEventListener("click", async () => {
  const btn = $("optRemoveZeroTrueKey");
  btn.disabled = true;
  try {
    await send({ type: "SAVE_ZEROTRUE_CONFIG", apiKey: "" });
    showZeroTrueMsg("ZeroTrue API key removed.", "good");
    $("optZeroTrueKey").value = "";
    await loadZeroTrueConfig();
  } catch (err) {
    showZeroTrueMsg("Remove error: " + err.message, "error");
  } finally { btn.disabled = false; }
});

$("optTestZeroTrueKey")?.addEventListener("click", async () => {
  const key = $("optZeroTrueKey")?.value?.trim() || "";
  const btn = $("optTestZeroTrueKey");
  btn.disabled = true;
  showZeroTrueMsg("Testing ZeroTrue connection…");
  try {
    const res = await send({ type: "TEST_ZEROTRUE_KEY", apiKey: key });
    showZeroTrueMsg(res.ok ? "✓ ZeroTrue API connection verified!" : ("Test failed: " + res.error), res.ok ? "good" : "error");
  } catch (err) {
    showZeroTrueMsg("Test error: " + err.message, "error");
  } finally { btn.disabled = false; }
});

// ─────────────────────────────────────────────────────────────────────────────
// MAD-EYE MOODY LENS SERVER
// ─────────────────────────────────────────────────────────────────────────────

function showMoodyMessage(msg, kind = "") {
  const el = $("moodyMessage");
  if (!el) return;
  el.style.display = "block";
  el.textContent = msg;
  el.className = kind ? `message ${kind}` : "message";
}

async function loadMoodyConfig() {
  try {
    const res = await send({ type: "GET_MOODYLENS_SERVER_CONFIG" });
    if (res?.ok) {
      if ($("moodyServerUrl") && res.url) $("moodyServerUrl").value = res.url;
      if (res.usable) {
        showMoodyMessage(`Connected to Moody Lens server at ${res.url}. Ready for analysis.`, "good");
      }
    }
  } catch (_) {}
}

async function requestMoodyOriginPermission(rawUrl) {
  let url;
  try { url = new URL(rawUrl); } catch { throw new Error("Enter a valid absolute server URL, e.g. http://127.0.0.1:8080"); }
  if (url.username || url.password) {
    throw new Error("Server URL must not include embedded credentials.");
  }
  if (url.search || url.hash) {
    throw new Error("Server URL must not include query parameters or fragments.");
  }
  const hostname = url.hostname.toLowerCase();
  const isLoopback = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1" || hostname === "[::1]";
  if (url.protocol !== "https:" && !(url.protocol === "http:" && isLoopback)) {
    throw new Error("Use https:// for remote servers (http:// is only allowed for localhost/127.0.0.1).");
  }
  if (!url.origin || url.origin === "null") {
    throw new Error("Enter a valid server origin.");
  }
  const originPattern = `${url.origin}/*`;
  const granted = await chrome.permissions.request({ origins: [originPattern] });
  if (!granted) throw new Error("Server host access was not granted.");
  return url;
}

$("saveMoodyConfig")?.addEventListener("click", async () => {
  const btn = $("saveMoodyConfig");
  btn.disabled = true;
  showMoodyMessage("Validating server address and requesting host permission…");
  try {
    const rawUrl = $("moodyServerUrl").value.trim();
    const apiKey = $("moodyApiKey")?.value?.trim() || "";
    await requestMoodyOriginPermission(rawUrl);
    const res = await send({ type: "SAVE_MOODYLENS_SERVER_CONFIG", url: rawUrl, apiKey });
    if (!res?.ok) throw new Error(res?.error || "Could not save server settings.");
    showMoodyMessage(`Moody Lens server saved (${res.url}).`, "good");
  } catch (err) {
    showMoodyMessage(err.message, "error");
  } finally {
    btn.disabled = false;
  }
});

$("testMoodyConfig")?.addEventListener("click", async () => {
  const btn = $("testMoodyConfig");
  btn.disabled = true;
  showMoodyMessage("Testing connection to Moody Lens server…");
  try {
    const rawUrl = $("moodyServerUrl").value.trim();
    const apiKey = $("moodyApiKey")?.value?.trim() || "";
    await requestMoodyOriginPermission(rawUrl);
    const res = await send({ type: "TEST_MOODYLENS_SERVER", url: rawUrl, apiKey });
    if (!res?.ok || !res.ready) throw new Error(res?.error || "Server connection failed.");
    const modelNames = (res.models || []).map(m => m.name || m.id || m.model).filter(Boolean);
    const count = modelNames.length;
    showMoodyMessage(`Server ready! Discovered ${count} model(s): ${modelNames.join(", ") || "Active pipelines"}.`, "good");
  } catch (err) {
    showMoodyMessage(`Connection test failed: ${err.message}`, "error");
  } finally {
    btn.disabled = false;
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// MULTI-MODEL EXTERNAL API REGISTRY (Image, Audio, Video)
// ─────────────────────────────────────────────────────────────────────────────

let registryState = {
  imageProfiles: [],
  audioProfiles: [],
  videoProfiles: [],
  activeProvider: "bitmind",
  videoActiveProvider: "bitmind",
  audioEngineMode: "auto",
};
let activeModalityTab = "all";

const TRANSPORT_OPTIONS = {
  image: [
    ["url_json", "JSON Image URL"],
    ["base64_json", "JSON Base64 Data URI"],
    ["multipart", "Multipart File Upload"],
    ["binary", "Raw Image Bytes"],
  ],
  audio: [
    ["multipart", "Multipart Audio Upload (WAV)"],
    ["base64_json", "JSON Base64 Audio"],
    ["binary", "Raw Audio Bytes (audio/wav)"],
  ],
  video: [
    ["url_json", "JSON Video / Frame URL"],
    ["base64_json", "JSON Base64 Data URI"],
    ["multipart", "Multipart File Upload"],
    ["binary", "Raw Media Bytes"],
  ],
};

const DEFAULT_MEDIA_FIELD = { image: "image", audio: "file", video: "video" };

function showMessage(message, kind = "") {
  $("message").textContent = message;
  $("message").className = `message ${kind}`;
}

function renderAuthFields() {
  const needsAuth = $("authType").value !== "none";
  $("authFields").hidden = !needsAuth;
  $("authHeaderWrap").hidden = $("authType").value !== "header";
}

function updateModalityFormUI(modality, resetDefaults = false) {
  const mod = ["image", "audio", "video"].includes(modality) ? modality : "image";
  const transportSelect = $("imageTransport");
  const currentTransport = transportSelect.value;
  transportSelect.replaceChildren();
  for (const [val, label] of TRANSPORT_OPTIONS[mod]) {
    const opt = document.createElement("option");
    opt.value = val;
    opt.textContent = label;
    transportSelect.appendChild(opt);
  }
  const allowedValues = TRANSPORT_OPTIONS[mod].map(([v]) => v);
  if (resetDefaults || !allowedValues.includes(currentTransport)) {
    transportSelect.value = mod === "audio" ? "multipart" : "url_json";
  } else {
    transportSelect.value = currentTransport;
  }

  $("videoModeWrap").hidden = mod !== "video";
  $("requestSectionTitle").textContent = `${mod.charAt(0).toUpperCase() + mod.slice(1)} Request Formatting`;

  if (resetDefaults) {
    const currentField = $("imageField").value.trim();
    if (!currentField || Object.values(DEFAULT_MEDIA_FIELD).includes(currentField)) {
      $("imageField").value = DEFAULT_MEDIA_FIELD[mod];
    }
  }
}

function readConfig() {
  const modality = $("profileModality").value;
  const id = $("editingProfileId").value.trim();
  const transport = $("imageTransport").value;
  const fieldName = $("imageField").value.trim() || DEFAULT_MEDIA_FIELD[modality];
  const rawDisplayName = $("providerName").value.trim();
  const rawVendorName = $("profileProviderName").value.trim();
  const base = {
    ...(id ? { id } : {}),
    modality,
    name: rawDisplayName || rawVendorName || "Custom REST API",
    providerName: rawVendorName || rawDisplayName || "Custom REST API",
    endpoint: $("endpoint").value.trim(),
    authType: $("authType").value,
    apiKey: $("apiKey").value.trim(),
    authHeaderName: $("authHeaderName").value.trim() || "x-api-key",
    additionalHeaders: $("additionalHeaders").value.trim() || "{}",
    modelId: $("modelId").value.trim(),
    modelField: $("modelField").value.trim(),
    modelHeaderName: $("modelHeaderName").value.trim(),
    isAIPath: $("isAIPath").value.trim(),
    labelPath: $("labelPath").value.trim(),
    confidencePath: $("confidencePath").value.trim(),
    similarityPath: $("similarityPath").value.trim(),
    explanationPath: $("explanationPath").value.trim(),
    modelPath: $("modelPath").value.trim(),
    aiLabels: $("aiLabels").value,
    realLabels: $("realLabels").value,
  };
  if (modality === "image") {
    base.imageTransport = transport;
    base.imageField = fieldName;
  } else if (modality === "audio") {
    base.audioTransport = transport;
    base.audioField = fieldName;
  } else {
    base.videoTransport = transport;
    base.videoField = fieldName;
    base.videoMode = $("videoMode").value || "auto";
  }
  return base;
}

function resetProfileForm(modality = "image") {
  $("editingProfileId").value = "";
  $("editingProfilePill").hidden = true;
  $("cancelEditBtn").hidden = true;
  $("profileFormTitle").textContent = "Add Model Profile";
  $("profileModality").value = modality;
  $("profileModality").disabled = false;
  $("profileProviderName").value = "";
  $("providerName").value = "";
  $("endpoint").value = "";
  $("authType").value = "bearer";
  $("apiKey").value = "";
  $("authHeaderName").value = "x-api-key";
  $("additionalHeaders").value = "{}";
  $("modelId").value = "";
  $("modelField").value = "model";
  $("modelHeaderName").value = "X-Model-ID";
  $("isAIPath").value = "isAI";
  $("labelPath").value = "label";
  $("confidencePath").value = "confidence";
  $("similarityPath").value = "similarity";
  $("explanationPath").value = "explanation";
  $("modelPath").value = "model";
  $("aiLabels").value = "fake, ai, ai-generated, synthetic";
  $("realLabels").value = "real, human, authentic, not-ai, not ai";
  $("videoMode").value = "auto";
  updateModalityFormUI(modality, true);
  renderAuthFields();
}

function fillConfig(profile) {
  const modality = profile.modality || "image";
  $("editingProfileId").value = profile.id || "";
  $("editingProfilePill").hidden = !profile.id;
  $("editingProfilePill").textContent = profile.id ? `Editing ${modality}` : "Editing";
  $("cancelEditBtn").hidden = !profile.id;
  $("profileFormTitle").textContent = profile.id ? `Edit Profile: ${profile.name || "Custom REST"}` : "Add Model Profile";
  $("profileModality").value = modality;
  $("profileModality").disabled = Boolean(profile.id);
  updateModalityFormUI(modality, false);

  $("profileProviderName").value = profile.providerName || profile.name || "Custom REST API";
  $("providerName").value = profile.name || "Custom REST API";
  $("endpoint").value = profile.endpoint || "";
  $("authType").value = profile.authType || "bearer";
  $("apiKey").value = profile.apiKey || "";
  $("authHeaderName").value = profile.authHeaderName || "x-api-key";
  $("additionalHeaders").value = profile.additionalHeaders || "{}";
  $("imageTransport").value = profile.imageTransport || profile.audioTransport || profile.videoTransport || (modality === "audio" ? "multipart" : "url_json");
  $("imageField").value = profile.imageField || profile.audioField || profile.videoField || DEFAULT_MEDIA_FIELD[modality];
  $("videoMode").value = profile.videoMode || "auto";
  $("modelId").value = profile.modelId || "";
  $("modelField").value = profile.modelField || "model";
  $("modelHeaderName").value = profile.modelHeaderName || "X-Model-ID";
  $("isAIPath").value = profile.isAIPath ?? "isAI";
  $("labelPath").value = profile.labelPath ?? "label";
  $("confidencePath").value = profile.confidencePath ?? "confidence";
  $("similarityPath").value = profile.similarityPath ?? "similarity";
  $("explanationPath").value = profile.explanationPath ?? "explanation";
  $("modelPath").value = profile.modelPath ?? "model";
  $("aiLabels").value = profile.aiLabels || "fake, ai, ai-generated, synthetic";
  $("realLabels").value = profile.realLabels || "real, human, authentic, not-ai, not ai";
  renderAuthFields();
}

function isProfileActive(profile) {
  const sel = profile.selectionKey || `profile:${profile.id}`;
  if (profile.modality === "image") return registryState.activeProvider === sel;
  if (profile.modality === "video") return registryState.videoActiveProvider === sel;
  if (profile.modality === "audio") return registryState.audioEngineMode === sel;
  return false;
}

function renderProfileList() {
  const listEl = $("profileList");
  if (!listEl) return;
  listEl.replaceChildren();

  const allProfiles = [
    ...(registryState.imageProfiles || []).map(p => ({ ...p, modality: "image" })),
    ...(registryState.audioProfiles || []).map(p => ({ ...p, modality: "audio" })),
    ...(registryState.videoProfiles || []).map(p => ({ ...p, modality: "video" })),
  ].filter(p => activeModalityTab === "all" || p.modality === activeModalityTab);

  if (!allProfiles.length) {
    const empty = document.createElement("p");
    empty.className = "help";
    empty.textContent = activeModalityTab === "all"
      ? "No external custom model profiles saved yet. Fill in the form below to register your first Image, Audio, or Video model."
      : `No saved ${activeModalityTab} model profiles yet.`;
    listEl.appendChild(empty);
    return;
  }

  for (const profile of allProfiles) {
    const row = document.createElement("div");
    row.className = `profile-row${profile.enabled === false ? " disabled" : ""}`;

    const meta = document.createElement("div");
    meta.className = "profile-meta";

    const titleLine = document.createElement("div");
    titleLine.className = "profile-title-line";

    const modBadge = document.createElement("span");
    modBadge.className = "pill";
    modBadge.textContent = profile.modality;
    titleLine.appendChild(modBadge);

    const nameEl = document.createElement("span");
    nameEl.textContent = profile.name || "Custom REST API";
    titleLine.appendChild(nameEl);

    if (profile.modelId) {
      const modelBadge = document.createElement("span");
      modelBadge.className = "pill muted";
      modelBadge.textContent = profile.modelId;
      titleLine.appendChild(modelBadge);
    }

    const statusBadge = document.createElement("span");
    if (profile.enabled === false) {
      statusBadge.className = "pill muted";
      statusBadge.textContent = "Disabled";
    } else if (profile.verified) {
      statusBadge.className = "pill good";
      statusBadge.textContent = "Verified";
    } else {
      statusBadge.className = "pill warn";
      statusBadge.textContent = "Ready";
    }
    titleLine.appendChild(statusBadge);

    if (isProfileActive(profile)) {
      const activeBadge = document.createElement("span");
      activeBadge.className = "pill good";
      activeBadge.textContent = "Active";
      titleLine.appendChild(activeBadge);
    }

    const subLine = document.createElement("div");
    subLine.className = "profile-sub-line";
    const transport = profile.imageTransport || profile.audioTransport || profile.videoTransport || "";
    const extra = profile.modality === "video" && profile.videoMode ? ` | mode: ${profile.videoMode}` : "";
    subLine.textContent = `${profile.providerName || "Custom REST"} | ${profile.endpoint || ""} | ${transport}${extra}`;

    meta.append(titleLine, subLine);

    const actions = document.createElement("div");
    actions.className = "profile-actions";

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "secondary";
    editBtn.textContent = "Edit";
    editBtn.addEventListener("click", () => {
      fillConfig(profile);
      showMessage(`Editing "${profile.name}". Note: re-enter API key only if replacing or updating credentials.`);
      $("providerForm")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
    actions.appendChild(editBtn);

    if (profile.enabled !== false && !isProfileActive(profile)) {
      const activateBtn = document.createElement("button");
      activateBtn.type = "button";
      activateBtn.className = "secondary";
      activateBtn.textContent = "Use";
      activateBtn.addEventListener("click", async () => {
        const sel = profile.selectionKey || `profile:${profile.id}`;
        if (profile.modality === "image") await send({ type: "SET_ACTIVE_PROVIDER", provider: sel });
        else if (profile.modality === "video") await send({ type: "VIDEO_SET_ACTIVE_PROVIDER", provider: sel });
        else await send({ type: "SAVE_ZEROTRUE_CONFIG", engineMode: sel });
        await loadExternalRegistry();
        await loadZeroTrueConfig();
        showMessage(`Activated "${profile.name}" for ${profile.modality} detection.`, "good");
      });
      actions.appendChild(activateBtn);
    }

    const testBtn = document.createElement("button");
    testBtn.type = "button";
    testBtn.className = "secondary";
    testBtn.textContent = "Test";
    testBtn.addEventListener("click", async () => {
      testBtn.disabled = true;
      showMessage(`Testing "${profile.name}" (${profile.modality})…`);
      try {
        const result = await send({ type: "TEST_EXTERNAL_PROFILE", modality: profile.modality, id: profile.id });
        if (!result?.ok) throw new Error(result?.error || "Connection test failed.");
        const response = result.response || {};
        const verdict = response.isAI === true ? "likely AI-generated" : response.isAI === false ? "likely not AI-generated" : "inconclusive";
        const confidence = Number.isFinite(response.confidence) ? `, confidence ${(response.confidence * 100).toFixed(1)}%` : "";
        showMessage(`"${profile.name}" verified in ${result.durationMs} ms: ${verdict}${confidence}.`, "good");
        await loadExternalRegistry();
      } catch (err) {
        showMessage(`Test failed for "${profile.name}": ${err.message}`, "error");
      } finally {
        testBtn.disabled = false;
      }
    });
    actions.appendChild(testBtn);

    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "secondary";
    toggleBtn.textContent = profile.enabled === false ? "Enable" : "Disable";
    toggleBtn.addEventListener("click", async () => {
      await send({
        type: "TOGGLE_EXTERNAL_PROFILE",
        modality: profile.modality,
        id: profile.id,
        enabled: profile.enabled === false,
      });
      await loadExternalRegistry();
      await loadZeroTrueConfig();
    });
    actions.appendChild(toggleBtn);

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "danger-btn";
    delBtn.textContent = "Delete";
    delBtn.addEventListener("click", async () => {
      await send({ type: "DELETE_EXTERNAL_PROFILE", modality: profile.modality, id: profile.id });
      if ($("editingProfileId").value === profile.id) resetProfileForm(profile.modality);
      await loadExternalRegistry();
      await loadZeroTrueConfig();
      showMessage(`Removed "${profile.name}".`, "good");
    });
    actions.appendChild(delBtn);

    row.append(meta, actions);
    listEl.appendChild(row);
  }
}

async function loadExternalRegistry() {
  try {
    const res = await send({ type: "GET_EXTERNAL_PROFILES", includeSecrets: true });
    if (res?.ok) {
      registryState = res;
      renderProfileList();
    }
  } catch (error) {
    showMessage(error.message, "error");
  }
}

document.querySelectorAll("[data-modality-tab]").forEach(btn => {
  btn.addEventListener("click", () => {
    activeModalityTab = btn.dataset.modalityTab || "all";
    document.querySelectorAll("[data-modality-tab]").forEach(b => b.classList.toggle("active", b === btn));
    renderProfileList();
  });
});

$("profileModality")?.addEventListener("change", () => {
  if (!$("editingProfileId").value) {
    updateModalityFormUI($("profileModality").value, true);
  }
});

$("newProfileBtn")?.addEventListener("click", () => {
  const defaultModality = ["image", "audio", "video"].includes(activeModalityTab) ? activeModalityTab : "image";
  resetProfileForm(defaultModality);
  $("providerName")?.focus();
});

$("cancelEditBtn")?.addEventListener("click", () => {
  resetProfileForm("image");
});

$("authType").addEventListener("change", renderAuthFields);

async function requestHostPermissionForEndpoint(endpointStr) {
  let endpoint;
  try { endpoint = new URL(endpointStr); }
  catch { throw new Error("Enter a valid absolute endpoint URL."); }
  const localHost = ["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname);
  if (endpoint.protocol !== "https:" && !(endpoint.protocol === "http:" && localHost)) {
    throw new Error("Use HTTPS for remote APIs. HTTP is allowed only for localhost development servers.");
  }
  if (endpoint.username || endpoint.password || endpoint.hash) {
    throw new Error("Do not embed credentials or fragments in the endpoint URL.");
  }
  const granted = await chrome.permissions.request({ origins: [`${endpoint.origin}/*`] });
  if (!granted) throw new Error("API host access was not granted. The model profile was not saved.");
}

let lastVerifiedSignature = "";

function profileTestSignature(config) {
  return JSON.stringify([config.modality, config.endpoint, config.authType, config.apiKey, config.modelId]);
}

function validateClientProfileFields(config) {
  if (config.authType !== "none" && !String(config.apiKey || "").trim()) {
    throw new Error("Enter the API Key / Token, or change Authentication Method to 'No Authentication'.");
  }
}

$("providerForm").addEventListener("submit", async event => {
  event.preventDefault();
  const button = $("saveConfig");
  button.disabled = true;
  showMessage("Validating model profile and requesting API host access…");
  try {
    const config = readConfig();
    if (profileTestSignature(config) === lastVerifiedSignature) {
      config.verified = true;
    }
    validateClientProfileFields(config);
    await requestHostPermissionForEndpoint(config.endpoint);
    const result = await send({ type: "SAVE_EXTERNAL_PROFILE", profile: config });
    if (!result) {
      throw new Error("Extension background worker did not respond. Go to chrome://extensions, click Reload on Mad Eye Moody Lens, and reopen Settings.");
    }
    if (!result.ok) throw new Error(result.error || "Could not save the model profile.");
    showMessage(`Saved "${result.profile.name}" (${result.profile.modality}).`, "good");
    lastVerifiedSignature = "";
    resetProfileForm(config.modality);
    await loadExternalRegistry();
    await loadZeroTrueConfig();
  } catch (error) { showMessage(error.message, "error"); }
  finally { button.disabled = false; }
});

$("testConfig").addEventListener("click", async () => {
  const button = $("testConfig");
  button.disabled = true;
  showMessage("Requesting host access and running connection test…");
  try {
    const config = readConfig();
    validateClientProfileFields(config);
    await requestHostPermissionForEndpoint(config.endpoint);
    const result = await send({ type: "TEST_EXTERNAL_PROFILE", modality: config.modality, profile: config });
    if (!result) {
      throw new Error("Extension background worker did not respond. Go to chrome://extensions, click Reload on Mad Eye Moody Lens, and reopen Settings.");
    }
    if (!result.ok) throw new Error(result.error || "Provider test failed.");
    lastVerifiedSignature = profileTestSignature(config);
    const response = result.response || {};
    const verdict = response.isAI === true ? "likely AI-generated" : response.isAI === false ? "likely not AI-generated" : "inconclusive";
    const confidence = Number.isFinite(response.confidence) ? `, confidence ${(response.confidence * 100).toFixed(1)}%` : "";
    showMessage(`Connection succeeded in ${result.durationMs} ms: ${verdict}${confidence}.`, "good");
    await loadExternalRegistry();
  } catch (error) { showMessage(`Connection test failed: ${error.message}`, "error"); }
  finally { button.disabled = false; }
});

// Initialize all sections
loadBitmindConfig();
loadZeroTrueConfig();
loadMoodyConfig();
resetProfileForm("image");
loadExternalRegistry();
