import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { LOUPE_PX, loupeRect, Magnifier, nudge } from "./Magnifier";

// F2 magnifier (H1 component tests). jsdom has no canvas context, so drawing is covered by the
// Playwright run (e2e/web.spec.ts); here: the geometry and the keyboard contract.

describe("loupeRect", () => {
  it("is a zoom-sized square centred on the point", () => {
    const r = loupeRect({ x: 0.5, y: 0.5 }, 600, 400, 4);
    expect(r).toEqual({ sx: 300 - 20, sy: 200 - 20, sw: LOUPE_PX / 4, sh: LOUPE_PX / 4 });
  });

  it("shifts at the edges instead of shrinking, so detail stays at the zoom level", () => {
    for (const p of [
      { x: 0, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
      { x: 1, y: 0 },
    ]) {
      const r = loupeRect(p, 600, 400, 4);
      expect(r.sw).toBe(40);
      expect(r.sx).toBeGreaterThanOrEqual(0);
      expect(r.sy).toBeGreaterThanOrEqual(0);
      expect(r.sx + r.sw).toBeLessThanOrEqual(600);
      expect(r.sy + r.sh).toBeLessThanOrEqual(400);
    }
  });

  it("never asks for more than the canvas has, or for nothing, on tiny or odd inputs", () => {
    const tiny = loupeRect({ x: 0.5, y: 0.5 }, 10, 6, 2);
    expect(tiny.sw).toBe(6);
    expect(tiny.sx + tiny.sw).toBeLessThanOrEqual(10);
    const odd = loupeRect({ x: Number.NaN, y: 7 }, 100, 100, 0);
    expect(odd.sw).toBeGreaterThanOrEqual(1);
    expect(odd.sx).toBe(0);
    expect(odd.sy + odd.sh).toBe(100);
  });
});

describe("nudge", () => {
  it("moves by 1/20 per arrow key, 1/5 with Shift, and stays inside the image", () => {
    expect(nudge({ x: 0.5, y: 0.5 }, "ArrowRight", false)).toEqual({ x: 0.55, y: 0.5 });
    expect(nudge({ x: 0.5, y: 0.5 }, "ArrowUp", true)).toEqual({ x: 0.5, y: 0.3 });
    expect(nudge({ x: 0.01, y: 0.5 }, "ArrowLeft", true)).toEqual({ x: 0, y: 0.5 });
    expect(nudge({ x: 0.5, y: 0.99 }, "ArrowDown", false)).toEqual({ x: 0.5, y: 1 });
    expect(nudge({ x: 0.5, y: 0.5 }, "Enter", false)).toBeNull();
  });
});

describe("Magnifier", () => {
  afterEach(cleanup);
  const setup = (on: boolean) => {
    const target = createRef<HTMLCanvasElement>();
    const view = render(
      <Magnifier target={target} on={on} version={0}>
        <canvas ref={target} width={300} height={200} aria-label="layer" />
      </Magnifier>,
    );
    return { target, ...view };
  };

  it("adds nothing (no focus stop, no loupe) while it is off", () => {
    setup(false);
    expect(screen.queryByRole("group", { name: /magnifier/i })).toBeNull();
    expect(screen.getByLabelText("layer").closest("[tabindex]")).toBeNull();
  });

  it("keeps the same canvas element when switched on, so the owner's drawing survives", () => {
    const target = createRef<HTMLCanvasElement>();
    const ui = (on: boolean) => (
      <Magnifier target={target} on={on} version={0}>
        <canvas ref={target} aria-label="layer" />
      </Magnifier>
    );
    const { rerender } = render(ui(false));
    const before = screen.getByLabelText("layer");
    rerender(ui(true));
    expect(screen.getByLabelText("layer")).toBe(before);
  });

  it("is keyboard operable: focus shows the loupe at the centre, arrows move it, Escape hides it", () => {
    setup(true);
    const group = screen.getByRole("group", { name: /magnifier/i });
    expect(group.tabIndex).toBe(0);
    act(() => group.focus());
    expect(screen.getByRole("img", { name: /50% from the left, 50% from the top/ })).toBeTruthy();
    fireEvent.keyDown(group, { key: "ArrowRight", shiftKey: true });
    expect(screen.getByRole("img", { name: /70% from the left/ })).toBeTruthy();
    fireEvent.keyDown(group, { key: "Escape" });
    expect(screen.queryByRole("img", { name: /enlarged/i })).toBeNull();
  });

  it("follows the pointer in proportions of the drawn canvas", () => {
    const { target } = setup(true);
    target.current!.getBoundingClientRect = () => ({ left: 100, top: 50, width: 200, height: 100 }) as DOMRect;
    // jsdom has no PointerEvent (fireEvent.pointerMove would drop the coordinates); React reads
    // clientX/clientY from any event dispatched as "pointermove".
    fireEvent(
      screen.getByRole("group", { name: /magnifier/i }),
      new MouseEvent("pointermove", { bubbles: true, clientX: 150, clientY: 125 }),
    );
    expect(screen.getByRole("img", { name: /25% from the left, 75% from the top/ })).toBeTruthy();
  });
});
