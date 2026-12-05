import { chromium } from "@playwright/test";
const b = await chromium.launch(); const p = await b.newPage();
for (const r of process.argv.slice(2)) { await p.goto("http://localhost:3000" + r, { waitUntil: "networkidle" }); await p.waitForTimeout(400); console.log("=====", r, "\n" + (await p.locator("main").innerText())); }
await b.close();
