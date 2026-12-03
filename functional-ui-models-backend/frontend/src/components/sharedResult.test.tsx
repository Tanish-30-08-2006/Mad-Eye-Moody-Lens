import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SharedResult } from "./SharedResult";

afterEach(cleanup);

const RESULT = {
  analysis_id: "a".repeat(32),
  media_type: "image",
  verdict: "likely_fake",
  fake_probability: 0.91,
  scores: [{ model: "Organika/sdxl-detector", task: "ai_generated_image", fake_probability: 0.91 }],
  segments: [],
  details: { faces_found: 0 },
  processing_ms: 900,
  disclaimer: "Probabilistic estimate.",
  explanation_available: false,
  evidence: [],
  summary: [],
};

describe("#/result/<id> (G3 Full report)", () => {
  beforeEach(() => {
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn(() => "blob:x"), revokeObjectURL: vi.fn() }));
  });

  it("shows a stored result", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(RESULT), { status: 200 })));
    render(<SharedResult id={"a".repeat(32)} />);
    expect((await screen.findAllByText(/91/)).length).toBeGreaterThan(0);
    expect(String(vi.mocked(fetch).mock.calls[0][0])).toContain(`/api/v1/analyses/${"a".repeat(32)}`);
  });

  it("explains an expired result", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "Analysis not found." }), { status: 404 })));
    render(<SharedResult id={"b".repeat(32)} />);
    expect((await screen.findByRole("alert")).textContent).toContain("kept for 7 days");
  });
});
