import { expect, test, type Page } from "@playwright/test";

// The definition of done, walked the way a stranger would click it:
// ward -> S-01 -> scrub through 3 days (watch, check-in, routed) -> her phone, complete the check-in
// -> same for S-02 with the cuff flow -> quiet-by-design -> R-01.

const FOOTER = "Not a medical device. Demonstration only.";
const PACE = Number(process.env.PACE ?? 0); // ms to linger after each step (for the recorded video)

async function beat(page: Page, ms = PACE) {
  if (ms > 0) await page.waitForTimeout(ms);
}

async function fresh(page: Page) {
  await page.goto("/ward");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.getByTestId("ward-list")).toBeVisible();
}

async function moment(page: Page, label: RegExp) {
  await page.getByRole("button", { name: label }).first().click();
  await beat(page);
}

async function answers(page: Page, list: boolean[]) {
  const app = page.getByTestId("mother-app");
  for (const yes of list) {
    await expect(app.getByTestId("question-text")).toBeVisible();
    await beat(page, PACE / 2);
    await app.getByTestId(yes ? "answer-yes" : "answer-no").click();
  }
}

async function cuff(page: Page, sys: number, dia: number) {
  const app = page.getByTestId("mother-app");
  await app.getByTestId("cuff-sys").fill(String(sys));
  await app.getByTestId("cuff-dia").fill(String(dia));
  await beat(page);
  await app.getByTestId("cuff-save").click();
}

test("infection pattern: watch, then check-in, then routed the same day", async ({ page }) => {
  await fresh(page);
  await beat(page);
  await page.getByTestId("ward-row-S-01").click();
  await expect(page.getByTestId("patient-detail")).toBeVisible();
  await expect(page.getByTestId("patient-detail")).toContainText("Simulated");

  await moment(page, /Before anything shows/);
  await expect(page.getByTestId("status-label")).toContainText(/quiet|usual/i);

  // day 1: several signals off baseline. A watch, for the clinician only.
  await moment(page, /Watch: first night off baseline/);
  await expect(page.getByTestId("patient-detail")).toContainText("Watch");
  await expect(page.getByTestId("why-panel")).toContainText("usually");
  await page.getByTestId("open-phone").click();
  const app = page.getByTestId("mother-app");
  await expect(app.getByTestId("home")).toBeVisible();
  await expect(app.getByTestId("checkin-card")).toHaveCount(0); // she is not alerted for a watch
  await expect(app).toContainText(FOOTER);
  await beat(page);

  // day 2: sustained. Her phone asks.
  await moment(page, /Check-in sent to her phone/);
  await expect(app.getByTestId("checkin-card")).toBeVisible();
  await app.getByTestId("checkin-start").click();
  await answers(page, [true, true, true, false, false, false, false]);
  // optional thermometer reading: 38.4 C
  await app.getByTestId("temperature-unit-c").click();
  await app.getByTestId("temperature-input").fill("38.4");
  await beat(page);
  await app.getByTestId("temperature-save").click();
  await expect(app.getByTestId("result")).toContainText(/today/i);
  await expect(app.getByTestId("result")).not.toContainText(/mastitis|you have/i);
  await beat(page, PACE * 2);

  // the clinician side now has her at Level 3 with the reason and the criterion
  await page.getByTestId("care-link").click();
  await expect(page.getByTestId("action-headline")).toContainText(/breast symptoms with a rising temperature and heart rate: same-day call/i);
  await expect(page.getByTestId("action-panel")).toContainText(/criterion/i);
  await expect(page.getByTestId("responses-panel")).toContainText("Yes");
  await expect(page.getByTestId("responses-panel")).toContainText("38.4");
  await beat(page, PACE * 2);
  await page.goto("/ward");
  await expect(page.getByTestId("ward-row-S-01")).toContainText("Contact care team");
  await expect(page.getByTestId("ward-row-S-01")).toContainText("Simulated");
  await beat(page, PACE * 2);
});

