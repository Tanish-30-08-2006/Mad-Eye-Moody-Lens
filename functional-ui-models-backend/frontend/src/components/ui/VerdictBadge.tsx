import { VerdictFakeIcon, VerdictRealIcon, VerdictUncertainIcon } from "../Icons";

export type VerdictBand = "likely_real" | "uncertain" | "likely_fake" | "neutral";

interface VerdictBadgeProps {
  band: VerdictBand;
  label: string;
  className?: string;
}

/** Accessible verdict pill pairing colour, geometric shape icon, and label text. */
export function VerdictBadge({ band, label, className = "" }: VerdictBadgeProps) {
  const variantClass =
    band === "likely_real"
      ? "mml-verdict--real"
      : band === "likely_fake"
        ? "mml-verdict--fake"
        : band === "uncertain"
          ? "mml-verdict--uncertain"
          : "mml-verdict--neutral";

  return (
    <span className={`mml-verdict ${variantClass} ${className}`.trim()}>
      {band === "likely_real" && <VerdictRealIcon />}
      {band === "uncertain" && <VerdictUncertainIcon />}
      {band === "likely_fake" && <VerdictFakeIcon />}
      <span>{label}</span>
    </span>
  );
}
