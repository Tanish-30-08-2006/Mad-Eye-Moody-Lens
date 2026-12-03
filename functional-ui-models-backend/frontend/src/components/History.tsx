import { VERDICT_DETAILS } from "./ExternalResultCard";
import { SectionHeader } from "./ui";
import { useMemo, useState } from "react";
import type { MediaType, ModelInfo, Verdict } from "../api/client";
import { MEDIA, VERDICT_TEXT } from "../config/models";
import { ANY, applyFilter, changedModels, type DateRange, type HistoryFilter } from "../lib/history";
import type { HistoryEntry } from "../lib/historyStore";
import { MAX_ENTRIES } from "../lib/historyStore";

/**
 * F1: previous results, kept only in this browser (IndexedDB).
 *
 * Filters by verdict, media type and date; ticking two rows compares them side by side
 * (same file? same models?). A row analysed with models the server has since replaced says
 * so, so the user knows to re-analyse. Private mode stops saving; export and clear cover
 * the rest. No media is kept: thumbnails are tiny JPEGs drawn here from the user's file.
 */

interface Props {
  entries: HistoryEntry[];
  models: ModelInfo[];
  persistent: boolean;
  privateMode: boolean;
  onPrivateMode: (on: boolean) => void;
  onOpen: (e: HistoryEntry) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  onExport: () => void;
}

const fmt = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
const pct = (p: number) => `${Math.round(p * 100)}%`;

const RANGE_TEXT: Record<DateRange, string> = { any: "Any time", today: "Today", "7d": "Last 7 days", "30d": "Last 30 days" };