test("blood pressure pattern: pulse-shape screen, cuff readings, call now", async ({ page }) => {
  await fresh(page);
  await page.getByTestId("ward-row-S-02").click();
  await moment(page, /Watch: pulse shape drifted on one night/);
  await expect(page.getByTestId("patient-detail")).toContainText("Watch");
  await moment(page, /Cuff reading requested/);
  await expect(page.getByTestId("patient-detail")).toContainText("Check-in");
  await expect(page.getByTestId("patient-detail")).toContainText(/days to weeks after birth/i);
  await page.getByTestId("open-phone").click();
  const app = page.getByTestId("mother-app");
  await app.getByTestId("checkin-start").click();
  await answers(page, [true, false, false, true]);
  await app.getByTestId("cuff-start").click();
  // a headache with a raised first reading is call-now at once: symptoms and readings are judged together
  await cuff(page, 152, 96);
  await expect(app.getByTestId("result")).toContainText(/call your care team now/i);
  await expect(app.getByTestId("result")).toContainText("911");
  await beat(page, PACE * 2);
  await page.getByTestId("care-link").click();
  await expect(page.getByTestId("action-headline")).toContainText(/with blood pressure above range: call now/i);
  await expect(page.getByTestId("responses-panel")).toContainText("152");
  await beat(page, PACE * 2);
});

