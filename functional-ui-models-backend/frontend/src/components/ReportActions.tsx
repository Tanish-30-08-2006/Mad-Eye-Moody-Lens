import { useState } from "react";
import { getReceipt, type AnalysisResult, type Receipt } from "../api/client";
import { buildReport, downloadText, NO_RECEIPT_NOTE, reportFileName, sha256Hex } from "../lib/report";

/**
 * B4: "Download report" on the result card. The report is assembled here, in the browser:
 * the result, the server's signed receipt and the file's SHA-256 (computed locally; the
 * file itself never goes into the report). A result opened from History has no file, so
 * its report has no hash; a result past retention has no receipt, and the card says so.
 */

type State = { kind: "idle" } | { kind: "working" } | { kind: "done"; note: string | null } | { kind: "error"; message: string };

export function ReportActions({ result, file }: { result: AnalysisResult; file: File | null }) {
  const [state, setState] = useState<State>({ kind: "idle" });

  const download = async () => {
    setState({ kind: "working" });
    try {
      const [receipt, sha256] = await Promise.all([
        getReceipt(result.analysis_id).catch((): Receipt | null => null),
        file ? sha256Hex(file) : Promise.resolve(null),
      ]);
      const report = buildReport(result, receipt, { sha256, size_bytes: file?.size ?? null });
      downloadText(reportFileName(result), JSON.stringify(report, null, 2));
      setState({ kind: "done", note: receipt ? null : NO_RECEIPT_NOTE });
    } catch {
      setState({ kind: "error", message: "The report couldn't be created in this browser." });
    }
  };

  return (
    <div className="report-actions">
      <button type="button" className="link-btn" onClick={download} disabled={state.kind === "working"}>
        {state.kind === "working" ? "Preparing report…" : "Download report (JSON)"}
      </button>
      <span role="status" className="sr-only">
        {state.kind === "done" ? "Report downloaded." : ""}
      </span>
      {state.kind === "done" && state.note && <p className="note">{state.note}</p>}
      {state.kind === "error" && <p className="note">{state.message}</p>}
    </div>
  );
}
