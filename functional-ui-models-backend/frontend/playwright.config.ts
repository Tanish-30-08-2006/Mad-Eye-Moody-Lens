import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * H1 end-to-end layer (docs/features/08-quality-security.md): the real web app against a real
 * stub stack (Redis + Celery worker + API with stub detectors, backend/scripts/stub_stack.py).
 *
 * Ports are not the dev ones (8000 / 5173), so a run never talks to a stack you have open.
 * The app is the production build served by `vite preview`, which keeps the /api proxy
 * (MML_API_PROXY), so the browser sees the same relative /api/v1 paths as behind nginx.
 *
 *   npm run e2e                      # local: uses backend/.venv if it exists
 *   MML_PYTHON=python npm run e2e    # CI: the job's Python
 */

const API_PORT = Number(process.env.MML_E2E_API_PORT ?? 8765);
const WEB_PORT = Number(process.env.MML_E2E_WEB_PORT ?? 5180);
const backend = fileURLToPath(new URL("../backend/", import.meta.url));
const venvPython = `${backend}.venv/bin/python`;
const python = process.env.MML_PYTHON ?? (existsSync(venvPython) ? venvPython : "python3");

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  // One stub worker processes one task at a time (as on the laptop); parallel files would only
  // queue behind each other and make the video timing flaky.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    // The layout must work at phone width (no horizontal scroll); one smoke spec runs here.
    { name: "phone", use: { ...devices["Pixel 7"] }, grep: /@phone/ },
  ],
  webServer: [
    {
      command: `"${python}" -m scripts.stub_stack --port ${API_PORT} --quiet`,
      cwd: backend,
      url: `http://127.0.0.1:${API_PORT}/api/v1/ready`,
      timeout: 120_000,
      reuseExistingServer: false,
      stdout: "pipe",
      gracefulShutdown: { signal: "SIGTERM", timeout: 15_000 },
    },
    {
      command: `npx vite build --logLevel warn && npx vite preview --host 127.0.0.1 --port ${WEB_PORT} --strictPort`,
      // VITE_API_URL="" = relative /api paths, as the Docker image builds it (frontend/Dockerfile).
      env: { MML_API_PROXY: `http://127.0.0.1:${API_PORT}`, VITE_API_URL: "" },
      url: `http://127.0.0.1:${WEB_PORT}`,
      timeout: 120_000,
      reuseExistingServer: false,
    },
  ],
});
