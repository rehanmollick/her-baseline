import { expect, test } from "@playwright/test";
import { a11yViolations, presenter, scenarioToCheckin, signIn, twoSides } from "./helpers";

// The whole loop on the real pipeline: the simulator posts nights to /api/ingest, the engine opens a
// check-in, she answers on her phone, the rules route it, and the care console updates live.

const CASES = [
  { name: "in range", readings: [[118, 76], [116, 75]], outcome: "clear", flag: "resolved" },
  { name: "above range", readings: [[150, 95], [148, 94]], outcome: "today", flag: "new" },
  { name: "severe", readings: [[165, 110]], outcome: "now", flag: "new" },
] as const;

for (const c of CASES) {
  test(`preeclampsia: cuff ${c.readings.map((r) => r.join("/")).join(", ")} -> ${c.outcome}`, async ({ browser }) => {
    test.setTimeout(180_000);
    const { phone, care, close } = await twoSides(browser, "S-02");
    await scenarioToCheckin(care.request, "S-02", "preeclampsia");
    await care.goto("/care");
    const row = care.locator('[data-patient="S-02"]').first();
    await expect(row).toHaveAttribute("data-kind", "checkin");
    await phone.goto("/app");
    await expect(phone.getByTestId("today")).toHaveAttribute("data-mode", "checkin");
    await phone.getByTestId("checkin-start").click();
    // she is told what the band saw, in her own words
    await expect(phone.getByTestId("checkin-reason")).toContainText("shape of your pulse");
    const strict = c.outcome === "now"; // one run checks every screen of the flow for WCAG A/AA
    if (strict) expect(await a11yViolations(phone), "intro").toEqual([]);
    await phone.getByTestId("intro-start").click();
    if (strict) expect(await a11yViolations(phone), "question").toEqual([]);
    while (await phone.getByTestId("answer-no").isEnabled({ timeout: 2000 }).catch(() => false)) {
      await phone.getByTestId("answer-no").click();
      await phone.waitForTimeout(80);
    }
    for (const [s, d] of c.readings) {
      await phone.getByTestId("cuff-start").click();
      if (strict) expect(await a11yViolations(phone), "cuff").toEqual([]);
      await phone.getByTestId("cuff-sys").fill(String(s));
      await phone.getByTestId("cuff-dia").fill(String(d));
      await phone.getByTestId("cuff-save").click();
    }
    await expect(phone.getByTestId("result")).toHaveAttribute("data-outcome", c.outcome);
    if (c.outcome !== "clear") await expect(phone.getByTestId("what-to-say")).toBeVisible();
    if (strict) expect(await a11yViolations(phone), "outcome").toEqual([]);
    // once a reading has routed her, the outcome never asks for another one
    if (c.outcome !== "clear") await expect(phone.getByTestId("result-more")).toHaveCount(0);
    // the console, live, within a second
    if (c.flag === "resolved") await expect(care.locator('[data-patient="S-02"]')).toHaveCount(0, { timeout: 1000 });
    else await expect(care.locator('[data-patient="S-02"]').first()).toHaveAttribute("data-kind", "routed", { timeout: 1000 });
    if (c.outcome !== "clear") await expect(care.getByTestId("toast").first()).toBeVisible({ timeout: 1000 });
    await close();
  });
}

