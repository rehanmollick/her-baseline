import { expect, test } from "@playwright/test";

// Her everyday app: how she feels, a message, and a reading she logs on her own all reach her care
// team within a second. A severe logged reading routes by the same blood pressure rule a check-in uses.

const central = (local: string) => Date.parse(local + ":00Z") + 6 * 3600 * 1000;

test("mood, message and a logged reading reach the care team; a severe one routes", async ({ browser }) => {
  const phoneCtx = await browser.newContext({ viewport: { width: 430, height: 932 } });
  const careCtx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const phone = await phoneCtx.newPage();
  const care = await careCtx.newPage();
  await care.request.post("/api/live", { data: { op: "scene", patient: "S-02", t: central("2026-11-29T09:00") } });
  await care.goto("/patient/S-02");
  await phone.goto("/mother?patient=S-02");
  await expect(phone.getByTestId("last-night-words")).toContainText("looked like you");
  await expect(care.getByTestId("patient-detail")).toHaveAttribute("data-status", "quiet");

  await phone.getByTestId("mood-2").click();
  await expect(phone.getByTestId("mood-saved")).toBeVisible();
  await expect(care.getByTestId("mood-trend").getByRole("img", { name: "Low" })).toBeVisible({ timeout: 1000 });

  await phone.getByTestId("message-care").click();
  await phone.getByTestId("quick-message").first().click();
  await expect(phone.getByTestId("message-sent")).toBeVisible();
  await expect(care.getByTestId("feed-her_message")).toContainText("Can someone call me?", { timeout: 1000 });
  await phone.getByText("Done").click();

  // one in-range reading: the rule asks for a second, nothing routes
  await phone.getByTestId("log-bp").click();
  await phone.getByTestId("cuff-sys").fill("128");
  await phone.getByTestId("cuff-dia").fill("82");
  await phone.getByTestId("cuff-save").click();
  await expect(phone.getByTestId("logged-title")).toHaveText("Take one more reading");
  await expect(care.getByTestId("patient-detail")).toHaveAttribute("data-status", "quiet");

  // a severe second reading: call now, on both screens
  await phone.getByTestId("log-again").click();
  await phone.getByTestId("cuff-sys").fill("166");
  await phone.getByTestId("cuff-dia").fill("112");
  await phone.getByTestId("cuff-save").click();
  await expect(phone.getByTestId("result")).toHaveAttribute("data-outcome", "now");
  await expect(care.getByTestId("patient-detail")).toHaveAttribute("data-urgency", "now", { timeout: 1000 });
  await expect(care.getByTestId("plain-headline")).toContainText("166/112");
  await care.getByTestId("ack").click();
  await phone.getByTestId("result-done").click();
  await expect(phone.getByTestId("her-app")).toHaveAttribute("data-mode", "seen", { timeout: 1000 });
  await care.getByTestId("resolve").click();
  await expect(phone.getByTestId("her-app")).toHaveAttribute("data-status", "under_care", { timeout: 1000 });
  await phoneCtx.close();
  await careCtx.close();
});

test("tapping a night opens it in plain words", async ({ page }) => {
  await page.request.post("/api/live", { data: { op: "scene", patient: "S-01", t: central("2026-11-28T09:00") } });
  await page.setViewportSize({ width: 430, height: 932 });
  await page.goto("/mother?patient=S-01");
  await page.getByTestId("week").getByRole("button").first().click();
  await expect(page.getByTestId("night-sheet")).toBeVisible();
});
