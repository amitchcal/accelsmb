import { defineConfig, devices } from "@playwright/test";
// Runs the real production build against a fresh throwaway database in .data-e2e-0.
// E2E_SLOT gives each run its own ports, database and log, so several can run side by side.
const slot = Number(process.env.E2E_SLOT || 0);
export default defineConfig({
  testDir: "e2e", outputDir: `test-results/${slot}`, timeout: 30_000, workers: 1, reporter: "list",
  use: { baseURL: `http://localhost:${3100 + slot}`, trace: "off", screenshot: "only-on-failure", ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}) },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } },
    { name: "android", use: { ...devices["Pixel 7"] } },
    { name: "iphone", use: { ...devices["iPhone 15"], ...(process.env.PW_WEBKIT ? { channel: undefined } : { browserName: "chromium" }) } }, // PW_WEBKIT=1 uses Safari's engine once `npx playwright install webkit` has run
  ],
  webServer: [
    { command: "node e2e/server.mjs", url: `http://localhost:${3100 + slot}/api/v1/ready`, timeout: 120_000, reuseExistingServer: false },
    { command: "node e2e/mobile-preview.mjs", url: `http://localhost:${3200 + slot}/`, timeout: 20_000, reuseExistingServer: false },
  ],
});
