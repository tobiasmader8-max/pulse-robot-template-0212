import path from "path";
import react from "@vitejs/plugin-react-swc";
import type { Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

/** Nur im Build: die App darf ausschließlich mit den genannten Datenbanken und KI-Anbietern sprechen. */
const csp: Plugin = {
  name: "csp",
  apply: "build",
  transformIndexHtml: () => [
    {
      tag: "meta",
      injectTo: "head-prepend",
      attrs: {
        "http-equiv": "Content-Security-Policy",
        content: [
          "default-src 'self'",
          "script-src 'self' 'wasm-unsafe-eval'",
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob: https://images.openfoodfacts.org",
          "font-src 'self' data:",
          "media-src 'self' blob:",
          "connect-src 'self' https://world.openfoodfacts.org https://search.openfoodfacts.org https://api.nal.usda.gov https://generativelanguage.googleapis.com https://api.groq.com https://openrouter.ai https://api.openai.com https://api.anthropic.com https://training-bruecke.netlify.app",
          "object-src 'none'",
          "base-uri 'none'",
          "form-action 'none'",
        ].join("; "),
      },
    },
  ],
};

export default defineConfig({
  base: "/pulse-robot-template-0212/",
  server: { host: "::", port: 8080 },
  plugins: [
    react(),
    csp,
    VitePWA({
      registerType: "prompt",
      includeAssets: ["apple-touch-icon.png", "favicon.svg"],
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2,wasm,json}"],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
      },
      manifest: {
        name: "Tagwaage",
        short_name: "Tagwaage",
        description: "Kalorien und Nährwerte erfassen",
        lang: "de",
        display: "standalone",
        orientation: "portrait",
        background_color: "#fafafa",
        theme_color: "#fafafa",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
    }),
  ],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  test: { include: ["src/**/*.test.ts"] },
});
