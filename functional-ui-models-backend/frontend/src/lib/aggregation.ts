import type { Aggregation } from "../api/client";

/** A5: how the overall score was formed, in the words the result card and analyser use. */
export const AGGREGATION_TEXT: Record<Aggregation, { short: string; sentence: string }> = {
  max: { short: "overall = highest score", sentence: "Overall score is the highest individual check." },
  weighted: { short: "overall = weighted average", sentence: "Overall score is a weighted average of the checks." },
  mean_logit: {
    short: "overall = pooled score",
    sentence: "Overall score pools the checks; a confident check counts more than an unsure one.",
  },
};

export const aggregationText = (a: Aggregation | undefined) => AGGREGATION_TEXT[a ?? "max"] ?? AGGREGATION_TEXT.max;