test("quiet by design, the real wearer, and labels on every screen", async ({ page }) => {
  await fresh(page);
  await page.goto("/quiet");
  await expect(page.getByTestId("quiet-headline")).toBeVisible();
  await expect(page.getByTestId("quiet-list")).toContainText(/usually/i);
  // the same nights under fixed alarm limits: silent on all four simulated mothers, loud on real bands
  for (const id of ["S-01", "S-02", "S-03", "S-04"]) await expect(page.getByTestId(`threshold-row-${id}`)).toContainText("never fired");
  await expect(page.getByTestId("threshold-ours")).toHaveText("3");
  // and it is honest about the one case a fixed limit does catch, and about hindsight scoring
  await expect(page.getByTestId("threshold-o2-S-04")).toContainText(/fired on \d+ nights/);
  await expect(page.getByTestId("quiet-split")).toContainText(/scored the way a live system would/);
  await beat(page, PACE * 2);

  await page.goto("/patient/R-01");
  await expect(page.getByTestId("patient-detail")).toContainText("Real band data");
  await expect(page.getByTestId("ppg-panel")).toBeVisible();
  await beat(page, PACE * 2);

  for (const route of ["/ward", "/patient/S-01", "/patient/S-03", "/patient/S-04", "/patient/R-01", "/mother?patient=S-01",
    "/quiet", "/how-it-works", "/sensor-bio", "/tonight", "/model-card", "/sources", "/limitations", "/roadmap", "/partner?patient=S-01", "/together?patient=S-01"]) {
    await page.goto(route);
    await expect(page.locator("body")).toContainText(FOOTER);
  }
  // every ward row carries its Real / Simulated tag
  await page.goto("/ward");
  await expect(page.getByTestId("ward-list")).toBeVisible();
  const rows = page.locator('[data-testid^="ward-row-"]');
  await expect(rows.first()).toBeVisible();
  const n = await rows.count();
  expect(n).toBeGreaterThanOrEqual(10);
  for (let i = 0; i < n; i++) {
    await expect(rows.nth(i)).toContainText(/Simulated|Real band data/i);
  }
  // no email addresses anywhere in the rendered ward
  expect(await page.locator("body").innerText()).not.toMatch(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
});

test("guided demo walks every step and lands each story on the right state", async ({ page }) => {
  test.setTimeout(120_000);
  await fresh(page);
  await page.getByTestId("tour-start").click();
  const tour = page.getByTestId("tour");
  const N = 12;
  const vis = (id: string) => page.getByTestId(id).filter({ visible: true });
  const play = async () => {
    await page.getByTestId("tour-play").click();
    await expect(page.getByTestId("tour-next")).toBeVisible({ timeout: 30_000 });
  };
  for (let i = 0; i < N; i++) {
    await expect(tour).toContainText(`${i + 1} of ${N}`);
    await page.waitForTimeout(700);
    // one rough night: the care team sees a watch, her phone stays calm, side by side
    if (i === 1) {
      await expect(vis("seat-clinician")).toContainText("Watch");
      await expect(vis("seat-mother")).toContainText(/All steady/);
    }
    // her phone: the demo taps her answers, it ends on her result screen, and the caption says what happened
    if (i === 2) {
      await expect(vis("checkin-card")).toBeVisible();
      await play();
      await expect(vis("result")).toHaveAttribute("data-urgency", "same_day");
      await expect(tour).toContainText(/Her phone now says to call her care team today/);
    }
    if (i === 3) await expect(vis("action-headline")).toContainText(/breast symptoms with a rising temperature and heart rate: same-day call/i);
    // all three views: the hand-off reaches her phone and the care team, and is not an acknowledgement
    if (i === 4) {
      await play();
      await expect(vis("partner-called-note")).toBeVisible();
      await expect(vis("seat-clinician")).toHaveAttribute("data-acknowledged", "0");
    }
    // the nurse acknowledges, and her phone changes
    if (i === 5) {
      await play();
      await expect(vis("seat-clinician")).toHaveAttribute("data-acknowledged", "1");
      await expect(vis("seat-mother")).toContainText(/care team is on this/i);
    }
    if (i === 6) await expect(vis("quiet-headline")).toBeVisible();
    if (i === 7) {
      await play();
      await expect(vis("result")).toHaveAttribute("data-urgency", "now");
    }
    if (i === 8) await expect(vis("action-headline")).toContainText(/severe-range blood pressure/i);
    if (i === 9) await expect(tour).toContainText(/Back to Nov 26, on a real band/);
    if (i === 10) await expect(page).toHaveURL(/sensor-bio/);
    // the tour closes on a ward where nobody is left waiting
    if (i === 11) {
      await expect(vis("ward-list")).toBeVisible();
      await expect(page.getByTestId("not-acknowledged")).toHaveCount(0);
    }
    // any other step that offers to do something (Acknowledge on the call-now patient): let it
    if (await page.getByTestId("tour-play").isVisible()) await play();
    await page.getByTestId(i < N - 1 ? "tour-next" : "tour-done").click();
  }
  await expect(tour).toHaveCount(0);
});

test("hand-off: the person she sends it to makes the call, and her phone and the clinician both see it", async ({ page }) => {
  await fresh(page);
  await page.goto("/mother?patient=S-01");
  await page.getByRole("button", { name: /Routed to care team/ }).click();
  await page.getByTestId("open-partner").click();
  const partner = page.getByTestId("partner").filter({ visible: true });
  await expect(partner).toContainText("Call her care team today");
  // her words, in the third person, and never a diagnosis
  await expect(partner).toContainText(/She is \d+ days after giving birth/);
  await expect(partner).not.toContainText(/mastitis|infection|sepsis|preeclampsia/i);
  await page.getByTestId("partner-called").click();
  await expect(page.getByTestId("partner-thanks")).toBeVisible();
  await page.getByTestId("partner-back").filter({ visible: true }).click();
  await expect(page.getByTestId("partner-called-note").filter({ visible: true })).toBeVisible();
  // it is reported to the care team, but it is not their acknowledgement
  await page.goto("/patient/S-01");
  const detail = page.getByTestId("patient-detail").filter({ visible: true });
  await expect(detail).toHaveAttribute("data-status", "routed");
  await expect(detail).toContainText(/Hand-off: someone/);
  await expect(page.getByTestId("action-panel").filter({ visible: true })).not.toHaveAttribute("data-acknowledged", "1");
});

test("three seats: a tap in one seat shows in the other two", async ({ page }) => {
  await fresh(page);
  await page.goto("/together?patient=S-01");
  await page.getByTestId("together-moments").getByRole("button", { name: /Routed to care team/ }).click();
  const care = page.getByTestId("seat-clinician");
  await expect(care).toHaveAttribute("data-status", "routed");
  await expect(page.getByTestId("seat-waiting")).toBeVisible();
  // the hand-off tap reaches her phone and the care team, and is not an acknowledgement
  await page.getByTestId("partner-called").click();
  await expect(page.getByTestId("partner-called-note")).toBeVisible();
  await expect(page.getByTestId("seat-events")).toContainText(/Hand-off/);
  await expect(care).toHaveAttribute("data-acknowledged", "0");
  // the failure path: she calls, nobody picks up, and the care team sees that too
  await page.getByTestId("seat-mother").getByTestId("nobody-answered").click();
  await expect(page.getByTestId("seat-no-answer")).toContainText(/nobody picked up/);
  await page.goto("/ward");
  await expect(page.getByTestId("ward-row-S-01").getByTestId("no-answer-flag")).toBeVisible();
  await page.goto("/together?patient=S-01");
  // the nurse acknowledges, and her phone changes
  await page.getByTestId("seat-acknowledge").click();
  await expect(care).toHaveAttribute("data-acknowledged", "1");
  await expect(page.getByTestId("seat-mother")).toContainText(/care team is on this/i);
});

test("an acknowledgement never takes 911 guidance off her phone", async ({ page }) => {
  await fresh(page);
  // call-now: she reports nobody picked up, then the nurse acknowledges
  await page.goto("/together?patient=S-02");
  const phone = page.getByTestId("seat-mother");
  await phone.getByTestId("nobody-answered").click();
  await expect(phone).toContainText(/call 911 now/i);
  await page.getByTestId("seat-acknowledge").click();
  await expect(phone).toContainText(/care team is on this/i);
  await expect(phone.getByTestId("call-911-after-ack")).toBeVisible();
  await expect(phone).toContainText(/has not rung in 10 minutes, call 911/);
  // emergency: the hand-off reports a 911 call, the nurse acknowledges, and "Call 911 now" stays
  await page.goto("/together?patient=S-03");
  await page.getByTestId("together-moments").getByRole("button", { name: /call now/i }).click();
  const phone3 = page.getByTestId("seat-mother");
  await expect(phone3).toContainText("Call 911 now");
  await page.getByTestId("partner-called").click();
  await expect(page.getByTestId("partner-called-note")).toContainText("has called 911");
  await expect(page.getByTestId("seat-events")).toContainText("reports having called 911");
  await page.getByTestId("seat-acknowledge").click();
  await expect(phone3).toContainText("Call 911 now");
  await expect(phone3.getByTestId("call-911")).toBeVisible();
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("the guided demo can be walked to the end with its own buttons", async ({ page }) => {
    test.setTimeout(120_000);
    await fresh(page);
    // the button can be tapped before the page has hydrated; tap until the strip appears
    await expect(async () => {
      await page.getByTestId("tour-start-hero").click();
      await expect(page.getByTestId("tour")).toBeVisible({ timeout: 1500 });
    }).toPass({ timeout: 15_000 });
    const N = 12;
    for (let i = 0; i < N; i++) {
      await expect(page.getByTestId("tour")).toContainText(`${i + 1} of ${N}`);
      // let the step's page load: the play button only appears once the tour is on that page
      await page.waitForTimeout(900);
      if (await page.getByTestId("tour-play").isVisible()) {
        await page.getByTestId("tour-play").click();
        await expect(page.getByTestId("tour-next")).toBeVisible({ timeout: 40_000 });
      }
      // nothing on the page may be wider than the phone (it would shrink the whole layout)
      expect(await page.evaluate(() => window.innerWidth)).toBeLessThanOrEqual(392);
      await page.getByTestId(i < N - 1 ? "tour-next" : "tour-done").click();
    }
    await expect(page.getByTestId("tour")).toHaveCount(0);
  });
});