function Filters({ value, onChange }: { value: HistoryFilter; onChange: (f: HistoryFilter) => void }) {
  return (
    <div className="history__filters" role="group" aria-label="Filter previous results">
      <label>
        <span className="label">Verdict</span>
        <select value={value.verdict} onChange={(e) => onChange({ ...value, verdict: e.target.value as Verdict | "any" })}>
          <option value="any">Any verdict</option>
          {(Object.keys(VERDICT_TEXT) as Verdict[]).map((v) => (
            <option key={v} value={v}>
              {VERDICT_TEXT[v].short}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="label">Type</span>
        <select value={value.media} onChange={(e) => onChange({ ...value, media: e.target.value as MediaType | "any" })}>
          <option value="any">Any type</option>
          {(Object.keys(MEDIA) as MediaType[]).map((m) => (
            <option key={m} value={m}>
              {MEDIA[m].label}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="label">When</span>
        <select value={value.range} onChange={(e) => onChange({ ...value, range: e.target.value as DateRange })}>
          {(Object.keys(RANGE_TEXT) as DateRange[]).map((r) => (
            <option key={r} value={r}>
              {RANGE_TEXT[r]}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

function summary(e: HistoryEntry) {
  if (e.external) {
    const v = VERDICT_DETAILS[e.external.verdict];
    return { label: v.short, chip: `v-${v.band}`, source: e.external.providerName,
      score: e.external.confidence === null ? "N/A" : pct(e.external.confidence) };
  }
  return { label: VERDICT_TEXT[e.result.verdict].short, chip: `v-${e.result.verdict}`,
    source: e.result.details?.provider === "ZeroTrue" ? "ZeroTrue" : "Native detector",
    score: pct(e.result.fake_probability) };
}

function Compare({ a, b }: { a: HistoryEntry; b: HistoryEntry }) {
  const checks = [...new Set([...(a.result?.scores ?? []), ...(b.result?.scores ?? [])].map((s) => `${s.task}|${s.model}`))];
  const score = (e: HistoryEntry, key: string) => {
    const s = e.result?.scores.find((x) => `${x.task}|${x.model}` === key);
    return s ? pct(s.fake_probability) : "–";
  };
  const sameFile = a.sha256 && b.sha256 ? (a.sha256 === b.sha256 ? "Yes (same SHA-256)" : "No") : "Unknown";
  const versions = (e: HistoryEntry) =>
    Object.entries(e.result?.model_versions ?? {})
      .map(([m, r]) => `${m.split("/").pop()}@${r.slice(0, 8)}`)
      .join(", ") || e.external?.model || "–";
  const rows: [string, string, string][] = [
    ["File", a.fileName || "–", b.fileName || "–"],
    ["Analysed", fmt(a.at), fmt(b.at)],
    ["Source", summary(a).source, summary(b).source],
    ["Verdict", summary(a).label, summary(b).label],
    ["Reported score", summary(a).score, summary(b).score],
    ...checks.map((k): [string, string, string] => [k.split("|")[0].replace(/_/g, " "), score(a, k), score(b, k)]),
    ["Why (first line)", a.result?.summary?.[0]?.text ?? a.external?.explanation ?? "–", b.result?.summary?.[0]?.text ?? b.external?.explanation ?? "–"],
    ["Models", versions(a), versions(b)],
  ];
  return (
    <section className="history__compare" aria-label="Comparison of two results">
      <span className="label">Side by side · same file: {sameFile}</span>
      <div className="scroll-x">
        <table>
          <thead>
            <tr>
              <th scope="col">
                <span className="sr-only">Field</span>
              </th>
              <th scope="col">A</th>
              <th scope="col">B</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, x, y]) => (
              <tr key={label} className={x !== y && label !== "Analysed" ? "is-diff" : undefined}>
                <th scope="row">{label}</th>
                <td>{x}</td>
                <td>{y}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function History(props: Props) {
  const { entries, models, persistent, privateMode, onPrivateMode, onOpen, onRemove, onClear, onExport } = props;
  const [filter, setFilter] = useState<HistoryFilter>(ANY);
  const [picked, setPicked] = useState<string[]>([]);
  const shown = useMemo(() => applyFilter(entries, filter), [entries, filter]);
  const pair = picked.map((id) => entries.find((e) => e.id === id)).filter((e): e is HistoryEntry => Boolean(e));

  const toggle = (id: string) =>
    setPicked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id].slice(-2)));

  return (
    <section className="home-section" id="history" aria-labelledby="history-h">
      <div className="container">
        <SectionHeader headingId="history-h" eyebrow="History" title="Previous results" lede={
          persistent
            ? `Stored only in this browser: the last ${MAX_ENTRIES} analyses. Cloud providers may have their own retention policies.`
            : "This browser blocks storage, so history lasts only until you close this tab."}
        />
        <div className="history__actions">
          <label className="history__private">
            <input type="checkbox" checked={privateMode} onChange={(e) => onPrivateMode(e.target.checked)} />
            <span className="label">Private mode · don't save new results</span>
          </label>
          {entries.length > 0 && (
            <>
              <button className="link-btn" onClick={onExport}>
                Export
              </button>
              <button
                className="link-btn"
                onClick={() => {
                  setPicked([]);
                  onClear();
                }}
              >
                Clear history
              </button>
            </>
          )}
        </div>

        {entries.length > 0 && <Filters value={filter} onChange={setFilter} />}
        {pair.length === 2 && <Compare a={pair[0]} b={pair[1]} />}
        {pair.length === 1 && <p className="note">Tick one more result to compare.</p>}

        {entries.length === 0 ? (
          <p className="empty label">{privateMode ? "Private mode is on: results aren't saved" : "No analyses yet"}</p>
        ) : shown.length === 0 ? (
          <p className="empty label">No results match these filters</p>
        ) : (
          <ul className="history">
            {shown.map((e) => {
              const v = summary(e);
              const changed = changedModels(e, models);
              const name = e.fileName || "Untitled";
              return (
                <li key={e.id} className="history__row">
                  <input
                    type="checkbox"
                    className="history__pick"
                    checked={picked.includes(e.id)}
                    onChange={() => toggle(e.id)}
                    aria-label={`Compare ${name}`}
                  />
                  {/* No aria-label: the accessible name is the visible text plus this prefix, so voice
                      control users can say what they see (WCAG 2.5.3, found by the axe run in e2e/). */}
                  <button className="history__open" onClick={() => onOpen(e)}>
                    <span className="sr-only">Open result for </span>{" "}
                    <span className="history__thumb" aria-hidden="true">
                      {e.thumbnail ? <img src={e.thumbnail} alt="" /> : <span className="label">{MEDIA[e.result?.media_type ?? e.external?.modality ?? "image"].label}</span>}
                    </span>
                    <span className="history__file">
                      {name}{" "}<small className="label">{v.source}</small>{" "}
                      {changed.length > 0 && (
                        <span className="tag history__stale" title={`Since then the server updated: ${changed.join(", ")}`}>
                          Older models · re-analyse
                        </span>
                      )}
                    </span>{" "}
                    <span className={`verdict-chip ${v.chip}`}>
                      <span className="vmark" aria-hidden="true" />
                      {v.label}
                    </span>{" "}
                    <span className="history__pct">
                      {v.score}
                      <br />
                      <span className="label" style={{ letterSpacing: "0.1em" }}>
                        {fmt(e.at)}
                      </span>
                    </span>
                  </button>
                  <button className="link-btn history__remove" onClick={() => onRemove(e.id)} aria-label={`Remove ${name}`}>
                    Remove
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
