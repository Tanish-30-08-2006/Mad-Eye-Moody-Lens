/**
 * audio-alert.js
 * ==============
 * Injected into meeting tabs.  Shows a non-disruptive overlay when the
 * local model returns a suspicious result.
 *
 * Rules:
 *   - Only appears when category is POSSIBLE_SYNTHETIC_SPEECH or UNCERTAIN.
 *   - Dismissed alerts are not repeated for COOLDOWN_MS (default 2 min).
 *   - Alert never mutes, removes, or modifies meeting participants.
 *   - Displays actual model output only (no invented confidence).
 */

"use strict";

(function () {
  if (window.__madEyeAudioAlertLoaded) return;
  window.__madEyeAudioAlertLoaded = true;

  const COOLDOWN_MS = 120_000; // 2 minutes between repeated alerts
  let lastAlertTime = 0;
  let currentOverlay = null;

  // ---------------------------------------------------------------------------
  // Listen for inference results forwarded by background.js
  // ---------------------------------------------------------------------------
  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === "AUDIO_INFERENCE_RESULT") {
      // Only display alert overlay if the multi-window risk engine confirmed an alert condition
      if (message.shouldAlert) {
        handleResult(message.result, message.reason);
      }
    }
    if (message.type === "AUDIO_MONITORING_STOPPED") {
      removeOverlay();
    }
  });

  function handleResult(result, alertReason) {
    const { category, p_spoof, p_bonafide, cm_score, latency_ms,
            model_name, model_version, verdict, ema_spoof } = result;

    if (
      category !== "POSSIBLE_SYNTHETIC_SPEECH" &&
      category !== "UNCERTAIN"
    ) return;

    const now = Date.now();
    if (now - lastAlertTime < COOLDOWN_MS) return; // respect cooldown
    lastAlertTime = now;

    const fmtPct = val => (typeof val === "number" && Number.isFinite(val)) ? `${(val * 100).toFixed(1)}%` : "Unavailable";

    showOverlay({
      category,
      p_spoof:    fmtPct(p_spoof),
      p_bonafide: fmtPct(p_bonafide),
      ema_spoof:  fmtPct(ema_spoof ?? p_spoof),
      cm_score:   typeof cm_score === "number" && Number.isFinite(cm_score) ? cm_score.toFixed(4) : "N/A",
      latency_ms: typeof latency_ms === "number" && Number.isFinite(latency_ms) ? latency_ms.toFixed(0) : "?",
      model_name: model_name ?? "SSL Anti-Spoofing",
      verdict:    verdict ?? category,
      reason:          alertReason || "Multi-window temporal threshold exceeded",
      timestamp_range: result.timestamp_range || null,
      timestamp:       new Date().toLocaleTimeString(),
    });
  }

  function showOverlay(data) {
    removeOverlay();

    const isSuspicious = data.category === "POSSIBLE_SYNTHETIC_SPEECH";

    const el = document.createElement("div");
    el.id = "madeye-audio-alert";
    el.className = isSuspicious ? "madeye-alert suspicious" : "madeye-alert uncertain";
    el.setAttribute("role", "alertdialog");
    el.setAttribute("aria-live", "assertive");

    // Header
    const header = document.createElement("div");
    header.className = "madeye-alert-header";

    const icon = document.createElement("span");
    icon.className = "madeye-alert-icon";
    icon.textContent = isSuspicious ? "⚠️" : "⚡";

    const title = document.createElement("strong");
    title.textContent = isSuspicious ? "POSSIBLE AUDIO DEEPFAKE DETECTED" : "UNCERTAIN AUDIO SIGNAL";

    const closeBtn = document.createElement("button");
    closeBtn.className = "madeye-alert-close";
    closeBtn.setAttribute("aria-label", "Dismiss alert");
    closeBtn.textContent = "✕";

    header.append(icon, title, closeBtn);

    // Body
    const body = document.createElement("div");
    body.className = "madeye-alert-body";

    const warningP = document.createElement("p");
    const warningLabel = document.createElement("strong");
    warningLabel.textContent = "Warning: ";
    warningP.append(warningLabel, document.createTextNode(String(data.reason || "")));

    const table = document.createElement("table");
    table.className = "madeye-alert-table";

    function appendRow(label, value, strongValue = false) {
      const tr = document.createElement("tr");
      const tdLabel = document.createElement("td");
      tdLabel.textContent = label;
      const tdVal = document.createElement("td");
      if (strongValue) {
        const strong = document.createElement("strong");
        strong.textContent = String(value);
        tdVal.append(strong);
      } else {
        tdVal.textContent = String(value);
      }
      tr.append(tdLabel, tdVal);
      table.append(tr);
    }

    appendRow("Detection category", String(data.category || "").replace(/_/g, " "));
    if (data.timestamp_range) {
      appendRow("Speech interval", data.timestamp_range, true);
    }
    appendRow("Smoothed Risk (EMA)", String(data.ema_spoof || "Unavailable"));
    appendRow("Current P(Synthetic)", String(data.p_spoof || "Unavailable"));
    appendRow("Model", data.model_name || "SSL Anti-Spoofing");
    appendRow("CM Score", String(data.cm_score ?? "N/A"));
    appendRow("Inference time", `${data.latency_ms ?? "?"} ms`);
    appendRow("Detected at", String(data.timestamp || ""));

    const noteP = document.createElement("p");
    noteP.className = "madeye-alert-note";
    const noteEm = document.createElement("em");
    noteEm.textContent = "Recommendation: Verify caller identity and critical instructions via an out-of-band communication channel.";
    noteP.append(noteEm);

    body.append(warningP, table, noteP);

    // Footer
    const footer = document.createElement("div");
    footer.className = "madeye-alert-footer";

    const reportBtn = document.createElement("button");
    reportBtn.className = "madeye-btn-report";
    reportBtn.textContent = "VIEW REPORT";

    const dismissBtn = document.createElement("button");
    dismissBtn.className = "madeye-btn-dismiss";
    dismissBtn.textContent = "DISMISS";

    footer.append(reportBtn, dismissBtn);

    el.append(header, body, footer);

    document.body.appendChild(el);
    currentOverlay = el;

    closeBtn.onclick = removeOverlay;
    dismissBtn.onclick = removeOverlay;
    reportBtn.onclick = () => {
      chrome.runtime.sendMessage({ type: "OPEN_AUDIO_REPORT" });
      removeOverlay();
    };

    // Auto-dismiss after 90 seconds
    setTimeout(removeOverlay, 90_000);
  }

  function removeOverlay() {
    if (currentOverlay) {
      currentOverlay.remove();
      currentOverlay = null;
    }
  }
})();
