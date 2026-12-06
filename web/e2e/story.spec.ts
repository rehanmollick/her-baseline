import { expect, test, type Page } from "@playwright/test";

// Story mode: Next moves the clock to the next moment in her data; the viewer answers on her phone
// and acts on the care team side; the rules decide. Every story starts from a clean state.

const central = (local: string) => Date.parse(local + ":00Z") + 6 * 3600 * 1000;
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

async function caption(page: Page): Promise<string> {
  const c = (await page.getByTestId("story-caption").textContent()) ?? "";
  expect(words(c), `caption too long: "${c}"`).toBeLessThanOrEqual(10);
  return c;
}

async function step(page: Page, n: number) {
  await expect(page.getByTestId("story")).toHaveAttribute("data-step", String(n));
  await caption(page);
}

async function answerAll(page: Page, yes: RegExp | null = null) {
  await page.getByTestId("notification").click();
  await page.getByTestId("intro-start").click();
  for (let i = 0; i < 12; i++) {
    const q = page.getByTestId("question-text");
    if (!(await q.isVisible().catch(() => false))) break;
    const text = (await q.textContent()) ?? "";
    await page.getByTestId(yes && yes.test(text) ? "answer-yes" : "answer-no").click();
    await page.waitForTimeout(80);
  }
}

async function reading(page: Page, sys: number, dia: number) {
  await page.getByTestId("cuff-start").click();
  await page.getByTestId("cuff-sys").fill(String(sys));
  await page.getByTestId("cuff-dia").fill(String(dia));
  await page.getByTestId("cuff-save").click();
}

test("the landing page says what this is and offers two ways in", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("landing-sentence")).toContainText("notices when a new mother's body drifts from her own normal");
  await expect(page.getByTestId("cta-ward")).toBeVisible();
  await page.getByTestId("cta-story").click();
  await expect(page).toHaveURL(/\/story\/maya$/);
  await expect(page.getByTestId("greeting")).toContainText("Maya");
});

test("Maya's week, beat by beat: a normal reading stands down quietly", async ({ page }) => {
  await page.goto("/story/maya");
  await step(page, 0);
  await expect(page.getByTestId("story-next")).toBeEnabled();
  await page.getByTestId("story-next").click();
  await step(page, 1);
  await expect(page.getByTestId("status-pill")).toHaveText("Watching");
  // the band noticing is shown, not told: her heartbeat shape against her usual, from raw PPG
  await expect(page.getByTestId("pulse-shape")).toHaveAttribute("data-moved", "1");
  await expect(page.getByTestId("pulse-shape")).toContainText("from Sensor Bio raw PPG, 50 Hz");
  await page.getByTestId("story-next").click();
  await step(page, 2);
  await expect(page.getByTestId("story-next")).toBeDisabled();
  await expect(page.getByTestId("care-side")).toHaveAttribute("data-status", "checkin");
  await answerAll(page);
  await step(page, 3);
  await reading(page, 118, 76);
  await reading(page, 116, 75);
  await expect(page.getByTestId("story")).toHaveAttribute("data-complete", "1", { timeout: 1000 });
  await expect(page.getByTestId("care-side")).toHaveAttribute("data-status", "reassured");
  expect(await caption(page)).toContain("Stood down");
  // the optional sixth beat: a real rough night, fixed limits against her own baseline
  await page.getByTestId("story-quiet").click();
  await expect(page.getByTestId("quiet-beat")).toBeVisible();
  await caption(page);
  await expect(page.getByTestId("fixed-limits")).toContainText("Alarm");
  await expect(page.getByTestId("her-baseline-verdict")).toContainText("Stayed quiet");
  await expect(page.getByTestId("her-baseline-verdict")).toContainText("Asked her on 0 of");
  await expect(page.getByTestId("story-other")).toHaveText(/Priya/);
});

test("Maya's week: a severe reading routes, and the care team acts on both screens", async ({ page }) => {
  await page.goto("/story/maya");
  await step(page, 0);
  await page.getByTestId("story-next").click();
  await page.getByTestId("story-next").click();
  await step(page, 2);
  await answerAll(page, /headache/i);
  await reading(page, 165, 110);
  await expect(page.getByTestId("care-side")).toHaveAttribute("data-urgency", "now", { timeout: 1000 });
  await expect(page.getByTestId("story")).toHaveAttribute("data-turn", "care");
  await expect(page.getByTestId("plain-headline")).toContainText("Cuff read 165/110 with a headache");
  await page.getByTestId("ack").click();
  await expect(page.getByTestId("care-side")).toHaveAttribute("data-acked", "1", { timeout: 1000 });
  await page.getByTestId("call-her").click();
  await page.getByTestId("resolve").click();
  await expect(page.getByTestId("story")).toHaveAttribute("data-complete", "1", { timeout: 1000 });
  await expect(page.getByTestId("her-app")).toHaveAttribute("data-status", "under_care");
  // Restart: a clean slate, her answers gone
  await page.getByTestId("story-restart").click();
  await step(page, 0);
  await page.getByTestId("story-next").click();
  await page.getByTestId("story-next").click();
  await expect(page.getByTestId("care-side")).toHaveAttribute("data-status", "checkin");
  await expect(page.getByTestId("notification")).toBeVisible();
});

