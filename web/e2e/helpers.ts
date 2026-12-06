import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type APIRequestContext, type Browser, type Page } from "@playwright/test";

export async function signIn(page: Page, role: "mother" | "clinician", id: string) {
  const r = await page.request.post("/api/session", { data: { role, id } });
  expect(r.ok()).toBeTruthy();
}

export async function presenter(req: APIRequestContext, body: Record<string, unknown>) {
  await req.post("/api/session", { data: { role: "clinician", id: "jlee" } });
  const r = await req.post("/api/presenter", { data: body, timeout: 120_000 });
  expect(r.ok()).toBeTruthy();
  return r.json();
}

/** Reset the simulated patients, inject a scenario, and advance nights until the engine opens a check-in. */
export async function scenarioToCheckin(req: APIRequestContext, patient: string, scenario: string): Promise<number> {
  await presenter(req, { op: "reset" });
  await presenter(req, { op: "inject", patient, scenario });
  for (let i = 0; i < 4; i++) {
    const r = await presenter(req, { op: "advance", patient });
    if (r.advanced?.[patient]?.last?.level >= 2) break;
  }
  const me = await (await req.get("/api/patients/" + patient)).json();
  const open = me.checkins.find((c: { status: string }) => c.status === "open");
  expect(open, "the engine should have opened a check-in").toBeTruthy();
  return open.id;
}

export async function twoSides(browser: Browser, mother: string) {
  const a = await browser.newContext({ viewport: { width: 430, height: 932 } });
  const b = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const phone = await a.newPage();
  const care = await b.newPage();
  await signIn(phone, "mother", mother);
  await signIn(care, "clinician", "jlee");
  return { phone, care, close: async () => (await a.close(), await b.close()) };
}

// WCAG 2 A and AA violations on the page, by axe.
const axe = readFileSync(join(process.cwd(), "node_modules", "axe-core", "axe.min.js"), "utf8");

export async function a11yViolations(page: Page) {
  await page.waitForLoadState("networkidle");
  // let entrance animations settle, or axe measures text mid fade-in (the orb's endless pulse is skipped)
  await page.evaluate(() => Promise.all(document.getAnimations().filter((x) => x.effect?.getTiming().iterations !== Infinity).map((x) => x.finished.catch(() => undefined))));
  await page.addScriptTag({ content: axe });
  return page.evaluate(async () => {
    const w = window as unknown as { axe: { run: (d: Document, o: object) => Promise<{ violations: { id: string; nodes: { target: string[] }[] }[] }> } };
    const r = await w.axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] });
    return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`);
  });
}
