// Opens every page of both apps, fails on a console error or a Next dev badge, and screenshots each.
//   BASE_URL=http://localhost:3000 node scripts/page-sweep.mjs <outdir>
import { chromium } from "@playwright/test";
const B = process.env.BASE_URL || "http://localhost:3000";
const out = process.argv[2];
const br = await chromium.launch();
let errs = 0;
const run = async (role, id, urls, vp) => {
  const c = await br.newContext({ baseURL: B, viewport: vp });
  if (role) await c.request.post("/api/session", { data: { role, id } });
  const p = await c.newPage();
  p.on("console", (m) => { if (m.type() === "error") { errs++; console.log("console error", p.url(), m.text().slice(0, 200)); } });
  p.on("pageerror", (e) => { errs++; console.log("pageerror", p.url(), e.message.slice(0, 200)); });
  for (const u of urls) {
    await p.goto(u); await p.waitForTimeout(1800);
    const badge = await p.locator("nextjs-portal, [data-nextjs-toast], [data-next-badge-root]").count();
    if (badge) { errs++; console.log("dev badge on", u); }
    await p.screenshot({ path: `${out}/${u.replace(/\//g, "_") || "root"}-${role ?? "anon"}.png` });
  }
  await c.close();
};
await run(null, null, ["/app/signin", "/care/signin"], { width: 1280, height: 800 });
await run("mother", "S-01", ["/app", "/app/trends", "/app/checkins", "/app/care", "/app/settings", "/app/log"], { width: 412, height: 860 });
await run("clinician", "jlee", ["/care", "/care/patients", "/care/patients/S-01", "/care/patients/R-01", "/care/system", "/presenter"], { width: 1440, height: 900 });
console.log(errs ? `${errs} problems` : "no console errors, no dev badge");
await br.close();