test("the care team acknowledges, calls and resolves; her phone shows each", async ({ browser }) => {
  test.setTimeout(180_000);
  const { phone, care, close } = await twoSides(browser, "S-02");
  const cid = await scenarioToCheckin(care.request, "S-02", "preeclampsia");
  await phone.request.post(`/api/me/checkins/${cid}`, { data: { answers: { headache: true } } });
  await phone.request.post("/api/me/readings", { data: { systolic: 166, diastolic: 112, checkin: cid } });
  // the worklist with an urgent call on it is WCAG A/AA clean too (the red band and its text)
  await care.goto("/care");
  await expect(care.locator('[data-urgent]').first()).toBeVisible();
  expect(await a11yViolations(care), "worklist with an urgent row").toEqual([]);
  await care.goto("/care/patients/S-02");
  await expect(care.getByTestId("patient-chart")).toHaveAttribute("data-status", "routed");
  await phone.goto("/app");
  await expect(phone.getByTestId("today")).toHaveAttribute("data-mode", "now");
  const card = care.locator('[data-testid^="flag-card-"][data-kind="routed"]').first();
  await card.getByTestId("assign").selectOption("jlee");
  await card.getByTestId("note-input").fill("Called, booked for BP check this afternoon");
  await card.getByTestId("note-add").click();
  await expect(card.getByTestId("notes")).toContainText("BP check");
  await card.getByTestId("ack").click();
  await expect(phone.getByTestId("today")).toHaveAttribute("data-mode", "seen", { timeout: 1000 });
  await expect(phone.getByTestId("care-message")).toContainText("has seen this");
  await card.getByTestId("called").click();
  // the plan goes to her too
  await card.getByTestId("note-input").fill("Recheck your blood pressure at 6 pm and message us the reading.");
  await card.getByTestId("note-send-her").click();
  await expect(card.getByTestId("notes")).toContainText("Sent to her");
  await card.getByTestId("resolve").click();
  await expect(phone.getByTestId("today")).toHaveAttribute("data-mode", "closed", { timeout: 1000 });
  // closing never tells her she is "back to normal", and her old check-in shows what the team did
  await expect(phone.getByTestId("care-message")).toContainText("Follow what they told you");
  await expect(phone.locator("body")).not.toContainText("back to normal");
  await phone.goto("/app/checkins");
  await expect(phone.getByTestId(`checkin-${cid}`)).toContainText("Closed by your team");
  await phone.getByTestId(`checkin-${cid}`).click();
  // a closed case reopens as a record, never as a live "call now"
  await expect(phone.getByTestId("checkin-history")).toContainText("closed this");
  await expect(phone.getByTestId("call-care-result")).toHaveCount(0);
  await phone.goto("/app/care");
  await expect(phone.getByTestId("thread-care_message").first()).toContainText("Recheck your blood pressure");
  // the worklist keeps the history, and how fast the team responded
  await care.goto("/care");
  await expect(care.getByTestId("response-time")).toContainText("to acknowledge");
  await care.getByTestId("tab-all").click();
  await expect(care.locator('[data-patient="S-02"][data-status="resolved"]').first()).toBeVisible();
  await close();
});

test("mastitis: breast pain routes the same day; a rough night stands down", async ({ browser }) => {
  test.setTimeout(240_000);
  const { phone, care, close } = await twoSides(browser, "S-01");
  await scenarioToCheckin(care.request, "S-01", "mastitis");
  await phone.goto("/app");
  await phone.getByTestId("checkin-start").click();
  await phone.getByTestId("intro-start").click();
  let first = true;
  while (await phone.getByTestId("answer-no").isEnabled({ timeout: 2000 }).catch(() => false)) {
    await phone.getByTestId(first ? "answer-yes" : "answer-no").click();
    first = false;
    await phone.waitForTimeout(80);
  }
  await phone.getByTestId("temp-skip").click();
  await expect(phone.getByTestId("result")).toHaveAttribute("data-outcome", "today");
  // again, with one tap
  await scenarioToCheckin(care.request, "S-01", "mastitis");
  await phone.goto("/app");
  await phone.getByTestId("checkin-start").click();
  await phone.getByTestId("rough-night").click();
  await expect(phone.getByTestId("result")).toHaveAttribute("data-outcome", "clear");
  await close();
});

