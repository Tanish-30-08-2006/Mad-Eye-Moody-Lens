import { cleanup, render } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useObjectUrl } from "./useObjectUrl";

afterEach(cleanup);

function Probe({ file, onUrl }: { file: File | null; onUrl: (u: string | null) => void }) {
  const url = useObjectUrl(file);
  onUrl(url);
  return null;
}

describe("useObjectUrl", () => {
  it("never hands out a revoked URL under StrictMode (round 5 bug)", () => {
    let n = 0;
    const revoked = new Set<string>();
    // jsdom has no object URLs: define stubs that record what is still alive.
    URL.createObjectURL = vi.fn(() => `blob:test/${++n}`);
    URL.revokeObjectURL = vi.fn((u: string) => void revoked.add(u));
    let last: string | null = null;
    const file = new File(["x"], "a.wav");
    const { unmount } = render(
      <StrictMode>
        <Probe file={file} onUrl={(u) => (last = u)} />
      </StrictMode>,
    );
    expect(last).toMatch(/^blob:test\//);
    expect(revoked.has(last!)).toBe(false); // the URL in use is alive
    unmount();
    expect(revoked.has(last!)).toBe(true); // and released when the viewer goes away
  });

  it("gives null without a file", () => {
    let last: string | null = "unset";
    render(<Probe file={null} onUrl={(u) => (last = u)} />);
    expect(last).toBeNull();
  });
});
