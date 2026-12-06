// Runs docs/demo-path.md end to end in the /presenter split view and screenshots every beat.
//   BASE_URL=http://localhost:3000 node scripts/demo-check.mjs [outdir]
// Fails loudly (non-zero exit) at the first step that does not show what the path promises.
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const OUT = path.resolve(process.argv[2] || "../qa/screens/demo-check");
fs.mkdirSync(OUT, { recursive: true });
const t0 = Date.now();
const log = (m) => console.log(`${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s  ${m}`);

const browser = await chromium.launch();
const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 1920, height: 1080 } });
const page = await ctx.newPage();
const phone = page.frameLocator('iframe[title="Her app"]');
const care = page.frameLocator('iframe[title="Care console"]');
let n = 0;
const shot = async (name) => page.screenshot({ path: path.join(OUT, `${String(++n).padStart(2, "0")}-${name}.png`) });
const idle = () => page.getByTestId("sim-reset").and(page.locator(":enabled")).waitFor({ timeout: 120_000 });
const T = { timeout: 20_000 };

try {
  // ---- setup: sign in as Jordan Lee, Reset demo
  await page.goto("/care/signin");
  await page.getByText("Jordan Lee").first().click();
  await page.waitForURL((u) => u.pathname === "/care", T);
  await page.goto("/presenter");
  await phone.getByTestId("today").waitFor({ timeout: 60_000 });
  await page.getByTestId("sim-reset").click();
  await page.waitForTimeout(500);
  await idle();
  await page.reload();
  await phone.getByTestId("today").waitFor({ timeout: 60_000 });
  await care.getByTestId("tier-summary").waitFor(T);
  if ((await phone.getByTestId("today").getAttribute("data-mode")) !== "baseline") throw new Error("Priya is not on her baseline after reset");
  await phone.getByTestId("baseline-week").waitFor(T);
  log("reset: Priya on her baseline, calm home");
  await shot("priya-calm");

  // ---- (a) Priya, mastitis
  await page.getByTestId("advance-S-01").click();
  await idle();
  if (await care.locator('[data-patient="S-01"]').count()) throw new Error("night 1 already put Priya on the worklist");
  log("night 1: nothing");
  await page.getByTestId("inject-S-01").click();
  await idle();
  await page.getByTestId("advance-S-01").click();
  await idle();
  const row = care.locator('[data-patient="S-01"]').first();
  await row.waitFor(T);
  if ((await phone.getByTestId("today").getAttribute("data-mode")) !== "baseline") throw new Error("her phone spoke on night 2");
  log(`night 2: console row "${(await row.innerText()).replace(/\s+/g, " ").slice(0, 90)}"; phone silent`);
  await row.locator("a").first().click();
  await care.getByTestId("band-saw").waitFor(T);
  await shot("priya-night2-watch");
  await page.getByTestId("advance-S-01").click();
  await idle();
  await phone.getByTestId("checkin-start").waitFor(T);
  await care.locator('[data-testid="band-saw-3"][data-tier="watch"]').waitFor(T);
  log(`night 3: check-in on her phone; band saw: ${(await care.getByTestId("band-saw").innerText()).replace(/\s+/g, " ").slice(0, 200)}`);
  await shot("priya-night3-checkin");
  await phone.getByTestId("checkin-start").click();
  await phone.getByTestId("intro-start").click();
  for (let i = 0; i < 12; i++) {
    await phone.getByTestId("question-text").or(phone.getByTestId("result")).or(phone.getByTestId("temp-skip")).first().waitFor(T);
    if (await phone.getByTestId("result").isVisible()) break;
    if (await phone.getByTestId("temp-skip").isVisible()) {
      await phone.getByTestId("temp-skip").click();
      await phone.getByTestId("temp-skip").waitFor({ state: "detached", timeout: 10_000 }).catch(() => {});
      continue;
    }
    const q = (await phone.getByTestId("question-text").textContent()) ?? "";
    await phone.getByTestId(/breast/i.test(q) && /pain|tender/i.test(q) ? "answer-yes" : "answer-no").click();
    await page.waitForTimeout(350);
  }
  await phone.getByTestId("result").waitFor(T);
  log(`answered: phone outcome ${await phone.getByTestId("result").getAttribute("data-outcome")}`);
  await care.locator('[data-testid="status-pill"][data-tier="call"]').waitFor(T);
  await shot("priya-call");
  const ack = care.locator('[data-testid^="flag-card-"][data-kind="routed"]').first().getByTestId("ack");
  await ack.click({ timeout: 8000 }).catch(() => ack.click({ force: true }));
  await phone.getByTestId("result-done").click();
  await phone.getByTestId("care-message").waitFor(T);
  log("acknowledged: her phone shows the team has seen it");
  await shot("priya-seen");

  // ---- (b) Maya, preeclampsia
  await page.getByTestId("phone-as-S-02").click();
  await phone.getByTestId("today").waitFor(T);
  await page.getByTestId("inject-S-02").click();
  await idle();
  for (let i = 0; i < 3; i++) {
    await page.getByTestId("advance-S-02").click();
    await idle();
  }
  await phone.getByTestId("checkin-start").waitFor(T);
  await care.getByRole("link", { name: /^Worklist/ }).first().click();
  await care.locator('[data-patient="S-02"] a').first().click();
  await care.getByTestId("band-saw").waitFor(T);
  log(`maya night 3: ${(await care.getByTestId("band-saw").innerText()).replace(/\s+/g, " ").slice(0, 160)}`);
  await shot("maya-pulse");
  await phone.getByTestId("checkin-start").click();
  await phone.getByTestId("intro-start").click();
  for (let i = 0; i < 12; i++) {
    await phone.getByTestId("question-text").or(phone.getByTestId("cuff-start")).first().waitFor(T);
    if (await phone.getByTestId("cuff-start").isVisible()) break;
    await phone.getByTestId("answer-no").click();
    await page.waitForTimeout(350);
  }
  await phone.getByTestId("cuff-start").click();
  await phone.getByTestId("cuff-sys").fill("165");
  await phone.getByTestId("cuff-dia").fill("110");
  await phone.getByTestId("cuff-save").click();
  await phone.getByTestId("result").waitFor(T);
  const mo = await phone.getByTestId("result").getAttribute("data-outcome");
  if (mo !== "now") throw new Error(`165/110 gave ${mo}, expected now`);
  await care.locator('[data-testid="status-pill"][data-tier="call"]').waitFor(T);
  log("maya 165/110: Call now on both sides");
  await shot("maya-call");

  // ---- (c) a healthy real band, then R-01
  await care.getByRole("link", { name: /^Patients/ }).first().click();
  await care.getByTestId("patient-R-34").click();
  await care.getByTestId("band-saw").waitFor(T);
  const healthy = await care.locator('[data-testid^="band-saw-"][data-tier="baseline"]').count();
  log(`R-34: ${healthy} of 3 nights on her baseline; tier ${await care.getByTestId("status-pill").first().getAttribute("data-tier")}`);
  await shot("r34-baseline");
  await page.getByTestId("phone-as-R-01").click();
  await phone.getByTestId("today").waitFor(T);
  await phone.getByRole("link", { name: "Trends" }).click();
  await phone.getByTestId("trend-hr").waitFor(T);
  await care.getByRole("link", { name: /^Patients/ }).first().click();
  await care.getByTestId("patient-R-01").click();
  await care.getByTestId("chart-tab-signal").click();
  await care.getByTestId("raw-ppg").waitFor({ timeout: 40_000 });
  log("R-01: Trends on her phone, Signal tab on the console");
  await shot("r01-trends-signal");
  console.log(`OK in ${((Date.now() - t0) / 1000).toFixed(0)} s, screenshots in ${OUT}`);
} catch (e) {
  await shot("FAILED").catch(() => {});
  console.error(`FAILED: ${e.message.split("\n")[0]}`);
  process.exitCode = 1;
} finally {
  await browser.close();
}
