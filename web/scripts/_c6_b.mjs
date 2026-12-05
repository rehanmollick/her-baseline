import { chromium } from "@playwright/test";
const out = "/private/tmp/claude-501/s/911288039737/scratchpad/c6";
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage(); const errs = [];
p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => m.type() === "error" && errs.push(m.text().slice(0, 300)));
await p.goto("http://localhost:3000/", { waitUntil: "networkidle" });
const snap = async () => p.evaluate(() => {
  const t = document.querySelector('[data-testid="clock-time"]')?.textContent?.replace(/\s+/g, " ").trim();
  const play = document.querySelector('[data-testid="clock-play"]')?.getAttribute("aria-label");
  const rows = [...document.querySelectorAll('a[href^="/patient/S-"]')].map(a => { const r = a.getBoundingClientRect(); return { id: a.getAttribute("href").slice(9), top: Math.round(r.top + scrollY), bot: Math.round(r.bottom + scrollY) }; });
  let overlap = false; const s = [...rows].sort((a, b) => a.top - b.top);
  for (let i = 1; i < s.length; i++) if (s[i].top < s[i - 1].bot - 1) overlap = true;
  return { t, play, rows: s.map(r => `${r.id}@${r.top}-${r.bot}`).join(" "), overlap };
});
let pauses = 0, shots = 0, last = "";
await p.getByTestId("clock-play").click();
const t0 = Date.now(); let prevPlay = "";
while (Date.now() - t0 < 75000 && pauses < 6) {
  const s = await snap();
  if (s.overlap) { console.log("OVERLAP", JSON.stringify(s)); if (shots < 4) await p.screenshot({ path: `${out}/overlap${shots++}.png` }); }
  if (s.play !== prevPlay) { console.log(((Date.now() - t0) / 1000).toFixed(1), s.t, "|", s.play, "|", s.rows); prevPlay = s.play; }
  if (/Play/.test(s.play) && s.t !== last) {
    // paused
    await p.waitForTimeout(700);
    last = s.t; pauses++;
    await p.screenshot({ path: `${out}/pause${pauses}.png` });
    const note = await p.locator('[data-testid*="pause"], [data-testid*="pinned"], [role="status"]').allInnerTexts().catch(() => []);
    console.log("PAUSED at", s.t, "NOTE:", JSON.stringify(note).slice(0, 600));
    const body = await p.locator("body").innerText();
    const idx = body.search(/paused|Paused/); console.log("  body near 'paused':", idx >= 0 ? body.slice(Math.max(0, idx - 200), idx + 400).replace(/\n+/g, " / ") : "(none)");
    await p.waitForTimeout(1500);
    await p.getByTestId("clock-play").click();
    await p.waitForTimeout(250);
    await p.screenshot({ path: `${out}/resume${pauses}.png` });
  }
  await p.waitForTimeout(120);
}
const s = await snap(); console.log("END", JSON.stringify(s));
await p.screenshot({ path: `${out}/play_end.png` });
console.log(errs.length ? "ERRORS\n" + errs.join("\n") : "no errors"); await b.close();
