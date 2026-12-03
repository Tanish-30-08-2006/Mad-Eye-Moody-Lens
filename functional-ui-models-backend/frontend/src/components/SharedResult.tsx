import { SectionHeader } from "./ui";
import { useEffect, useState } from "react";
import { type AnalysisResult, getAnalysis } from "../api/client";
import { ResultCard } from "./ResultCard";

/**
 * "#/result/<id>": a stored result opened from a link (the Telegram bot's "Full report", G3).
 * The original file isn't available here (it was deleted after analysis), so heatmaps can't be
 * drawn over it; everything else, including the browser-generated report (B4), works.
 */
export function SharedResult({ id }: { id: string }) {
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setResult(null);
    setError(null);
    getAnalysis(id)
      .then((r) => alive && setResult(r))
      .catch((e: unknown) => {
        if (!alive) return;
        const status = (e as { status?: number }).status;
        setError(
          status === 404
            ? "This result has expired or doesn't exist. Results are kept for 7 days."
            : e instanceof Error
              ? e.message
              : String(e),
        );
      });
    return () => {
      alive = false;
    };
  }, [id]);
  return (
    <section className="home-section" aria-labelledby="shared-h">
      <div className="container">
        <SectionHeader eyebrow="Shared analysis" title="Result" headingId="shared-h"
          lede={<>The original file is no longer available. Attention maps can be shown on their own. <a href="/#analyse">Check a file yourself</a>.</>} />
        {error ? (
          <p className="note" role="alert">
            {error}
          </p>
        ) : result ? (
          <ResultCard result={result} fileName="Shared result" file={null} />
        ) : (
          <p className="acct__note" role="status">
            Loading the result…
          </p>
        )}
      </div>
    </section>
  );
}
