import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useJobPolling } from "./useJobPolling";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("never exposes a finished job during the first render of a different job", () => {
  let stream: EventTarget;
  vi.stubGlobal("EventSource", class extends EventTarget {
    constructor() { super(); stream = this; }
    close() {}
  });
  const observed: (string | undefined)[] = [];
  const { rerender } = renderHook(({ id }) => {
    const job = useJobPolling(id);
    observed.push(job?.job_id);
  }, { initialProps: { id: "first" } });
  act(() => { stream.dispatchEvent(new MessageEvent("done", {
    data: JSON.stringify({ job_id: "first", status: "done", progress: 1 }),
  })); });
  expect(observed).toContain("first");
  observed.length = 0;
  rerender({ id: "second" });
  expect(observed).not.toContain("first");
});
