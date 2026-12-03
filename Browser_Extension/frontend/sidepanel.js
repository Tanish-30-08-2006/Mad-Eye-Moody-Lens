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
  else if (mode === "moodylens") badge.textContent = "SSL Anti-Spoofing";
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
  lastAudioReport = null;
  lastAudioPcm = null;
  lastAudioSampleRate = 16000;
  lastAudioVisualData = null;
  const dlBtn = $("downloadAudioReport");
  if (dlBtn) dlBtn.disabled = true;
  const visSec = $("audioVisualSection");
  if (visSec) visSec.style.display = "none";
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

let lastAudioReport = null;
let lastAudioPcm = null;
let lastAudioSampleRate = 16000;
let lastAudioVisualData = null;

function decodeBase64Float32(b64) {
  const bin = atob(b64);
  const byteLen = bin.length - (bin.length % 4);
  const bytes = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i++) bytes[i] = bin.charCodeAt(i);
  return new Float32Array(bytes.buffer);
}

function sanitizeAudioReportForExport(rep, visuals = null) {
  return {
    exportedAt: new Date().toISOString(),
    overallVerdict: rep.overall_verdict ?? null,
    verdictLabel: rep.verdict_label ?? null,
    source: rep.source ?? null,
    engine: rep.engine ?? null,
    modelName: rep.model_name ?? null,
    durationSec: typeof rep.duration_sec === "number" ? rep.duration_sec : null,
    processingTimeMs: typeof rep.processing_time_ms === "number" ? rep.processing_time_ms : null,
    aiProbability: typeof rep.ai_probability === "number" ? rep.ai_probability : null,
    confidence: typeof rep.confidence === "number" ? rep.confidence : null,
    analyzedWindows: typeof rep.analyzed_windows === "number" ? rep.analyzed_windows : null,
    totalWindows: typeof rep.total_windows === "number" ? rep.total_windows : null,
    incidentsCount: typeof rep.incidents_count === "number" ? rep.incidents_count : 0,
    flaggedIncidents: Array.isArray(rep.flagged_incidents) ? rep.flagged_incidents : [],
    timeline: Array.isArray(rep.timeline) ? rep.timeline : [],
    visuals,
    analysisId: rep.analysis_id ?? null,
    disclaimer: rep.disclaimer ?? null,
  };
}

