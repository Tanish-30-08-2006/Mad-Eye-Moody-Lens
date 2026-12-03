import { cleanup, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AnalysisResult } from "../api/client";
import { ResultCard, scaleText } from "../components/ResultCard";
import { chartSummary, SegmentChart } from "../components/SegmentChart";
import { prefersReducedMotion, scrollBehavior, showResult } from "./motion";

/**
 * F4 accessibility (docs/features/06-frontend.md): palette contrast, the chart's table
 * alternative, focus on a new result, reduced motion. The axe-core audit of the rendered pages
 * is in e2e/web.spec.ts (Playwright, run in CI by the frontend workflow's e2e job).
 */

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn(() => new Promise(() => undefined))); // panels stay pending
});

// ------------------------------------------------------------------ contrast (WCAG 1.4.3 / 1.4.11)
// jsdom gives import.meta.url a non-file scheme; Vitest runs from the frontend folder.
const css = readFileSync(resolve(process.cwd(), "src/design/tokens.css"), "utf8");
const motionCss = readFileSync(resolve(process.cwd(), "src/design/base.css"), "utf8");
const root = css.slice(css.indexOf(":root"), css.indexOf("}", css.indexOf(":root")));
const token = (name: string): string => {
  const m = root.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`--${name} is not a 6-digit hex colour in :root`);
  return m[1];
};

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("palette contrast", () => {
  it("matches the WCAG reference values", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
  });

  // Every pairing the stylesheet uses for text. 4.5:1 = AA for normal text.
  const TEXT_PAIRS: [string, string][] = [
    ["ink", "paper"],
    ["ink", "paper-raised"],
    ["ink-soft", "paper"],
    ["ink-soft", "paper-raised"],
    ["blue", "paper"],
    ["on-ink", "blue"],
    ["real", "paper"],
    ["uncertain", "paper"],
    ["fake", "paper"],
    ["uncertain", "paper-raised"],
    ["fake", "paper-raised"],
  ];
  it.each(TEXT_PAIRS)("--%s on --%s reaches 4.5:1", (fg, bg) => {
    expect(contrast(token(fg), token(bg))).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps large-only and non-text colours at 3:1 (focus ring, large grey text)", () => {
    expect(contrast(token("ink-soft"), token("paper"))).toBeGreaterThanOrEqual(3);
    expect(contrast(token("blue"), token("paper"))).toBeGreaterThanOrEqual(3); // :focus-visible outline
  });

  it("never uses --muted for text (1.9:1: borders and decoration only)", () => {
    expect(contrast(token("ink-faint"), token("paper"))).toBeLessThan(3);
    const textUses = [...css.matchAll(/(?<![-\w])color:\s*var\(--muted\)/g)];
    expect(textUses).toHaveLength(0);
  });
});

// ------------------------------------------------------------------ the chart's text alternative
const segments = [0, 4, 8].map((t, i) => ({ start: t, end: t + 4, fake_probability: [0.2, 0.9, 0.5][i] }));

describe("SegmentChart", () => {
  it("names the chart with its range and lists every point in a table", () => {
    render(<SegmentChart segments={segments} mediaType="audio" />);
    const img = screen.getByRole("img");
    expect(img.getAttribute("aria-label")).toBe(chartSummary(segments, "audio"));
    expect(img.getAttribute("aria-label")).toContain("Highest 90 percent at 4.0 seconds");
    const rows = screen.getByRole("table").querySelectorAll("tbody tr");
    expect(rows).toHaveLength(3);
    expect(rows[1].textContent).toContain("4.0–8.0 s");
    expect(rows[1].textContent).toContain("90%");
    expect(rows[1].textContent).toContain("Manipulated"); // in words, not only colour
  });

  it("summarises an empty chart without throwing", () => {
    expect(chartSummary([], "video")).toBe("No video frames were scored.");
  });
});

// ------------------------------------------------------------------ focus + screen-reader text
function result(): AnalysisResult {
  return {
    analysis_id: "a11y1",
    media_type: "image",
    verdict: "likely_fake",
    fake_probability: 0.9,
    scores: [{ model: "Organika/sdxl-detector", task: "ai_generated_image", fake_probability: 0.9 }],
    segments: [],
    details: { faces_found: 0 },
    processing_ms: 900,
    disclaimer: "Probabilistic estimate.",
    explanation_available: false,
    evidence: [],
    summary: [],
  };
}

describe("ResultCard focus target", () => {
  it("is the verdict heading, described by the scale in words, and the card is not a live region", () => {
    const { container } = render(<ResultCard result={result()} file={null} />);
    const heading = screen.getByRole("heading", { name: "Likely AI-generated or manipulated" });
    expect(heading.getAttribute("tabindex")).toBe("-1");
    expect(heading.hasAttribute("data-result-focus")).toBe(true);
    const described = document.getElementById(heading.getAttribute("aria-describedby") ?? "");
    expect(described?.textContent).toBe(scaleText(0.9));
    expect(described?.textContent).toContain("90 percent");
    expect(container.querySelector("article")?.hasAttribute("aria-live")).toBe(false);
  });

  it("showResult scrolls the card into view (respecting reduced motion) and focuses the heading", () => {
    const { container } = render(<ResultCard result={result()} file={null} />);
    const scroll = vi.fn();
    container.scrollIntoView = scroll; // jsdom has no layout, so no scrollIntoView
    vi.stubGlobal("matchMedia", () => ({ matches: true }) as MediaQueryList);
    showResult(container);
    expect(scroll).toHaveBeenCalledWith({ behavior: "auto", block: "start" });
    expect(document.activeElement?.id).toBe("result-title");
    expect(() => showResult(null)).not.toThrow(); // no result yet: nothing to do
  });
});

// ------------------------------------------------------------------ reduced motion (WCAG 2.3.3)
describe("reduced motion", () => {
  const media = (reduce: boolean) =>
    vi.stubGlobal(
      "matchMedia",
      vi.fn((q: string) => ({ matches: reduce && q.includes("reduce"), media: q }) as MediaQueryList),
    );

  it("scrolls instantly when the user asks for less motion", () => {
    media(true);
    expect(prefersReducedMotion()).toBe(true);
    expect(scrollBehavior()).toBe("auto");
    media(false);
    expect(scrollBehavior()).toBe("smooth");
  });

  it("survives a browser without matchMedia", () => {
    vi.stubGlobal("matchMedia", undefined);
    expect(prefersReducedMotion()).toBe(false);
  });

  it("the stylesheet turns off smooth scrolling and animations under reduce", () => {
    const block = motionCss.slice(motionCss.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(block).toMatch(/scroll-behavior:\s*auto/);
    expect(block).toMatch(/animation:\s*none !important/);
  });
});
