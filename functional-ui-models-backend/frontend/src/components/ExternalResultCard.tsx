import { ExternalAnalysisResult } from "../services/externalProvider";
import { Disclosure, Tag, VerdictBadge, type VerdictBand } from "./ui";

interface Props {
  result: ExternalAnalysisResult;
  fileName?: string;
  onAnalyseNative?: () => void;
}

const VERDICT_DETAILS: Record<
  ExternalAnalysisResult["verdict"],
  { band: VerdictBand; short: string; title: string; description: string }
> = {
  likely_ai: {
    band: "likely_fake",
    short: "LIKELY AI",
    title: "Likely AI-generated or manipulated",
    description: "The external AI model detected synthetic patterns, diffusion artifacts, or manipulation signatures.",
  },
  likely_not_ai: {
    band: "likely_real",
    short: "LIKELY REAL",
    title: "Likely authentic image",
    description: "The external AI model detected photographic sensor patterns consistent with camera-captured media.",
  },
  uncertain: {
    band: "uncertain",
    short: "UNCERTAIN",
    title: "Inconclusive / borderline score",
    description: "The external model returned a low-confidence score in the uncertain threshold band.",
  },
  inconclusive: {
    band: "neutral",
    short: "NO VERDICT",
    title: "Inconclusive: unmapped provider response",
    description: "The external API returned a response, but it did not contain a recognized Boolean verdict or mapped label.",
  },
};

export function ExternalResultCard({ result, fileName, onAnalyseNative }: Props) {
  const v = VERDICT_DETAILS[result.verdict];
  let endpointDomain = "External API";
  try {
    endpointDomain = new URL(result.endpoint).hostname;
  } catch {
    // Keep fallback
  }

  return (
    <article className="result" aria-live="polite" aria-labelledby="external-result-title">
      <header className="result__head">
        <span className="label">
          External Analysis · {result.providerName}
          {fileName ? ` · ${fileName}` : ""}
        </span>
        <span className="label mono">Processed in {(result.processingMs / 1000).toFixed(1)} s</span>
      </header>

      <div className="result__hero">
        <div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <VerdictBadge band={v.band} label={v.short} />
            <Tag>{result.model}</Tag>
          </div>

          <h3 id="external-result-title" className="result__title">
            {v.title}
          </h3>
          <p className="note" style={{ marginTop: 10 }}>
            {v.description}
          </p>

          {result.explanation && (
            <div className="external-explanation">
              <span className="label" style={{ display: "block", marginBottom: 4 }}>
                Provider Reasoning / Label
              </span>
              <p className="note" style={{ color: "var(--ink)" }}>
                {result.explanation}
              </p>
            </div>
          )}
        </div>

        <div className="result__prob">
          <span className="label">External confidence score</span>
          {result.confidence !== null ? (
            <div className="big-num mono">
              {Math.round(result.confidence * 100)}
              <small>%</small>
            </div>
          ) : (
            <div className="big-num mono" style={{ fontSize: "2rem" }}>
              N/A
            </div>
          )}
          {result.similarity !== null && (
            <div className="label mono">
              Similarity:{" "}
              {typeof result.similarity === "number"
                ? `${(result.similarity * 100).toFixed(1)}%`
                : String(result.similarity)}
            </div>
          )}
        </div>
      </div>

      <div className="result__meta">
        <div className="external-disclaimer" style={{ marginTop: 0, paddingTop: 0, borderTop: 0 }}>
          <p className="note">
            <strong>Third-party model disclaimer:</strong> Score returned by <strong>{endpointDomain}</strong> and not
            verified by the local detector pipeline.
          </p>
        </div>

        <div style={{ marginTop: 14 }}>
          <Disclosure summary="Endpoint & request metadata" meta={endpointDomain}>
            <div className="result__meta-grid">
              <div className="meta-item">
                <span className="label">Provider</span>
                <span className="meta-item__val">{result.providerName}</span>
              </div>
              <div className="meta-item">
                <span className="label">Model</span>
                <span className="meta-item__val">{result.model}</span>
              </div>
              <div className="meta-item">
                <span className="label">Host Domain</span>
                <span className="meta-item__val">{endpointDomain}</span>
              </div>
              <div className="meta-item">
                <span className="label">Timestamp</span>
                <span className="meta-item__val">{new Date(result.analyzedAt).toLocaleTimeString()}</span>
              </div>
            </div>
          </Disclosure>
        </div>

        {onAnalyseNative && (
          <div style={{ marginTop: 18, display: "flex", justifyContent: "flex-end" }}>
            <button type="button" className="mml-btn mml-btn--secondary mml-btn--sm" onClick={onAnalyseNative}>
              Run native backend analysis instead
            </button>
          </div>
        )}
      </div>
    </article>
  );
}
