import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// H1 (docs/features/08-quality-security.md): frontend unit + component tests.
// Kept separate from vite.config.ts so the dev server and production build are unchanged.
export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}", "tests/**/*.ui.test.tsx"],
    restoreMocks: true,
    setupFiles: ["src/test-setup.ts"],
    testTimeout: 15000,
  },
});
