// node shot2.mjs <path> <out.png> <w> <h> [localTime "2026-12-01T07:30"] [resetPatient]
import { chromium } from "@playwright/test";
const [, , path = "/", out = "shot.png", w = "1440", h = "900", local = "", reset = ""] = process.argv;
const base = "http://localhost:3000";
if (reset) await fetch(base + "/api/live", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "reset", ...(reset === "all" ? {} : { patient: reset }) }) });
if (local) {
  const t = Date.parse(local + ":00Z") + 6 * 3600 * 1000;
  await fetch(base + "/api/live", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "clock", t, playing: false }) });
}
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(base + path, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(2200);
await page.screenshot({ path: out });
if (errors.length) console.log("ERRORS:\n" + errors.slice(0, 8).join("\n"));
await browser.close();
