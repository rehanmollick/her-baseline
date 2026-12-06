import { defineConfig } from "@playwright/test";

// End-to-end walk of the demo, against a production build on :3100 (reused if already running).
// The dev server recompiles routes and hot-reloads open pages mid-test, which made clicks flaky.
// BASE_URL points the suite elsewhere (e.g. the deployed site). No video.
export default defineConfig({
  testDir: "./e2e",
  timeout: 120_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  outputDir: "../qa/video/raw",
  use: {
    baseURL: process.env.BASE_URL || "http://localhost:3100",
    viewport: { width: 1440, height: 900 },
    video: "off",
    actionTimeout: 15_000,
  },
  webServer: {
    // its own database and simulator state, so tests never touch the working data
    command: "rm -f ../data/test.db* ../data/sim/test-state.json; NEXT_DIST_DIR=.next-prod npx next build && HB_DB_PATH=../data/test.db HB_SIM_STATE=../data/sim/test-state.json HB_SYNC_HOURS=0 HB_NTFY_URL=http://127.0.0.1:3199 PORT=3100 NEXT_DIST_DIR=.next-prod npx next start -p 3100",
    url: "http://localhost:3100/",
    reuseExistingServer: true,
    timeout: 400_000,
  },
});
