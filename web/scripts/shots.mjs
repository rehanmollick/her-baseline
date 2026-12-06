// node scripts/shots.mjs <outDir> <role:id> <w>x<h> <path> [<path> ...]
// Signs in through the API (role "mother" or "clinician"), then screenshots each path.
import { chromium } from "@playwright/test";
const [, , out, who, size, ...paths] = process.argv;
const [role, id] = who.split(":");
const [w, h] = size.split("x").map(Number);
const base = process.env.BASE_URL || "http://localhost:3000";
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w < 600 ? 2 : 1 });
await ctx.request.post(base + "/api/session", { data: { role, id } });
const errs = [];
for (const p of paths) {
  const page = await ctx.newPage();
  page.on("console", (m) => m.type() === "error" && errs.push(`${p}: ${m.text().slice(0, 140)}`));
  page.on("pageerror", (e) => errs.push(`${p}: ${String(e).slice(0, 140)}`));
  await page.goto(base + p, { waitUntil: "networkidle" });
  await page.waitForTimeout(900);
  const name = `${role}-${id}${p.replace(/[/?=&]/g, "_")}-${w}.png`;
  await page.screenshot({ path: `${out}/${name}`, fullPage: Boolean(process.env.FULL) });
  console.log(name);
  await page.close();
}
if (errs.length) console.log("ERRORS\n" + errs.join("\n"));
await b.close();
