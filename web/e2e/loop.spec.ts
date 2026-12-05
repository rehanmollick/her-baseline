import { expect, test, type Page } from "@playwright/test";

// The loop, both sides live. Her phone and the care-team page are two separate browser pages that
// share nothing but the server. Whatever she enters must show on the care-team page within a
// second, and different cuff readings must give different outcomes, decided by the rules.

const SHOTS = process.env.SHOTS ?? "";
const central = (local: string) => Date.parse(local + ":00Z") + 6 * 3600 * 1000;

async function api(page: Page, body: unknown) {
  const r = await page.request.post("/api/live", { data: body });
  expect(r.ok()).toBeTruthy();
}

async function setup(page: Page, patient: string, local: string) {
  await api(page, { op: "reset", patient });
  await api(page, { op: "clock", t: central(local), playing: false });
}

async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  await page.waitForTimeout(1000); // let the transitions settle
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

/** She opens the check-in from the notification and answers every question. */
async function answerAll(phone: Page, yesIds: number[] = []) {
  await expect(phone.getByTestId("notification")).toBeVisible();
  await phone.getByTestId("notification").click();
  await phone.getByTestId("intro-start").click();
  for (let i = 0; i < 12; i++) {
    const q = phone.getByTestId("question-text");
    if (!(await q.isVisible().catch(() => false))) break;
    await phone.getByTestId(yesIds.includes(i) ? "answer-yes" : "answer-no").click();
    await phone.waitForTimeout(80);
  }
}

async function reading(phone: Page, sys: number, dia: number) {
  await phone.getByTestId("cuff-start").click();
  await phone.getByTestId("cuff-sys").fill(String(sys));
  await phone.getByTestId("cuff-dia").fill(String(dia));
  await phone.getByTestId("cuff-save").click();
}

const CASES = [
  { name: "normal", readings: [[118, 76], [116, 75]], outcome: "clear", status: "reassured", pill: "Stood down", phoneTitle: "Your readings look good" },
  { name: "same-day", readings: [[150, 95], [148, 94]], outcome: "today", status: "routed", pill: "Call today", phoneTitle: "Call your care team today" },
  { name: "call-now", readings: [[165, 110]], outcome: "now", status: "routed", pill: "Call now", phoneTitle: "Call your care team now" },
] as const;

for (const c of CASES) {
  test(`blood pressure loop: ${c.readings.map((r) => r.join("/")).join(", ")} -> ${c.pill}`, async ({ browser }) => {
    const ctxA = await browser.newContext({ viewport: { width: 520, height: 1000 } });
    const ctxB = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const phone = await ctxA.newPage();
    const care = await ctxB.newPage();
    await setup(care, "S-02", "2026-12-01T07:30");
    await care.goto("/patient/S-02");
    await phone.goto("/mother?patient=S-02");
    await expect(care.getByTestId("status-pill")).toHaveText("Check-in sent");
    await expect(phone.getByTestId("her-app")).toHaveAttribute("data-status", "checkin");

    await answerAll(phone);
    // her answers reach the care team at once
    await expect(care.locator('[data-step="answers"]')).toHaveAttribute("data-done", "1", { timeout: 1000 });
    await expect(care.getByTestId("status-pill")).toHaveText("Waiting for cuff", { timeout: 1000 });

    for (const [i, [s, d]] of c.readings.entries()) {
      await reading(phone, s, d);
      await expect(care.locator(`[data-step="cuff${i}"]`)).toContainText(`${s}/${d}`, { timeout: 1000 });
    }
    await expect(phone.getByTestId("result")).toHaveAttribute("data-outcome", c.outcome);
    await expect(phone.getByTestId("result-title")).toHaveText(c.phoneTitle);
    await expect(care.getByTestId("patient-detail")).toHaveAttribute("data-status", c.status, { timeout: 1000 });
    await expect(care.getByTestId("status-pill")).toHaveText(c.pill, { timeout: 1000 });
    await shot(phone, `bp-${c.name}-phone`);
    await shot(care, `bp-${c.name}-care`);

    if (c.status === "routed") {
      // the care team acts; her phone shows it
      await care.getByTestId("ack").click();
      await expect(care.getByTestId("status-pill")).toHaveText("Acknowledged", { timeout: 1000 });
      await expect(phone.getByTestId("her-app")).toHaveAttribute("data-mode", "seen", { timeout: 1000 });
      await phone.getByTestId("result-done").click();
      await expect(phone.getByTestId("care-message")).toContainText("has seen this", { timeout: 1000 });
      await care.getByTestId("resolve").click();
      await expect(care.getByTestId("status-pill")).toHaveText("Resolved", { timeout: 1000 });
      await expect(phone.getByTestId("her-app")).toHaveAttribute("data-mode", "closed", { timeout: 1000 });
      await expect(phone.getByTestId("care-message")).toContainText("closed this", { timeout: 1000 });
      await shot(phone, `bp-${c.name}-phone-resolved`);
      await shot(care, `bp-${c.name}-care-resolved`);
    }
    await ctxA.close();
    await ctxB.close();
  });
}
