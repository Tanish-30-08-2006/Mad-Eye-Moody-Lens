/**
 * audio-storage.js
 * ================
 * Persists audio detection sessions separately from image detection history.
 *
 * Storage keys (chrome.storage.local):
 *   audioSessions     – array of session summary objects (max 50)
 *   audioCurrentSession – the in-progress session summary (may be null)
 */

"use strict";

const MAX_SESSIONS = 50;
const KEY_SESSIONS = "audioSessions";
const KEY_CURRENT  = "audioCurrentSession";
const KEY_HISTORY = "audioDetectionHistory";
let historyWrites = Promise.resolve();

function serializeHistory(task) {
  const next = historyWrites.then(task);
  historyWrites = next.catch(() => {});
  return next;
}

export const AudioStorage = {
  async addDetection(report, source = {}) {
    let sourceUrl = "";
    try {
      const parsed = new URL(source.sourceUrl);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        parsed.username = "";
        parsed.password = "";
        sourceUrl = parsed.href;
      }
    } catch {}
    const overall = report.overall_verdict;
    const normVerdict = typeof report.verdict === "string" ? report.verdict.toLowerCase() : "";
    const isFailed = report.status === "error" || overall === "ANALYSIS_FAILED" || normVerdict === "analysis_failed";
    const isNoSpeech = !isFailed && (overall === "NO_SPEECH" || normVerdict === "no_speech");
    const isAI = (isFailed || isNoSpeech)
      ? null
      : (overall === "SUSPICIOUS_AUDIO_DETECTED" || normVerdict === "likely_ai")
        ? true
        : (overall === "CLEAN_SPEECH" || normVerdict === "likely_human")
          ? false
          : null;

    const topConf = typeof report.confidence === "number" && Number.isFinite(report.confidence) && report.confidence >= 0 && report.confidence <= 1
      ? report.confidence
      : null;
    const timelineSpoof = report.timeline?.length === 1 ? report.timeline[0]?.p_spoof : null;
    const aiProb = typeof report.ai_probability === "number" && Number.isFinite(report.ai_probability) && report.ai_probability >= 0 && report.ai_probability <= 1
      ? report.ai_probability
      : (typeof timelineSpoof === "number" && Number.isFinite(timelineSpoof) && timelineSpoof >= 0 && timelineSpoof <= 1 ? timelineSpoof : null);
    const humanProb = typeof report.human_probability === "number" && Number.isFinite(report.human_probability) && report.human_probability >= 0 && report.human_probability <= 1
      ? report.human_probability
      : (aiProb !== null ? Number((1 - aiProb).toFixed(4)) : null);

    let confidence = null;
    if (!isFailed && !isNoSpeech) {
      if (topConf !== null) {
        confidence = topConf;
      } else if (isAI === true && aiProb !== null) {
        confidence = aiProb;
      } else if (isAI === false && humanProb !== null) {
        confidence = humanProb;
      }
    }

    const verdictLabel = isFailed
      ? "Analysis failed"
      : isNoSpeech
        ? "No speech detected"
        : isAI === true
          ? "Possible synthetic speech"
          : isAI === false
            ? "Likely natural speech"
            : "Inconclusive";

    const item = {
      timestamp: Date.now(),
      verdict: verdictLabel,
      isAI,
      confidence,
      model: report.model_name || report.source || report.engine || "Audio analysis",
      ...(report.providerName ? { providerName: report.providerName } : {}),
      ...(report.profileId ? { profileId: report.profileId } : {}),
      fileName: source.fileName || "",
      audioSource: source.audioSource || "",
      sourceUrl,
    };
    return serializeHistory(async () => {
      const data = await chrome.storage.local.get(KEY_HISTORY);
      const existing = Array.isArray(data[KEY_HISTORY]) ? data[KEY_HISTORY] : [];
      await chrome.storage.local.set({ [KEY_HISTORY]: [item, ...existing].slice(0, MAX_SESSIONS) });
    });
  },

  async getDetections() {
    await historyWrites;
    const data = await chrome.storage.local.get(KEY_HISTORY);
    return Array.isArray(data[KEY_HISTORY]) ? data[KEY_HISTORY] : [];
  },

  async clearDetections() {
    return serializeHistory(() => chrome.storage.local.set({ [KEY_HISTORY]: [] }));
  },

  async saveSession(summary) {
    await chrome.storage.local.set({ [KEY_CURRENT]: summary });
  },

  async updateSession(summary) {
    await chrome.storage.local.set({ [KEY_CURRENT]: summary });
  },

  async finaliseSession(summary) {
    const { [KEY_SESSIONS]: existing = [] } = await chrome.storage.local.get(KEY_SESSIONS);
    const updated = [summary, ...existing].slice(0, MAX_SESSIONS);
    await chrome.storage.local.set({
      [KEY_SESSIONS]: updated,
      [KEY_CURRENT]:  null,
    });
  },

  async getSessions() {
    const data = await chrome.storage.local.get([KEY_SESSIONS, KEY_CURRENT]);
    return {
      sessions: data[KEY_SESSIONS] || [],
      current:  data[KEY_CURRENT]  || null,
    };
  },

  async clearSessions() {
    await chrome.storage.local.set({ [KEY_SESSIONS]: [], [KEY_CURRENT]: null });
  },

  exportJSON(sessions) {
    return JSON.stringify(sessions, null, 2);
  },

  exportReadable(sessions) {
    if (!sessions.length) return "No audio detection sessions recorded.";
    return sessions.map((s, i) => {
      const start = new Date(s.startTime).toLocaleString();
      const end   = s.endTime ? new Date(s.endTime).toLocaleString() : "ongoing";
      const lines = [
        `Session ${i + 1}  |  ${s.platform}  |  ${start} → ${end}`,
        `  Windows analyzed  : ${s.windowsAnalyzed}`,
        `  Suspicious windows: ${s.suspiciousWindows}`,
        `  Alerts generated  : ${s.alertsGenerated}`,
        `  Avg latency       : ${s.avgLatencyMs ? s.avgLatencyMs.toFixed(0) + " ms" : "N/A"}`,
        `  Error count       : ${s.errors}`,
        `  Categories        : ${JSON.stringify(s.categories)}`,
      ];
      return lines.join("\n");
    }).join("\n\n");
  },
};
