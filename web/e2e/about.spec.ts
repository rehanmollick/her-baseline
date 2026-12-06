import { expect, test } from "@playwright/test";

test("About has three pages, each a picture more than a document", async ({ page }) => {
  await page.goto("/ward");
  await page.getByTestId("nav-about").click();
  const items = page.getByTestId("nav-about-menu").getByRole("link");
  await expect(items).toHaveText(["How it works", "Built on Sensor Bio", "Limitations and roadmap"]);
  await items.first().click();
  await expect(page.getByTestId("loop-diagram")).toBeVisible();
  await page.goto("/sensor-bio");
  await expect(page.getByTestId("endpoints")).toContainText("/v1/biometrics");
  await expect(page.getByTestId("ppg-live")).toBeVisible();
  await page.goto("/limitations");
  await expect(page.getByTestId("limitations")).toContainText("mental health check-in");
  await expect(page.getByTestId("limitations")).toContainText("postpartum dataset for Sensor Bio");
  // old pages forward to the new ones
  await page.goto("/roadmap");
  await expect(page).toHaveURL(/\/limitations$/);
});

test("main navigation has at most three items", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("top-nav").locator(":scope > a, :scope > button")).toHaveCount(3);
});