function showPlaybackCaptureUI(visible) {
  const box = $("playbackLiveBox");
  if (!box) return;
  box.style.display = visible ? "block" : "none";
  if (visible) {
    switchTab("subPaneAudio");
    clearAudioReport();
    const pill = $("audioForensicPill");
    if (pill) {
      pill.textContent = "Recording";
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

function renderCompleteAudioReport(rep) {
  if (!rep) return;
  switchTab("subPaneAudio");
  showPlaybackCaptureUI(false);
  const banner = $("audioForensicStatusBanner");
  if (banner) banner.style.display = "none";

  const pill = $("audioForensicPill");
  const reportCard = $("audioReportCard");
  if (!reportCard) return;

  const isFailed = rep.status === "error"
    || rep.overall_verdict === "ANALYSIS_FAILED"
    || rep.verdict === "analysis_failed";
  const isFake = !isFailed && (
    rep.overall_verdict === "SUSPICIOUS_AUDIO_DETECTED"
    || rep.verdict === "likely_ai"
    || (rep.incidents_count > 0
      && rep.overall_verdict !== "CLEAN_SPEECH"
      && rep.overall_verdict !== "NO_SPEECH"
      && rep.overall_verdict !== "UNCERTAIN_AUDIO"
      && rep.overall_verdict !== "UNCERTAIN")
  );
  const isNoSpeech = !isFailed && !isFake && (
    rep.overall_verdict === "NO_SPEECH"
    || rep.verdict === "no_speech"
    || (rep.analyzed_windows === 0
      && rep.overall_verdict !== "UNCERTAIN_AUDIO"
      && rep.overall_verdict !== "UNCERTAIN"
      && rep.verdict !== "uncertain"
      && rep.verdict !== "inconclusive")
  );
  const isGenuine = !isFailed && !isFake && !isNoSpeech && (rep.overall_verdict === "CLEAN_SPEECH" || rep.verdict === "likely_human");
  const isInconclusive = !isFailed && !isFake && !isNoSpeech && !isGenuine;

  let maxSpoof = null;
  let minCm = null;
  let sumCm = 0;
  let activeCmCount = 0;
  let activeCount = 0;
  if (Array.isArray(rep.timeline)) {
    for (const w of rep.timeline) {
      if (w.is_speech) {
        activeCount++;
        if (typeof w.p_spoof === "number" && Number.isFinite(w.p_spoof)) {
          if (maxSpoof === null || w.p_spoof > maxSpoof) maxSpoof = w.p_spoof;
        }
        if (typeof w.cm_score === "number" && Number.isFinite(w.cm_score)) {
          if (minCm === null || w.cm_score < minCm) minCm = w.cm_score;
          sumCm += w.cm_score;
          activeCmCount++;
        }
      }
    }
  }
  const avgCm = activeCmCount > 0 ? sumCm / activeCmCount : null;
  const topLevelCm = typeof rep.cm_score === "number" && Number.isFinite(rep.cm_score) ? rep.cm_score : null;
  const effectiveMinCm = minCm !== null ? minCm : topLevelCm;
  const effectiveAvgCm = avgCm !== null ? avgCm : topLevelCm;

  const verdictBanner = $("reportVerdictBanner");
  const verdictIcon   = $("reportVerdictIcon");
  const verdictTitle  = $("reportVerdictTitle");
  const verdictSub    = $("reportVerdictSub");
  const confEl        = $("reportConfidence");
  const cmEl          = $("reportCmScore");
  const durEl         = $("reportDuration");
  const latEl         = $("reportLatency");
  const expEl         = $("reportExplanationText");
  const incListEl     = $("reportIncidentsList");
  const modelInfoEl   = $("reportModelInfo");

  const isZeroTrue = rep.engine === "cloud_zerotrue" || rep.source?.includes("ZeroTrue");
  const isCustomRest = rep.engine === "custom_audio" || rep.engine === "custom_rest" || String(rep.provider || "").startsWith("profile:");
  const customProviderLabel = rep.providerName || rep.model_name || "Custom Audio API";

  if (isFailed) {
    pill.textContent = "Analysis Failed";
    pill.className = "pill bad";
    verdictBanner.className = "verdict-banner verdict-banner--bad";
    verdictIcon.textContent = "×";
    verdictTitle.textContent = "AUDIO ANALYSIS FAILED";
    verdictTitle.className = "verdict-title tone-bad";
    verdictSub.textContent = rep.verdict_label || "The analysis provider could not complete audio evaluation";

    confEl.textContent = "Unavailable";
    confEl.className = "metric-val tone-muted";
    cmEl.textContent = effectiveMinCm !== null ? effectiveMinCm.toFixed(2) : "N/A";
    cmEl.className = "metric-val tone-muted";
    expEl.replaceChildren(document.createTextNode("Audio analysis did not complete successfully. Verify your provider configuration and try scanning again."));
    incListEl.style.display = "none";
    incListEl.replaceChildren();
  } else if (isFake) {
    pill.textContent = "Synthetic Voice";
    pill.className = "pill bad";
    verdictBanner.className = "verdict-banner verdict-banner--bad";
    verdictIcon.textContent = "!";
    verdictTitle.textContent = "SYNTHETIC / AI-GENERATED AUDIO";
    verdictTitle.className = "verdict-title tone-bad";
    verdictSub.textContent = rep.incidents_count > 0
      ? `Acoustic artifacts detected in ${rep.incidents_count} speech segment(s)`
      : "Provider detected synthetic speech patterns";

    const confVal = typeof rep.confidence === "number" && Number.isFinite(rep.confidence)
      ? rep.confidence
      : (typeof rep.ai_probability === "number" && Number.isFinite(rep.ai_probability)
        ? rep.ai_probability
        : (maxSpoof !== null ? maxSpoof : null));
    confEl.textContent = confVal !== null ? `${(confVal * 100).toFixed(1)}% Synthetic` : "Unavailable";
    confEl.className = "metric-val tone-bad";

    cmEl.textContent = effectiveMinCm !== null ? effectiveMinCm.toFixed(2) : "N/A";
    cmEl.className = effectiveMinCm !== null ? "metric-val tone-bad" : "metric-val tone-muted";

    expEl.replaceChildren();
    if (isZeroTrue) {
      const pfx = document.createTextNode("ZeroTrue Online API detected ");
      const st = document.createElement("strong");
      st.textContent = "AI-generated voice patterns";
      const sfx = document.createTextNode(". Acoustic phase continuity and spectral signatures indicate synthetic speech generation.");
      expEl.append(pfx, st, sfx);
    } else if (isCustomRest) {
      const pfx = document.createTextNode(`${customProviderLabel} detected `);
      const st = document.createElement("strong");
      st.textContent = "synthetic voice patterns";
      const sfx = document.createTextNode(rep.explanation ? `. ${rep.explanation}` : ".");
      expEl.append(pfx, st, sfx);
    } else {
      const pfx = document.createTextNode("Local wav2vec 2.0 XLSR-300M + AASIST neural model detected ");
      const st = document.createElement("strong");
      st.textContent = "synthetic speech markers";
      const sfx = document.createTextNode(". Anomalous spectral phase signatures drove the countermeasure (CM) score negative.");
      expEl.append(pfx, st, sfx);
    }

    if (Array.isArray(rep.flagged_incidents) && rep.flagged_incidents.length > 0) {
      incListEl.style.display = "block";
      incListEl.replaceChildren();
      const header = document.createElement("div");
      header.className = "incidents-heading";
      header.textContent = "Flagged Suspicious Passages:";
      const ul = document.createElement("ul");
      ul.className = "incidents-list";
      for (const inc of rep.flagged_incidents) {
        const li = document.createElement("li");
        const strong = document.createElement("strong");
        strong.textContent = `[${inc.timestamp_range || "00:00"}] `;
        li.append(strong, document.createTextNode(String(inc.description || "")));
        ul.append(li);
      }
      incListEl.append(header, ul);
    } else {
      incListEl.style.display = "none";
      incListEl.replaceChildren();
    }
  } else if (isNoSpeech) {
    pill.textContent = "Low Audio";
    pill.className = "pill muted";
    verdictBanner.className = "verdict-banner verdict-banner--muted";
    verdictIcon.textContent = "—";
    verdictTitle.textContent = "NO ACTIVE SPEECH DETECTED";
    verdictTitle.className = "verdict-title tone-muted";
    verdictSub.textContent = "Audio contained silence, noise, or sound without detectable human speech";

    confEl.textContent = "Unavailable";
    confEl.className = "metric-val tone-muted";
    cmEl.textContent = "N/A";
    cmEl.className = "metric-val tone-muted";
    expEl.replaceChildren(document.createTextNode("Audio did not contain sufficient voice energy for anti-spoofing feature extraction."));
    incListEl.style.display = "none";
    incListEl.replaceChildren();
  } else if (isInconclusive) {
    pill.textContent = "Inconclusive";
    pill.className = "pill warn";
    verdictBanner.className = "verdict-banner verdict-banner--warn";
    verdictIcon.textContent = "?";
    verdictTitle.textContent = "INCONCLUSIVE AUDIO VERDICT";
    verdictTitle.className = "verdict-title tone-warn";
    verdictSub.textContent = "Audio signals were ambiguous or confidence was insufficient for classification";

    const confVal = typeof rep.confidence === "number" && Number.isFinite(rep.confidence)
      ? rep.confidence
      : null;
    confEl.textContent = confVal !== null ? `${(confVal * 100).toFixed(1)}% (Uncertain)` : "Unavailable";
    confEl.className = "metric-val tone-warn";
    cmEl.textContent = effectiveMinCm !== null ? effectiveMinCm.toFixed(2) : "N/A";
    cmEl.className = effectiveMinCm !== null ? "metric-val tone-warn" : "metric-val tone-muted";
    expEl.replaceChildren(document.createTextNode("The detection engine could not reach a high-confidence determination. Recommend manual inspection or gathering additional audio."));
    incListEl.style.display = "none";
    incListEl.replaceChildren();
  } else {
    // Verified Genuine
    pill.textContent = "Verified Genuine";
    pill.className = "pill good";
    verdictBanner.className = "verdict-banner verdict-banner--good";
    verdictIcon.textContent = "✓";
    verdictTitle.textContent = "VERIFIED GENUINE AUDIO";
    verdictTitle.className = "verdict-title tone-good";
    verdictSub.textContent = rep.analyzed_windows > 1
      ? `All ${rep.analyzed_windows} speech segments verified as authentic human voice`
      : "Speech evaluated as authentic human voice";

    const confVal = typeof rep.confidence === "number" && Number.isFinite(rep.confidence)
      ? rep.confidence
      : (typeof rep.human_probability === "number" && Number.isFinite(rep.human_probability)
        ? rep.human_probability
        : (typeof rep.ai_probability === "number" && Number.isFinite(rep.ai_probability)
          ? (1 - rep.ai_probability)
          : (activeCount > 0 && maxSpoof !== null ? (1 - maxSpoof) : null)));
    confEl.textContent = confVal !== null ? `${(confVal * 100).toFixed(1)}% Authentic` : "Unavailable";
    confEl.className = "metric-val tone-good";

    cmEl.textContent = effectiveAvgCm !== null
      ? (effectiveAvgCm >= 0 ? `+${effectiveAvgCm.toFixed(2)}` : effectiveAvgCm.toFixed(2))
      : "N/A";
    cmEl.className = effectiveAvgCm !== null ? "metric-val tone-good" : "metric-val tone-muted";

    expEl.replaceChildren();
    if (isZeroTrue) {
      const pfx = document.createTextNode("ZeroTrue Online API verified this audio as ");
      const st = document.createElement("strong");
      st.textContent = "authentic human speech";
      const sfx = document.createTextNode(". Organic acoustic distribution confirmed.");
      expEl.append(pfx, st, sfx);
    } else if (isCustomRest) {
      const pfx = document.createTextNode(`${customProviderLabel} evaluated this audio as `);
      const st = document.createElement("strong");
      st.textContent = "authentic human speech";
      const sfx = document.createTextNode(rep.explanation ? `. ${rep.explanation}` : ".");
      expEl.append(pfx, st, sfx);
    } else {
      const pfx = document.createTextNode("Acoustic feature analysis passed verification criteria. Vocal tract resonance and spectro-temporal phase graphs show organic human speech patterns.");
      expEl.append(pfx);
    }
    incListEl.style.display = "none";
    incListEl.replaceChildren();
  }

  durEl.textContent = `${rep.duration_sec ?? 0}s`;
  latEl.textContent = `${rep.processing_time_ms || 0} ms`;
  if (modelInfoEl && rep.model_name) modelInfoEl.textContent = rep.model_name;

  const engineBadge = $("reportEngineBadge");
  if (engineBadge) {
    if (isZeroTrue) engineBadge.textContent = "ZeroTrue Cloud API";
    else if (isCustomRest) engineBadge.textContent = customProviderLabel;
    else if (rep.engine === "moodylens_server") engineBadge.textContent = "Moody Lens Server";
    else if (rep.engine === "custom") engineBadge.textContent = "Custom REST API";
    else engineBadge.textContent = rep.source || "Local Engine (CUDA)";
  }

  lastAudioVisualData = null;
  lastAudioReport = sanitizeAudioReportForExport(rep, null);
  const dlBtn = $("downloadAudioReport");

  reportCard.style.display = "block";

  if (lastAudioPcm && lastAudioPcm.length >= 512 && $("audioVisualSection")) {
    if (dlBtn) dlBtn.disabled = true;
    const pcmSnapshot = lastAudioPcm;
    const sampleRateSnapshot = lastAudioSampleRate || 16000;
    import("./audio/audio-visuals.mjs")
      .then(({ renderAudioVisuals }) => {
        const visuals = renderAudioVisuals({
          pcm: pcmSnapshot,
          sampleRate: sampleRateSnapshot,
          timeline: rep.timeline || [],
          durationSec: rep.duration_sec ?? (pcmSnapshot.length / sampleRateSnapshot),
          waveformCanvas: $("audioWaveformCanvas"),
          spectrogramCanvas: $("audioSpectrogramCanvas"),
        });
        lastAudioVisualData = visuals;
        if ($("audioVisualMeta")) {
          $("audioVisualMeta").textContent = `${visuals.spectrogramFrames} frames · 0–8 kHz`;
        }
        $("audioVisualSection").style.display = "block";
        lastAudioReport = sanitizeAudioReportForExport(rep, visuals);
      })
      .catch(err => console.warn("Could not render audio visuals:", err))
      .finally(() => { if (dlBtn) dlBtn.disabled = false; });
  } else {
    if (dlBtn) dlBtn.disabled = false;
  }
}

$("downloadAudioReport")?.addEventListener("click", () => {
  if (!lastAudioReport) return;
  const blob = new Blob([JSON.stringify(lastAudioReport, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement("a");
    a.href = url;
    a.download = "audio-forensic-report.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
});

let selectedAudioFile = null;
let selectedAudioObjectUrl = "";

function clearSelectedAudio() {
  selectedAudioFile = null;
  lastAudioPcm = null;
  lastAudioVisualData = null;
  const player = $("audioPreviewPlayer");
  if (player) {
    player.pause();
    player.removeAttribute("src");
    player.load();
    player.style.display = "none";
  }
  if (selectedAudioObjectUrl) {
    URL.revokeObjectURL(selectedAudioObjectUrl);
    selectedAudioObjectUrl = "";
  }
  if ($("audioFileInput")) $("audioFileInput").value = "";
  if ($("audioFileInfo")) $("audioFileInfo").style.display = "none";
  if ($("btnAnalyzeAudio")) $("btnAnalyzeAudio").disabled = true;
}

function selectAudioFile(file) {
  if (!file) return;
  const validExts = [".wav", ".mp3", ".m4a", ".webm", ".ogg", ".flac", ".aac"];
  const name = file.name.toLowerCase();
  if (!file.type.startsWith("audio/") && !validExts.some(ext => name.endsWith(ext))) {
    clearSelectedAudio();
    showPlaybackCaptureError("Selected file is not an audio file (.wav, .mp3, .m4a, .webm).");
    return;
  }
  clearSelectedAudio();
  clearAudioReport();
  selectedAudioFile = file;
  selectedAudioObjectUrl = URL.createObjectURL(file);
  const player = $("audioPreviewPlayer");
  if (player) {
    player.src = selectedAudioObjectUrl;
    player.style.display = "block";
  }
  if ($("audioFileInfo")) $("audioFileInfo").style.display = "block";
  if ($("audioFileName")) $("audioFileName").textContent = file.name;
  if ($("audioFileMeta")) $("audioFileMeta").textContent = formatBytes(file.size);
  if ($("btnAnalyzeAudio")) $("btnAnalyzeAudio").disabled = false;
}

async function processSharedAudioFile(file) {
  if (!file) return;
  const validExts = [".wav", ".mp3", ".m4a", ".webm", ".ogg", ".flac", ".aac"];
  const name = file.name.toLowerCase();
  if (!file.type.startsWith("audio/") && !validExts.some(ext => name.endsWith(ext))) {
    showPlaybackCaptureError("Selected file is not an audio file (.wav, .mp3, .m4a, .webm).");
    return;
  }

  clearAudioReport();
  const pill = $("audioForensicPill");
  const banner = $("audioForensicStatusBanner");
  if (pill) {
    pill.textContent = "Checking";
    pill.className = "pill good";
  }
  if (banner) {
    banner.style.display = "block";
    banner.className = "playback-status-banner status-banner--info";
    banner.replaceChildren();
    const strong = document.createElement("strong");
    strong.textContent = `Analyzing "${file.name}"…`;
    const br = document.createElement("br");
    const span = document.createElement("span");
    span.textContent = "Decoding stream and extracting acoustic embeddings…";
    banner.append(strong, br, span);
  }

  try {
    const arrayBuffer = await file.arrayBuffer();
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 });
    const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
    const pcm = audioBuffer.getChannelData(0);
    lastAudioPcm = new Float32Array(pcm);

    let binary = "";
    const bytes = new Uint8Array(pcm.buffer);
    const len = bytes.byteLength;
    for (let i = 0; i < len; i += 8192) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + 8192, len)));
    }
    const pcm_b64 = btoa(binary);
    const durSec = Number((pcm.length / 16000).toFixed(2));
    const selectedAudioProvider = $("spAudioProviderSelect")?.value || undefined;
    const rep = await send({
      type: "AUDIO_TRIGGER_DEEP_ANALYSIS",
      payload: {
        pcm_b64,
        sample_rate: 16000,
        duration_sec: durSec,
        fileName: file.name,
        ...(selectedAudioProvider ? { provider: selectedAudioProvider } : {}),
      }
    });

    if (rep?.ok && rep.report) renderCompleteAudioReport(rep.report);
    else throw new Error(rep?.error || "Audio analysis returned empty result.");
  } catch (err) {
    showPlaybackCaptureError(err.message);
  }
}

