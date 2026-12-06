import { chromium } from "@playwright/test";
const B = process.env.BASE_URL || "http://localhost:3000";
const out = process.argv[2]; const which = process.argv.slice(3);
const br = await chromium.launch();
const shot = async (role, id, url, name, vp) => {
  const c = await br.newContext({ baseURL: B, viewport: vp });
  await c.request.post("/api/session", { data: { role, id } });
  const p = await c.newPage(); await p.goto(url); await p.waitForTimeout(2500);
  await p.screenshot({ path: `${out}/${name}.png` }); await c.close();
};
for (const w of which) {
  if (w === "home") await shot("mother", "S-01", "/app", "home", { width: 412, height: 860 });
  if (w === "work") await shot("clinician", "jlee", "/care", "worklist", { width: 1440, height: 900 });
  if (w === "trends") await shot("mother", "S-01", "/app/trends", "trends", { width: 412, height: 860 });
  if (w === "pres") await shot("clinician", "jlee", "/presenter", "presenter", { width: 1920, height: 1080 });
  if (w === "chart") await shot("clinician", "jlee", "/care/patients/S-01", "chart", { width: 1440, height: 900 });
  if (w === "signin") await shot("mother", "S-01", "/app/signin", "signin", { width: 412, height: 860 });
  if (w === "patients") await shot("clinician", "jlee", "/care/patients", "patients", { width: 1440, height: 900 });
  if (w === "r01") await shot("clinician", "jlee", "/care/patients/R-01", "r01", { width: 1440, height: 900 });
}
await br.close();
