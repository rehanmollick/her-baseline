// Walks the mother's app like a presenter would and saves screenshots at desktop and phone sizes.
// Usage (dev server on :3000):  node scripts/mother-screens.mjs [baseUrl]
// Output: ../qa/screens/<timestamp>-mother/{desktop,phone}/NN-name.png

import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.argv[2] || "http://localhost:3000";
const index = JSON.parse(fs.readFileSync(path.join(here, "../public/artifacts/index.json"), "utf8"));
const stamp = new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
const OUT = path.resolve(here, "../../qa/screens", `${stamp}-mother`);

const CLOCK_KEY = "herbaseline:clock:v1";
const LIVE_KEY = "herbaseline:live:v1";
const patient = (id) => index.patients.find((p) => p.id === id);
// Key moments are looked up by label so the walk survives a regenerated artifact.
const moment = (id, re) => {
  const k = patient(id).key_moments.find((m) => re.test(m.label));
  if (!k) throw new Error(`No key moment matching ${re} for ${id}: ${patient(id).key_moments.map((m) => m.label).join(" | ")}`);
  return k.t;
};

const VIEWPORTS = [
  { name: "desktop", width: 1440, height: 900, isMobile: false },
  { name: "phone", width: 390, height: 844, isMobile: true },
];

const failures = [];
function check(cond, msg) {
  if (!cond) {
    failures.push(msg);
    console.log(`  FAIL ${msg}`);
  }
}

