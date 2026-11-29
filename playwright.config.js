import { defineConfig } from "@playwright/test";

// End-to-end tests drive the real page in Chromium against the mock world (tools/mock-server.js):
// a relay, a healthy and a broken Invidious server, and a plain web page, on the ports after the
// page's own. Each project has its own set of servers.
//
//   normal  the dev server, with a short delay on every request so loading states are visible
//   built   the production build under its Content Security Policy: the page works and the browser
//           blocks nothing
const BASE_PORT = Number(process.env.E2E_PORT ?? 8461);

const servers = {
  normal: { port: BASE_PORT, delay: 150, command: "npm run dev" },
  built: { port: BASE_PORT + 10, delay: 0, command: "npm run build && npm run preview" },
};

export default defineConfig({
  testDir: "e2e",
  // The mock keeps its state (request counts, failures) per server, so tests run one at a time.
  workers: 1,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  timeout: 30000,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  outputDir: "test-results",
  use: {
    viewport: { width: 390, height: 800 },
    launchOptions: {
      executablePath: process.env.CHROMIUM_PATH || undefined,
      args: ["--autoplay-policy=no-user-gesture-required"],
    },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: Object.entries(servers).map(([name, { port }]) => ({
    name,
    testDir: `e2e/${name}`,
    use: { baseURL: `http://localhost:${port}` },
  })),
  webServer: Object.values(servers).map(({ port, delay, command }) => ({
    command,
    url: `http://localhost:${port}/manifest.webmanifest`,
    env: { PORT: String(port), DELAY_MS: String(delay) },
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
  })),
});
