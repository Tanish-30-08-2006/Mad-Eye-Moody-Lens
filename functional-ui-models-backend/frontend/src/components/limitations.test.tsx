import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { MeasuredCard } from "../config/measured.generated";
import { MEASURED } from "../config/measured.generated";
import { MODELS } from "../config/models";
import { Limitations, Measured } from "./Limitations";

afterEach(cleanup);

const pending: MeasuredCard = { card: "docs/model-cards/x.md", benchmark: null, robustnessTested: false, weaknesses: [] };

const measured: MeasuredCard = {
  card: "docs/model-cards/x.md",
  benchmark: {
    dataset: "faces-v1",
    date: "2026-11-21",
    n: 400,
    auc: 0.912,
    eer: 0.137,
    uncertainRate: 0.2,
    falseAlarmRate: 0.05,
    missRate: null,
  },
  robustnessTested: true,
  weaknesses: ["JPEG quality 50: AUC falls from 0.91 to 0.70."],
};

describe("Measured (C4)", () => {
  it("says plainly when a model has not been benchmarked", () => {
    render(<Measured card={pending} />);
    expect(screen.getByText(/Not benchmarked by the team yet/)).toBeTruthy();
  });

  it("shows the measured numbers, missing ones as a dash, and measured weaknesses", () => {
    render(<Measured card={measured} />);
    expect(screen.getByText(/faces-v1 · 2026-11-21 · n = 400/)).toBeTruthy();
    expect(screen.getByText("0.912")).toBeTruthy();
    expect(screen.getByText("13.7%")).toBeTruthy();
    expect(screen.getByText("–")).toBeTruthy(); // missRate null
    expect(screen.getByText(/AUC falls from 0.91 to 0.70/)).toBeTruthy();
    expect(screen.queryByText(/Robustness to recompression not measured/)).toBeNull();
  });

  it("flags untested robustness even when accuracy was measured", () => {
    render(<Measured card={{ ...measured, robustnessTested: false }} />);
    expect(screen.getByText(/Robustness to recompression not measured yet/)).toBeTruthy();
  });
});

describe("Limitations", () => {
  it("has a generated card for every model it lists", () => {
    expect(Object.keys(MEASURED).sort()).toEqual(Object.keys(MODELS).sort());
  });

  it("renders one measured block per model", () => {
    const all = { image: measured, face: pending, audio: pending };
    render(<Limitations byKey={() => undefined} measured={all} />);
    expect(screen.getAllByText(/Not benchmarked by the team yet/)).toHaveLength(2);
    expect(screen.getByText("0.912")).toBeTruthy();
  });
});
