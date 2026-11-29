import { existsSync } from "node:fs";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";
import { mockServer, PORT } from "./tools/mock-server.js";

// The published page may only load its own script and stylesheet, and talk to HTTPS servers (or to
// this device, for a relay running beside the browser). It submits no form. Added to the built page
// only: the dev server injects inline styles for hot reload.
const LOOPBACK = "http://localhost:* http://127.0.0.1:*";
const CSP = [
  "default-src 'none'",
  "img-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  `connect-src https: ${LOOPBACK}`,
  // Audio comes from a relay or an Invidious server, or from a file the person picks (blob:).
  `media-src 'self' https: blob: ${LOOPBACK}`,
  "form-action 'none'",
  "base-uri 'none'",
  "object-src 'none'",
  // Nothing may reach an HTML sink as a plain string. Svelte makes its templates through its own policy.
  "require-trusted-types-for 'script'",
  "trusted-types svelte-trusted-html ypod-worker",
].join("; ");

function contentSecurityPolicy() {
  return {
    name: "ypod-csp",
    apply: "build",
    transformIndexHtml: {
      order: "pre",
      handler: () => [
        {
          tag: "meta",
          attrs: { "http-equiv": "Content-Security-Policy", content: CSP },
          injectTo: "head-prepend",
        },
      ],
    },
  };
}

export default defineConfig({
  // Relative URLs, so the page works under any path (GitHub Pages serves it at /ypod/).
  base: "./",
  plugins: [svelte(), mockServer(), contentSecurityPolicy()],
  define: {
    // The Apple Shortcut is signed on a Mac and committed; the page offers it only when it is there.
    __SHORTCUT__: JSON.stringify(
      existsSync(new URL("./public/Play in ypod.shortcut", import.meta.url)),
    ),
  },
  build: {
    // No data: URIs (the CSP forbids them) and no inline polyfill.
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
  },
  server: { port: PORT, strictPort: true, host: process.env.HOST ?? "localhost" },
  preview: { port: PORT, strictPort: true, host: process.env.HOST ?? "localhost" },
  test: { include: ["src/**/*.test.js", "tools/**/*.test.js"] },
});
