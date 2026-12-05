import { chromium } from "@playwright/test";
const b = await chromium.launch();
const jobs = JSON.parse(process.argv[2]);
for (const [r, t, pres, w, h, shot] of jobs) {
  const ctx = await b.newContext({ viewport: { width: w || 1440, height: h || 900 } });
  await ctx.addInitScript(([t, pres]) => { if (t) localStorage.setItem("herbaseline:clock:v1", JSON.stringify({ t })); if (pres) localStorage.setItem("herbaseline:presentation:v1", "1"); }, [t, pres]);
  const p = await ctx.newPage();
  const errs = []; p.on("pageerror", e => errs.push(String(e))); p.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
  await p.goto("http://localhost:3000" + r, { waitUntil: "networkidle" }); await p.waitForTimeout(500);
  const ov = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  console.log("=====", r, new Date(t || 0).toISOString(), "pres=" + !!pres, w || 1440, "overflowX=" + ov, "errs=" + errs.length, errs.slice(0, 2).join(" | "));
  if (shot) await p.screenshot({ path: shot });
  else console.log((await p.locator("main").innerText()).slice(0, 5000));
  await ctx.close();
}
await b.close();
