// Screens of every main view at desktop and phone size, for review: node scripts/loop-screens.mjs [outDir]
import { chromium } from "@playwright/test";
const out = process.argv[2] ?? "../qa/screens/loop";
const base = "http://localhost:3000";
const post = (b) => fetch(base + "/api/live", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
const at = (local) => Date.parse(local + ":00Z") + 6 * 3600 * 1000;
await post({ op: "reset" });
await post({ op: "clock", t: at("2026-12-01T07:30"), playing: false });
const views = [
  ["ward", "/"],
  ["patient-S-02", "/patient/S-02"],
  ["her-S-02", "/mother?patient=S-02"],
  ["patient-R-01", "/patient/R-01", "2026-12-02T12:00"],
];
const sizes = [["desktop", 1440, 900], ["phone", 390, 844]];
const browser = await chromium.launch();
for (const [name, path, when] of views) {
  if (when) await post({ op: "clock", t: at(when), playing: false });
  for (const [size, w, h] of sizes) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    await page.goto(base + path, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(8000); // past the notification, settled
    await page.screenshot({ path: `${out}/main-${name}-${size}.png` });
    await page.close();
  }
}
await browser.close();
