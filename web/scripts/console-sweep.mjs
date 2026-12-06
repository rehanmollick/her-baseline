// node scripts/console-sweep.mjs: opens every screen of both apps at desktop and phone size,
// signed in as the right role, and reports any console error.
import { chromium } from "@playwright/test";
const base = process.env.BASE_URL || "http://localhost:3000";
const SCREENS = [
  { who: null, paths: ["/", "/app/signin", "/care/signin"] },
  { who: { role: "mother", id: "S-02" }, paths: ["/app", "/app/trends", "/app/checkins", "/app/care", "/app/settings", "/app/log"] },
  { who: { role: "mother", id: "R-01" }, paths: ["/app", "/app/trends"] },
  { who: { role: "clinician", id: "jlee" }, paths: ["/care", "/care/patients", "/care/patients/S-02", "/care/patients/R-01", "/care/patients/R-01?tab=signal", "/care/patients/R-01?tab=timeline", "/care/patients/S-02?tab=checkins"] },
];
const b = await chromium.launch();
let bad = 0;
for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  for (const s of SCREENS) {
    const ctx = await b.newContext({ viewport: vp });
    if (s.who) await ctx.request.post(base + "/api/session", { data: s.who });
    for (const path of s.paths) {
      const page = await ctx.newPage();
      const errs = [];
      page.on("console", (m) => m.type() === "error" && errs.push(m.text().slice(0, 160)));
      page.on("pageerror", (e) => errs.push(String(e).slice(0, 160)));
      await page.goto(base + path, { waitUntil: "networkidle" }).catch((e) => errs.push("goto " + e.message.slice(0, 80)));
      await page.waitForTimeout(700);
      if (errs.length) {
        bad++;
        console.log(`${vp.width} ${path}:\n  ` + errs.join("\n  "));
      }
      await page.close();
    }
    await ctx.close();
  }
}
console.log(bad ? `${bad} pages with errors` : "no console errors on any page");
await b.close();
