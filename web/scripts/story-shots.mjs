// node scripts/story-shots.mjs <outDir> [maya|priya] [w] [h] [cuff "165/110"]
// Walks a story beat by beat like a viewer would, and screenshots each beat.
import { chromium } from "@playwright/test";
const [, , out = "qa/screens/story", slug = "maya", w = "1440", h = "900", cuff = "165/110"] = process.argv;
const base = process.env.BASE_URL || "http://localhost:3000";
const b = await chromium.launch();
const page = await (await b.newContext({ viewport: { width: +w, height: +h } })).newPage();
const errs = [];
page.on("console", (m) => m.type() === "error" && errs.push(m.text()));
page.on("pageerror", (e) => errs.push(String(e)));
const shot = async (name) => {
  await page.waitForTimeout(1100);
  await page.screenshot({ path: `${out}/${slug}-${name}.png` });
  console.log(name, await page.getAttribute('[data-testid="story"]', "data-step"), "|", await page.textContent('[data-testid="story-caption"]'));
};
await page.goto(base + `/story/${slug}`, { waitUntil: "domcontentloaded" });
await page.waitForSelector('[data-testid="her-app"]');
await shot("1-baseline");
await page.click('[data-testid="story-next"]');
await shot("2-notices");
await page.click('[data-testid="story-next"]');
await shot("3-asked");
await page.click('[data-testid="notification"], [data-testid="checkin-start"]');
await page.click('[data-testid="intro-start"]');
let i = 0;
while (await page.locator('[data-testid="answer-no"]').count()) {
  const q = (await page.textContent('[data-testid="question-text"]')) ?? "";
  const yes = slug === "maya" ? /headache/i.test(q) : /breast/i.test(q) && i === 0;
  await page.click(yes ? '[data-testid="answer-yes"]' : '[data-testid="answer-no"]');
  await page.waitForTimeout(350);
  i++;
}
if (slug === "maya") {
  const [s, d] = cuff.split("/");
  await page.click('[data-testid="cuff-start"]');
  await page.fill('[data-testid="cuff-sys"]', s);
  await page.fill('[data-testid="cuff-dia"]', d);
  await shot("4-cuff");
  await page.click('[data-testid="cuff-save"]');
  if (await page.locator('[data-testid="cuff-start"]').count()) {
    await page.click('[data-testid="cuff-start"]');
    await page.fill('[data-testid="cuff-sys"]', String(+s - 2));
    await page.fill('[data-testid="cuff-dia"]', String(+d - 1));
    await page.click('[data-testid="cuff-save"]');
  }
}
await shot("5-outcome");
if (await page.locator('[data-testid="ack"]').count()) {
  await page.click('[data-testid="ack"]');
  await shot("6-acked");
  await page.click('[data-testid="call-her"]');
  await page.click('[data-testid="resolve"]');
  await shot("7-resolved");
}
if (errs.length) console.log("ERRORS:", errs.slice(0, 5).join(" | "));
await b.close();
