import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Analyser } from "../components/Analyser";
import { kindOf, takeShared } from "./share";

afterEach(cleanup);

describe("page side of the share target", () => {
  it("maps files to tabs by type, then extension", () => {
    expect(kindOf(new File(["x"], "a.bin", { type: "video/mp4" }))).toBe("video");
    expect(kindOf(new File(["x"], "voice.M4A"))).toBe("audio");
    expect(kindOf(new File(["x"], "photo.webp"))).toBe("image");
    expect(kindOf(new File(["x"], "notes.pdf", { type: "application/pdf" }))).toBeNull();
  });

  it("hands the file over once and cleans the address bar", async () => {
    const file = new File(["jpegbytes"], "holiday pic.jpg", { type: "image/jpeg" });
    const port1 = { close: vi.fn(), onmessage: null as null | ((event: { data: File }) => void) };
    const port2 = {};
    vi.stubGlobal("MessageChannel", class { port1 = port1; port2 = port2; });
    const postMessage = vi.fn(() => port1.onmessage?.({ data: file }));
    vi.stubGlobal("navigator", { serviceWorker: { controller: { postMessage } } });
    window.history.replaceState(null, "", "/?shared=00000000-0000-4000-8000-000000000001&x=2#analyse");
    const out = await takeShared();
    expect(out && "file" in out && out.file.name).toBe("holiday pic.jpg");
    expect(out && "file" in out && out.file.type).toBe("image/jpeg");
    expect(window.location.search).toBe("?x=2");
    expect(window.location.hash).toBe("#analyse");
    expect(postMessage).toHaveBeenCalledWith({ type: "take-share", ticket: "00000000-0000-4000-8000-000000000001" }, [port2]);
    expect(port1.close).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("explains every failed share in plain words, and ignores normal visits", async () => {
    window.history.replaceState(null, "", "/");
    expect(await takeShared()).toBeNull();
    for (const [state, words] of [["too-large", "100 MB"], ["unsupported", "opened in this browser"], ["none", "Nothing"], ["???", "couldn't be read"]]) {
      window.history.replaceState(null, "", `/?shared=${state}`);
      const out = await takeShared();
      expect(out && "error" in out && out.error).toContain(words);
    }
    window.history.replaceState(null, "", "/?shared=00000000-0000-4000-8000-000000000001"); // flag set but nothing parked
    const out = await takeShared();
    expect(out && "error" in out).toBe(true);
  });

  it("preselects a shared file on its tab without submitting it", async () => {
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn(() => "blob:preview"), revokeObjectURL: vi.fn() }));
    const onSubmit = vi.fn();
    const clip = new File([new Uint8Array(2048)], "voice-note.ogg", { type: "audio/ogg" });
    render(<Analyser phase={{ stage: "idle" }} error={null} byKey={() => undefined} onSubmit={onSubmit} onZeroTrueSubmit={vi.fn()} sharedFile={clip} />);
    expect(await screen.findByText("voice-note.ogg")).toBeTruthy();
    expect(screen.getByRole("tab", { selected: true }).textContent).toMatch(/audio/i);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("refuses a shared file the app can't analyse", async () => {
    const pdf = new File(["x"], "report.pdf", { type: "application/pdf" });
    render(<Analyser phase={{ stage: "idle" }} error={null} byKey={() => undefined} onSubmit={vi.fn()} onZeroTrueSubmit={vi.fn()} sharedFile={pdf} />);
    await waitFor(() => expect(document.body.textContent).toContain("That file type can't be analysed"));
  });
});
