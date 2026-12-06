// node scripts/flow-shots.mjs <outDir>: Maya's blood pressure check-in on her phone, every screen,
// driven through the simulator and the real ingest path.
import { chromium } from "@playwright/test";
const out = process.argv[2] || ".";
const base = process.env.BASE_URL || "http://localhost:3000";
const b = await chromium.launch();
const [vw, vh] = (process.env.VIEWPORT || "390x844").split("x").map(Number);
const ctx = await b.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 2 });
const req = ctx.request;
await req.post(base + "/api/session", { data: { role: "clinician", id: "jlee" } });
await req.post(base + "/api/session", { data: { role: "mother", id: "S-02" } });
const P = (body) => req.post(base + "/api/presenter", { data: body, timeout: 120000 }).then((r) => r.json());
await P({ op: "reset" });
await P({ op: "inject", patient: "S-02", scenario: "preeclampsia" });
for (let i = 0; i < 4; i++) {
  const r = await P({ op: "advance", patient: "S-02" });
  if (r.advanced?.["S-02"]?.last?.level >= 2) break;
}
const page = await ctx.newPage();
const errs = [];
page.on("console", (m) => (m.type() === "error" || m.type() === "warning") && errs.push(m.text().slice(0, 300)));
page.on("pageerror", (e) => errs.push(String(e).slice(0, 300)));
const shot = async (n) => {
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${out}/flow-${n}.png` });
};
await page.goto(base + "/app", { waitUntil: "networkidle" });
await shot("1-today");
await page.click('[data-testid="checkin-start"]');
await shot("2-intro");
await page.click('[data-testid="intro-start"]');
await shot("3-question");
let first = true;
while (await page.locator('[data-testid="answer-no"]').isEnabled({ timeout: 2000 }).catch(() => false)) {
  await page.click(first ? '[data-testid="answer-yes"]' : '[data-testid="answer-no"]');
  first = false;
  await page.waitForTimeout(150);
}
await shot("4-after-answers");
if (await page.locator('[data-testid="cuff-start"]').isVisible().catch(() => false)) {
  await shot("4b-rest");
  await page.click('[data-testid="cuff-start"]');
  await page.fill('[data-testid="cuff-sys"]', "165");
  await page.fill('[data-testid="cuff-dia"]', "110");
  await shot("5-cuff");
  await page.click('[data-testid="cuff-save"]');
}
await shot("6-outcome");
await page.click('[data-testid="why"]');
await shot("7-why");
if (errs.length) console.log("CONSOLE\n" + errs.join("\n"));
await b.close();
