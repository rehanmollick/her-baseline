import { chromium } from "@playwright/test";
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage(); const errs = [];
p.on("pageerror", (e) => errs.push(String(e))); p.on("console", (m) => m.type() === "error" && errs.push(m.text().slice(0, 300)));
await p.goto("http://localhost:3000/sources", { waitUntil: "networkidle" });
await p.getByTestId("tour-start").click();
for (let i = 0; i < 15; i++) {
  await p.getByTestId("tour").waitFor(); await p.waitForTimeout(900);
  const clock = await p.getByTestId("clock-time").filter({ visible: true }).first().textContent({ timeout: 800 }).catch(() => "(no clock on this page)");
  const status = await p.locator('[data-testid="status-label"], [data-testid="care-status"]').filter({ visible: true }).first().textContent({ timeout: 800 }).catch(() => "");
  console.log(i + 1, new URL(p.url()).pathname + new URL(p.url()).search, "|", (clock || "").replace(/\s+/g, " ").trim(), "|", (status || "").trim().slice(0, 60));
  if ([0, 4, 5, 6, 7, 10, 11, 13, 14].includes(i)) await p.screenshot({ path: `${process.argv[2]}/tour${i + 1}.png` });
  if (i < 14) await p.getByTestId((await p.getByTestId("tour-skip").count()) ? "tour-skip" : "tour-next").click(); else await p.getByTestId("tour-done").click();
}
console.log(errs.length ? "ERRORS\n" + errs.join("\n") : "no errors"); await b.close();
