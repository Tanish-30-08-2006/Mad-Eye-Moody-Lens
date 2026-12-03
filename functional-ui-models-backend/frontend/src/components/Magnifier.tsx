import { KeyboardEvent, PointerEvent, ReactNode, RefObject, useEffect, useRef, useState } from "react";

/**
 * Magnifier for the evidence viewer (Sprint 3, F2: "a magnifier").
 *
 * It copies a square around a point of an existing canvas into a small loupe canvas. It never
 * reads the user's file itself: whatever the layer canvas already shows (the local image with a
 * grid over it, or the grid alone) is what gets enlarged, so it adds nothing to what leaves or
 * stays in the browser.
 *
 * Keyboard (F4): the wrapper is focusable while the magnifier is on; arrow keys move the loupe
 * by 1/20 of the image (Shift: 1/5), Escape hides it. The point is announced as percentages,
 * like the layer's own "strongest area" label.
 */

export const LOUPE_PX = 160;
const STEP = 1 / 20;
const BIG_STEP = 1 / 5;

export interface Point {
  /** 0..1 across the source canvas. */
  x: number;
  /** 0..1 down the source canvas. */
  y: number;
}

export interface SourceRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

/**
 * The part of a `width`×`height` canvas that a loupe of `loupe` px at `zoom`× shows around `p`.
 * The square is shifted, not shrunk, at the edges, so the loupe always shows `zoom`× detail.
 */
export function loupeRect(p: Point, width: number, height: number, zoom: number, loupe = LOUPE_PX): SourceRect {
  const side = Math.max(1, Math.min(width, height, loupe / Math.max(1, zoom)));
  const cx = clamp01(p.x) * width;
  const cy = clamp01(p.y) * height;
  const sx = Math.min(Math.max(0, cx - side / 2), width - side);
  const sy = Math.min(Math.max(0, cy - side / 2), height - side);
  return { sx, sy, sw: side, sh: side };
}

/** Moves the point for an arrow key; null for any other key. */
export function nudge(p: Point, key: string, big: boolean): Point | null {
  const d = big ? BIG_STEP : STEP;
  switch (key) {
    case "ArrowLeft":
      return { x: clamp01(p.x - d), y: p.y };
    case "ArrowRight":
      return { x: clamp01(p.x + d), y: p.y };
    case "ArrowUp":
      return { x: p.x, y: clamp01(p.y - d) };
    case "ArrowDown":
      return { x: p.x, y: clamp01(p.y + d) };
    default:
      return null;
  }
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));
}

interface Props {
  /** The canvas to enlarge (already drawn by its owner). */
  target: RefObject<HTMLCanvasElement>;
  on: boolean;
  zoom?: number;
  /** Changes whenever the owner redraws the target, so the loupe redraws too. */
  version: unknown;
  children: ReactNode;
}

export function Magnifier({ target, on, zoom = 3, version, children }: Props) {
  const [point, setPoint] = useState<Point | null>(null);
  const loupe = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!on) setPoint(null);
  }, [on]);

  useEffect(() => {
    const src = target.current;
    const dst = loupe.current;
    if (!on || !point || !src || !dst || !src.width || !src.height) return;
    // Next frame: child effects run before the owner's, so the owner's redraw for the same
    // `version` has not happened yet when this effect runs.
    const frame = requestAnimationFrame(() => {
      const ctx = dst.getContext("2d");
      if (!ctx) return; // canvas blocked: the main view still works
      const r = loupeRect(point, src.width, src.height, zoom);
      ctx.imageSmoothingEnabled = false; // grid cells stay sharp-edged when enlarged
      ctx.clearRect(0, 0, dst.width, dst.height);
      ctx.drawImage(src, r.sx, r.sy, r.sw, r.sh, 0, 0, dst.width, dst.height);
    });
    return () => cancelAnimationFrame(frame);
  }, [on, point, zoom, version, target]);

  const fromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const rect = target.current?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return;
    setPoint({ x: clamp01((e.clientX - rect.left) / rect.width), y: clamp01((e.clientY - rect.top) / rect.height) });
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      setPoint(null);
      return;
    }
    const next = nudge(point ?? { x: 0.5, y: 0.5 }, e.key, e.shiftKey);
    if (next) {
      e.preventDefault();
      setPoint(next);
    }
  };

  // The wrapper is always rendered, on or off. Swapping a fragment for a <div> would remount the
  // owner's canvas as a blank one that its draw effect never repaints (found by e2e/web.spec.ts).
  return (
    <div
      className={`magnify${on ? " is-on" : ""}`}
      {...(on && {
        tabIndex: 0,
        role: "group",
        "aria-label": "Magnifier. Move the pointer over the image, or use the arrow keys; Escape hides it.",
        onPointerMove: fromPointer,
        onPointerDown: fromPointer,
        onPointerLeave: (e: PointerEvent<HTMLDivElement>) => e.pointerType === "mouse" && setPoint(null),
        onFocus: () => setPoint((p) => p ?? { x: 0.5, y: 0.5 }),
        onKeyDown: onKey,
      })}
    >
      {children}
      {on && point && (
        <canvas
          ref={loupe}
          className="magnify__loupe"
          width={LOUPE_PX}
          height={LOUPE_PX}
          // Kept inside the image: on the right of the point, flipped to the left near the edge.
          style={{
            left: point.x > 0.6 ? `calc(${point.x * 100}% - ${LOUPE_PX + 12}px)` : `calc(${point.x * 100}% + 12px)`,
            top: `max(0px, calc(${point.y * 100}% - ${LOUPE_PX / 2}px))`,
          }}
          role="img"
          aria-label={`Enlarged ${zoom} times at ${Math.round(point.x * 100)}% from the left, ${Math.round(point.y * 100)}% from the top`}
        />
      )}
    </div>
  );
}
