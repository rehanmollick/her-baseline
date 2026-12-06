import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./helpers";

// WCAG 2 A and AA, checked by axe on every main screen of both apps: contrast, roles, labels.
const axe = readFileSync(join(process.cwd(), "node_modules", "axe-core", "axe.min.js"), "utf8");

async function violations(page: Page) {
  await page.waitForLoadState("networkidle");
  await page.addScriptTag({ content: axe });
  return page.evaluate(async () => {
    const w = window as unknown as { axe: { run: (d: Document, o: object) => Promise<{ violations: { id: string; nodes: { target: string[] }[] }[] }> } };
    const r = await w.axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] });
    return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`);
  });
}

test("her app passes WCAG A/AA", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await signIn(page, "mother", "S-02");
  for (const u of ["/app", "/app/trends", "/app/checkins", "/app/care", "/app/settings", "/app/log"]) {
    await page.goto(u);
    expect(await violations(page), u).toEqual([]);
  }
  await ctx.close();
});

test("the care console passes WCAG A/AA", async ({ page }) => {
  await signIn(page, "clinician", "jlee");
  for (const u of ["/care", "/care/patients", "/care/patients/S-02", "/care/patients/R-01?tab=signal", "/care/patients/R-01?tab=timeline", "/care/system"]) {
    await page.goto(u);
    expect(await violations(page), u).toEqual([]);
  }
});
