import type { ReactNode } from "react";

interface TagProps {
  children: ReactNode;
  accent?: boolean;
  className?: string;
}

/** Small tracked uppercase chip with 1px hairline border. */
export function Tag({ children, accent = false, className = "" }: TagProps) {
  return (
    <span className={`mml-tag ${accent ? "mml-tag--accent" : ""} ${className}`.trim()}>
      {children}
    </span>
  );
}
