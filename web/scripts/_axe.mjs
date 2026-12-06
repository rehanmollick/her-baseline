import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
const axe = readFileSync("node_modules/axe-core/axe.min.js", "utf8");
const b = await chromium.launch();
const pages = [["mother", "S-02", ["/app", "/app/trends", "/app/checkins", "/app/care", "/app/settings", "/app/log"]], ["clinician", "jlee", ["/care", "/care/patients", "/care/patients/S-02", "/care/patients/R-01?tab=signal", "/care/patients/R-01?tab=timeline", "/care/system"]]];
for (const [role, id, urls] of pages) {
  const ctx = await b.newContext({ viewport: role === "mother" ? { width: 390, height: 844 } : { width: 1440, height: 900 } });
  await ctx.request.post("http://localhost:3000/api/session", { data: { role, id } });
  const p = await ctx.newPage();
  for (const u of urls) {
    await p.goto("http://localhost:3000" + u, { waitUntil: "networkidle" });
    await p.waitForTimeout(600);
    await p.addScriptTag({ content: axe });
    const r = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] })).violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, ex: v.nodes.slice(0,3).map((x) => x.target.join(" ") + " | " + (x.failureSummary || "").split("\n")[1]).join(" ;; ") })));
    for (const v of r) console.log(u, v.impact, v.id, v.n, v.ex.slice(0, 600));
  }
  await ctx.close();
}
await b.close();
