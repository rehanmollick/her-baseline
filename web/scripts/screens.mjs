// Screenshot every route at desktop and phone sizes, and walk the S-01 and S-02 stories.
// Usage: node scripts/screens.mjs [baseUrl]   (the app must already be running)
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const base = process.argv[2] || "http://localhost:3000";
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const outDir = join(here, "..", "..", "qa", "screens", stamp);
mkdirSync(outDir, { recursive: true });

const index = JSON.parse(readFileSync(join(here, "..", "public", "artifacts", "index.json"), "utf8"));
const moments = (id) => index.patients.find((p) => p.id === id)?.key_moments ?? [];

const routes = [
  ["ward", "/"],
  ["patient-S-01", "/patient/S-01"],
  ["patient-S-02", "/patient/S-02"],
  ["patient-S-03", "/patient/S-03"],
  ["patient-S-04", "/patient/S-04"],
  ["patient-R-01", "/patient/R-01"],
  ["patient-R-05", "/patient/R-05"],
  ["quiet", "/quiet"],
  ["how-it-works", "/how-it-works"],
  ["sensor-bio", "/sensor-bio"],
  ["model-card", "/model-card"],
  ["sources", "/sources"],
  ["limitations", "/limitations"],
  ["roadmap", "/roadmap"],
  ["mother", "/mother?patient=S-01"],
];
const sizes = [
  ["desktop", 1440, 900],
  ["phone", 390, 844],
];

const problems = [];
const browser = await chromium.launch();

async function open(ctx, path) {
  const page = await ctx.newPage();
  page.on("pageerror", (e) => problems.push(`${path}: page error: ${String(e).slice(0, 300)}`));
  page.on("console", (m) => {
    if (m.type() === "error") problems.push(`${path}: console: ${m.text().slice(0, 300)}`);
  });
  page.on("requestfailed", (r) => problems.push(`${path}: request failed: ${r.url()}`));
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (!["localhost", "127.0.0.1"].includes(u.hostname) && u.protocol.startsWith("http")) problems.push(`${path}: external request: ${r.url()}`);
  });
  const res = await page.goto(base + path, { waitUntil: "networkidle" });
  if (!res || res.status() >= 400) problems.push(`${path}: HTTP ${res?.status()}`);
  await page.waitForTimeout(500);
  return page;
}

/** Full-page capture with the sticky bars un-stuck, so they appear once at their natural place. */
async function shot(page, name, full = true) {
  if (full) {
    await page.addStyleTag({ content: ".sticky{position:static !important}" }).catch(() => {});
  }
  await page.screenshot({ path: join(outDir, name + ".png"), fullPage: full });
}

for (const [label, w, h] of sizes) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  for (const [name, path] of routes) {
    const page = await open(ctx, path);
    const bodyText = await page.evaluate(() => document.body.innerText);
    if (!/Not a medical device\. Demonstration only\./.test(bodyText)) problems.push(`${path} (${label}): footer line missing`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 2) problems.push(`${path} (${label}): horizontal overflow ${overflow}px`);
    await shot(page, `${label}-${name}-view`, false);
    await shot(page, `${label}-${name}`);
    await page.close();
  }
  await ctx.close();
}

// Story walk: the key-moment buttons drive the clock; the detail page and the ward must follow.
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const walk = [];
for (const id of ["S-01", "S-02", "S-03", "S-04"]) {
  const page = await open(ctx, `/patient/${id}`);
  const ms = moments(id);
  for (let i = 0; i < ms.length; i++) {
    await page.locator('[data-testid="key-moments"] button').nth(i).click();
    await page.waitForTimeout(250);
    const d = page.locator('[data-testid="patient-detail"]');
    const level = await d.getAttribute("data-level");
    const status = await d.getAttribute("data-status");
    const action = await page.locator('[data-testid="action-headline"]').innerText();
    walk.push({ id, moment: ms[i].label, level, status, action });
    await shot(page, `story-${id}-${i + 1}`, false);
  }
  await page.close();
  // the ward shares the clock (localStorage), so it shows the last moment
  const ward = await open(ctx, "/");
  const order = await ward.locator('[data-testid="ward-list"] > li').evaluateAll((els) => els.map((e) => `${e.getAttribute("data-testid").replace("ward-row-", "")}:L${e.getAttribute("data-level")}`));
  walk.push({ id, ward_order_at_last_moment: order.join(" ") });
  await shot(ward, `story-${id}-ward`, false);
  await ward.close();
}
// ward at each S-01 moment: the list must re-rank
for (const [i, m] of moments("S-01").entries()) {
  const ward = await ctx.newPage();
  await ward.addInitScript((t) => localStorage.setItem("herbaseline:clock:v1", JSON.stringify({ t })), m.t);
  await ward.goto(base + "/", { waitUntil: "networkidle" });
  await ward.waitForTimeout(400);
  const order = await ward.locator('[data-testid="ward-list"] > li').evaluateAll((els) => els.slice(0, 5).map((e) => `${e.getAttribute("data-testid").replace("ward-row-", "")}:L${e.getAttribute("data-level")}`));
  walk.push({ ward_at: m.label, top5: order.join(" ") });
  await shot(ward, `ward-at-S-01-${i + 1}`, false);
  await ward.close();
}
await ctx.close();
await browser.close();

console.log("Screenshots:", outDir);
console.log(JSON.stringify(walk, null, 1));
console.log(problems.length ? "PROBLEMS:\n" + [...new Set(problems)].join("\n") : "No problems found.");
