import { chromium } from "@playwright/test";
const out = "/private/tmp/claude-501/s/911288039737/scratchpad/c6";
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage(); const errs = [];
p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => m.type() === "error" && errs.push(m.text().slice(0, 300)));
await p.goto("http://localhost:3000/", { waitUntil: "networkidle" });
await p.screenshot({ path: `${out}/home.png` });
console.log("HOME TEXT:", (await p.locator("body").innerText()).slice(0, 1500));
// list buttons
const btns = await p.locator("button").evaluateAll(els => els.map(e => (e.getAttribute("data-testid")||"") + "::" + (e.getAttribute("aria-label")||"") + "::" + e.innerText.slice(0,40)));
console.log("BUTTONS", btns.join(" | "));
// tour
await p.getByTestId("tour-start").first().click();
for (let i = 0; i < 14; i++) {
  await p.getByTestId("tour").waitFor(); await p.waitForTimeout(1300);
  const clock = await p.getByTestId("clock-time").filter({ visible: true }).first().textContent({ timeout: 800 }).catch(() => "(no clock)");
  const txt = (await p.getByTestId("tour").innerText()).replace(/\n+/g, " / ");
  console.log(`STEP ${i + 1}`, new URL(p.url()).pathname + new URL(p.url()).search + new URL(p.url()).hash, "|", (clock || "").replace(/\s+/g, " ").trim(), "|", await p.evaluate(() => Math.round(window.scrollY)), "\n   ", txt);
  await p.screenshot({ path: `${out}/tour${String(i + 1).padStart(2, "0")}.png` });
  if (i < 13) await p.getByTestId("tour-next").click(); else { const d = p.getByTestId("tour-done"); if (await d.count()) await d.click(); else console.log("no tour-done"); }
}
await p.waitForTimeout(1200);
await p.screenshot({ path: `${out}/tour_end.png` });
console.log("AFTER DONE", p.url(), (await p.locator("body").innerText()).slice(0, 600));
console.log(errs.length ? "ERRORS\n" + errs.join("\n") : "no errors"); await b.close();
