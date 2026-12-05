import { expect, test, type Page } from "@playwright/test";

// The infection (mastitis) check-in, both sides live. Different answers, different outcomes.

const SHOTS = process.env.SHOTS ?? "";
const central = (local: string) => Date.parse(local + ":00Z") + 6 * 3600 * 1000;

async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  await page.waitForTimeout(1000);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

const CASES = [
  { name: "no-symptoms", yes: [] as number[], rough: false, outcome: "clear", pill: "Stood down", title: "Thanks. All clear." },
  { name: "rough-night", yes: [], rough: true, outcome: "clear", pill: "Stood down", title: "Rest up. We'll keep watching." },
  { name: "breast-pain", yes: [0], rough: false, outcome: "today", pill: "Call today", title: "Call your care team today" },
  { name: "very-unwell", yes: [5], rough: false, outcome: "now", pill: "Call now", title: "Call your care team now" },
  { name: "breathless", yes: [6], rough: false, outcome: "emergency", pill: "Emergency", title: "Call 911 now" },
];

for (const c of CASES) {
  test(`infection check-in: ${c.name} -> ${c.pill}`, async ({ browser }) => {
    const phoneCtx = await browser.newContext({ viewport: { width: 520, height: 1000 } });
    const careCtx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const phone = await phoneCtx.newPage();
    const care = await careCtx.newPage();
    await care.request.post("/api/live", { data: { op: "reset", patient: "S-01" } });
    await care.request.post("/api/live", { data: { op: "clock", t: central("2026-11-30T08:00"), playing: false } });
    await care.goto("/patient/S-01");
    await phone.goto("/mother?patient=S-01");
    await expect(care.getByTestId("status-pill")).toHaveText("Check-in sent");
    await expect(phone.getByTestId("notification")).toBeVisible();
    await phone.getByTestId("notification").click();
    if (c.rough) {
      await phone.getByTestId("rough-night").click();
    } else {
      await phone.getByTestId("intro-start").click();
      for (let i = 0; i < 10; i++) {
        if (!(await phone.getByTestId("question-text").isVisible().catch(() => false))) break;
        await phone.getByTestId(c.yes.includes(i) ? "answer-yes" : "answer-no").click();
        await phone.waitForTimeout(60);
      }
    }
    await expect(phone.getByTestId("result")).toHaveAttribute("data-outcome", c.outcome);
    await expect(phone.getByTestId("result-title")).toHaveText(c.title);
    await expect(care.getByTestId("status-pill")).toHaveText(c.pill, { timeout: 1000 });
    await shot(phone, `inf-${c.name}-phone`);
    await shot(care, `inf-${c.name}-care`);
    if (c.outcome !== "clear") {
      await care.getByTestId("ack").click();
      await expect(phone.getByTestId("her-app")).toHaveAttribute("data-mode", "seen", { timeout: 1000 });
    }
    await phoneCtx.close();
    await careCtx.close();
  });
}