$("audioFileInput")?.addEventListener("change", () => {
  if ($("audioFileInput").files?.length) selectAudioFile($("audioFileInput").files[0]);
});

const audioDropzone = $("audioFileDropzone");
if (audioDropzone) {
  audioDropzone.addEventListener("dragover", e => { e.preventDefault(); audioDropzone.classList.add("dragover"); });
  audioDropzone.addEventListener("dragleave", () => audioDropzone.classList.remove("dragover"));
  audioDropzone.addEventListener("drop", e => {
    e.preventDefault();
    audioDropzone.classList.remove("dragover");
    if (e.dataTransfer?.files?.length) selectAudioFile(e.dataTransfer.files[0]);
  });
}

$("btnAnalyzeAudio")?.addEventListener("click", async () => {
  if (!selectedAudioFile) return;
  const btn = $("btnAnalyzeAudio");
  btn.disabled = true;
  btn.textContent = "Analyzing...";
  try {
    const provider = $("spAudioProviderSelect")?.value;
    if (provider) await send({ type: "SAVE_ZEROTRUE_CONFIG", engineMode: provider });
    await processSharedAudioFile(selectedAudioFile);
  } finally {
    btn.textContent = "Analyze Audio";
    btn.disabled = !selectedAudioFile;
  }
});

