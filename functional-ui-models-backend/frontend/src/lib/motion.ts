/**
 * F4 reduced motion (WCAG 2.2 SC 2.3.3), for the motion CSS cannot reach.
 *
 * styles.css already shortens every CSS animation and transition under
 * `prefers-reduced-motion: reduce`. JavaScript motion bypasses that: smooth `scrollIntoView`
 * and Recharts' line-drawing animation. Both read this instead. It is read at call time, not
 * cached, so a change in the OS setting applies to the next scroll without a reload.
 */
export function prefersReducedMotion(): boolean {
  try {
    return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

export function scrollBehavior(): ScrollBehavior {
  return prefersReducedMotion() ? "auto" : "smooth";
}

/**
 * Bring a new result into view and move keyboard/screen-reader focus to its verdict heading.
 * Focus goes to the heading (tabIndex -1), not the card: the verdict is read first, and the
 * next Tab continues from the result instead of from the button that started the analysis.
 * `preventScroll`: the scroll above already placed it (and respects reduced motion).
 */
export function showResult(container: HTMLElement | null): void {
  if (!container) return;
  container.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
  container.querySelector<HTMLElement>("[data-result-focus]")?.focus({ preventScroll: true });
}