async function run(vp) {
  const dir = path.join(OUT, vp.name);
  fs.mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: vp.width, height: vp.height },
    deviceScaleFactor: vp.isMobile ? 2 : 1,
    hasTouch: vp.isMobile,
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  let n = 0;

  const app = page.getByTestId("mother-app");
  const tid = (id) => app.getByTestId(id);

  async function open(id, t, { clearLive = true } = {}) {
    await page.goto(`${BASE}/mother?patient=${id}`);
    await page.evaluate(
      ([ck, lk, tt, clear]) => {
        localStorage.setItem(ck, JSON.stringify({ t: tt }));
        if (clear) localStorage.removeItem(lk);
      },
      [CLOCK_KEY, LIVE_KEY, t, clearLive],
    );
    await page.reload();
    await app.waitFor();
    await page.waitForTimeout(250);
  }

  async function shot(name) {
    n += 1;
    const base = `${String(n).padStart(2, "0")}-${name}`;
    await page.waitForTimeout(150);
    if (vp.isMobile) {
      await page.screenshot({ path: path.join(dir, `${base}.png`), fullPage: true });
    } else {
      await page.screenshot({ path: path.join(dir, `${base}.png`) });
      // The phone frame scrolls inside itself: capture the lower half too when there is one.
      const more = await app.evaluate((el) => {
        const sc = el.parentElement;
        if (!sc || sc.scrollHeight - sc.clientHeight < 24) return false;
        sc.scrollTop = sc.scrollHeight;
        return true;
      });
      if (more) {
        await page.waitForTimeout(100);
        await page.screenshot({ path: path.join(dir, `${base}-scrolled.png`) });
        await app.evaluate((el) => {
          if (el.parentElement) el.parentElement.scrollTop = 0;
        });
      }
    }
    console.log(`  ${vp.name}/${base}`);
  }

  async function tapTargets(label) {
    const small = await app.evaluate((el) =>
      [...el.querySelectorAll("button, a, input, summary")]
        .filter((e) => e.getClientRects().length)
        .map((e) => ({ h: Math.round(e.getBoundingClientRect().height), t: (e.textContent || e.getAttribute("data-testid") || "").trim().slice(0, 30) }))
        .filter((x) => x.h < 48),
    );
    check(small.length === 0, `${vp.name} ${label}: tap targets under 48px: ${JSON.stringify(small)}`);
  }

  async function answer(list) {
    for (const yes of list) {
      await tid(yes ? "answer-yes" : "answer-no").click();
    }
  }

  async function enterReading(sys, dia, pulse) {
    await tid("cuff-sys").fill(String(sys));
    await tid("cuff-dia").fill(String(dia));
    if (pulse) await tid("cuff-pulse").fill(String(pulse));
  }

  const calmText = async (label) => {
    const text = (await app.innerText()).toLowerCase();
    check(text.includes("all steady"), `${vp.name} ${label}: expected "All steady"`);
    for (const w of ["watch", "check-in", "call ", "911", "infection", "alert"]) {
      if (w === "call ") continue; // the "call your care team any time" line is always there
      check(!text.includes(w), `${vp.name} ${label}: calm home contains "${w}"`);
    }
    return text;
  };

  // ---------- S-01: quiet, watch (still calm), check-in, live answers, same-day result ----------
  await open("S-01", moment("S-01", /before/i));
  const quiet = await calmText("S-01 quiet");
  await tapTargets("S-01 home");
  await shot("s01-home-quiet");

  await open("S-01", moment("S-01", /^watch/i));
  const watch = await calmText("S-01 watch");
  check(
    quiet.replace(/day \d+/, "").split("last night")[0] === watch.replace(/day \d+/, "").split("last night")[0],
    `${vp.name} S-01: level 1 home differs from level 0 above the night summary`,
  );
  await shot("s01-home-watch-still-calm");

  await open("S-01", moment("S-01", /check-in sent/i));
  await tid("checkin-card").waitFor();
  await tapTargets("S-01 prompt");
  await shot("s01-checkin-prompt");
  await tid("checkin-start").click();
  await tid("checkin-flow").waitFor();
  await tapTargets("S-01 question");
  await shot("s01-question-1");
  await tid("why-toggle").click();
  await shot("s01-question-1-why");
  await answer([true, true]);
  await shot("s01-question-3");
  await tid("back").click();
  await shot("s01-question-2-back");
  await answer([true, true, true, false, false]);
  await tid("result").waitFor();
  check((await tid("result").getAttribute("data-urgency")) === "same_day", `${vp.name} S-01: live answers should route same day`);
  const s01 = (await app.innerText()).toLowerCase();
  check(!/mastitis|you have an? (infection|breast infection)|possible breast infection/.test(s01), `${vp.name} S-01: result reads like a diagnosis`);
  check(s01.includes("call your care team today"), `${vp.name} S-01: missing "Call your care team today"`);
  await tapTargets("S-01 result");
  await shot("s01-result-same-day-live");

  // scrub back before the episode: the calm home returns
  await open("S-01", moment("S-01", /before/i), { clearLive: false });
  await calmText("S-01 scrubbed back");
  await shot("s01-scrubbed-back-calm");

  // scripted answers have arrived, nobody touched the phone; then the care team has called
  await open("S-01", moment("S-01", /routed/i));
  await tid("result").waitFor();
  await shot("s01-result-scripted");
  await tid("demo-redo").click();
  await tid("checkin-card").waitFor();
  await shot("s01-after-answer-it-yourself");
  await open("S-01", index.demo.default);
  await tid("result").waitFor();
  check((await tid("result").getAttribute("data-acked")) === "1", `${vp.name} S-01: expected acknowledged result at the default clock`);
  await shot("s01-result-care-team-on-it");
  await open("S-01", moment("S-01", /recover/i));
  check((await tid("home").getAttribute("data-status")) === "under_care", `${vp.name} S-01: expected under_care when recovering`);
  await shot("s01-under-care");

  // ---------- S-02: check-in, questions, cuff flow 152/96 then 164/108, call now ----------
  await open("S-02", moment("S-02", /^watch/i));
  await calmText("S-02 watch");
  await shot("s02-home-watch-still-calm");
  await open("S-02", moment("S-02", /cuff reading requested/i));
  await tid("checkin-card").waitFor();
  await shot("s02-checkin-prompt");
  await tid("checkin-start").click();
  await shot("s02-question-1");
  await answer([true, false, true, false]);
  await tid("cuff-intro").waitFor();
  await tapTargets("S-02 cuff intro");
  await shot("s02-cuff-instructions");
  await tid("cuff-start").click();
  await tid("cuff-entry").waitFor();
  await tapTargets("S-02 cuff entry");
  await shot("s02-cuff-reading-1-empty");
  await enterReading(300, 96);
  await tid("cuff-save").click();
  await tid("cuff-error").waitFor();
  await shot("s02-cuff-validation");
  await enterReading(152, 96, 74);
  await shot("s02-cuff-reading-1-filled");
  await tid("cuff-save").click();
  await tid("cuff-wait").waitFor();
  await tapTargets("S-02 cuff wait");
  await shot("s02-cuff-wait");
  await tid("cuff-skip-wait").click();
  await tid("cuff-entry").waitFor();
  check((await tid("cuff-entry").getAttribute("data-reading")) === "2", `${vp.name} S-02: expected reading 2`);
  await tid("cuff-fill-script").click();
  check((await tid("cuff-sys").inputValue()) === "164", `${vp.name} S-02: scripted fill should give 164 for reading 2`);
  await shot("s02-cuff-reading-2-scripted-fill");
  await tid("cuff-save").click();
  await tid("result").waitFor();
  check((await tid("result").getAttribute("data-urgency")) === "now", `${vp.name} S-02: 164/108 should route now`);
  const s02 = await app.innerText();
  check(/call your care team now/i.test(s02), `${vp.name} S-02: missing "Call your care team now"`);
  check(/call 911/i.test(s02), `${vp.name} S-02: missing 911 copy`);
  check(s02.includes("152/96 and 164/108"), `${vp.name} S-02: what-to-say should carry both readings`);
  check(!/preeclampsia|hypertension/i.test(s02), `${vp.name} S-02: result names a condition`);
  await tapTargets("S-02 result");
  await shot("s02-result-call-now");

  // first reading already severe: call now at once, second reading still possible
  await open("S-02", moment("S-02", /cuff reading requested/i));
  await tid("checkin-start").click();
  await answer([false, false, false, false]);
  await tid("cuff-start").click();
  await enterReading(166, 112);
  await tid("cuff-save").click();
  await tid("result").waitFor();
  check(await tid("add-second-reading").isVisible(), `${vp.name} S-02: severe first reading should still offer a second reading`);
  await shot("s02-severe-first-reading");

  // in range on both readings: reassured
  await open("S-02", moment("S-02", /cuff reading requested/i));
  await tid("checkin-start").click();
  await answer([false, false, false, false]);
  await tid("cuff-start").click();
  await enterReading(118, 76);
  await tid("cuff-save").click();
  await tid("cuff-skip-wait").click();
  await enterReading(121, 78);
  await tid("cuff-save").click();
  await tid("home").waitFor();
  check((await tid("home").getAttribute("data-status")) === "reassured", `${vp.name} S-02: in-range readings should reassure`);
  await shot("s02-in-range-reassured");

  // one of two high: repeat in 15 minutes
  await open("S-02", moment("S-02", /cuff reading requested/i));
  await tid("checkin-start").click();
  await answer([false, false, false, false]);
  await tid("cuff-start").click();
  await enterReading(144, 88);
  await tid("cuff-save").click();
  await tid("cuff-skip-wait").click();
  await enterReading(128, 82);
  await tid("cuff-save").click();
  await tid("checkin-card").waitFor();
  await shot("s02-one-high-repeat");

  // ---------- S-03, S-04 prompts ----------
  await open("S-03", moment("S-03", /flagged/i));
  await tid("checkin-card").waitFor();
  await shot("s03-checkin-prompt");
  await tid("checkin-start").click();
  await shot("s03-question-1");
  await answer([true, true, true]);
  await tid("result").waitFor();
  check((await tid("result").getAttribute("data-urgency")) === "now", `${vp.name} S-03: heavy bleeding should route now`);
  await shot("s03-result-call-now");
  await tid("add-second-reading").click();
  await tid("cuff-start").click();
  await tid("cuff-fill-script").click();
  await shot("s03-cuff-scripted-fill");
  await tid("cuff-save").click();
  await tid("result").waitFor();
  check((await app.innerText()).includes("104/62"), `${vp.name} S-03: reading should appear in the result`);
  await shot("s03-result-with-reading");

  await open("S-04", moment("S-04", /first check-in/i));
  await tid("checkin-card").waitFor();
  await shot("s04-general-checkin-prompt");
  await open("S-04", moment("S-04", /targeted check-in/i));
  await tid("checkin-card").waitFor();
  await shot("s04-targeted-checkin-prompt");
  await tid("checkin-start").click();
  await shot("s04-question-1");
  await answer([true, true, false, true]);
  await tid("result").waitFor();
  check((await tid("result").getAttribute("data-urgency")) === "same_day", `${vp.name} S-04: breathlessness should route same day`);
  check(!/heart failure|cardiomyopathy/i.test(await app.innerText()), `${vp.name} S-04: result names a condition`);
  await shot("s04-result-same-day");

  // ---------- R-01: real band, general check-in at the end of the demo range ----------
  await open("R-01", index.demo.start + 3 * 24 * 3600 * 1000);
  await shot("r01-home");
  await open("R-01", index.demo.end);
  await tid("checkin-card").waitFor();
  const r01 = await app.innerText();
  check(/team wearer, real band data/i.test(r01), `${vp.name} R-01: missing "Team wearer, real band data"`);
  check(!/day \d+/i.test(r01), `${vp.name} R-01: should not show days postpartum`);
  await shot("r01-general-checkin-prompt");
  await tid("checkin-start").click();
  await shot("r01-general-question-1");
  await answer([false, true, false]);
  await tid("home").waitFor();
  check((await tid("home").getAttribute("data-status")) === "reassured", `${vp.name} R-01: no concerns should reassure`);
  await shot("r01-reassured");

  // ---------- consent and history ----------
  await open("S-01", moment("S-01", /before/i));
  await tid("open-consent").click();
  await tid("consent").waitFor();
  await tapTargets("consent");
  await shot("consent");
  await tid("back").click();
  await open("S-01", index.demo.default);
  await open("S-02", moment("S-02", /cuff reading requested/i));
  await tid("open-history").click();
  await tid("history").waitFor();
  await shot("history");

  const text = await page.locator("body").innerText();
  check(/Not a medical device\. Demonstration only\./.test(text), `${vp.name}: disclaimer missing`);
  check(errors.length === 0, `${vp.name}: console errors: ${errors.slice(0, 5).join(" | ")}`);
  await browser.close();
}

for (const vp of VIEWPORTS) {
  console.log(`${vp.name} ${vp.width}x${vp.height}`);
  await run(vp);
}
console.log(`\nScreenshots: ${OUT}`);
if (failures.length) {
  console.log(`${failures.length} check(s) failed`);
  process.exit(1);
}
console.log("All checks passed");
