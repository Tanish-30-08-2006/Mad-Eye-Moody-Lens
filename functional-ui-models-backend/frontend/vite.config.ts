import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/**
 * F3: ONNX Runtime Web's WebAssembly, served from this site at /ort/ (dev) and emitted into the
 * build (prod). Transformers.js would otherwise fetch it from cdn.jsdelivr.net, which the CSP
 * forbids and which would contradict "nothing leaves your device". the WebAssembly runtime, fetched only by
 * people who opt in to on-device checks.
 */
const ORT_FILES = ["ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"];
const ORT_DIR = resolve(__dirname, "node_modules/onnxruntime-web/dist");

function onnxRuntimeWasm(): Plugin {
  return {
    name: "mml-ort-wasm",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const file = req.url?.startsWith("/ort/") ? req.url.slice(5).split("?")[0] : null;
        if (!file || !ORT_FILES.includes(file)) return next();
        res.setHeader("Content-Type", file.endsWith(".wasm") ? "application/wasm" : "text/javascript");
        res.end(readFileSync(resolve(ORT_DIR, file)));
      });
    },
    generateBundle() {
      for (const file of ORT_FILES) {
        this.emitFile({ type: "asset", fileName: `ort/${file}`, source: readFileSync(resolve(ORT_DIR, file)) });
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), onnxRuntimeWasm()],
  server: {
    port: 5173,
    // Local dev mirrors production: the browser calls relative /api/v1/... paths
    // and Vite forwards them to the FastAPI process, as nginx does in Docker.
    // MML_API_PROXY lets the Playwright run (e2e/) point at its own stub stack, so it never
    // talks to a dev API you have open on :8000. `vite preview` reuses this proxy.
    proxy: {
      "/api": { target: process.env.MML_API_PROXY || "http://localhost:8000", changeOrigin: false },
    },
  },
});
