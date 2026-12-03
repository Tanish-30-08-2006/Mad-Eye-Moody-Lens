import type { ReactNode } from "react";
import { ChevronDownIcon } from "../Icons";

interface DisclosureProps {
  summary: ReactNode;
  meta?: ReactNode;
  defaultOpen?: boolean;
  box?: boolean;
  className?: string;
  children: ReactNode;
}

/** Accessible progressive-disclosure panel for Level 3 supporting technical details. */
export function Disclosure({
  summary,
  meta,
  defaultOpen = false,
  box = false,
  className = "",
  children,
}: DisclosureProps) {
  return (
    <details
      className={`mml-disclosure ${box ? "mml-disclosure--box" : ""} ${className}`.trim()}
      open={defaultOpen || undefined}
    >
      <summary className="mml-disclosure__summary">
        <span className="mml-disclosure__label">{summary}</span>
        <span className="mml-disclosure__right">
          {meta && <span className="mml-disclosure__meta">{meta}</span>}
          <ChevronDownIcon width={15} height={15} className="mml-disclosure__chevron" />
        </span>
      </summary>
      <div className="mml-disclosure__body">{children}</div>
    </details>
  );
}