test("Priya's week: one tap for a rough night stands down", async ({ page }) => {
  await page.goto("/story/priya");
  await step(page, 0);
  await page.getByTestId("story-next").click();
  await step(page, 1);
  await page.getByTestId("story-next").click();
  await step(page, 2);
  await page.getByTestId("notification").click();
  await page.getByTestId("rough-night").click();
  await expect(page.getByTestId("story")).toHaveAttribute("data-complete", "1", { timeout: 1000 });
  await expect(page.getByTestId("care-side")).toHaveAttribute("data-status", "reassured");
});

test("state is clean on load: answers from an earlier session never carry over", async ({ page }) => {
  // an earlier session left an answer and a severe reading on Maya's file, later in her week
  const later = central("2026-12-01T09:00");
  await page.request.post("/api/live", { data: { op: "clock", t: later, playing: false } });
  await page.request.post("/api/live", { data: { op: "add", patient: "S-02", event: { t: later, type: "checkin", kind: "hypertensive", answers: { headache: true } } } });
  await page.request.post("/api/live", { data: { op: "add", patient: "S-02", event: { t: later, type: "cuff", systolic: 170, diastolic: 112 } } });
  // opening the story starts clean, and moving forward again never brings them back
  await page.goto("/story/maya");
  await step(page, 0);
  await page.getByTestId("story-next").click();
  await page.getByTestId("story-next").click();
  await expect(page.getByTestId("her-app")).toHaveAttribute("data-status", "checkin");
  await expect(page.getByTestId("care-side")).toHaveAttribute("data-status", "checkin");
  const snap = await (await page.request.get("/api/live")).json();
  expect(snap.live["S-02"] ?? []).toEqual([]);
});

test("moving the clock back erases what had not happened yet", async ({ page }) => {
  const t = central("2026-12-01T08:00");
  await page.request.post("/api/live", { data: { op: "scene", patient: "S-02", t } });
  await page.request.post("/api/live", { data: { op: "add", patient: "S-02", event: { t, type: "cuff", systolic: 150, diastolic: 95 } } });
  let snap = await (await page.request.get("/api/live")).json();
  expect(snap.live["S-02"]).toHaveLength(1);
  await page.request.post("/api/live", { data: { op: "clock", t: t - 24 * 3600_000, playing: false } });
  snap = await (await page.request.get("/api/live")).json();
  expect(snap.live["S-02"] ?? []).toEqual([]);
});

test("Reset demo returns to the same moment the app opens at", async ({ page }) => {
  const index = await (await page.request.get("/artifacts/index.json")).json();
  await page.request.post("/api/live", { data: { op: "clock", t: index.demo.start, playing: false } });
  await page.goto("/ward");
  await page.getByRole("button", { name: "Reset demo" }).click();
  await expect.poll(async () => (await (await page.request.get("/api/live")).json()).clock.t).toBe(index.demo.default);
});

test("the ward leads with how many real band nights stayed quiet, and the preeclampsia page shows the PPG evidence", async ({ page }) => {
  await page.request.post("/api/live", { data: { op: "scene", t: central("2026-12-01T07:30") } });
  await page.goto("/ward");
  const stat = page.getByTestId("quiet-stat");
  await expect(stat).toContainText("real band nights stayed quiet");
  const n = Number(await stat.getAttribute("data-n"));
  const of = Number(await stat.getAttribute("data-of"));
  expect(n).toBeGreaterThan(of / 2);
  await expect(page.getByTestId("sync-all-button")).toHaveText(/Sync from Sensor Bio/);
  await page.goto("/patient/S-02");
  await expect(page.getByTestId("pulse-shape")).toBeVisible();
  await expect(page.getByTestId("ppg-live")).toBeVisible();
  await expect(page.getByTestId("tile-words-pulse")).toHaveText(/outside/);
});

test("the ward names only what she answered: a headache alone is not 'headache, vision'", async ({ page }) => {
  await page.goto("/story/maya");
  await step(page, 0);
  await page.getByTestId("story-next").click();
  await page.getByTestId("story-next").click();
  await answerAll(page, /headache/i);
  await reading(page, 165, 110);
  await expect(page.getByTestId("care-side")).toHaveAttribute("data-status", "routed");
  await page.goto("/ward");
  const reason = page.getByTestId("ward-card-S-02").getByTestId("card-reason");
  await expect(reason).toHaveText("Headache, 165/110");
});

test("her app never shows a bare loading screen", async ({ page }) => {
  await page.route("**/api/patient/S-02", async (route) => {
    await new Promise((r) => setTimeout(r, 1200));
    await route.continue();
  });
  await page.goto("/mother?patient=S-02");
  await expect(page.getByTestId("phone-skeleton")).toBeVisible();
  await expect(page.getByText("Loading…")).toHaveCount(0);
  await expect(page.getByTestId("her-app")).toBeVisible();
});