$("btnClearAudio")?.addEventListener("click", () => {
  clearSelectedAudio();
  clearAudioReport();
});

window.addEventListener("pagehide", () => {
  if (selectedAudioObjectUrl) {
    URL.revokeObjectURL(selectedAudioObjectUrl);
    selectedAudioObjectUrl = "";
  }
});

$("btnStartPlaybackCapture")?.addEventListener("click", async () => {
  const btn = $("btnStartPlaybackCapture");
  btn.disabled = true;
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) throw new Error("Could not find active tab.");

    clearAudioReport();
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
    showPlaybackCaptureError(err.message);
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
    showPlaybackCaptureError(err.message);
  } finally {
    if (btn) btn.disabled = false;
  }
});

// Runtime message listener for playback progress and analysis events
chrome.runtime.onMessage.addListener(msg => {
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
    if (pill) { pill.textContent = "Checking"; pill.className = "pill good"; }
    if (banner) {
      banner.style.display = "block";
      banner.className = "playback-status-banner status-banner--info";
      banner.replaceChildren();
      const strong = document.createElement("strong");
      strong.textContent = "Executing GPU neural analysis (wav2vec 2.0 + AASIST)…";
      banner.append(strong);
    }
  }

  if (msg.type === "AUDIO_DEEP_ANALYSIS_COMPLETE" && msg.report) {
    if (typeof msg.pcm_b64 === "string" && msg.pcm_b64.length > 0) {
      try {
        lastAudioPcm = decodeBase64Float32(msg.pcm_b64);
        lastAudioSampleRate = typeof msg.sample_rate === "number" && msg.sample_rate > 0 ? msg.sample_rate : 16000;
      } catch (err) {
        console.warn("Could not decode playback PCM for visuals:", err);
        lastAudioPcm = null;
      }
    }
    renderCompleteAudioReport(msg.report);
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
      const spAudioDetectorBuiltins = [
        ["moodylens", "Moody Lens Server (SSL Anti-Spoofing)"],
        ["zerotrue", "ZeroTrue Cloud AI"],
      ];
      const audioBuiltins = [
        ["auto", "Auto — Local + ZeroTrue fallback"],
        ["zerotrue", "ZeroTrue Voice AI"],
        ["local", "Local Model Only (127.0.0.1:8765)"],
        ["moodylens", "Moody Lens Server (SSL Anti-Spoofing)"],
      ];
      populateSpSelectOptions($("spAudioProviderSelect"), spAudioDetectorBuiltins, [], audioMode, "moodylens");
      populateSpSelectOptions($("spAudioEngineSelect"), audioBuiltins, res.audioProfiles, audioMode, "auto");
      updateSpAudioModelBadge($("spAudioProviderSelect")?.value || "moodylens", res);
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
  updateSpAudioModelBadge(mode);
  await send({ type: "SAVE_ZEROTRUE_CONFIG", engineMode: mode });
  await initSettingsPane();
});

$("spAudioEngineSelect")?.addEventListener("change", async () => {
  const mode = $("spAudioEngineSelect").value;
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
