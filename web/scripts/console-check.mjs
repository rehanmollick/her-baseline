import { chromium } from "@playwright/test";
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 810 } });
const p = await ctx.newPage(); const errs = [];
p.on("console", (m) => (m.type() === "error" || m.type() === "warning") && errs.push(`[${m.type()}] ${p.url().replace("http://localhost:3000","")} :: ${m.text().slice(0, 400)}`));
p.on("pageerror", (e) => errs.push(`[pageerror] ${p.url()} :: ${String(e).slice(0, 400)}`));
for (const r of ["/ward", "/patient/S-01", "/patient/R-01", "/mother?patient=S-01", "/mother?patient=S-02", "/quiet", "/sensor-bio", "/model-card", "/limitations", "/roadmap", "/how-it-works", "/sources"]) {
  await p.goto("http://localhost:3000" + r, { waitUntil: "networkidle" }); await p.waitForTimeout(500);
}
console.log(errs.length ? [...new Set(errs)].join("\n") : "no console errors or warnings"); await b.close();
