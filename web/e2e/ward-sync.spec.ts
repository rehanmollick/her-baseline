import { expect, test } from "@playwright/test";

const central = (local: string) => Date.parse(local + ":00Z") + 6 * 3600 * 1000;

test("ward re-ranks within a second when her reading routes", async ({ browser }) => {
  const phoneCtx = await browser.newContext({ viewport: { width: 520, height: 1000 } });
  const wardCtx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const phone = await phoneCtx.newPage();
  const ward = await wardCtx.newPage();
  await ward.request.post("/api/live", { data: { op: "reset" } });
  await ward.request.post("/api/live", { data: { op: "clock", t: central("2026-12-01T07:30"), playing: false } });
  await ward.goto("/ward");
  await expect(ward.getByTestId("ward-card-S-02")).toHaveAttribute("data-status", "checkin");
  const first = ward.locator("[data-flip-id]").first();
  await expect(first).not.toHaveAttribute("data-flip-id", "S-02");
  await phone.goto("/mother?patient=S-02");
  await phone.getByTestId("notification").click();
  await phone.getByTestId("intro-start").click();
  for (let i = 0; i < 4; i++) await phone.getByTestId("answer-no").click();
  await phone.getByTestId("cuff-start").click();
  await phone.getByTestId("cuff-sys").fill("165");
  await phone.getByTestId("cuff-dia").fill("110");
  await phone.getByTestId("cuff-save").click();
  await expect(ward.getByTestId("ward-card-S-02")).toHaveAttribute("data-status", "routed", { timeout: 1000 });
  await expect(first).toHaveAttribute("data-flip-id", "S-02", { timeout: 1000 });
  await expect(ward.getByTestId("ward-card-S-02").getByTestId("card-status")).toHaveText("Call now");
  await phoneCtx.close();
  await wardCtx.close();
});

test("a rough real night stays quiet, and you can see why", async ({ page }) => {
  await page.request.post("/api/live", { data: { op: "clock", t: central("2026-12-02T12:00"), playing: false } });
  await page.goto("/patient/R-01");
  await expect(page.getByTestId("status-pill")).toHaveText("Quiet");
  await expect(page.getByTestId("night-callout")).toHaveAttribute("data-grade", "single");
  await expect(page.getByTestId("night-callout")).toContainText("stayed quiet");
});

test("Sync from Sensor Bio pulls a real band and the engine scores it", async ({ browser }) => {
  test.setTimeout(120_000);
  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext()).newPage();
  await a.goto("/patient/R-05");
  await b.goto("/ward");
  await a.getByTestId("sync-button").click();
  await expect(a.getByTestId("sync-button")).toContainText("Syncing");
  const result = a.getByTestId("sync-result");
  await expect(result).toBeVisible({ timeout: 90_000 });
  await expect(result).toHaveAttribute("data-ok", "1");
  await expect(result).toContainText("nights scored");
  // the other window sees the sync finish too
  await expect(b.getByTestId("sync-R-05")).toBeEnabled();
});
