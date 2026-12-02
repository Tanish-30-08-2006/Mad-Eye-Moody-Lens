import { pcmToWavBlob } from "../../backend/audio/zerotrue-client.js";
import { mountAudioFineScan } from "./audio-fine-scan-panel.mjs";
import { mountAudioPlots } from "./audio-plots.mjs";
import { SAMPLE_RATE, formatAudioScore } from "./audio-report.mjs";
import { audioSelection, formatAudioTime, inspectAudioSelection, positionInRange, sampleAtPointer } from "./audio-timeline.mjs";

export function mountAudioWorkbench(root, view, upload) {
  const { pcm, controller } = upload;
  const { signal } = controller;
  const byId = id => root.querySelector("#" + id);
  const player = byId("audioPreviewPlayer");
  const plots = mountAudioPlots(root, pcm, signal);
  const full = { start: 0, end: pcm.length };
  const url = URL.createObjectURL(pcmToWavBlob(pcm, SAMPLE_RATE));
  player.src = url;

  const startInput = byId("audioSelectionStart");
  const endInput = byId("audioSelectionEnd");
  const focus = byId("audioFocusSelection");
  const reset = byId("audioResetView");
  const clear = byId("audioClearSelection");
  const play = byId("audioPlaySelection");
  const playbackStatus = byId("audioPlaybackStatus");
  const inspection = byId("audioPassageInspection");
  let range = full, selected = null, drag = null, playingThrough = null;
  let stopTimer, animationFrame;
  const fineScan = mountAudioFineScan(root, view, upload, inspectWindow);

  function showSelection(selection) {
    root.classList.toggle("has-selection", Boolean(selection && selection.start < range.end && selection.end > range.start));
    if (selection) {
      root.style.setProperty("--audio-selection-start", positionInRange(selection.start, range) * 100 + "%");
      root.style.setProperty("--audio-selection-end", positionInRange(selection.end, range) * 100 + "%");
    }
  }

  function showPlayhead() {
    const sample = player.currentTime * SAMPLE_RATE;
    const visible = sample >= range.start && sample <= range.end;
    root.classList.toggle("has-playhead", visible);
    root.style.setProperty("--audio-playhead", positionInRange(sample, range) * 100 + "%");
  }

  function setRange(next) {
    range = next;
    reset.disabled = next === full;
    byId("audioViewStart").textContent = formatAudioTime(next.start);
    byId("audioViewEnd").textContent = formatAudioTime(next.end);
    byId("audioViewMiddle").textContent = formatAudioTime((next.start + next.end) / 2);
    const lane = byId("audioScoreLane");
    lane.replaceChildren();
    for (const window of view.windows) {
      if (window.start >= next.end || window.end <= next.start) continue;
      const bar = document.createElement("span");
      const from = positionInRange(window.start, next), to = positionInRange(window.end, next);
      bar.className = "audio-score-bar";
      bar.dataset.band = window.band;
      bar.style.left = from * 100 + "%";
      bar.style.width = (to - from) * 100 + "%";
      bar.style.height = Math.max(3, window.score * 100) + "%";
      bar.title = `${formatAudioTime(window.start)}–${formatAudioTime(window.end)} · ${formatAudioScore(window.score)}`;
      lane.append(bar);
    }
    showSelection(selected);
    showPlayhead();
    void plots.setRange(next);
  }

  function stopPassage() {
    if (playingThrough === null) return;
    playingThrough = null;
    player.pause();
    clearTimeout(stopTimer);
  }

  function checkPassageEnd() {
    clearTimeout(stopTimer);
    if (playingThrough === null || player.paused) return;
    const remaining = playingThrough - player.currentTime;
    if (remaining <= 0) {
      player.currentTime = playingThrough;
      stopPassage();
      showPlayhead();
    } else {
      stopTimer = setTimeout(checkPassageEnd, Math.max(10, 1000 * remaining / player.playbackRate));
    }
  }

  function tick() {
    showPlayhead();
    if (!player.paused && !player.ended) animationFrame = requestAnimationFrame(tick);
  }

  function setSelection(selection, updateInputs = true) {
    stopPassage();
    selected = selection;
    if (updateInputs) {
      startInput.value = selected ? selected.start / SAMPLE_RATE : "";
      endInput.value = selected ? selected.end / SAMPLE_RATE : "";
    }
    focus.disabled = play.disabled = clear.disabled = !selected;
    showSelection(selected);
    fineScan.setSelection(selected);
    if (!selected) {
      inspection.textContent = "Select a passage to inspect its original detector coverage.";
      return;
    }
    const { count, peak, coverage } = inspectAudioSelection(selected, view.windows);
    const duration = (selected.end - selected.start) / SAMPLE_RATE;
    inspection.textContent = `${duration.toFixed(3)} s selected · ${count} intersecting original windows · max. ${formatAudioScore(peak)} · ${(coverage * 100).toFixed(0)}% covered`;
  }

  function seek(sample) {
    stopPassage();
    player.currentTime = sample / SAMPLE_RATE;
    showPlayhead();
  }

  function inspectWindow(window) {
    if (window.start < range.start || window.end > range.end) setRange(full);
    seek(window.start);
    setSelection({ start: window.start, end: window.end });
  }

  function renderWindowList(container, windows, interactive = false) {
    container.replaceChildren();
    for (const window of windows) {
      const item = document.createElement("li");
      const label = `${formatAudioTime(window.start)}–${formatAudioTime(window.end)} · ${formatAudioScore(window.score)}`;
      if (interactive) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "text-button";
        button.textContent = label;
        button.setAttribute("aria-label", "Seek to " + label);
        button.addEventListener("click", () => inspectWindow(window), { signal });
        item.append(button);
      } else {
        item.textContent = label + " · " + { fake: "Likely synthetic", real: "Likely real", uncertain: "Inconclusive" }[window.band];
      }
      container.append(item);
    }
  }

  for (const track of root.querySelectorAll("[data-audio-track]")) {
    track.addEventListener("pointerdown", event => {
      if (!event.isPrimary || event.button !== 0) return;
      const start = sampleAtPointer(event.clientX, track.getBoundingClientRect(), range);
      drag = { id: event.pointerId, x: event.clientX, start };
      track.setPointerCapture(event.pointerId);
    }, { signal });
    track.addEventListener("pointermove", event => {
      if (drag?.id !== event.pointerId) return;
      const end = sampleAtPointer(event.clientX, track.getBoundingClientRect(), range);
      showSelection(audioSelection(drag.start, end, pcm.length));
    }, { signal });
    track.addEventListener("pointerup", event => {
      if (drag?.id !== event.pointerId) return;
      const end = sampleAtPointer(event.clientX, track.getBoundingClientRect(), range);
      const selection = audioSelection(drag.start, end, pcm.length);
      if (selection && Math.abs(event.clientX - drag.x) >= 4) setSelection(selection);
      else { seek(end); showSelection(selected); }
      drag = null;
    }, { signal });
    const cancelDrag = () => { drag = null; showSelection(selected); };
    track.addEventListener("pointercancel", cancelDrag, { signal });
    track.addEventListener("lostpointercapture", cancelDrag, { signal });
  }

  for (const input of [startInput, endInput]) {
    input.max = pcm.length / SAMPLE_RATE;
    input.value = "";
    input.addEventListener("change", () => {
      if (startInput.value === "" || endInput.value === "") {
        setSelection(null, false);
        return;
      }
      setSelection(audioSelection(startInput.valueAsNumber * SAMPLE_RATE, endInput.valueAsNumber * SAMPLE_RATE, pcm.length));
    }, { signal });
  }
  focus.addEventListener("click", () => { if (selected) setRange(selected); }, { signal });
  reset.addEventListener("click", () => setRange(full), { signal });
  clear.addEventListener("click", () => { setSelection(null); if (range !== full) setRange(full); }, { signal });
  play.addEventListener("click", async () => {
    if (!selected) return;
    playbackStatus.textContent = "";
    player.currentTime = selected.start / SAMPLE_RATE;
    playingThrough = selected.end / SAMPLE_RATE;
    try { await player.play(); }
    catch { if (!signal.aborted) playbackStatus.textContent = "Playback unavailable."; }
    checkPassageEnd();
  }, { signal });
  player.addEventListener("play", () => { cancelAnimationFrame(animationFrame); tick(); checkPassageEnd(); }, { signal });
  player.addEventListener("pause", () => { cancelAnimationFrame(animationFrame); clearTimeout(stopTimer); showPlayhead(); }, { signal });
  player.addEventListener("ended", () => { stopPassage(); showPlayhead(); }, { signal });
  player.addEventListener("timeupdate", () => { showPlayhead(); checkPassageEnd(); }, { signal });
  player.addEventListener("ratechange", checkPassageEnd, { signal });
  signal.addEventListener("abort", () => {
    clearTimeout(stopTimer);
    cancelAnimationFrame(animationFrame);
    player.pause();
    player.removeAttribute("src");
    player.load();
    URL.revokeObjectURL(url);
  }, { once: true });

  playbackStatus.textContent = "";
  byId("audioScoreNote").textContent = view.temporalNote;
  byId("audioScoreTable").hidden = view.windows.length === 0;
  byId("audioSuspiciousNote").textContent = view.suspicious.length ? "" : view.windows.length
    ? "No original windows reached the likely synthetic band." : view.temporalNote;
  renderWindowList(byId("audioWindowList"), view.windows);
  renderWindowList(byId("audioSuspiciousList"), view.suspicious, true);
  setSelection(null);
  setRange(full);
}
