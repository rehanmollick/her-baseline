// node scripts/console-sweep.mjs: opens every page at desktop and phone size and reports console errors.
import { chromium } from "@playwright/test";
const base = process.env.BASE_URL || "http://localhost:3000";
const pages = ["/", "/story/maya", "/story/priya", "/ward", "/patient/S-01", "/patient/S-02", "/patient/S-03", "/patient/S-04", "/patient/R-01", "/patient/R-05", "/mother?patient=S-02", "/how-it-works", "/sensor-bio", "/limitations"];
const b = await chromium.launch();
let bad = 0;
for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  const ctx = await b.newContext({ viewport: vp });
  for (const path of pages) {
    const page = await ctx.newPage();
    const errs = [];
    page.on("console", (m) => m.type() === "error" && errs.push(m.text().slice(0, 160)));
    page.on("pageerror", (e) => errs.push(String(e).slice(0, 160)));
    await page.goto(base + path, { waitUntil: "networkidle" }).catch((e) => errs.push("goto " + e.message.slice(0, 80)));
    await page.waitForTimeout(800);
    if (errs.length) {
      bad++;
      console.log(`${vp.width} ${path}:\n  ` + errs.join("\n  "));
    }
    await page.close();
  }
  await ctx.close();
}
console.log(bad ? `${bad} pages with errors` : "no console errors on any page");
await b.close();
