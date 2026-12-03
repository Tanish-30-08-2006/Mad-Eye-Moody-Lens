import { createVideoReport, formatVideoTimestamp } from "./video-report.mjs";

const INPUT_LABELS = { video_url: "Video URL", video_file: "Video file", still_image: "Still image" };
const OUTCOME_LABELS = { flagged: "Flagged", unflagged: "Unflagged", unknown: "Inconclusive", unreported: "No result" };

function coverageText(report, matchesPreview) {
  const { source, kind, entries, truncated, returnedEntries } = report.evidence;
  let text;
  if (matchesPreview) {
    text = `The detector returned results for ${entries.filter(e => e.outcome !== "unreported").length} of ${entries.length} captured frames.`;
  } else if (kind === "captured_frames") {
    text = report.cached ? "Positions come from the cached captured-frame scan." : "Captured-frame positions could not be matched to this preview.";
  } else if (kind === "video_segments") text = "Whole-video analysis returned segment start and end positions where available.";
  else if (kind === "still_image") text = "The scan used the submitted still image.";
  else if (source === "whole_video") text = "The detector analysed the whole video; no verifiable frame or segment positions were supplied.";
  else if (kind === "provider_breakdown") text = "The detector returned a breakdown without verifiable media positions.";
  else text = "Only an overall result was returned; the evidence scope was not specified.";
  return text + (truncated ? ` Showing at most ${entries.length} of ${returnedEntries} returned entries; the report is truncated.` : "");
}

export function mountVideoReport(root, preview, { urlApi = URL, schedule = setTimeout } = {}) {
  const doc = root.ownerDocument;
  const input = root.querySelector("#videoEvidenceInput");
  const model = root.querySelector("#videoEvidenceModel");
  const coverage = root.querySelector("#videoEvidenceCoverage");
  const details = root.querySelector("#videoEvidenceDetails");
  const summary = details.querySelector("summary");
  const scoreHeader = root.querySelector("#videoEvidenceScore");
  const body = details.querySelector("tbody");
  const status = root.querySelector("#videoEvidenceStatus");
  let report = null;

  root.querySelector("#downloadVideoReport").addEventListener("click", () => {
    if (!report) return;
    let url;
    try {
      url = urlApi.createObjectURL(new Blob([JSON.stringify(report, null, 2) + "\n"], { type: "application/json" }));
      const link = doc.createElement("a");
      link.href = url;
      link.download = "moody-lens-video-report.json";
      link.click();
      status.textContent = "Report download requested.";
    } catch {
      status.textContent = "The report could not be downloaded. Try again.";
    } finally {
      if (url) schedule(() => urlApi.revokeObjectURL(url), 1000);
    }
  });

  function addRow(entry, index, matchesPreview, shownReport, source) {
    const row = doc.createElement("tr");
    const position = doc.createElement("td");
    const time = entry.timestampSeconds;
    const canSeek = () => report === shownReport && matchesPreview && source === (preview.currentSrc || preview.src)
      && preview.readyState >= 1 && Number.isFinite(preview.duration) && time !== null && time <= preview.duration;
    if (time === null) position.textContent = `#${index + 1}`;
    else {
      const formatted = formatVideoTimestamp(time);
      const label = entry.endSeconds === null ? formatted : `${formatted}–${formatVideoTimestamp(entry.endSeconds)}`;
      if (canSeek()) {
        const seek = doc.createElement("button");
        seek.type = "button";
        seek.className = "text-button";
        seek.textContent = label;
        seek.setAttribute("aria-label", `Seek to ${formatted} in the video preview`);
        seek.addEventListener("click", () => {
          if (!canSeek()) { status.textContent = "This evidence no longer matches the current preview."; return; }
          try {
            preview.pause();
            preview.currentTime = time;
            preview.scrollIntoView({ block: "nearest" });
            status.textContent = `Preview at ${formatted}.`;
          } catch { status.textContent = "The video preview could not seek to this frame."; }
        });
        position.append(seek);
      } else position.textContent = label;
    }
    const outcome = doc.createElement("td");
    outcome.textContent = OUTCOME_LABELS[entry.outcome];
    const score = doc.createElement("td");
    score.textContent = entry.score === null ? "—" : `${Math.round(entry.score * 100)}%`;
    row.append(position, outcome, score);
    body.append(row);
  }

  return {
    clear() { report = null; root.hidden = true; status.textContent = ""; body.replaceChildren(); },
    show(result, payload) {
      const next = createVideoReport(result, payload);
      report = next.report;
      const { kind, entries, scoreType } = report.evidence;
      input.textContent = INPUT_LABELS[report.input];
      model.textContent = typeof result.model === "string" && result.model.trim() ? result.model.trim().slice(0, 160) : "Unavailable";
      coverage.textContent = coverageText(report, next.matchesPreview);
      scoreHeader.textContent = scoreType === "ai_probability" ? "AI probability" : "Detector score";
      summary.textContent = `${kind === "captured_frames" ? "Captured frames" : kind === "video_segments" ? "Video segments" : "Detector breakdown"} (${entries.length})`;
      details.hidden = entries.length === 0;
      details.open = entries.length > 0 && entries.length <= 3;
      status.textContent = "";
      body.replaceChildren();
      const source = preview.currentSrc || preview.src;
      entries.forEach((entry, index) => addRow(entry, index, next.matchesPreview, report, source));
      root.hidden = false;
      return report;
    },
  };
}
