import { expect, test } from "@playwright/test";
import { a11yViolations as violations, signIn } from "./helpers";

// WCAG 2 A and AA, checked by axe on every main screen of both apps: contrast, roles, labels.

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

test("both sign-in screens pass WCAG A/AA", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  for (const u of ["/app/signin", "/care/signin"]) {
    await page.goto(u);
    expect(await violations(page), u).toEqual([]);
  }
  await ctx.close();
});
