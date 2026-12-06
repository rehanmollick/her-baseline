// Final screenshots into ../qa/screens/final (PNG). Resets the demo, then sets up each state through the
// presenter API, the same way a presenter would.   node scripts/final-shots.mjs   (app on :3000)
import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const OUT = path.resolve("../qa/screens/final");
fs.mkdirSync(OUT, { recursive: true });
const br = await chromium.launch();
const nurse = await br.newContext({ baseURL: BASE, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await nurse.request.post("/api/session", { data: { role: "clinician", id: "jlee" } });
const sim = async (body) => {
  const r = await nurse.request.post("/api/presenter", { data: body, timeout: 180_000 });
  if (!r.ok()) throw new Error(`${JSON.stringify(body)} ${r.status()}`);
};
const phoneCtx = async (id) => {
  const c = await br.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
  await c.request.post("/api/session", { data: { role: "mother", id } });
  return c;
};
const settle = (p) => p.waitForTimeout(1500);

await sim({ op: "reset" });

// a normal day on her phone, the worklist, and R-01's Signal tab
let c = await phoneCtx("S-01");
let p = await c.newPage();
await p.goto("/app");
await p.getByTestId("baseline-week").waitFor();
await settle(p);
await p.screenshot({ path: path.join(OUT, "phone-home.png") });
await c.close();

const n = await nurse.newPage();
await n.goto("/care/patients/R-01");
await n.getByTestId("chart-tab-signal").click();
await n.getByTestId("raw-ppg").waitFor({ timeout: 40_000 });
await settle(n);
await n.screenshot({ path: path.join(OUT, "care-signal.png") });

// Priya's mastitis to the check-in
await sim({ op: "advance", patient: "S-01" });
await sim({ op: "inject", patient: "S-01", scenario: "mastitis" });
await sim({ op: "advance", patient: "S-01" });
await sim({ op: "advance", patient: "S-01" });
c = await phoneCtx("S-01");
p = await c.newPage();
await p.goto("/app");
await p.getByTestId("checkin-start").waitFor();
await settle(p);
await p.screenshot({ path: path.join(OUT, "phone-checkin.png") });
await c.close();

await n.goto("/care");
await n.getByTestId("tier-summary").waitFor();
await settle(n);
await n.screenshot({ path: path.join(OUT, "care-worklist.png") });
await n.goto("/care/patients/S-01");
await n.getByTestId("band-saw").waitFor();
await n.waitForTimeout(2200);
await n.screenshot({ path: path.join(OUT, "care-chart.png") });

// Maya's cuff prompt
await sim({ op: "inject", patient: "S-02", scenario: "preeclampsia" });
for (let i = 0; i < 3; i++) await sim({ op: "advance", patient: "S-02" });
c = await phoneCtx("S-02");
p = await c.newPage();
await p.goto("/app");
await p.getByTestId("checkin-start").click();
await p.getByTestId("intro-start").click();
for (let i = 0; i < 12; i++) {
  await p.getByTestId("question-text").or(p.getByTestId("cuff-start")).first().waitFor();
  await p.waitForTimeout(400);
  if (await p.getByTestId("cuff-start").isVisible()) break;
  await p.getByTestId("answer-no").click();
}
await p.getByTestId("cuff-start").click();
await p.getByTestId("cuff-sys").waitFor();
await settle(p);
await p.screenshot({ path: path.join(OUT, "phone-cuff.png") });
await c.close();

await sim({ op: "reset" });
await br.close();
console.log(fs.readdirSync(OUT).join(" "));