test("a severe reading she logs on her own routes to the care team", async ({ page }) => {
  await presenter(page.request, { op: "reset" });
  await signIn(page, "mother", "S-02");
  await page.goto("/app/log");
  await page.getByTestId("cuff-sys").fill("128");
  await page.getByTestId("cuff-dia").fill("82");
  await page.getByTestId("cuff-save").click();
  await expect(page.getByTestId("logged-title")).toHaveText("Saved. One more, please.");
  await page.getByTestId("log-again").click();
  await page.getByTestId("cuff-sys").fill("166");
  await page.getByTestId("cuff-dia").fill("112");
  await page.getByTestId("cuff-save").click();
  await expect(page.getByTestId("result")).toHaveAttribute("data-outcome", "now");
  // both readings are in her Check-ins tab
  await page.goto("/app/checkins");
  await expect(page.getByTestId("logged-readings")).toContainText("166/112");
  await expect(page.getByTestId("logged-readings")).toContainText("128/82");
  await signIn(page, "clinician", "apatel");
  const flags = await (await page.request.get("/api/flags")).json();
  expect(flags.flags.some((f: { patient: string; kind: string; reason: string }) => f.patient === "S-02" && f.kind === "routed" && f.reason.includes("166/112"))).toBeTruthy();
});

test("hemorrhage: the fast daytime pattern opens a bleeding check-in from her awake samples", async ({ page }) => {
  test.setTimeout(120_000);
  await presenter(page.request, { op: "reset" });
  await presenter(page.request, { op: "inject", patient: "S-03", scenario: "hemorrhage" });
  await presenter(page.request, { op: "advance", patient: "S-03" });
  const flags = await (await page.request.get("/api/flags")).json();
  const f = flags.flags.find((x: { patient: string }) => x.patient === "S-03");
  expect(f.kind).toBe("checkin");
  expect(f.reason).toMatch(/Heart rate up \d+ bpm over [\d.]+ h, pulse \d+% weaker/);
  const d = await (await page.request.get("/api/patients/S-03")).json();
  expect(d.checkins[0].kind).toBe("hemorrhage");
  // no symptoms, but her pulse over her systolic is 1.1: the shock index routes it now
  const cid = d.checkins[0].id;
  await page.request.post("/api/session", { data: { role: "mother", id: "S-02" } }); // S-03 has no app account
  const r = await page.request.post(`/api/me/checkins/${cid}`, { data: { answers: {} } });
  expect(r.status()).toBe(404); // and nobody else can answer her check-in
});

test("the shock index routes a reading she logs with a pulse", async ({ page }) => {
  await presenter(page.request, { op: "reset" });
  await signIn(page, "mother", "S-01");
  const out = await (await page.request.post("/api/me/readings", { data: { systolic: 100, diastolic: 62, heart_rate: 112 } })).json();
  expect(out.level).toBe(3);
  expect(out.route).toMatch(/shock index 1\.1/);
});

test("she writes, the care team replies, both see the conversation live", async ({ browser }) => {
  const { phone, care, close } = await twoSides(browser, "S-01");
  await care.goto("/care/patients/S-01");
  await expect(care.getByTestId("live-indicator")).toContainText("Live");
  await phone.request.post("/api/me/messages", { data: { text: "Is this much leaking normal?" } });
  await expect(care.getByTestId("conversation")).toContainText("Is this much leaking normal?", { timeout: 1000 });
  await expect(care.getByTestId("toast").filter({ hasText: "leaking" }).first()).toBeVisible();
  await care.getByTestId("reply-input").fill("Yes, in the first weeks. Call if it is green or smells.");
  await care.getByTestId("reply-send").click();
  await phone.goto("/app/care");
  await expect(phone.getByTestId("thread-care_message")).toContainText("first weeks");
  await close();
});

