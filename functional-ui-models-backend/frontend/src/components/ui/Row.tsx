import type { MouseEvent, ReactNode } from "react";
import { ArrowRightIcon } from "../Icons";

interface RowProps {
  icon?: ReactNode;
  title: string;
  description: ReactNode;
  href?: string;
  onClick?: (event: MouseEvent<HTMLAnchorElement | HTMLButtonElement>) => void;
  active?: boolean;
  showArrow?: boolean;
  className?: string;
}

/** Full-width hairline row that inverts to dark ink on hover or keyboard focus. */
export function Row({
  icon,
  title,
  description,
  href,
  onClick,
  active = false,
  showArrow = true,
  className = "",
}: RowProps) {
  const interactive = Boolean(href || onClick);
  const cls = [
    "mml-row",
    interactive ? "mml-row--interactive" : "",
    active ? "mml-row--active" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const body = (
    <>
      <div className="mml-row__left">
        {icon && (
          <span className="mml-row__icon" aria-hidden="true">
            {icon}
          </span>
        )}
        <h3 className="mml-row__title">{title}</h3>
      </div>
      <div className="mml-row__desc">{description}</div>
      {interactive && showArrow ? (
        <span className="mml-row__arrow" aria-hidden="true">
          <ArrowRightIcon width={20} height={20} />
        </span>
      ) : (
        <span aria-hidden="true" />
      )}
    </>
  );

  if (href) {
    return (
      <a className={cls} href={href} onClick={onClick}>
        {body}
      </a>
    );
  }

  if (onClick) {
    return (
      <button type="button" className={cls} onClick={onClick}>
        {body}
      </button>
    );
  }

  return <div className={cls}>{body}</div>;
}
