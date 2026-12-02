import { fineScanConfig, fineScanWindows, runFineScan, FINE_SCAN_RETRIES } from "./audio-fine-scan.mjs";
import { OFFICIAL_ENGINE, SAMPLE_RATE, formatAudioScore } from "./audio-report.mjs";

function intervalText(start, end) {
  return `${start / SAMPLE_RATE}–${end / SAMPLE_RATE} s`;
}

export function mountAudioFineScan(root, view, { pcm, controller, serverRevision }, inspect) {
  const { signal } = controller;
  const byId = id => root.querySelector("#" + id);
  const startButton = byId("audioFineScanStart");
  const stopButton = byId("audioFineScanCancel");
  const availability = byId("audioFineScanAvailability");
  const status = byId("audioFineScanStatus");
  const resultList = byId("audioFineScanResults");
  const detail = byId("audioFineScanSummary");
  const dialog = byId("audioFineScanConfirm");
  let selection, planned, job, invalidated = false, check = 0;
  let resultRows = [];
  let blocked = view.engine !== OFFICIAL_ENGINE
    ? "Fine Scan requires an original analysis from the official Moody Lens server."
    : view.score === null || !Number.isSafeInteger(serverRevision)
      ? "A completed official audio analysis is required." : "";

  function update() {
    const count = fineScanWindows(selection, pcm.length).length;
    startButton.disabled = Boolean(job || blocked || !count);
    stopButton.hidden = !job;
    availability.textContent = blocked || (count
      ? `${count} initial server request${count === 1 ? "" : "s"} for this selection.`
      : "Select between 4 and 12 seconds.");
  }

  function cancel(message) {
    job?.abort(new DOMException(message, "AbortError"));
  }

  async function refreshPermission() {
    if (invalidated || signal.aborted) return;
    const generation = ++check;
    try {
      await fineScanConfig(serverRevision);
      if (generation === check && !invalidated && !signal.aborted) blocked = "";
    } catch (error) {
      if (generation !== check || invalidated || signal.aborted) return;
      blocked = error.message;
      if (dialog.open) dialog.close("cancel");
      cancel(blocked);
    }
    if (!signal.aborted) update();
  }

  function settingsChanged(changes, area) {
    if (area !== "local") return;
    const keys = ["audioEngineMode", "zeroTrueApiKey", "moodyLensServerUrl", "moodyLensApiKey", "moodyLensUpdatedAt"];
    if (!keys.some(key => Object.hasOwn(changes, key))) return;
    invalidated = true;
    blocked = "Audio provider settings changed. Analyze the file again.";
    if (dialog.open) dialog.close("cancel");
    cancel(blocked);
    update();
  }

  function renderProgress(state) {
    if (signal.aborted) return;
    const scored = state.windows.filter(window => window.status === "scored");
    const failed = state.windows.filter(window => window.status === "failed").length;
    const remaining = state.windows.filter(window => ["remaining", "sending", "retrying"].includes(window.status)).length;
    status.textContent = [
      `${scored.length} completed · ${failed} failed · ${remaining} remaining · ${state.requests} request${state.requests === 1 ? "" : "s"}`,
      state.reason || (state.status === "finished" ? "Scan finished." : ""),
    ].filter(Boolean).join(". ");
    const peak = scored.reduce((highest, row) => !highest || row.score > highest.score ? row : highest, null);
    detail.textContent = peak
      ? `Highest score ${formatAudioScore(peak.score)} at ${intervalText(peak.scoreStart ?? peak.start, peak.scoreEnd ?? peak.end)}.`
      : "";
    if (!resultRows.length) resultRows = state.windows.map(window => {
      const item = document.createElement("li");
      const interval = intervalText(window.start, window.end);
      const button = document.createElement("button");
      const outcome = document.createElement("span");
      button.type = "button";
      button.className = "text-button";
      button.textContent = interval;
      button.setAttribute("aria-label", "Seek to excerpt " + interval);
      button.addEventListener("click", () => inspect(window), { signal });
      item.append(button, outcome);
      resultList.append(item);
      return outcome;
    });
    state.windows.forEach((window, i) => {
      const name = window.status === "scored" ? `${formatAudioScore(window.score)} · ${window.source}`
        : window.reason ? `${window.status} · ${window.reason}` : window.status;
      resultRows[i].textContent = " · " + name;
    });
  }

  startButton.addEventListener("click", () => {
    const count = fineScanWindows(selection, pcm.length).length;
    if (!count || job || blocked) return;
    planned = { ...selection };
    dialog.returnValue = "";
    byId("audioFineScanDisclosure").textContent = `Send ${count} selected audio excerpt${count === 1 ? "" : "s"} to the configured Moody Lens server? Up to ${FINE_SCAN_RETRIES} additional retries may occur.`;
    dialog.showModal();
  }, { signal });

  dialog.addEventListener("close", async () => {
    if (dialog.returnValue !== "send" || !planned || blocked || job || signal.aborted) return;
    job = new AbortController();
    const scanSignal = AbortSignal.any([job.signal, signal]);
    status.textContent = "Checking server access…";
    detail.textContent = "";
    resultList.replaceChildren();
    resultRows = [];
    update();
    try {
      await runFineScan({ pcm, selection: planned, model: view.model, modelRevision: view.modelRevision,
        serverRevision, signal: scanSignal, onProgress: renderProgress });
    } catch (error) {
      if (!signal.aborted) status.textContent = error.message;
    } finally {
      job = null;
      if (!signal.aborted) update();
    }
  }, { signal });
  stopButton.addEventListener("click", () => cancel("Scan cancelled. The server may still finish an accepted request."), { signal });

  status.textContent = detail.textContent = "";
  resultList.replaceChildren();
  byId("audioFineScanModel").textContent = view.engine === OFFICIAL_ENGINE
    ? view.model + (view.modelRevision ? " · " + view.modelRevision : "") : "";
  if (!blocked) {
    blocked = "Checking server access…";
    chrome.storage.onChanged.addListener(settingsChanged);
    chrome.permissions.onRemoved.addListener(refreshPermission);
    chrome.permissions.onAdded.addListener(refreshPermission);
    signal.addEventListener("abort", () => {
      chrome.storage.onChanged.removeListener(settingsChanged);
      chrome.permissions.onRemoved.removeListener(refreshPermission);
      chrome.permissions.onAdded.removeListener(refreshPermission);
    }, { once: true });
    void refreshPermission();
  }
  signal.addEventListener("abort", () => {
    if (dialog.open) dialog.close("cancel");
    resultList.replaceChildren();
  }, { once: true });
  update();
  return { setSelection(value) { selection = value; update(); } };
}
