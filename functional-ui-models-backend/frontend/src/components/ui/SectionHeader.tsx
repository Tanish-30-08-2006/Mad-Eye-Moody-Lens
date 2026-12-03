import type { ReactNode } from "react";

interface SectionHeaderProps {
  eyebrow: string;
  title: string;
  headingId?: string;
  lede?: ReactNode;
  className?: string;
}

/** Shared section heading block: cursor-bar eyebrow + tight display H2 + optional lede. */
export function SectionHeader({
  eyebrow,
  title,
  headingId,
  lede,
  className = "",
}: SectionHeaderProps) {
  return (
    <div className={`mml-section-head ${className}`.trim()}>
      <p className="mml-eyebrow">{eyebrow}</p>
      <h2 id={headingId} className="mml-heading-section">
        {title}
      </h2>
      {lede && <div className="mml-lede">{lede}</div>}
    </div>
  );
}