test("her urgent Call always reaches someone: the care line if the clinic set one, otherwise 911 first", async ({ browser }) => {
  test.setTimeout(180_000);
  const { phone, care, close } = await twoSides(browser, "S-02");
  // no care line for this test; whatever the clinic had is put back at the end
  const had = ((await (await care.request.get("/api/clinic")).json()).care_line as string | null) ?? "";
  await care.request.post("/api/clinic", { data: { care_line: "" } });
  // a server with HB_CARE_LINE always has a number to fall back on, so there is no 911-only screen to test
  const fallback = ((await (await care.request.get("/api/clinic")).json()).care_line as string | null) ?? null;
  if (fallback) {
    await care.request.post("/api/clinic", { data: { care_line: had } });
    await close();
    test.skip(true, "HB_CARE_LINE is set on this server");
  }
  const cid = await scenarioToCheckin(care.request, "S-02", "preeclampsia");
  await phone.request.post(`/api/me/checkins/${cid}`, { data: { answers: { headache: true } } });
  await phone.request.post("/api/me/readings", { data: { systolic: 166, diastolic: 112, checkin: cid } });
  const errors: string[] = [];
  phone.on("pageerror", (e) => errors.push(e.message));
  await phone.goto("/app");
  await phone.getByTestId("call-care").click();
  await expect(phone.getByTestId("calling")).toBeVisible();
  // no care line: no pretend call, a real 911 link, said plainly
  await expect(phone.getByTestId("no-care-line")).toContainText("don't wait");
  await expect(phone.getByTestId("call-911-fallback")).toHaveAttribute("href", "tel:911");
  // the way back is never under the tab bar
  const back = (await phone.getByTestId("calling").getByRole("button", { name: "Back" }).boundingBox())!;
  const onTop = await phone.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('[data-testid="calling"]') !== null, [back.x + back.width / 2, back.y + back.height / 2]);
  expect(onTop).toBe(true);
  expect(errors).toEqual([]);
  await care.request.post("/api/clinic", { data: { care_line: had } });
  await close();
});

test("the clinic sets its care line in the console, and her Call dials it", async ({ browser }) => {
  test.setTimeout(180_000);
  const { phone, care, close } = await twoSides(browser, "S-02");
  const had = ((await (await care.request.get("/api/clinic")).json()).care_line as string | null) ?? "";
  const cid = await scenarioToCheckin(care.request, "S-02", "preeclampsia");
  await phone.request.post(`/api/me/checkins/${cid}`, { data: { answers: { headache: true } } });
  await phone.request.post("/api/me/readings", { data: { systolic: 166, diastolic: 112, checkin: cid } });
  // only the care team can set it, and only to a phone number
  expect((await phone.request.post("/api/clinic", { data: { care_line: "+1 512 555 0100" } })).status()).toBe(401);
  expect((await care.request.post("/api/clinic", { data: { care_line: "call us maybe" } })).status()).toBe(400);
  await care.goto("/care/system");
  await care.getByTestId("care-line-input").fill("+1 512 555 0100"); // a reserved fictional number
  await care.getByTestId("care-line-save").click();
  await expect(care.getByTestId("care-line")).toContainText("Her Call buttons dial this number");
  // wait for the saved number itself: with HB_CARE_LINE set, the sentence above shows before the save lands
  await expect.poll(async () => ((await (await care.request.get("/api/clinic")).json()).care_line as string | null) ?? "").toBe("+1 512 555 0100");
  await phone.goto("/app");
  await phone.getByTestId("call-care").click();
  await expect(phone.getByTestId("calling-number")).toHaveAttribute("href", "tel:+15125550100");
  // put back what the clinic had (none on a test server; the demo number on the deployed site)
  await care.request.post("/api/clinic", { data: { care_line: had } });
  await close();
});

test("she writes in her own words; it waits on the worklist until the team replies", async ({ browser }) => {
  const { phone, care, close } = await twoSides(browser, "S-01");
  await phone.goto("/app/care");
  await phone.getByTestId("message-care").click();
  await phone.getByTestId("message-text").fill("Is it normal to feel dizzy when I stand up?");
  await phone.getByTestId("message-send").click();
  await expect(phone.getByTestId("message-sent")).toBeVisible();
  await care.goto("/care");
  await expect(care.getByTestId("unread-S-01")).toContainText("dizzy");
  await care.getByTestId("unread-S-01").click();
  await care.getByTestId("reply-input").fill("Sit down slowly; call us if it continues.");
  await care.getByTestId("reply-send").click();
  await care.goto("/care");
  await expect(care.getByTestId("unread-S-01")).toHaveCount(0);
  await close();
});
