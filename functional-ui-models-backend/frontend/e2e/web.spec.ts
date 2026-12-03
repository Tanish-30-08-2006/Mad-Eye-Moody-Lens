import { readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { expect, Page, test } from "@playwright/test";
import { FIXTURES } from "./global-setup";

/**
 * H1 end to end + accessibility (docs/features/08-quality-security.md), against the stub stack.
 *
 * Stub scores (backend/app/detectors/stub.py): image 0.9, face 0.8, audio 0.2; the video stub
 * draws a sine over the 24 sampled frames. So an image is "Manipulated", a voice clip
 * "Authentic", and the assertions below don't depend on what a model thinks of a test pattern.
 */

/** axe-core: no serious or critical WCAG 2.x A/AA violation on what is on screen now. */
async function expectAccessible(page: Page, include?: string): Promise<void> {
  // Let entrance animations (the result card's 1 s "rise") finish: axe measures contrast with
  // the opacity of the moment. Infinite ones (the scan line) are left running.
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every((a) => a.playState !== "running" || a.effect?.getTiming().iterations === Infinity),
  );
  let axe = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]);
  if (include) axe = axe.include(include);
  const { violations } = await axe.analyze();
  const bad = violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id} (${v.impact}): ${v.help}\n  ${v.nodes.map((n) => n.target.join(" ")).join("\n  ")}`);
  expect(bad, bad.join("\n")).toEqual([]);
}

async function analyse(page: Page, type: "Image" | "Audio" | "Video", file: string): Promise<void> {
  await page.getByRole("tab", { name: type }).click();
  await page.locator('#analyser-panel input[type="file"]').setInputFiles(`${FIXTURES}${file}`);
  await page.getByRole("button", { name: "Analyse", exact: true }).click();
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  // The hero reads /models (worker heartbeats); the stub worker is up before the run starts.
  await expect(page.getByRole("heading", { name: "Check a file." })).toBeVisible();
});

test("@phone home page: accessible, no horizontal scroll", async ({ page }) => {
  await expectAccessible(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("image: upload, verdict, evidence summary, heatmap and forensic layers", async ({ page }) => {
  await analyse(page, "Image", "image.png");

  const result = page.locator("article.result");
  await expect(result.getByRole("heading", { name: "Likely AI-generated or manipulated" })).toBeVisible();
  await expect(result.locator(".big-num")).toContainText("90");
  await expect(result.getByText("Result · Image · image.png")).toBeVisible();

  // B3: ordered plain-language statements.
  const why = result.getByLabel(/Why this verdict/);
  await expect(why).toBeVisible();
  await expect(why.locator("li").first()).toBeVisible();

  // Grad-CAM (face model) drawn from attention values over the local file.
  await expect(result.getByRole("img", { name: /Attention map for face 1/ })).toBeVisible();

  // F2 / A3: a forensic layer drawn on a canvas, with real pixels in it.
  const layer = result.locator(".layers__figure canvas").first();
  await expect(layer).toBeVisible();
  const painted = await layer.evaluate((c: HTMLCanvasElement) => {
    const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
    return n / (c.width * c.height);
  });
  expect(painted).toBeGreaterThan(0.5);

  await expectAccessible(page, "article.result");
});

test("F2 magnifier: pointer and keyboard", async ({ page }) => {
  await analyse(page, "Image", "image.png");
  const result = page.locator("article.result");
  await result.getByLabel("Magnifier").check();

  const group = result.getByRole("group", { name: /Magnifier/ });
  const canvas = group.locator("canvas").first();
  const position = await canvas.evaluate(node => ({ x: node.clientWidth / 4, y: node.clientHeight / 2 }));
  await canvas.hover({ position });
  const loupe = result.locator("canvas.magnify__loupe");
  await expect(loupe).toHaveAttribute("aria-label", /25% from the left, 50% from the top/);

  // The loupe shows real pixels copied from the layer canvas.
  await expect
    .poll(() =>
      loupe.evaluate((c: HTMLCanvasElement) => {
        const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
        return d.some((v, i) => i % 4 === 3 && v > 0);
      }),
    )
    .toBe(true);

  await group.focus();
  await page.keyboard.press("Shift+ArrowRight");
  await expect(loupe).toHaveAttribute("aria-label", /45% from the left/);
  await page.keyboard.press("Escape");
  await expect(loupe).toHaveCount(0);
});

test("a file that is not an image gets the server's plain-language 415 message", async ({ page }) => {
  await analyse(page, "Image", "not-an-image.png");
  const alert = page.locator("#analyser-panel [role=alert]");
  await expect(alert).toContainText("Could not analyse");
  await expect(alert).toContainText("Unsupported image format.");
  await expect(page.locator("article.result")).toHaveCount(0);
});

test("audio: voice model per window, waveform and score lane", async ({ page }) => {
  await analyse(page, "Audio", "audio.wav");
  const result = page.locator("article.result");
  await expect(result.getByRole("heading", { name: "Likely authentic" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Audio Forensics Workbench" })).toBeVisible();
  await expect(page.getByLabel("Minimum and maximum amplitude over time")).toBeVisible();
  await expect(page.getByLabel("Frequency magnitude from 0 to 8 kHz over time")).toBeVisible();
  await expect(page.getByText("Original detector scores", { exact: true })).toBeVisible();
  await expectAccessible(page, ".audio-workbench");
  await expectAccessible(page, "article.result");
});

test("video: 202, live progress, then frame strip that seeks the local video", async ({ page }) => {
  test.setTimeout(120_000);
  await analyse(page, "Video", "video.mp4");
  // The job path (202 + polling/SSE) shows a status line before the result.
  await expect(page.locator(".analyser-status")).toBeVisible();

  const result = page.locator("article.result");
  await expect(result).toBeVisible({ timeout: 90_000 });
  await expect(result.getByText("Result · Video · video.mp4")).toBeVisible();

  const marks = result.locator(".vev button");
  await expect(marks).toHaveCount(24);
  const video = result.locator(".vev video");
  await marks.nth(12).click();
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeGreaterThan(0.5);
  await expectAccessible(page, "article.result");
});

test("history keeps the result (not the file) across a reload", async ({ page }) => {
  await analyse(page, "Image", "image.png");
  await expect(page.locator("article.result")).toBeVisible();

  const entry = page.getByRole("button", { name: /Open result for image\.png/ });
  await expect(entry).toBeVisible();
  await page.reload();
  await expect(entry).toBeVisible();

  await entry.click();
  const result = page.locator("article.result");
  await expect(result.getByRole("heading", { name: "Likely AI-generated or manipulated" })).toBeVisible();
  // Re-opened from history there is no local file: maps are drawn on their own.
  await expect(result.getByText(/The original file is not kept/).first()).toBeVisible();
  await expectAccessible(page, "#history");
});

test("F4: a new result takes focus, is announced once, and its chart has a table", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await analyse(page, "Audio", "audio.wav");

  const result = page.locator("article.result");
  const heading = result.getByRole("heading", { name: "Likely authentic" });
  await expect(heading).toBeFocused(); // keyboard and screen-reader users land on the verdict
  await expect(heading).toHaveAccessibleDescription(/20 percent/);
  await expect(page.getByRole("status").filter({ hasText: "Analysis finished" })).toHaveText(
    "Analysis finished: Likely authentic, 20 percent.",
  );
  await expect(result).not.toHaveAttribute("aria-live"); // the card itself is not re-announced

  // Main's audio workbench owns the interactive timeline. Its interval list is the text alternative.
  await page.getByText("Read original detector intervals", { exact: true }).click();
  const intervals = page.locator(".audio-workbench details[open] .audio-workbench__windows li");
  await expect(intervals).toHaveCount(2);
  await expect(intervals.first()).toContainText("20.0%");
  await expectAccessible(page, "article.result");
});

test("external results survive reload and remain distinguishable from native checks of the same image", async ({ page }) => {
  await page.evaluate(() => {
    sessionStorage.setItem("mml-external-provider-session", JSON.stringify({
      name: "Fixture provider", endpoint: "https://fixture.example.test/scan", authType: "none",
    }));
    localStorage.removeItem("mml-external-migrated-v2");
  });
  await page.route("https://fixture.example.test/scan", route => route.fulfill({ json: {
    isAI: false, confidence: 0.95, model: "test-model", unrecognizedField: "raw-fixture-secret",
  } }));
  await page.reload();
  await analyse(page, "Image", "image.png");
  const native = page.getByRole("button", { name: /Open result for image.png Native detector/ });
  const external = page.getByRole("button", { name: /Open result for image.png Fixture provider/ });
  await expect(native).toContainText("90%");
  const providerId = await page.getByLabel("Image detection model").locator("option").filter({ hasText: "Fixture provider" }).getAttribute("value");
  await page.getByLabel("Image detection model").selectOption(providerId!);
  await page.getByRole("button", { name: "Analyse with Fixture provider" }).click();
  await expect(external).toContainText("95%");
  await page.reload();
  await external.click();
  await expect(page.locator('article[aria-labelledby="external-result-title"]')).toContainText("Fixture provider");
  await expect(page.locator('article[aria-labelledby="external-result-title"]')).toContainText("95%");
  await native.click();
  await expect(page.locator("article.result .big-num")).toContainText("90");
  await expect(page.locator('article[aria-labelledby="external-result-title"]')).toHaveCount(0);
  const boxes = page.getByRole("checkbox", { name: "Compare image.png" });
  await boxes.nth(0).check();
  await boxes.nth(1).check();
  const compared = page.getByRole("region", { name: "Comparison of two results" });
  await expect(compared).toContainText("Yes (same SHA-256)");
  await expect(compared).toContainText("Fixture provider");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const path = await (await download).path();
  const text = await readFile(path!, "utf8");
  expect(JSON.parse(text).entries).toHaveLength(2);
  expect(text).not.toContain("private-fixture");
  expect(text).not.toContain("raw-fixture-secret");
  await page.getByLabel(/Private mode/).check();
  await page.locator('#analyser-panel input[type="file"]').setInputFiles(`${FIXTURES}image.png`);
  await page.getByRole("button", { name: "Analyse with Fixture provider" }).click();
  await expect(page.locator('article[aria-labelledby="external-result-title"]')).toBeVisible();
  await expect(page.locator("#history .history__row")).toHaveCount(2);
});

test("@phone current-main history migrates with provider video evidence and fits the screen", async ({ page }) => {
  await page.evaluate(() => {
    const at = new Date().toISOString();
    localStorage.setItem("mml-history", JSON.stringify([{
      kind: "external", fileName: "interview.mp4", at, externalResult: {
        id: "external-video", profileId: "video-profile", modality: "video", providerName: "Saved provider",
        endpoint: "https://user:private-fixture@api.example.test/check?token=private-fixture", model: "video-model",
        verdict: "likely_ai", confidence: 0.95, aiProbability: 0.95, isAI: true,
        similarity: null, explanation: "Frame evidence", processingMs: 25, analyzedAt: at,
        videoAnalysisMode: "extracted_frames", frameBreakdown: [
          { timestamp: 1, isAI: true, confidence: 0.95, verdict: "likely_ai" },
        ], rawResponse: { sensitive: "raw-fixture-secret" },
      },
    }]));
  });
  await page.reload();
  const row = page.getByRole("button", { name: /Open result for interview.mp4/ });
  await expect(row).toContainText("Saved provider");
  await expect(row).toContainText("95%");
  await page.locator("#history").getByRole("combobox", { name: "Type", exact: true }).selectOption("video");
  await expect(row).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("mml-history"))).toBeNull();
  await page.reload();
  await row.click();
  await expect(page.locator('article[aria-labelledby="external-result-title"]')).toContainText("95%");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await expectAccessible(page, "#history");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const text = await readFile((await (await download).path())!, "utf8");
  const entry = JSON.parse(text).entries[0];
  expect(entry.external.modality).toBe("video");
  expect(entry.external.frameBreakdown).toHaveLength(1);
  expect(text).not.toContain("private-fixture");
  expect(text).not.toContain("raw-fixture-secret");
});

for (const pending of ["upload", "job stream"] as const) {
  test(`opening history ignores a late ${pending} response`, async ({ page }) => {
    await analyse(page, "Image", "image.png");
    const saved = page.getByRole("button", { name: /Open result for image.png/ });
    await expect(saved).toBeVisible();
    // Hold an actual backend response so each race is exercised deterministically.
    let release!: () => void;
    let intercepted!: () => void;
    let delivered!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    const waiting = new Promise<void>(resolve => { intercepted = resolve; });
    const finished = new Promise<void>(resolve => { delivered = resolve; });
    const pattern = pending === "upload" ? "**/api/v1/analyze/video" : "**/api/v1/jobs/*/events";
    await page.route(pattern, async route => {
      const response = await route.fetch();
      intercepted();
      await held;
      await route.fulfill({ response }).catch(() => {}); // selecting history can close the stream
      delivered();
    });
    await analyse(page, "Video", "video.mp4");
    await waiting;
    await expect(page.locator(".analyser-status")).toBeVisible();
    await saved.click();
    release();
    await finished;
    await expect(page.locator("article.result")).toContainText("Result · Image · image.png");
    await expect(page.locator(".analyser-status")).toHaveCount(0);
    await page.getByRole("tab", { name: "Image", exact: true }).click();
    await expect(page.locator("article.result")).toContainText("Result · Image · image.png");
  });
}
