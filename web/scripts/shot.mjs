// Quick one-off screenshot: node scripts/shot.mjs <path> <out.png> [width] [height] [clockT] [full]
import { chromium } from "@playwright/test";
const [, , path = "/", out = "shot.png", w = "1440", h = "900", t = "", full = ""] = process.argv;
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1 });
if (t) await ctx.addInitScript((tt) => localStorage.setItem("herbaseline:clock:v1", JSON.stringify({ t: Number(tt) })), t);
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(`http://localhost:3000${path}`, { waitUntil: "networkidle" });
await page.waitForTimeout(700);
await page.screenshot({ path: out, fullPage: full === "full" });
if (errors.length) console.log("ERRORS:\n" + errors.slice(0, 8).join("\n"));
await browser.close();
