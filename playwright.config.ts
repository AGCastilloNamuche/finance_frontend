import { defineConfig, devices } from "@playwright/test";

const devPort = process.env.PLAYWRIGHT_DEV_PORT || "5173";
const devOrigin = `http://127.0.0.1:${devPort}`;

export default defineConfig({
  testDir: "./tests/e2e",
  use: {
    baseURL: devOrigin,
    trace: "on-first-retry",
  },
  webServer: {
    command: `pnpm dev --host 127.0.0.1 --port ${devPort} --strictPort`,
    url: `${devOrigin}/login`,
    reuseExistingServer: true,
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
});
