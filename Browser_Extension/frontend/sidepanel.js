const $ = id => document.getElementById(id);
let selectedImage = "";

function send(message) { return chrome.runtime.sendMessage(message); }

async function getActiveWebPageReferrer() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const url = new URL(tab?.url || "");
    if (!/^https?:$/.test(url.protocol) || url.username || url.password) return "";
    // The service worker sends only this page's origin to a different media host.
    // Query strings and fragments are stripped to avoid leaking page tokens.
    url.search = "";
    url.hash = "";
    return url.href;
  } catch (_) {
    return "";
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// NAVIGATION SETUP (Top-Level: Analyse, History, Settings; Sub: Image, Audio, Video)
// ─────────────────────────────────────────────────────────────────────────────

function switchMainTab(targetId) {
  const mainTabs = document.querySelectorAll(".sp-tabs.main-tabs .sp-tab-btn");
  const mainPanes = document.querySelectorAll(".pane-container > .sp-pane");
  mainTabs.forEach(t => {
    const active = t.dataset.target === targetId;
    t.classList.toggle("active", active);
    t.setAttribute("aria-selected", active ? "true" : "false");
  });
  mainPanes.forEach(p => p.classList.toggle("active", p.id === targetId));

  if (targetId === "paneHistory") {
    loadHistory();
  }
}

function switchSubTab(subId) {
  const subTabs = document.querySelectorAll(".sub-nav .sub-tab-btn");
  const subPanes = document.querySelectorAll("#paneAnalyse .sub-pane");
  subTabs.forEach(t => {
    const active = t.dataset.sub === subId;
    t.classList.toggle("active", active);
    t.setAttribute("aria-selected", active ? "true" : "false");
  });
  subPanes.forEach(p => p.classList.toggle("active", p.id === subId));
}

// Global switchTab supporting legacy and new tab identifiers
function switchTab(tabId) {
  if (tabId === "paneImage" || tabId === "subPaneImage") {
    switchMainTab("paneAnalyse");
    switchSubTab("subPaneImage");
  } else if (tabId === "paneAudio" || tabId === "subPaneAudio") {
    switchMainTab("paneAnalyse");
    switchSubTab("subPaneAudio");
  } else if (tabId === "paneVideo" || tabId === "subPaneVideo") {
    switchMainTab("paneAnalyse");
    switchSubTab("subPaneVideo");
  } else {
    switchMainTab(tabId);
  }
}

function setupSidepanelTabs() {
  const mainTabs = document.querySelectorAll(".sp-tabs.main-tabs .sp-tab-btn");
  mainTabs.forEach(btn => {
    btn.addEventListener("click", () => switchMainTab(btn.dataset.target));
  });

  const subTabs = document.querySelectorAll(".sub-nav .sub-tab-btn");
  subTabs.forEach(btn => {
    btn.addEventListener("click", () => switchSubTab(btn.dataset.sub));
  });
}
setupSidepanelTabs();

// ─────────────────────────────────────────────────────────────────────────────
// IMAGE FORENSICS (Intake, Dropzone, Providers & Analysis)
// ─────────────────────────────────────────────────────────────────────────────

function clearSelectedImageState() {
  selectedImage = "";
  $("preview").removeAttribute("src");
  $("preview").classList.remove("visible");
  lastImageResult = null;
  lastImageExplanation = null;
  hideGradcam();
  if ($("downloadImageReport")) $("downloadImageReport").disabled = true;
}

function setImage(value, label = "") {
  clearErrorBanner("imageErrorBanner");
  selectedImage = value || "";
  if (selectedImage.startsWith("data:image/") || selectedImage.startsWith("https://") || selectedImage.startsWith("http://")) {
    $("preview").src = selectedImage;
    $("preview").classList.add("visible");
  } else {
    $("preview").removeAttribute("src");
    $("preview").classList.remove("visible");
  }
  if (selectedImage.startsWith("http")) $("imageUrl").value = selectedImage;
  else if (selectedImage.startsWith("data:image/")) $("imageUrl").value = "";
  if (label) $("status").textContent = label;
  switchTab("subPaneImage");
}

const SUPPORTED_IMAGE_MIME_BY_EXTENSION = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif"
};

function getImageMimeType(file) {
  const declaredType = String(file?.type || "").toLowerCase().split(";")[0].trim();
  if (["image/jpeg", "image/png", "image/webp", "image/gif"].includes(declaredType)) {
    return declaredType;
  }
  const extension = String(file?.name || "").split(".").pop().toLowerCase();
  return SUPPORTED_IMAGE_MIME_BY_EXTENSION[extension] || "";
}

function showErrorBanner(bannerId, prefix, message) {
  const banner = $(bannerId);
  if (!banner) return;
  banner.style.display = "block";
  banner.className = "playback-status-banner status-banner--error";
  banner.replaceChildren();
  const strong = document.createElement("strong");
  strong.textContent = prefix;
  banner.append(strong, document.createTextNode(String(message || "")));
}

function clearErrorBanner(bannerId) {
  const banner = $(bannerId);
  if (!banner) return;
  banner.style.display = "none";
  banner.replaceChildren();
}

function readFile(file) {
  if (!file) {
    $("status").textContent = "No file received";
    $("explanation").textContent = "Drop an image file into the dashed area or use Choose file.";
    return;
  }
  const mimeType = getImageMimeType(file);
  if (!mimeType) {
    $("fileInput").value = "";
    clearSelectedImageState();
    $("status").textContent = "Unsupported image file";
    $("status").className = "pill bad";
    $("explanation").textContent = "Use a JPEG, PNG, WebP or GIF image.";
    showErrorBanner("imageErrorBanner", "⚠️ Unsupported File: ", "Selected file is not an image (.jpg, .jpeg, .png, .webp, .gif).");
    return;
  }
  if (file.size > 8 * 1024 * 1024) {
    $("fileInput").value = "";
    clearSelectedImageState();
    $("status").textContent = "File exceeds 8 MB";
    $("status").className = "pill bad";
    $("explanation").textContent = "Choose an image smaller than 8 MB.";
    showErrorBanner("imageErrorBanner", "⚠️ File Too Large: ", "Choose an image smaller than 8 MB.");
    return;
  }
  clearErrorBanner("imageErrorBanner");
  const imageBlob = file.type === mimeType ? file : file.slice(0, file.size, mimeType);
  const reader = new FileReader();
  reader.onload = () => setImage(reader.result, file.name || "Dropped image");
  reader.onerror = () => {
    $("status").textContent = "Could not read file";
    showErrorBanner("imageErrorBanner", "⚠️ Read Error: ", "Could not read the selected image file.");
  };
  reader.readAsDataURL(imageBlob);
}

function getDroppedFile(dataTransfer) {
  if (!dataTransfer) return null;
  const items = Array.from(dataTransfer.items || []);
  const fileItem = items.find(item => item.kind === "file");
  return fileItem?.getAsFile?.() || dataTransfer.files?.[0] || null;
}

function firstUriListEntry(value) {
  return String(value || "").split(/\r?\n/)
    .map(entry => entry.trim())
    .find(entry => entry && !entry.startsWith("#")) || "";
}

function normalizeDroppedReference(value, baseUrl = "") {
  const candidate = String(value || "").trim();
  if (!candidate) return "";
  if (/^data:image\/(?:png|jpe?g|webp|gif);base64,/i.test(candidate)) return candidate;
  if (!/^https?:\/\//i.test(candidate)) {
    if (!baseUrl) return "";
    try {
      const url = new URL(candidate, baseUrl);
      return /^https?:$/.test(url.protocol) ? url.href : "";
    } catch { return ""; }
  }
  try {
    const url = new URL(candidate);
    if (url.username || url.password) return "";
    return url.href;
  } catch { return ""; }
}

function extractImageSrcFromHtml(html) {
  if (!html) return "";
  const match = /<img[^>]+src=["']([^"']+)["']/i.exec(html);
  return match ? match[1] : "";
}

function looksLikeDirectImageUrl(value) {
  if (/^data:image\/(?:png|jpe?g|webp|gif);base64,/i.test(value)) return true;
  try {
    const url = new URL(value);
    if (!/^https?:$/.test(url.protocol)) return false;
    const path = url.pathname.toLowerCase();
    if (/\/(?:imgres|search|url|redirect)(?:\/|$)/i.test(path)) return false;
    if (/\.(?:png|jpe?g|webp|gif|bmp|avif|tiff?)(?:$)/i.test(path)) return true;
    if (/[?&](?:format|ext|type)=(?:png|jpe?g|webp|gif)/i.test(url.search)) return true;
    return /(^|\.)((images\.unsplash\.com)|(images\.pexels\.com)|(encrypted-tbn0\.gstatic\.com)|(lh[0-9]\.googleusercontent\.com)|(twimg\.com)|(reddit\.com)|(redd\.it))$/i.test(url.hostname);
  } catch { return false; }
}

