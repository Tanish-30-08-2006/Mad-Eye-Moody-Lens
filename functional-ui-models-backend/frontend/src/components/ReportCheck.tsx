import { SectionHeader } from "./ui";
import { useState } from "react";
import { ApiError, verifyReceipt, type Receipt, type ReceiptCheck } from "../api/client";
import { differencesFromReceipt, parseReport, sha256Hex, type ParsedReport } from "../lib/report";

/**
 * B4: "Check a report". Three independent questions, each answered with shape + text:
 *
 * 1. Is the receipt genuine? The server recomputes its signature (POST /receipts/verify).
 * 2. Does the report show what the receipt says? A genuine receipt next to an edited verdict
 *    is the edit a signature alone can't reveal, so the visible result is compared here.
 * 3. Optional: is this the same file? The file is hashed here and never uploaded.
 */

type Tone = "ok" | "bad" | "info";
interface Line {
  tone: Tone;
  text: string;
}

const MARK: Record<Tone, string> = { ok: "Pass", bad: "Fail", info: "Note" };

async function check(parsed: ParsedReport, original: File | null): Promise<Line[]> {
  const lines: Line[] = [];
  let verdict: ReceiptCheck;
  try {
    verdict = await verifyReceipt(parsed.receipt);
  } catch (e) {
    return [{ tone: "info", text: e instanceof ApiError ? e.message : "The server couldn't be reached." }];
  }
  lines.push({ tone: verdict.valid ? "ok" : "bad", text: verdict.message });

  if (verdict.valid && parsed.report) {
    const diffs = differencesFromReceipt(parsed.report, parsed.receipt as Receipt);
    lines.push(
      diffs.length
        ? { tone: "bad", text: `The report's result was edited: its ${diffs.join(", ")} differ from the signed receipt.` }
        : { tone: "ok", text: "The verdict and scores in the report match the signed receipt." },
    );
  }

  if (original) {
    const expected = parsed.report?.file?.sha256;
    const actual = await sha256Hex(original);
    if (!expected) lines.push({ tone: "info", text: "The report has no file fingerprint to compare with." });
    else if (!actual) lines.push({ tone: "info", text: "This browser can't compute a file fingerprint here." });
    else
      lines.push(
        actual === expected
          ? { tone: "ok", text: "The file you chose is the file the report describes (same SHA-256)." }
          : { tone: "bad", text: "The file you chose is not the file the report describes (different SHA-256)." },
      );
  }
  return lines;
}

export function ReportCheck() {
  const [reportFile, setReportFile] = useState<File | null>(null);
  const [original, setOriginal] = useState<File | null>(null);
  const [lines, setLines] = useState<Line[] | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    if (!reportFile) return;
    setBusy(true);
    try {
      const parsed = parseReport(await reportFile.text());
      setLines(parsed ? await check(parsed, original) : [{ tone: "bad", text: "This is not a Moody Lens report or receipt." }]);
    } catch {
      setLines([{ tone: "bad", text: "The selected files could not be read." }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="home-section" id="check-report" aria-labelledby="check-report-h">
      <div className="container">
        <SectionHeader eyebrow="Reports" title="Check a report" headingId="check-report-h"
          lede="Was a shared report edited? The server checks its signed receipt. The original file, if you add it, is compared in this browser and never uploaded." />

        <div className="report-check">
          <label className="field">
            <span className="label">Report (.json)</span>
            <input
              type="file"
              disabled={busy}
              accept="application/json,.json"
              onChange={(e) => {
                setReportFile(e.target.files?.[0] ?? null);
                setLines(null);
              }}
            />
          </label>
          <label className="field">
            <span className="label">Original file · optional</span>
            <input
              type="file"
              disabled={busy}
              onChange={(e) => {
                setOriginal(e.target.files?.[0] ?? null);
                setLines(null);
              }}
            />
          </label>
          <div>
            <button type="button" className="mml-btn mml-btn--ghost" onClick={run} disabled={!reportFile || busy}>
              <span>{busy ? "Checking…" : "Check report"}</span>
            </button>
          </div>

          {lines && (
            <ul className="report-check__result" aria-live="polite">
              {lines.map((l) => (
                <li key={l.text} className={`rc rc--${l.tone}`}>
                  <span className="rc__mark">
                    <span className="rc__shape" aria-hidden="true" />
                    {MARK[l.tone]}
                  </span>
                  <span>{l.text}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
