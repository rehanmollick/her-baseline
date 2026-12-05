// Side-by-side proof image: node scripts/pair.mjs <left.png> <right.png> <out.png> [title]
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
const [, , left, right, out, title = ""] = process.argv;
const b64 = (p) => "data:image/png;base64," + readFileSync(p).toString("base64");
const html = `<html><body style="margin:0;background:#e9e7e1;font-family:-apple-system,Inter,sans-serif">
<div style="padding:18px 24px 6px;font-size:20px;font-weight:600;color:#16171a">${title}</div>
<div style="display:flex;gap:18px;padding:12px 24px 24px;align-items:flex-start">
<img src="${b64(left)}" style="height:820px;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.15)">
<img src="${b64(right)}" style="height:820px;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.15)">
</div></body></html>`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1700, height: 900 } });
await page.setContent(html);
await page.waitForTimeout(200);
const box = await page.evaluate(() => ({ w: document.body.scrollWidth, h: document.body.scrollHeight }));
await page.setViewportSize({ width: Math.max(600, box.w), height: box.h });
await page.screenshot({ path: out, fullPage: true });
await browser.close();