function handleImageDrop(event) {
  event.preventDefault();
  dropzone.classList.remove("dragover");
  const file = getDroppedFile(event.dataTransfer);
  if (file) { readFile(file); return; }

  const htmlSrc = extractImageSrcFromHtml(event.dataTransfer?.getData("text/html"));
  const uriList = firstUriListEntry(event.dataTransfer?.getData("text/uri-list"));
  const plain = String(event.dataTransfer?.getData("text/plain") || "").trim();
  for (const cand of [htmlSrc, uriList, plain]) {
    const normalized = normalizeDroppedReference(cand);
    if (normalized && (looksLikeDirectImageUrl(normalized) || /^https?:\/\//i.test(normalized))) {
      setImage(normalized, "Image from webpage");
      return;
    }
  }
  $("status").textContent = "No valid image found";
}

$("fileInput").addEventListener("change", event => readFile(event.target.files[0]));
$("imageUrl").addEventListener("input", () => {
  const value = $("imageUrl").value.trim();
  if (value.startsWith("http://") || value.startsWith("https://")) setImage(value);
});

const dropzone = $("dropzone");
["dragenter", "dragover"].forEach(name => dropzone.addEventListener(name, e => { e.preventDefault(); dropzone.classList.add("dragover"); }));
["dragleave"].forEach(name => dropzone.addEventListener(name, e => { e.preventDefault(); dropzone.classList.remove("dragover"); }));
dropzone.addEventListener("drop", handleImageDrop);

function formatSpProfileOptionLabel(p) {
  const primary = p.name && p.name !== "Custom REST API"
    ? p.name
    : (p.providerName && p.providerName !== "Custom REST API" ? p.providerName : (p.name || "Custom REST API"));
  const vendor = p.providerName && p.providerName !== primary && p.providerName !== "Custom REST API"
    ? ` (${p.providerName})`
    : "";
  const model = p.modelId ? ` [${p.modelId}]` : "";
  return `${primary}${vendor}${model}`;
}

function populateSpSelectOptions(selectEl, builtins, profiles, activeValue, fallbackValue) {
  if (!selectEl) return;
  const enabledProfiles = Array.isArray(profiles) ? profiles.filter(p => p.enabled !== false) : [];
  selectEl.replaceChildren();
  for (const [value, label] of builtins) {
    if (value === "custom" && enabledProfiles.length > 0 && activeValue !== "custom") continue;
    const opt = document.createElement("option");
    opt.value = value;
    opt.textContent = label;
    selectEl.appendChild(opt);
  }
  for (const p of enabledProfiles) {
    const opt = document.createElement("option");
    opt.value = p.selectionKey || `profile:${p.id}`;
    opt.textContent = formatSpProfileOptionLabel(p);
    selectEl.appendChild(opt);
  }
  const hasActive = Array.from(selectEl.options).some(o => o.value === activeValue);
  selectEl.value = hasActive ? activeValue : fallbackValue;
}

// Model badge & provider selection handling
function updateSpImageModelBadge(provider, status = null) {
  const badge = $("spImageModelBadge");
  const notice = $("spImageProviderNotice");
  if (!badge) return;

  if (provider === "bitmind") {
    badge.textContent = "BitMind Oracle";
    if (notice) notice.style.display = "none";
  } else if (provider === "moodylens") {
    badge.textContent = "Server Pipeline";
    if (notice) notice.style.display = "none";
  } else if (provider === "custom") {
    badge.textContent = status?.customProviderName || "Configured Model ID";
    if (notice) notice.style.display = "none";
  } else if (typeof provider === "string" && provider.startsWith("profile:")) {
    const profile = (status?.imageProfiles || []).find(p => p.selectionKey === provider);
    badge.textContent = profile
      ? `${profile.name}${profile.modelId ? ` (${profile.modelId})` : ""}`
      : "Custom Profile";
    if (notice) notice.style.display = "none";
  } else if (provider === "zerotrue") {
    badge.textContent = "ZeroTrue Multi-Modal";
    if (notice) notice.style.display = "none";
  } else {
    badge.textContent = "Managed by provider";
    if (notice) notice.style.display = "none";
  }
}

function updateSpVideoModelBadge(provider, status = null) {
  const badge = $("spVideoModelBadge");
  if (!badge) return;
  if (typeof provider === "string" && (provider.startsWith("profile:") || provider === "custom")) {
    const profile = (status?.videoProfiles || []).find(p => p.selectionKey === provider);
    badge.textContent = profile
      ? `${profile.name}${profile.modelId ? ` (${profile.modelId})` : ""}`
      : (status?.activeVideoProfileName || "Custom Video API");
    badge.dataset.videoMode = profile?.videoMode || "auto";
    return;
  }
  delete badge.dataset.videoMode;
  if (provider === "bitmind") badge.textContent = "BitMind detect-video";
  else if (provider === "zerotrue") badge.textContent = "ZeroTrue Video AI";
  else if (provider === "moodylens") badge.textContent = "Moody Lens Server";
  else badge.textContent = "Managed by engine";
}

function updateSpAudioModelBadge(mode, status = null) {
  const badge = $("spAudioModelBadge");
  if (!badge) return;
  if (typeof mode === "string" && (mode.startsWith("profile:") || mode === "custom")) {
    const profile = (status?.audioProfiles || []).find(p => p.selectionKey === mode);
    badge.textContent = profile
      ? `${profile.name}${profile.modelId ? ` (${profile.modelId})` : ""}`
      : "Custom Audio API";
  } else if (mode === "zerotrue") badge.textContent = "ZeroTrue Voice AI";
  else if (mode === "local") badge.textContent = "SSL Anti-Spoofing";
  else if (mode === "moodylens") badge.textContent = "Moody Lens Audio";
  else badge.textContent = "Auto";
}

$("spImageProviderSelect")?.addEventListener("change", async () => {
  const provider = $("spImageProviderSelect").value;
  updateSpImageModelBadge(provider);

  try {
    await send({ type: "SET_ACTIVE_PROVIDER", provider });
    await initSettingsPane();
  } catch (err) {
    console.warn("Could not set active provider:", err);
  }
});

$("spImageGoToSettings")?.addEventListener("click", () => switchMainTab("paneSettings"));
$("spVideoGoToSettings")?.addEventListener("click", () => switchMainTab("paneSettings"));

// Analyze Image
$("analyze").addEventListener("click", async () => {
  let image = selectedImage;
  const url = $("imageUrl").value.trim();
  if (url) image = url;
  if (!image) {
    $("status").textContent = "Image required";
    $("explanation").textContent = "Drop an image, choose a local file, or paste a public image URL.";
    return;
  }

  $("analyze").disabled = true;
  $("analyze").textContent = "Analyzing…";
  $("status").textContent = "Analyzing…";
  $("verdict").className = "verdict empty";
  $("verdict").textContent = "Provider is analyzing image…";
  $("confidence").textContent = "—";
  $("similarity").textContent = "—";
  $("duration").textContent = "—";
  $("explanation").textContent = "Waiting for detector findings.";

  let result;
  try {
    const provider = $("spImageProviderSelect")?.value || "bitmind";
    result = await send({ type: "ANALYZE_IMAGE", image, provider, source: "manual review" });
  } catch (error) {
    result = { ok: false, error: error?.message || "Could not contact extension service worker." };
  }
  $("analyze").disabled = false;
  $("analyze").textContent = "Analyze Image";

  if (!result?.ok) {
    $("status").textContent = "Failed";
    $("status").className = "pill bad";
    $("verdict").textContent = "Could not complete analysis";
    $("verdict").className = "verdict empty";
    $("explanation").textContent = result?.error || "Unknown error.";
    $("raw").textContent = JSON.stringify(result, null, 2);
    return;
  }

  renderResult(result);
  await loadHistory();
});

function renderResult(result) {
  const data = result.response || {};
  const confidence = data.confidence === null || data.confidence === undefined || data.confidence === ""
    ? NaN : Number(data.confidence);
  const normalized = Number.isFinite(confidence) ? (confidence <= 1 ? confidence : confidence / 100) : NaN;
  const pct = Number.isFinite(normalized) ? `${(normalized * 100).toFixed(1)}%` : "Not provided";
  const providerName = data.providerName || data.provider || "Detection provider";
  const modelName = data.model || "Model not reported";
  const inconclusive = data.isAI !== true && data.isAI !== false;
  const uncertain = !inconclusive && (data.verdict === "uncertain" || (Number.isFinite(normalized) && normalized < 0.60));

  let verdictText, verdictClass, label;
  if (inconclusive) {
    verdictText = "INCONCLUSIVE · NO RECOGNIZED VERDICT";
    verdictClass = "empty";
    label = "inconclusive";
  } else if (uncertain) {
    verdictText = `UNCERTAIN · ${data.isAI ? "AI signal" : "No AI signal"}`;
    verdictClass = "uncertain";
    label = data.isAI ? "AI-generated signal" : "not-AI-generated signal";
  } else if (data.isAI) {
    verdictText = "LIKELY AI-GENERATED";
    verdictClass = "ai";
    label = "AI-generated";
  } else {
    verdictText = "LIKELY NOT AI-GENERATED";
    verdictClass = "real";
    label = "not AI-generated";
  }

  $("verdict").textContent = verdictText;
  $("verdict").className = `verdict ${verdictClass}`;
  $("status").textContent = result.cached ? "Cached result" : "Analysis complete";
  $("status").className = `pill ${(inconclusive || uncertain) ? "warn" : (data.isAI ? "bad" : "good")}`;
  $("confidence").textContent = pct;
  $("similarity").textContent = data.similarity ?? "Not provided";
  $("duration").textContent = result.cached ? "Cached" : `${result.durationMs} ms`;

  let assessment;
  if (inconclusive) {
    assessment = "The provider response did not contain a recognized Boolean verdict or mapped label. No authenticity conclusion is made.";
  } else if (uncertain) {
    assessment = `The provider returned a ${label} signal with low or uncertain confidence (${pct}). Treat this as inconclusive evidence.`;
  } else {
    assessment = `The provider classified this image as ${label}${Number.isFinite(normalized) ? ` with ${pct} confidence` : ""}. This is an automated estimate, not definitive proof of authenticity.`;
  }
  const explanation = data.explanation ? ` Note: ${data.explanation}.` : "";
  $("explanation").textContent = `${providerName} · ${modelName}. ${assessment}${explanation}`;
  lastImageResult = {
    exportedAt: new Date().toISOString(),
    provider: providerName,
    model: modelName,
    normalizedResult: data,
    cached: Boolean(result.cached),
    durationMs: result.durationMs,
    gradcam: null,
  };
  lastImageExplanation = null;
  if ($("downloadImageReport")) $("downloadImageReport").disabled = false;
  $("raw").textContent = JSON.stringify({
    provider: providerName,
    model: modelName,
    normalizedResult: data,
    cached: Boolean(result.cached),
    durationMs: result.durationMs
  }, null, 2);

  hideGradcam();
  if (data.provider === "moodylens" && data.explanationAvailable && data.analysisId) {
    loadAndRenderGradcam(data.analysisId);
  }
}

let lastImageResult = null;
let lastImageExplanation = null;

function hideGradcam() {
  const sec = $("gradcamSection");
  if (sec) sec.style.display = "none";
  const meta = $("gradcamMeta");
  if (meta) meta.textContent = "";
}

function loadImageElement(src) {
  const attempt = (withCors) => new Promise((resolve, reject) => {
    const img = new Image();
    if (withCors) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load image for heatmap overlay."));
    img.src = src;
  });
  const isHttp = typeof src === "string" && (src.startsWith("http://") || src.startsWith("https://"));
  return isHttp ? attempt(true).catch(() => attempt(false)) : attempt(false);
}

async function drawGradcamOverlay(explanation, expectedAnalysisId = null) {
  const sec = $("gradcamSection");
  const canvas = $("gradcamCanvas");
  const meta = $("gradcamMeta");
  if (!sec || !canvas || !selectedImage) return;
  const items = Array.isArray(explanation?.items) ? explanation.items : [];
  if (!items.length) {
    hideGradcam();
    return;
  }
  const baseImg = await loadImageElement(selectedImage);
  if (expectedAnalysisId && lastImageResult?.normalizedResult?.analysisId !== expectedAnalysisId) return;
  const w = baseImg.naturalWidth || baseImg.width;
  const h = baseImg.naturalHeight || baseImg.height;
  if (!w || !h) return;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(baseImg, 0, 0, w, h);

  const showOverlay = $("gradcamToggle") ? $("gradcamToggle").checked : true;
  if (showOverlay) {
    for (const item of items) {
      const [x0, y0, x1, y1] = Array.isArray(item.box) ? item.box : [0, 0, w, h];
      const bw = Math.max(1, x1 - x0);
      const bh = Math.max(1, y1 - y0);
      if (item.heatmap_png) {
        const hmImg = await loadImageElement(`data:image/png;base64,${item.heatmap_png}`);
        const off = document.createElement("canvas");
        off.width = hmImg.width || 224;
        off.height = hmImg.height || 224;
        const octx = off.getContext("2d");
        octx.drawImage(hmImg, 0, 0, off.width, off.height);
        const imgData = octx.getImageData(0, 0, off.width, off.height);
        const px = imgData.data;
        for (let i = 0; i < px.length; i += 4) {
          const v = px[i] / 255;
          px[i] = 255;
          px[i + 1] = Math.round(255 * Math.max(0, 1 - v * 1.3));
          px[i + 2] = 0;
          px[i + 3] = Math.round(v * 180);
        }
        octx.putImageData(imgData, 0, 0);
        ctx.drawImage(off, x0, y0, bw, bh);
      }
      ctx.strokeStyle = "#ff4d6d";
      ctx.lineWidth = Math.max(2, Math.round(Math.min(w, h) * 0.004));
      ctx.strokeRect(x0, y0, bw, bh);
    }
  }
  if (meta) {
    meta.textContent = `${items.length} face(s) · ${explanation.model || "face detector"} (${explanation.method || "grad-cam"})`;
  }
  sec.style.display = "block";
}

async function loadAndRenderGradcam(analysisId) {
  try {
    const res = await send({ type: "GET_MOODYLENS_EXPLANATION", analysisId });
    if (!res?.ok || !res.explanation) return;
    if (lastImageResult?.normalizedResult?.analysisId !== analysisId) return;
    lastImageExplanation = res.explanation;
    if (lastImageResult) {
      lastImageResult.gradcam = res.explanation;
      $("raw").textContent = JSON.stringify(lastImageResult, null, 2);
    }
    await drawGradcamOverlay(res.explanation, analysisId);
  } catch (err) {
    console.warn("Grad-CAM explanation unavailable:", err);
  }
}

$("gradcamToggle")?.addEventListener("change", () => {
  if (lastImageExplanation) drawGradcamOverlay(lastImageExplanation).catch(() => {});
});

$("downloadImageReport")?.addEventListener("click", () => {
  if (!lastImageResult) return;
  const blob = new Blob([JSON.stringify(lastImageResult, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement("a");
    a.href = url;
    a.download = "image-forensic-report.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
});

$("clear").addEventListener("click", () => {
  selectedImage = "";
  lastImageResult = null;
  lastImageExplanation = null;
  hideGradcam();
  if ($("downloadImageReport")) $("downloadImageReport").disabled = true;
  $("imageUrl").value = "";
  $("fileInput").value = "";
  clearErrorBanner("imageErrorBanner");
  $("preview").removeAttribute("src");
  $("preview").classList.remove("visible");
  $("status").textContent = "Not analyzed";
  $("status").className = "pill";
  $("verdict").textContent = "Your result will appear here.";
  $("verdict").className = "verdict empty";
  $("confidence").textContent = "—";
  $("similarity").textContent = "—";
  $("duration").textContent = "—";
  $("explanation").textContent = "Choose an image and run an analysis to view detector findings.";
  $("raw").textContent = "{ }";
});

$("copy").addEventListener("click", async () => {
  const text = [
    $("verdict").textContent,
    `Confidence: ${$("confidence").textContent}`,
    `Similarity: ${$("similarity").textContent}`,
    $("explanation").textContent,
    $("raw").textContent
  ].join("\n\n");
  try {
    await navigator.clipboard.writeText(text);
    $("copy").textContent = "Copied";
    setTimeout(() => $("copy").textContent = "Copy summary", 1300);
  } catch {
    $("copy").textContent = "Copy unavailable";
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// VIDEO FORENSICS (Inspection & SCAN_VIDEO integration with Drag & Drop)
// ─────────────────────────────────────────────────────────────────────────────

let selectedVideo = null;
let videoInputRevision = 0;
let videoReportPanel;
const MAX_VIDEO_UPLOAD_BYTES = 100 * 1024 * 1024;
const videoReportReady = import("./video-report-panel.mjs")
  .then(({ mountVideoReport }) => {
    videoReportPanel = mountVideoReport($("videoEvidence"), $("videoPreviewPlayer"));
  })
  .catch(error => console.warn("Could not load the video report panel:", error));

function resetVideoResult() {
  videoInputRevision++;
  $("btnAnalyzeVideo").disabled = false;
  $("btnAnalyzeVideo").textContent = "Analyze Video";
  $("videoResultCard").style.display = "none";
  videoReportPanel?.clear();
}

function showVideoStatus(status, verdict, explanation, tone = "") {
  $("videoResultCard").style.display = "block";
  $("videoStatusPill").textContent = status;
  $("videoStatusPill").className = tone ? `pill ${tone}` : "pill";
  $("videoVerdict").textContent = verdict;
  $("videoVerdict").className = "verdict empty";
  $("videoConfidence").textContent = "—";
  $("videoDuration").textContent = "—";
  $("videoProviderName").textContent = "—";
  $("videoExplanation").textContent = explanation;
}

function clearSelectedVideo() {
  const previous = selectedVideo;
  selectedVideo = null;
  previous?.controller.abort();
  if (previous?.objectUrl) {
    const player = $("videoPreviewPlayer");
    player.pause();
    player.removeAttribute("src");
    player.load();
    player.style.display = "none";
    URL.revokeObjectURL(previous.objectUrl);
    previous.objectUrl = "";
  }
  $("videoFileInput").value = "";
  $("videoFileInfo").style.display = "none";
  clearErrorBanner("videoErrorBanner");
}

function selectVideoUrl(url) {
  clearSelectedVideo();
  $("spVideoUrlInput").value = url;
  resetVideoResult();
}

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return "0 B";
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

function waitForVideoEvent(video, event, signal, timeoutMs, start = () => {}) {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    let settled = false;
    const finish = error => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      listeners.abort();
      if (error) reject(error);
      else resolve();
    };
    const timer = setTimeout(() => finish(new Error("Timed out reading the video.")), timeoutMs);
    video.addEventListener(event, () => finish(), options);
    video.addEventListener("error", () => finish(new Error("Could not decode the video.")), options);
    signal.addEventListener("abort", () => finish(signal.reason), options);
    try { start(); } catch (error) { finish(error); }
  });
}

async function extractVideoFrames(videoEl, duration, signal) {
  const frames = [];
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not initialize video frame extraction.");
  const dur = Number.isFinite(duration) && duration > 0 ? duration : 5;
  const targetTimes = dur > 3
    ? [Math.min(1.0, dur * 0.1), dur * 0.5, Math.max(dur * 0.9, dur - 1.0)]
    : [dur * 0.5];

  for (const time of targetTimes) {
    signal.throwIfAborted();
    try {
      if (Math.abs(videoEl.currentTime - time) > 0.08) {
        await waitForVideoEvent(videoEl, "seeked", signal, 5000, () => {
          videoEl.currentTime = Math.max(0, Math.min(time, dur));
        });
      } else if (videoEl.readyState < 2) {
        await waitForVideoEvent(videoEl, "loadeddata", signal, 5000);
      }
      signal.throwIfAborted();
      if (![videoEl.videoWidth, videoEl.videoHeight].every(value => Number.isFinite(value) && value > 0)) {
        throw new Error("Video metadata is unavailable.");
      }
      const scale = Math.min(1, 1280 / Math.max(videoEl.videoWidth, videoEl.videoHeight));
      canvas.width = Math.max(1, Math.round(videoEl.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(videoEl.videoHeight * scale));
      ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
      frames.push({ dataUri: canvas.toDataURL("image/jpeg", 0.88), timestamp: Math.round(videoEl.currentTime * 10) / 10 });
    } catch (error) {
      signal.throwIfAborted();
      console.warn("Could not extract frame at " + time, error);
    }
  }
  return frames;
}

async function prepareVideoFile(selection) {
  const { file, controller: { signal } } = selection;
  const fileMeta = $("videoFileMeta");
  const size = formatBytes(file.size);

  const player = $("videoPreviewPlayer");
  selection.objectUrl = URL.createObjectURL(file);
  player.style.display = "block";
  await waitForVideoEvent(player, "loadedmetadata", signal, 15000, () => { player.src = selection.objectUrl; });
  signal.throwIfAborted();
  selection.duration = player.duration || 0;
  const durationLabel = Number.isFinite(player.duration) ? `${player.duration.toFixed(1)}s` : "stream";
  fileMeta.textContent = `${durationLabel} • ${size} • Extracting frames…`;
  selection.frames = await extractVideoFrames(player, selection.duration, signal);
  signal.throwIfAborted();
  fileMeta.textContent = `${durationLabel} • ${size} • ${selection.frames.length} frame(s) ready`;
}

function handleVideoFile(file) {
  if (!file) return;
  selectVideoUrl("");
  const ext = file.name.split(".").pop().toLowerCase();
  const isVideo = String(file.type || "").startsWith("video/") || ["mp4", "webm", "mov", "m4v", "avi", "mkv"].includes(ext);
  if (!isVideo) {
    clearSelectedVideo();
    showErrorBanner("videoErrorBanner", "⚠️ Unsupported File: ", "Selected file is not a video (.mp4, .webm, .mov, .m4v, .avi, .mkv).");
    showVideoStatus("Unsupported file", "Choose a video file", "Use a video file such as MP4, WebM, MOV, M4V, AVI, or MKV.", "bad");
    return;
  }
  if (file.size > MAX_VIDEO_UPLOAD_BYTES) {
    clearSelectedVideo();
    showErrorBanner("videoErrorBanner", "⚠️ File Too Large: ", "Video uploads are limited to 100 MB.");
    showVideoStatus("File too large", "Choose a smaller file", "Video uploads are limited to 100 MB.", "bad");
    return;
  }
  clearErrorBanner("videoErrorBanner");
  const selection = { file, isVideo: true, controller: new AbortController(), objectUrl: "", duration: 0, frames: [] };
  selectedVideo = selection;
  $("videoFileInfo").style.display = "block";
  $("videoFileName").textContent = file.name;
  $("videoFileMeta").textContent = "Reading file…";
  selection.ready = prepareVideoFile(selection).catch(error => {
    if (!selection.controller.signal.aborted) $("videoFileMeta").textContent = error.message;
  });
}
function setupVideoDropzone() {
  const vDropzone = $("videoDropzone");
  const vInput = $("videoFileInput");
  if (!vDropzone) return;

  ["dragenter", "dragover"].forEach(name => vDropzone.addEventListener(name, e => {
    e.preventDefault();
    vDropzone.classList.add("dragover");
  }));
  ["dragleave"].forEach(name => vDropzone.addEventListener(name, e => {
    e.preventDefault();
    vDropzone.classList.remove("dragover");
  }));
  vDropzone.addEventListener("drop", e => {
    e.preventDefault();
    vDropzone.classList.remove("dragover");
    const file = getDroppedFile(e.dataTransfer);
    if (file) handleVideoFile(file);
  });
  vInput?.addEventListener("change", e => {
    if (e.target.files?.[0]) handleVideoFile(e.target.files[0]);
  });
}
setupVideoDropzone();

$("spVideoUrlInput")?.addEventListener("input", event => selectVideoUrl(event.target.value));

$("spVideoProviderSelect")?.addEventListener("change", async () => {
  resetVideoResult();
  const provider = $("spVideoProviderSelect").value;
  try {
    await send({ type: "VIDEO_SET_ACTIVE_PROVIDER", provider });
    await initSettingsPane();
  } catch (err) {
    console.warn("Could not set active video provider:", err);
  }
});

function isBitMindSupportedVideoUrl(urlStr) {
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.toLowerCase();
    if (/(^|\.)((x\.com)|(twitter\.com))$/i.test(host)) return true;
    if (/(^|\.)tiktok\.com$/i.test(host)) return true;
    if (/(^|\.)(facebook\.com|fb\.watch)$/i.test(host)) return true;
    const path = parsed.pathname.toLowerCase();
    if (/\.(mp4|webm|mov|m4v|avi|mkv|ogv)$/i.test(path)) return true;
    return false;
  } catch (_) {
    return false;
  }
}

$("btnAnalyzeVideo")?.addEventListener("click", async () => {
  resetVideoResult();
  const revision = videoInputRevision;
  const selection = selectedVideo;
  const url = selection ? "" : $("spVideoUrlInput").value.trim();
  const provider = $("spVideoProviderSelect")?.value || "bitmind";

  if (!url && !selection) {
    showVideoStatus("Input required", "No video selected", "Choose a video file, a still image, or enter a public video URL.", "warn");
    return;
  }

  if (provider === "bitmind" && url && !isBitMindSupportedVideoUrl(url)) {
    showVideoStatus("Unsupported URL", "BitMind video source unsupported", "Use a direct video file URL, an X/Twitter, TikTok or Facebook link, or upload a video file.", "warn");
    return;
  }

  // The service worker downloads direct public video URLs before uploading them to
  // BitMind. Request only the entered media host, and do so synchronously within
  // this button gesture so Chrome can display its optional host-permission prompt.
  let videoHostPermission = Promise.resolve(true);
  if (url && provider !== "zerotrue" && chrome.permissions?.request) {
    try {
      const parsed = new URL(url);
      if (["http:", "https:"].includes(parsed.protocol)) {
        videoHostPermission = chrome.permissions.request({ origins: [`${parsed.origin}/*`] });
      }
    } catch (_) {
      videoHostPermission = Promise.resolve(false);
    }
  }

  const btn = $("btnAnalyzeVideo");
  btn.disabled = true;
  btn.textContent = "Analyzing Video…";

  showVideoStatus("Processing…", "Analyzing video input…", "");

  try {
    if (!(await videoHostPermission)) {
      throw new Error("Chrome site access was not granted. Allow access to the video host and click Analyze Video again.");
    }
    if (revision !== videoInputRevision) return;
    let payload;
    if (selection) {
      await selection.ready;
      if (revision !== videoInputRevision) return;
      const { file, frames, duration, isVideo } = selection;
      const videoMode = $("spVideoModelBadge")?.dataset?.videoMode || "";
      if (isVideo && provider !== "zerotrue" && videoMode !== "direct_video" && frames.length === 0) {
        throw new Error("Video frames could not be extracted. Try a browser-supported MP4 or WebM file, or choose ZeroTrue for whole-video analysis.");
      }
      if (!isVideo && frames.length === 0) throw new Error("Could not read the selected image.");
      payload = {
        title: file.name || "Uploaded Video",
        videoFile: isVideo ? file : null,
        videoFileName: file.name || "uploaded-video",
        videoFileType: file.type,
        videoFileIsVideo: isVideo,
        frames,
        frameDataUri: frames[0]?.dataUri || "",
        videoDuration: duration,
        explicitFrameExtraction: videoMode === "extracted_frames",
        scanType: "drag_drop",
        provider,
      };
    } else {
      payload = {
        videoUrl: url,
        referrerUrl: await getActiveWebPageReferrer(),
        scanType: "manual_url",
        provider,
      };
    }

    if (revision !== videoInputRevision) return;
    const res = await send({ type: "SCAN_VIDEO", payload });
    await videoReportReady;
    if (revision !== videoInputRevision) return;
    if (!res || !res.ok) throw new Error(res?.error || "Video analysis failed.");
    const data = res.data;

    const report = videoReportPanel?.show(data, payload);
    const verdict = report?.verdict || data.verdict || (data.isAI === true ? "likely_ai" : data.isAI === false ? "likely_not_ai" : "unknown");
    const isFake = verdict === "likely_ai";
    const isUncertain = !isFake && verdict !== "likely_not_ai";
    const media = selection && !selection.isVideo ? "IMAGE" : "VIDEO";
    $("videoVerdict").textContent = isFake ? `LIKELY AI-GENERATED ${media}` : (isUncertain ? "UNCERTAIN / INCONCLUSIVE" : `LIKELY AUTHENTIC ${media}`);
    $("videoVerdict").className = `verdict ${isFake ? "ai" : (isUncertain ? "uncertain" : "real")}`;
    $("videoStatusPill").textContent = data.fromCache ? "Cached" : "Complete";
    $("videoStatusPill").className = `pill ${isFake ? "bad" : (isUncertain ? "warn" : "good")}`;

    const confidence = report ? report.confidence : data.confidence;
    const duration = report ? report.processingMs : data.durationMs;
    $("videoConfidence").textContent = Number.isFinite(confidence) ? `${Math.round(confidence * 100)}%` : "N/A";
    $("videoDuration").textContent = Number.isFinite(duration) ? `${duration} ms` : "—";
    $("videoProviderName").textContent = data.providerName || data.provider || "—";
    $("videoExplanation").textContent = (data.explanation || `Video analysis completed by ${data.providerName || "video engine"}.`)
      + (videoReportPanel ? "" : " Evidence reports could not load. Reopen the side panel to retry.");

    await loadHistory();
  } catch (err) {
    if (revision === videoInputRevision) {
      videoReportPanel?.clear();
      showVideoStatus("Error", "Analysis failed", err.message, "bad");
    }
  } finally {
    if (revision === videoInputRevision) {
      btn.disabled = false;
      btn.textContent = "Analyze Video";
    }
  }
});

$("btnClearVideo")?.addEventListener("click", () => selectVideoUrl(""));
window.addEventListener("pagehide", () => { clearSelectedVideo(); resetVideoResult(); });

// ─────────────────────────────────────────────────────────────────────────────
// AUDIO FORENSICS (Deep Analysis & Tab Playback Capture)
// ─────────────────────────────────────────────────────────────────────────────

function clearAudioReport() {
  if (currentAudioUpload) {
    currentAudioUpload.controller.abort();
    currentAudioUpload.pcm = null;
  }
  currentAudioUpload = null;
  $("audioAcousticEvidence").hidden = true;
  lastAudioReport = null;
  $("downloadAudioReport").disabled = true;
  $("audioExportVisualsOption").hidden = true;
  $("audioExportVisuals").checked = false;
  $("audioExportStatus").textContent = "";
  const reportCard = $("audioReportCard");
  const banner = $("audioForensicStatusBanner");
  if (reportCard) reportCard.style.display = "none";
  if (banner) banner.style.display = "none";
  const pill = $("audioForensicPill");
  if (pill) {
    pill.textContent = "Idle";
    pill.className = "pill muted";
  }
}

let currentAudioUpload = null;
let lastAudioReport = null;
let selectedAudioFile = null;
let selectedAudioObjectUrl = "";
window.addEventListener("pagehide", clearSelectedAudio);

function invalidatePendingAudioUpload() {
  if (!currentAudioUpload || currentAudioUpload.complete) return;
  clearAudioReport();
  showPlaybackCaptureError("Audio provider settings changed. Select the file again to analyze it.");
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !currentAudioUpload || currentAudioUpload.complete) return;
  const audioSettings = ["audioEngineMode", "zeroTrueApiKey", "moodyLensUpdatedAt", "moodyLensServerUrl",
    "moodyLensApiKey", "audioServerUrl", "audioServerToken"];
  if (audioSettings.some(key => Object.hasOwn(changes, key))
    || currentAudioUpload.hasProfileChanged?.(changes.audioProfiles, currentAudioUpload.provider)) {
    invalidatePendingAudioUpload();
  }
});

function showPlaybackCaptureUI(visible) {
  const box = $("playbackLiveBox");
  if (!box) return;
  const enteringCapture = visible && box.style.display !== "block";
  box.style.display = visible ? "block" : "none";
  if (enteringCapture) {
    switchTab("subPaneAudio");
    clearSelectedAudio();
    const pill = $("audioForensicPill");
    if (pill) {
      pill.textContent = "● RECORDING";
      pill.className = "pill good";
    }
  }
}

function showPlaybackCaptureError(msg) {
  showPlaybackCaptureUI(false);
  const pill = $("audioForensicPill");
  const banner = $("audioForensicStatusBanner");
  if (pill) {
    pill.textContent = "Error";
    pill.className = "pill bad";
  }
  if (banner) {
    banner.style.display = "block";
    banner.className = "playback-status-banner status-banner--error";
    banner.replaceChildren();
    const strong = document.createElement("strong");
    strong.textContent = "Playback Error: ";
    banner.append(strong, document.createTextNode(String(msg || "")));
  }
}

const audioVerdictStyles = {
  "Likely synthetic": ["bad", "!"],
  "Likely real": ["good", "✓"],
  "Inconclusive": ["warn", "?"],
  "No speech": ["muted", "—"],
  "Analysis unavailable": ["bad", "×"],
};

async function renderCompleteAudioReport(rep, upload = null) {
  const { audioReportView, audioReportForExport, formatAudioScore, SAMPLE_RATE } = await import("./audio/audio-report.mjs");
  const workbench = upload && await import("./audio/audio-workbench.mjs");
  if (upload !== currentAudioUpload) return;
  const view = audioReportView(rep, upload?.pcm);
  const [tone, icon] = audioVerdictStyles[view.label];
  switchTab("subPaneAudio");
  showPlaybackCaptureUI(false);
  $("audioForensicStatusBanner").style.display = "none";
  $("audioForensicPill").textContent = view.label;
  $("audioForensicPill").className = "pill " + tone;
  $("reportVerdictBanner").className = "verdict-banner verdict-banner--" + tone;
  $("reportVerdictIcon").textContent = icon;
  $("reportVerdictTitle").textContent = view.label;
  $("reportVerdictTitle").className = "verdict-title tone-" + tone;
  $("reportVerdictSub").textContent = "Recording verdict supplied by " + view.provider;
  $("reportConfidence").textContent = formatAudioScore(view.score);
  $("reportProviderConfidence").textContent = formatAudioScore(view.confidence);
  $("reportPeakScore").textContent = formatAudioScore(view.peak);
  $("reportCmLabel").textContent = view.derivedCm ? "Min. derived CM" : "Reported CM";
  $("reportCmScore").textContent = view.cm === null ? "Unavailable" : view.cm.toFixed(2);
  $("reportDuration").textContent = view.duration === null ? "Unavailable" : view.duration + " s";
  $("reportLatency").textContent = view.latency === null ? "Unavailable" : view.latency + " ms";
  $("reportExplanationText").textContent = "Detector scores estimate synthetic speech. " + view.temporalNote;
  $("reportModelInfo").textContent = view.model;
  $("reportEngineBadge").textContent = view.provider;

  const incidents = $("reportIncidentsList");
  incidents.replaceChildren();
  incidents.style.display = !upload && view.suspicious.length ? "block" : "none";
  for (const window of upload ? [] : view.suspicious) {
    const line = document.createElement("p");
    line.textContent = (window.start / SAMPLE_RATE).toFixed(2) + "–"
      + (window.end / SAMPLE_RATE).toFixed(2) + " s · " + formatAudioScore(window.score);
    incidents.append(line);
  }
  $("audioReportCard").style.display = "block";
  if (upload) {
    const evidence = $("audioAcousticEvidence");
    const player = $("audioPreviewPlayer");
    releaseOriginalAudioPreview();
    player.style.display = "block";
    player.setAttribute("aria-label", "Play the analysed channel");
    $("audioFileMeta").textContent = "Analysed channel · 16 kHz";
    evidence.hidden = false;
    workbench.mountAudioWorkbench(evidence, view, upload, player);
  }
  lastAudioReport = audioReportForExport(rep, view);
  $("downloadAudioReport").disabled = false;
  $("audioExportVisualsOption").hidden = !upload;
}

function releaseOriginalAudioPreview() {
  if (!selectedAudioObjectUrl) return;
  URL.revokeObjectURL(selectedAudioObjectUrl);
  selectedAudioObjectUrl = "";
}

function showOriginalAudioPreview(file) {
  const player = $("audioPreviewPlayer");
  if (!selectedAudioObjectUrl) selectedAudioObjectUrl = URL.createObjectURL(file);
  player.src = selectedAudioObjectUrl;
  player.style.display = "block";
  player.setAttribute("aria-label", "Play the original file");
  $("audioFileMeta").textContent = formatBytes(file.size) + " · Original file";
}

function clearSelectedAudio() {
  clearAudioReport();
  selectedAudioFile = null;
  const player = $("audioPreviewPlayer");
  player.pause();
  player.removeAttribute("src");
  player.load();
  player.style.display = "none";
  releaseOriginalAudioPreview();
  $("audioFileInput").value = "";
  $("audioFileInfo").style.display = "none";
  $("btnAnalyzeAudio").disabled = true;
}

async function selectAudioFile(file) {
  if (!file) return;
  clearSelectedAudio();
  selectedAudioFile = file;
  try {
    const { validateAudioFile } = await import("./audio/audio-file.mjs");
    if (selectedAudioFile !== file) return;
    validateAudioFile(file);
    showOriginalAudioPreview(file);
    $("audioFileInfo").style.display = "block";
    $("audioFileName").textContent = file.name;
    $("btnAnalyzeAudio").disabled = false;
  } catch (error) {
    if (selectedAudioFile !== file) return;
    clearSelectedAudio();
    showPlaybackCaptureError(error.message);
  }
}

async function processSharedAudioFile(file) {
  if (!file) return;
  clearAudioReport();
  if (selectedAudioFile === file && !selectedAudioObjectUrl) showOriginalAudioPreview(file);
  showPlaybackCaptureUI(false);
  const provider = $("spAudioProviderSelect")?.value || undefined;
  const upload = { id: crypto.randomUUID(), controller: new AbortController(), provider };
  currentAudioUpload = upload;
  const { signal } = upload.controller;
  const pill = $("audioForensicPill");
  const banner = $("audioForensicStatusBanner");
  pill.textContent = "Analyzing";
  pill.className = "pill muted";
  banner.style.display = "block";
  banner.className = "playback-status-banner status-banner--info";
  banner.textContent = "Decoding and analyzing the selected audio…";

  try {
    const { decodeAudioFile, encodeAudioPcm, selectedAudioProfileChanged } = await import("./audio/audio-file.mjs");
    const { SAMPLE_RATE } = await import("./audio/audio-report.mjs");
    upload.hasProfileChanged = selectedAudioProfileChanged;
    upload.pcm = await decodeAudioFile(file, signal);
    signal.throwIfAborted();
    const response = await send({
      type: "AUDIO_TRIGGER_DEEP_ANALYSIS",
      payload: {
        clientAnalysisId: upload.id, pcm_b64: encodeAudioPcm(upload.pcm), sample_rate: SAMPLE_RATE,
        duration_sec: upload.pcm.length / SAMPLE_RATE, fileName: file.name,
        ...(provider ? { provider } : {}),
      },
    });
    if (signal.aborted) return;
    if (!response?.ok) throw new Error(response?.error || "Audio analysis returned no result.");
    if (response.clientAnalysisId !== upload.id || !response.report) {
      throw new Error("The audio report could not be matched to this file.");
    }
    upload.serverRevision = response.serverRevision;
    await renderCompleteAudioReport(response.report, upload);
    upload.complete = true;
  } catch (error) {
    upload.pcm = null;
    if (!signal.aborted) {
      upload.controller.abort();
      $("audioAcousticEvidence").hidden = true;
      $("audioReportCard").style.display = "none";
      showPlaybackCaptureError(error.message);
    }
  }
}

$("downloadAudioReport")?.addEventListener("click", async () => {
  const report = lastAudioReport;
  if (!report) return;
  const button = $("downloadAudioReport");
  const upload = currentAudioUpload;
  button.disabled = true;
  $("audioExportStatus").textContent = "";
  try {
    let visuals = null;
    if (upload?.pcm && $("audioExportVisuals").checked) {
      $("audioExportStatus").textContent = "Preparing the waveform and spectrogram…";
      const { loadAudioVisuals, renderAudioVisuals } = await import("./audio/audio-visuals.mjs");
      const pcm = upload.pcm;
      const { signal } = upload.controller;
      signal.throwIfAborted();
      const data = await loadAudioVisuals(pcm, { start: 0, end: pcm.length }, signal, 160);
      signal.throwIfAborted();
      const waveformCanvas = document.createElement("canvas");
      const spectrogramCanvas = document.createElement("canvas");
      waveformCanvas.width = spectrogramCanvas.width = 320;
      waveformCanvas.height = 86;
      spectrogramCanvas.height = 120;
      visuals = renderAudioVisuals({ pcm, timeline: report.timeline, waveformCanvas, spectrogramCanvas, data });
    }
    if (lastAudioReport !== report) return;
    const body = JSON.stringify({ exportedAt: new Date().toISOString(), ...report, visuals }, null, 2);
    const url = URL.createObjectURL(new Blob([body], { type: "application/json" }));
    try {
      const link = document.createElement("a");
      link.href = url;
      link.download = "audio-forensic-report.json";
      document.body.append(link);
      link.click();
      link.remove();
    } finally {
      URL.revokeObjectURL(url);
    }
    $("audioExportStatus").textContent = "";
  } catch {
    if (lastAudioReport === report) $("audioExportStatus").textContent = "Could not prepare the audio report.";
  } finally {
    if (lastAudioReport === report) button.disabled = false;
  }
});

$("btnClearAudio").addEventListener("click", clearSelectedAudio);
$("btnAnalyzeAudio").addEventListener("click", async () => {
  const file = selectedAudioFile;
  if (!file) return;
  const button = $("btnAnalyzeAudio");
  button.disabled = true;
  try {
    await processSharedAudioFile(file);
  } finally {
    if (selectedAudioFile === file) button.disabled = false;
  }
});

$("audioFileInput")?.addEventListener("change", () => {
  const input = $("audioFileInput");
  const file = input.files?.[0];
  input.value = "";
  if (file) void selectAudioFile(file);
});

const audioDropzone = $("audioFileDropzone");
if (audioDropzone) {
  audioDropzone.addEventListener("dragover", e => { e.preventDefault(); audioDropzone.classList.add("dragover"); });
  audioDropzone.addEventListener("dragleave", () => audioDropzone.classList.remove("dragover"));
  audioDropzone.addEventListener("drop", e => {
    e.preventDefault();
    audioDropzone.classList.remove("dragover");
    if (e.dataTransfer?.files?.length) void selectAudioFile(e.dataTransfer.files[0]);
  });
}

$("btnStartPlaybackCapture")?.addEventListener("click", async () => {
  const btn = $("btnStartPlaybackCapture");
  btn.disabled = true;
  clearSelectedAudio();
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (currentAudioUpload) return;
    if (!tab?.id) throw new Error("Could not find active tab.");

    if ($("playbackProgressBar")) $("playbackProgressBar").style.width = "0%";
    if ($("playbackTimerText")) $("playbackTimerText").textContent = "0.0s / 30s";
    if ($("playbackSpeechIndicator")) {
      $("playbackSpeechIndicator").textContent = "Waiting for audio…";
      $("playbackSpeechIndicator").className = "speech-status-text";
    }
    showPlaybackCaptureUI(true);

    const res = await send({ type: "AUDIO_START_PLAYBACK_CAPTURE", tabId: tab.id, maxDurationSec: 30 });
    if (!res || !res.ok) throw new Error(res?.error || "Could not start capture.");
  } catch (err) {
    if (!currentAudioUpload) showPlaybackCaptureError(err.message);
  } finally {
    btn.disabled = false;
  }
});

$("btnStopAndAnalyzePlayback")?.addEventListener("click", async () => {
  const btn = $("btnStopAndAnalyzePlayback");
  if (btn) btn.disabled = true;
  if ($("playbackLiveStatus")) $("playbackLiveStatus").textContent = "Stopping & analyzing audio…";
  try {
    await send({ type: "AUDIO_STOP_PLAYBACK_CAPTURE", reason: "manual_stop" });
  } catch (err) {
    if (!currentAudioUpload) showPlaybackCaptureError(err.message);
  } finally {
    if (btn) btn.disabled = false;
  }
});

// Runtime message listener for playback progress and analysis events
chrome.runtime.onMessage.addListener(msg => {
  if (currentAudioUpload) return;
  if (msg.type === "PLAYBACK_AUDIO_STARTED") {
    clearAudioReport();
    showPlaybackCaptureUI(true);
    if ($("playbackSpeechIndicator")) {
      $("playbackSpeechIndicator").textContent = "Audio playing — capturing…";
      $("playbackSpeechIndicator").className = "speech-status-text is-active";
    }
  }

  if (msg.type === "PLAYBACK_CAPTURE_PROGRESS") {
    showPlaybackCaptureUI(true);
    const pct = Math.min(100, Math.round((msg.durationSec / (msg.maxSec || 30)) * 100));
    if ($("playbackProgressBar")) $("playbackProgressBar").style.width = `${pct}%`;
    if ($("playbackTimerText")) $("playbackTimerText").textContent = `${msg.durationSec}s / ${msg.maxSec || 30}s`;
    if ($("playbackSpeechIndicator")) {
      if (msg.speechDetected) {
        $("playbackSpeechIndicator").textContent = "Audio playing — capturing…";
        $("playbackSpeechIndicator").className = "speech-status-text is-active";
      } else {
        $("playbackSpeechIndicator").textContent = "Waiting for audio…";
        $("playbackSpeechIndicator").className = "speech-status-text";
      }
    }
  }

  if (msg.type === "PLAYBACK_ANALYZING") {
    showPlaybackCaptureUI(false);
    clearAudioReport();
    const pill = $("audioForensicPill");
    const banner = $("audioForensicStatusBanner");
    if (pill) { pill.textContent = "● ANALYZING"; pill.className = "pill good"; }
    if (banner) {
      banner.style.display = "block";
      banner.className = "playback-status-banner status-banner--info";
      banner.replaceChildren();
      const strong = document.createElement("strong");
      strong.textContent = "Analyzing captured audio…";
      banner.append(strong);
    }
  }

  if (msg.type === "AUDIO_DEEP_ANALYSIS_COMPLETE" && !msg.clientAnalysisId && msg.report) {
    renderCompleteAudioReport(msg.report).catch(error => {
      if (!currentAudioUpload) showPlaybackCaptureError(error.message);
    });
  }

  if (msg.type === "PLAYBACK_CAPTURE_CANCELLED") {
    showPlaybackCaptureUI(false);
    clearAudioReport();
    const pill = $("audioForensicPill");
    const banner = $("audioForensicStatusBanner");
    if (pill) { pill.textContent = "No Audio"; pill.className = "pill muted"; }
    if (banner) {
      banner.style.display = "block";
      banner.className = "playback-status-banner status-banner--error";
      banner.replaceChildren();
      const strong = document.createElement("strong");
      strong.textContent = "Capture Cancelled: ";
      banner.append(strong, document.createTextNode("Ensure audio is actively playing in the tab."));
    }
  }

  if (msg.type === "PLAYBACK_ANALYSIS_ERROR") {
    showPlaybackCaptureError(msg.error);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// HISTORY (Image, audio and video detection history)
// ─────────────────────────────────────────────────────────────────────────────

const RECENT_HISTORY_LIMIT = 15;
let showAllHistory = false;
let historyLoadId = 0;

async function loadHistory() {
  const el = $("history");
  if (!el) return;
  const loadId = ++historyLoadId;
  el.textContent = "Loading detection history…";

  try {
    const [imgRes, vidRes, audioRes] = await Promise.all([
      send({ type: "GET_HISTORY" }).catch(() => null),
      send({ type: "VIDEO_GET_HISTORY" }).catch(() => null),
      send({ type: "AUDIO_GET_HISTORY" }).catch(() => null)
    ]);
    if (loadId !== historyLoadId) return;

    const imageHistory = !imgRes?.error && Array.isArray(imgRes?.items) ? imgRes.items : null;
    const videoHistory = vidRes?.ok === true && Array.isArray(vidRes.data) ? vidRes.data : null;
    const audioHistory = audioRes?.ok === true && Array.isArray(audioRes.items) ? audioRes.items : null;
    const unavailable = [imageHistory === null && "image", videoHistory === null && "video", audioHistory === null && "audio"].filter(Boolean).join(", ");
    const imgItems = (imageHistory ?? []).map(i => ({ ...i, mediaType: "Image", timestamp: i?.time }));
    const vidItems = (videoHistory ?? []).map(v => ({ ...v, mediaType: "Video", timestamp: v?.timestamp }));
    const audioItems = (audioHistory ?? []).map(a => ({ ...a, mediaType: "Audio" }));

    const combined = [...imgItems, ...vidItems, ...audioItems]
      .filter(x => x && (x.timestamp || x.time))
      .sort((a, b) => (b.timestamp || b.time || 0) - (a.timestamp || a.time || 0));

    const toggle = $("spToggleHistory");
    const hasOlderScans = combined.length > RECENT_HISTORY_LIMIT;
    showAllHistory = hasOlderScans && showAllHistory;
    if (toggle) {
      toggle.style.display = hasOlderScans ? "" : "none";
      toggle.setAttribute("aria-expanded", String(showAllHistory));
      const scanLabel = unavailable ? " available scans" : " saved scans";
      toggle.textContent = showAllHistory ? "Show recent scans" : "Show all " + combined.length + scanLabel;
    }

    if (!combined.length && !unavailable) {
      el.textContent = "No detections recorded yet.";
      return;
    }

    el.replaceChildren();
    if (unavailable) {
      const notice = document.createElement("p");
      notice.className = "message error";
      notice.setAttribute("role", "status");
      notice.textContent = "Could not load " + unavailable + " detection history. Select Refresh to try again.";
      el.appendChild(notice);
    }
    for (const item of showAllHistory ? combined : combined.slice(0, RECENT_HISTORY_LIMIT)) {
      const row = document.createElement("div");
      row.className = "history-item";

      const left = document.createElement("div");
      const label = document.createElement("strong");
      const verdictText = item.verdict || (item.isAI === true ? "AI-generated" : item.isAI === false ? "Not AI" : "Inconclusive");
      label.textContent = `[${item.mediaType}] ${verdictText}`;

      const sub = document.createElement("div");
      sub.style.fontSize = "10px";
      sub.style.color = "var(--text-subtle)";
      const dateStr = item.dateFormatted || new Date(item.timestamp || item.time).toLocaleString();
      const modelStr = item.model || item.provider || "";
      const audioSource = item.mediaType === "Audio" ? (item.fileName || item.audioSource || "") : "";
      sub.textContent = [audioSource, dateStr, modelStr].filter(Boolean).join(" · ");

      left.append(label, sub);
      if (item.mediaType === "Audio" && item.sourceUrl) {
        try {
          const url = new URL(item.sourceUrl);
          if (url.protocol === "http:" || url.protocol === "https:") {
            const link = document.createElement("a");
            link.href = url.href;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            link.textContent = "Open captured page";
            left.appendChild(link);
          }
        } catch {}
      }

      const pill = document.createElement("span");
      pill.className = `pill ${item.isAI ? "bad" : item.isAI === false ? "good" : "muted"}`;
      pill.textContent = item.confidence != null ? `${Math.round(item.confidence <= 1 ? item.confidence * 100 : item.confidence)}%` : "Done";

      row.append(left, pill);
      el.appendChild(row);
    }
  } catch (err) {
    if (loadId === historyLoadId) el.textContent = "Could not load history: " + err.message;
  }
}
$("refreshHistory")?.addEventListener("click", loadHistory);
$("spToggleHistory")?.addEventListener("click", () => {
  showAllHistory = !showAllHistory;
  return loadHistory();
});

$("spClearHistory")?.addEventListener("click", async event => {
  if (!confirm("Clear saved image, audio and video detection history?")) return;
  const button = event.currentTarget;
  button.disabled = true;
  ++historyLoadId;
  try {
    const response = await send({ type: "CLEAR_DETECTION_HISTORY" });
    if (!response?.ok) throw new Error(response?.error || "The extension did not confirm the clear.");
    await loadHistory();
  } catch (error) {
    const el = $("history");
    if (el) el.textContent = "Could not clear detection history. " + (error?.message || String(error));
  } finally {
    button.disabled = false;
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// SETTINGS (BitMind & ZeroTrue Providers in Sidepanel)
// ─────────────────────────────────────────────────────────────────────────────

// BitMind key toggle
$("toggleSpBitmindKey")?.addEventListener("click", () => {
  const input = $("spBitmindKeyInput");
  const btn = $("toggleSpBitmindKey");
  if (input.type === "password") {
    input.type = "text";
    btn.textContent = "Hide";
  } else {
    input.type = "password";
    btn.textContent = "Show";
  }
});

// ZeroTrue key toggle
$("toggleSpZeroTrueKey")?.addEventListener("click", () => {
  const input = $("spZeroTrueKeyInput");
  const btn = $("toggleSpZeroTrueKey");
  if (input.type === "password") {
    input.type = "text";
    btn.textContent = "Hide";
  } else {
    input.type = "password";
    btn.textContent = "Show";
  }
});

function updateProviderWarningBanners(pubStatus) {
  if (!pubStatus) return;

  // 1. Image Warning Banner
  const imgWarnEl = $("spImageProviderWarning");
  const imgWarnText = $("spImageProviderWarningText");
  const activeImgProvider = pubStatus.activeProvider || $("spImageProviderSelect")?.value || "bitmind";
  const imgProviderLabels = {
    bitmind: "BitMind",
    zerotrue: "ZeroTrue",
    custom: pubStatus.customProviderName || "Custom API",
    moodylens: "Moody Lens"
  };
  const imgProviderName = pubStatus.activeImageProfileName || imgProviderLabels[activeImgProvider] || activeImgProvider;
  const imgReadiness = pubStatus.imageReadiness || { state: pubStatus.imageProviderConfigured ? "unverified" : "not_configured" };

  if (imgWarnEl && imgWarnText) {
    if (imgReadiness.state === "not_configured") {
      imgWarnEl.style.display = "flex";
      imgWarnText.textContent = `${imgProviderName} is not configured. Add your API key in Settings → Providers to enable detection.`;
    } else if (imgReadiness.state === "invalid") {
      imgWarnEl.style.display = "flex";
      imgWarnText.textContent = `${imgProviderName} credentials are invalid. Update your API key in Settings → Providers.`;
    } else {
      imgWarnEl.style.display = "none";
    }
  }

  // 2. Video Provider Warning Banner & BitMind Platform Notice
  const activeVidProvider = $("spVideoProviderSelect")?.value || pubStatus.videoActiveProvider || "bitmind";
  const vidProviderName = pubStatus.activeVideoProfileName || imgProviderLabels[activeVidProvider] || activeVidProvider;
  const vidReadiness = pubStatus.videoReadiness || { state: pubStatus.videoProviderConfigured ? "unverified" : "not_configured" };

  const bitmindNotice = $("spBitmindVideoNotice");
  if (bitmindNotice) {
    bitmindNotice.style.display = activeVidProvider === "bitmind" ? "flex" : "none";
  }

  const vidWarnEl = $("spVideoProviderWarning");
  const vidWarnText = $("spVideoProviderWarningText");
  if (vidWarnEl && vidWarnText) {
    if (vidReadiness.state === "not_configured") {
      vidWarnEl.style.display = "flex";
      vidWarnText.textContent = `${vidProviderName} is not configured. Add your API key in Settings → Providers to enable video detection.`;
    } else if (vidReadiness.state === "invalid") {
      vidWarnEl.style.display = "flex";
      vidWarnText.textContent = `${vidProviderName} credentials are invalid. Update your API key in Settings → Providers.`;
    } else {
      vidWarnEl.style.display = "none";
    }
  }
}

async function initSettingsPane() {
  const readinessPills = {
    verified: { text: "Verified", cls: "good" },
    unverified: { text: "Configured, not verified", cls: "warn" },
    invalid: { text: "Invalid credentials", cls: "bad" },
    not_configured: { text: "Not configured", cls: "muted" }
  };

  try {
    const pubStatus = await send({ type: "GET_PUBLIC_STATUS" });
    if (pubStatus) {
      if ($("spBitmindState")) {
        const bmState = pubStatus.bitmindReadiness?.state || (pubStatus.bitmindConfigured ? "unverified" : "not_configured");
        const pillInfo = readinessPills[bmState] || readinessPills.not_configured;
        $("spBitmindState").textContent = pillInfo.text;
        $("spBitmindState").className = `pill ${pillInfo.cls}`;
      }
      if ($("spZeroTrueState")) {
        const ztState = pubStatus.zeroTrueReadiness?.state || (pubStatus.zeroTrueConfigured ? "unverified" : "not_configured");
        const pillInfo = readinessPills[ztState] || readinessPills.not_configured;
        $("spZeroTrueState").textContent = pillInfo.text;
        $("spZeroTrueState").className = `pill ${pillInfo.cls}`;
      }
      if ($("spImageProviderSelect")) {
        const activeImg = pubStatus.activeProvider || "bitmind";
        populateSpSelectOptions(
          $("spImageProviderSelect"),
          [
            ["bitmind", "BitMind Oracle"],
            ["zerotrue", "ZeroTrue Cloud AI"],
            ["moodylens", "Mad-Eye Moody Lens Server"],
            ["custom", "Custom REST API"],
          ],
          pubStatus.imageProfiles,
          activeImg,
          "bitmind"
        );
        updateSpImageModelBadge(activeImg, pubStatus);
      }
      const videoProvider = $("spVideoProviderSelect");
      if (videoProvider) {
        const prevVidVal = videoProvider.value;
        const activeVid = pubStatus.videoActiveProvider || "bitmind";
        populateSpSelectOptions(
          videoProvider,
          [
            ["bitmind", "BitMind detect-video"],
            ["zerotrue", "ZeroTrue Video AI"],
            ["moodylens", "Moody Lens Server (Frame analysis)"],
            ["custom", "Custom Video REST API"],
          ],
          pubStatus.videoProfiles,
          activeVid,
          "bitmind"
        );
        updateSpVideoModelBadge(activeVid, pubStatus);
        if (prevVidVal && prevVidVal !== activeVid) resetVideoResult();
      }
      updateProviderWarningBanners(pubStatus);

      // Automated image & video scanning status pills and buttons
      if ($("spImageScanState")) {
        $("spImageScanState").textContent = pubStatus.scanEnabled ? "On" : "Off";
        $("spImageScanState").className = `pill ${pubStatus.scanEnabled ? "good" : "muted"}`;
      }
      if ($("spToggleImageScan")) {
        $("spToggleImageScan").textContent = pubStatus.scanEnabled ? "Disable Image Auto-Scan" : "Enable Image Auto-Scan";
        $("spToggleImageScan").className = pubStatus.scanEnabled ? "secondary full" : "primary full";
      }

      const vidScanActive = Boolean(pubStatus.videoScanEnabled);
      if ($("spVideoScanState")) {
        $("spVideoScanState").textContent = vidScanActive ? "On" : "Off";
        $("spVideoScanState").className = `pill ${vidScanActive ? "good" : "muted"}`;
      }
      if ($("spToggleVideoScan")) {
        $("spToggleVideoScan").textContent = vidScanActive ? "Disable Video Auto-Scan" : "Enable Video Auto-Scan";
        $("spToggleVideoScan").className = vidScanActive ? "secondary full" : "primary full";
      }
    }
  } catch (err) {
    console.warn("Could not load public status:", err);
  }

  // Load audio config for ZeroTrue & custom audio profiles
  try {
    const res = await send({ type: "GET_AUDIO_CONFIG" });
    if (res?.ok) {
      const audioMode = res.audioEngineMode || "auto";
      const audioBuiltins = [
        ["auto", "Auto — Local + ZeroTrue fallback"],
        ["zerotrue", "ZeroTrue Voice AI"],
        ["local", "Local Model Only (127.0.0.1:8765)"],
        ["moodylens", "Moody Lens Server"],
      ];
      populateSpSelectOptions($("spAudioProviderSelect"), audioBuiltins, res.audioProfiles, audioMode, "auto");
      populateSpSelectOptions($("spAudioEngineSelect"), audioBuiltins, res.audioProfiles, audioMode, "auto");
      updateSpAudioModelBadge(audioMode, res);
    }
  } catch {}
}

// BitMind Actions
$("spBtnSaveBitmindKey")?.addEventListener("click", async () => {
  const key = $("spBitmindKeyInput")?.value?.trim() || "";
  const msgEl = $("spBitmindKeyMsg");
  if (!key) {
    if (msgEl) { msgEl.style.display = "block"; msgEl.className = "message error"; msgEl.textContent = "Please enter your BitMind API key."; }
    return;
  }
  const btn = $("spBtnSaveBitmindKey");
  btn.disabled = true;
  try {
    const res = await send({ type: "SAVE_API_KEY", apiKey: key });
    if (msgEl) {
      msgEl.style.display = "block";
      msgEl.className = res.ok ? "message good" : "message error";
      msgEl.textContent = res.ok ? "BitMind API key saved." : ("Error: " + res.error);
    }
    $("spBitmindKeyInput").value = "";
    await initSettingsPane();
  } catch (err) {
    if (msgEl) { msgEl.style.display = "block"; msgEl.className = "message error"; msgEl.textContent = "Save error: " + err.message; }
  } finally {
    btn.disabled = false;
  }
});

$("spBtnRemoveBitmindKey")?.addEventListener("click", async () => {
  const btn = $("spBtnRemoveBitmindKey");
  btn.disabled = true;
  const msgEl = $("spBitmindKeyMsg");
  try {
    await chrome.storage.local.set({ apiKey: "", apiKeyUpdatedAt: Date.now() });
    if (msgEl) { msgEl.style.display = "block"; msgEl.className = "message"; msgEl.textContent = "BitMind API key removed."; }
    $("spBitmindKeyInput").value = "";
    await initSettingsPane();
  } catch (err) {
    if (msgEl) { msgEl.style.display = "block"; msgEl.className = "message error"; msgEl.textContent = "Remove error: " + err.message; }
  } finally {
    btn.disabled = false;
  }
});

$("spBtnTestBitmindKey")?.addEventListener("click", async () => {
  const btn = $("spBtnTestBitmindKey");
  btn.disabled = true;
  const msgEl = $("spBitmindKeyMsg");
  if (msgEl) { msgEl.style.display = "block"; msgEl.className = "message"; msgEl.textContent = "Testing BitMind connection…"; }
  try {
    const key = $("spBitmindKeyInput")?.value?.trim() || "";
    const res = await send({ type: "TEST_API_KEY", apiKey: key });
    if (msgEl) {
      msgEl.style.display = "block";
      msgEl.className = res.ok ? "message good" : "message error";
      msgEl.textContent = res.ok ? `BitMind verified! isAI=${res.response.isAI}, confidence=${res.response.confidence ?? "N/A"}.` : ("Test failed: " + res.error);
    }
  } catch (err) {
    if (msgEl) { msgEl.style.display = "block"; msgEl.className = "message error"; msgEl.textContent = "Test error: " + err.message; }
  } finally {
    btn.disabled = false;
  }
});

// ZeroTrue / Audio Actions
$("spAudioProviderSelect")?.addEventListener("change", async () => {
  const mode = $("spAudioProviderSelect").value;
  if (currentAudioUpload?.provider !== mode) invalidatePendingAudioUpload();
  updateSpAudioModelBadge(mode);
  await send({ type: "SAVE_ZEROTRUE_CONFIG", engineMode: mode });
  await initSettingsPane();
});

$("spAudioEngineSelect")?.addEventListener("change", async () => {
  const mode = $("spAudioEngineSelect").value;
  if (currentAudioUpload?.provider !== mode) invalidatePendingAudioUpload();
  await send({ type: "SAVE_ZEROTRUE_CONFIG", engineMode: mode });
  await initSettingsPane();
});

$("spBtnSaveZeroTrueKey")?.addEventListener("click", async () => {
  const key = $("spZeroTrueKeyInput")?.value?.trim() || "";
  const msgEl = $("spZeroTrueKeyMsg");
  if (!key) {
    if (msgEl) { msgEl.style.display = "block"; msgEl.className = "message error"; msgEl.textContent = "Please enter your ZeroTrue API key."; }
    return;
  }
  const btn = $("spBtnSaveZeroTrueKey");
  btn.disabled = true;
  try {
    const res = await send({ type: "SAVE_ZEROTRUE_CONFIG", apiKey: key });
    if (msgEl) {
      msgEl.style.display = "block";
      msgEl.className = res.ok ? "message good" : "message error";
      msgEl.textContent = res.ok ? "ZeroTrue API key saved." : ("Error: " + res.error);
    }
    $("spZeroTrueKeyInput").value = "";
    await initSettingsPane();
  } catch (err) {
    if (msgEl) { msgEl.style.display = "block"; msgEl.className = "message error"; msgEl.textContent = "Save error: " + err.message; }
  } finally {
    btn.disabled = false;
  }
});

$("spBtnRemoveZeroTrueKey")?.addEventListener("click", async () => {
  const btn = $("spBtnRemoveZeroTrueKey");
  btn.disabled = true;
  const msgEl = $("spZeroTrueKeyMsg");
  try {
    await send({ type: "SAVE_ZEROTRUE_CONFIG", apiKey: "" });
    if (msgEl) { msgEl.style.display = "block"; msgEl.className = "message"; msgEl.textContent = "ZeroTrue API key removed."; }
    $("spZeroTrueKeyInput").value = "";
    await initSettingsPane();
  } catch (err) {
    if (msgEl) { msgEl.style.display = "block"; msgEl.className = "message error"; msgEl.textContent = "Remove error: " + err.message; }
  } finally {
    btn.disabled = false;
  }
});

$("spBtnTestZeroTrueKey")?.addEventListener("click", async () => {
  const key = $("spZeroTrueKeyInput")?.value?.trim() || "";
  const msgEl = $("spZeroTrueKeyMsg");
  const btn = $("spBtnTestZeroTrueKey");
  btn.disabled = true;
  if (msgEl) { msgEl.style.display = "block"; msgEl.className = "message"; msgEl.textContent = "Testing ZeroTrue connection…"; }
  try {
    const res = await send({ type: "TEST_ZEROTRUE_KEY", apiKey: key });
    if (msgEl) {
      msgEl.style.display = "block";
      msgEl.className = res.ok ? "message good" : "message error";
      msgEl.textContent = res.ok ? "✓ ZeroTrue API connection verified!" : ("Test failed: " + res.error);
    }
  } catch (err) {
    if (msgEl) { msgEl.style.display = "block"; msgEl.className = "message error"; msgEl.textContent = "Test error: " + err.message; }
  } finally {
    btn.disabled = false;
  }
});

function setInlineStatusMessage(elementId, message, type = "error") {
  const el = $(elementId);
  if (!el) return;
  if (!message) {
    el.textContent = "";
    el.style.display = "none";
    return;
  }
  el.textContent = message;
  el.className = `message ${type}`;
  el.style.display = "block";
}

// Automated image & video scan toggle actions
$("spToggleImageScan")?.addEventListener("click", async () => {
  const btn = $("spToggleImageScan");
  btn.disabled = true;
  setInlineStatusMessage("spImageScanMsg", "");
  try {
    const status = await send({ type: "GET_PUBLIC_STATUS" });
    if (status.scanEnabled) {
      const res = await send({ type: "DISABLE_SCANNING" });
      if (!res?.ok) throw new Error(res?.error || "Could not disable image auto-scanning.");
    } else {
      if (!status.activeProviderConfigured) {
        throw new Error("Configure your image detection provider in Settings > Providers first.");
      }
      const granted = await chrome.permissions.request({ origins: ["http://*/*", "https://*/*"] });
      if (!granted) throw new Error("Website permission was not granted. Please approve website access to enable auto-scanning.");
      const res = await send({ type: "ENABLE_SCANNING" });
      if (!res?.ok) throw new Error(res?.error || "Could not enable image auto-scanning.");
    }
  } catch (err) {
    console.warn("Image auto-scan toggle failed:", err);
    setInlineStatusMessage("spImageScanMsg", err?.message || "Failed to toggle image auto-scanning.");
  } finally {
    btn.disabled = false;
    await initSettingsPane();
  }
});

$("spToggleVideoScan")?.addEventListener("click", async () => {
  const btn = $("spToggleVideoScan");
  btn.disabled = true;
  setInlineStatusMessage("spVideoScanMsg", "");
  try {
    const status = await send({ type: "GET_PUBLIC_STATUS" });
    const isCurrentlyOn = Boolean(status.videoScanEnabled);
    if (isCurrentlyOn) {
      const res = await send({ type: "DISABLE_VIDEO_SCANNING" });
      if (!res?.ok) throw new Error(res?.error || "Could not disable video auto-scanning.");
    } else {
      if (!status.videoProviderConfigured) {
        throw new Error("Configure your video detection provider in Settings > Providers first.");
      }
      const granted = await chrome.permissions.request({ origins: ["http://*/*", "https://*/*"] });
      if (!granted) throw new Error("Website permission was not granted. Please approve website access to enable video auto-scanning.");
      const res = await send({ type: "ENABLE_VIDEO_SCANNING" });
      if (!res?.ok) throw new Error(res?.error || "Could not enable video auto-scanning.");
    }
  } catch (err) {
    console.warn("Video auto-scan toggle failed:", err);
    setInlineStatusMessage("spVideoScanMsg", err?.message || "Failed to toggle video auto-scanning.");
  } finally {
    btn.disabled = false;
    await initSettingsPane();
  }
});

$("spOpenOptions")?.addEventListener("click", () => chrome.runtime.openOptionsPage());

// ─────────────────────────────────────────────────────────────────────────────
// PENDING REVIEWS (Images and Videos from Context Menu)
// ─────────────────────────────────────────────────────────────────────────────

async function checkPendingReviews() {
  const data = await chrome.storage.local.get(["pendingReviewImage", "pendingReviewVideo"]);
  if (data.pendingReviewImage) {
    setImage(data.pendingReviewImage, "Image from webpage");
    await chrome.storage.local.remove("pendingReviewImage");
  }
  if (data.pendingReviewVideo) {
    switchTab("subPaneVideo");
    selectVideoUrl(data.pendingReviewVideo);
    await chrome.storage.local.remove("pendingReviewVideo");
  }
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local") {
    if (changes.pendingReviewImage?.newValue) {
      setImage(changes.pendingReviewImage.newValue, "Image from webpage");
      chrome.storage.local.remove("pendingReviewImage");
    }
    if (changes.pendingReviewVideo?.newValue) {
      switchTab("subPaneVideo");
      selectVideoUrl(changes.pendingReviewVideo.newValue);
      chrome.storage.local.remove("pendingReviewVideo");
    }
    if (changes.imageProfiles || changes.videoProfiles || changes.audioProfiles
      || changes.activeProvider || changes.videoActiveProvider || changes.audioEngineMode) {
      initSettingsPane().catch(() => {});
    }
  }
});

checkPendingReviews();
initSettingsPane().catch(() => {});
loadHistory().catch(() => {});
