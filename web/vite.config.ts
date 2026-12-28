import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const API = "http://127.0.0.1:8000";
const SITE = process.env.VERCEL_PROJECT_PRODUCTION_URL;

const read = (path: string) => readFileSync(new URL(`public/models/${path}`, import.meta.url));
const network = read("tricks.onnx");
const speech = read("speech/polish.tar.gz");
const models = {
  version: createHash("sha256").update(network).digest("hex").slice(0, 10),
  megabytes: Math.floor((network.length + speech.length) / 1e6),
};

const skipWhenStopped = () => fetch(`${API}/api/health`).then(() => undefined, () => false as const);

export default defineConfig({
  plugins: [
    react(),
    {
      name: "site-address",
      transformIndexHtml: (html) => html.replaceAll("%SITE%", SITE ? `https://${SITE}` : ""),
    },
  ],
  define: { MODELS: JSON.stringify(models) },
  build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 6000 },
  server: { port: 5180, strictPort: true, proxy: { "/api": { target: API, bypass: skipWhenStopped } } },
  preview: { port: 5180, strictPort: true },
  optimizeDeps: { include: ["vosk-browser"], exclude: ["onnxruntime-web"] },
});
