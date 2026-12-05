import { defineConfig } from "@playwright/test";

// End-to-end walk of the demo. Uses a server already running on :3000 if there is one,
// otherwise starts the dev server. Video of every test goes to ../qa/video.
export default defineConfig({
  testDir: "./e2e",
  timeout: 120_000,
  fullyParallel: false,
  workers: 1,
  retries: 1,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  outputDir: "../qa/video/raw",
  use: {
    baseURL: process.env.BASE_URL || "http://localhost:3000",
    viewport: { width: 1440, height: 900 },
    video: { mode: "on", size: { width: 1440, height: 900 } },
    actionTimeout: 15_000,
  },
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000/ward",
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
