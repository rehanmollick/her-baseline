// Walks the mother's app like a presenter would and saves screenshots at desktop and phone sizes.
// Usage (dev server on :3000):  node scripts/mother-screens.mjs [baseUrl]
// Output: ../qa/screens/cycle1-mother/{desktop,phone}/NN-name.png  (override the folder name with OUT_NAME)
//
// Presenter shortcuts (cuff-skip-wait, cuff-fill-script, demo-redo) are NOT inside
// [data-testid=mother-app] any more: they are portalled into [data-testid=presenter-controls]
// beside the phone on desktop, and into the [data-testid=phone-demo] disclosure on a phone.
// Use page.getByTestId(...) for them (see demo() below).

import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.argv[2] || "http://localhost:3000";
const index = JSON.parse(fs.readFileSync(path.join(here, "../public/artifacts/index.json"), "utf8"));
const OUT = path.resolve(here, "../../qa/screens", process.env.OUT_NAME || "cycle1-mother");
fs.rmSync(OUT, { recursive: true, force: true });
const patientFile = (id) => JSON.parse(fs.readFileSync(path.join(here, `../public/artifacts/patients/${id}.json`), "utf8"));
const MIN = 60 * 1000;
const HOUR = 60 * MIN;
// 3:00 AM Central on a given date of the demo (December is UTC-6).
const threeAm = (y, m, d) => Date.UTC(y, m - 1, d, 3) - index.tz_offset_min * MIN;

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

  // Presenter shortcuts live outside her app. On a phone they sit in a closed disclosure.
  async function demo(id) {
    check((await app.getByTestId(id).count()) === 0, `${vp.name}: demo control "${id}" is inside the phone app`);
    if (vp.isMobile) await page.getByTestId("phone-demo").evaluate((el) => (el.open = true));
    await page.getByTestId(id).click();
    if (vp.isMobile) {
      await page.getByTestId("phone-demo").evaluate((el) => (el.open = false));
      await page.evaluate(() => window.scrollTo(0, 0));
    }
  }

  async function noDemoInApp(label) {
    const text = await app.innerText();
    check(!/demo:/i.test(text), `${vp.name} ${label}: "Demo:" text inside the phone app`);
  }

  // Desktop only: these elements are fully visible in the phone frame without scrolling inside it.
  async function fits(label, ids) {
    if (vp.isMobile) return;
    const out = await app.evaluate((el, list) => {
      const sc = el.parentElement;
      const box = sc.getBoundingClientRect();
      const bottom = Math.min(box.bottom, window.innerHeight);
      return list
        .map((id) => {
          const n = el.querySelector(`[data-testid="${id}"]`);
          if (!n) return `${id} missing`;
          const r = n.getBoundingClientRect();
          return r.top >= box.top - 1 && r.bottom <= bottom + 1 ? null : `${id} cut (bottom ${Math.round(r.bottom)} > ${Math.round(bottom)})`;
        })
        .filter(Boolean);
    }, ids);
    check(out.length === 0, `${vp.name} ${label}: not visible without scrolling: ${out.join(", ")}`);
  }

  // The order of the call links on a result screen, top to bottom.
  const callOrder = () =>
    tid("result").evaluate((el) =>
      [...el.querySelectorAll('a[href^="tel:"]')].map((a) => ({ href: a.getAttribute("href"), h: Math.round(a.getBoundingClientRect().height) })),
    );

  async function startBp(answers) {
    await open("S-02", moment("S-02", /cuff reading requested/i));
    await tid("checkin-start").click();
    await answer(answers);
    await tid("cuff-start").click();
  }

  async function saveReading(sys, dia, pulse) {
    await enterReading(sys, dia, pulse);
    await tid("cuff-save").click();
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
    await tid("cuff-pulse").fill(pulse ? String(pulse) : "");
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

  // Everything she can read on a screen, with the two things that may differ taken out:
  // the day number and the sleep description. What is left must match between level 0 and level 1.
  const neutral = async () => {
    let text = await app.innerText();
    const sleep = tid("night-sleep");
    if (await sleep.count()) text = text.replace(await sleep.innerText(), "<sleep>");
    return text.replace(/Day \d+/g, "Day N").replace(/\s+/g, " ").trim();
  };
  const neutralHistory = async () => {
    await tid("open-history").click();
    await tid("history").waitFor();
    const rows = await tid("history-row").allInnerTexts();
    for (const r of rows) {
      check(
        /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat) [A-Z][a-z]{2} \d+\s+(About|Less than) [^.]* of sleep[^.]*\.( Longest stretch [^.]*\.)?$/.test(r.trim()),
        `${vp.name} history row shows more than sleep: ${JSON.stringify(r)}`,
      );
    }
    const classes = new Set(await tid("history-row").evaluateAll((els) => els.map((e) => e.innerHTML.replace(/>[^<]*</g, "><"))));
    check(classes.size <= 2, `${vp.name} history rows are not drawn alike (${classes.size} variants)`);
    let text = await app.innerText();
    for (const r of rows) text = text.replace(r, "<row>");
    check(!/usual|different|watch/i.test(text.replace("still learning your usual", "")), `${vp.name} history hints at a comparison: ${text}`);
    await tid("back").click();
    await tid("home").waitFor();
    return text.replace(/\s+/g, " ").trim();
  };

  // ---------- S-01: quiet, watch (still calm), check-in, live answers, same-day result ----------
  await open("S-01", moment("S-01", /before/i));
  await calmText("S-01 quiet");
  const quiet = await neutral();
  const sleepLine = await tid("night-sleep").innerText();
  check(/of sleep in \d+ stretches\. Your longest stretch was (about|less than)/i.test(sleepLine), `${vp.name} S-01: sleep line should use stretches: ${sleepLine}`);
  const n0 = patientFile("S-01").nights.filter((n) => n.t <= moment("S-01", /before/i)).pop();
  check(!/about 8 hours/i.test(sleepLine) || Math.round(n0.asleep_hours * 2) / 2 === 8, `${vp.name} S-01: "about 8 hours" without data: ${sleepLine}`);
  await tapTargets("S-01 home");
  await shot("s01-home-quiet");
  const quietHistory = await neutralHistory();

  await open("S-01", moment("S-01", /^watch/i));
  check((await app.getAttribute("data-level")) === "1", `${vp.name} S-01: expected level 1 at the watch moment`);
  await calmText("S-01 watch");
  const watch = await neutral();
  check(quiet === watch, `${vp.name} S-01: level 1 phone text differs from level 0:\n  L0: ${quiet}\n  L1: ${watch}`);
  await shot("s01-home-watch-still-calm");
  const watchHistory = await neutralHistory();
  check(quietHistory === watchHistory, `${vp.name} S-01: level 1 history text differs from level 0`);
  await tid("open-history").click();
  await shot("s01-history-watch-sleep-only");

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
  check((await tid("checkin-flow").getAttribute("data-question")) === "very_unwell", `${vp.name} S-01: last question should be the red-flag one`);
  await shot("s01-question-7-red-flag");
  await answer([false]);
  await tid("temperature-step").waitFor();
  await tapTargets("S-01 thermometer");
  await shot("s01-thermometer-empty");
  await tid("temperature-input").fill("38.4");
  await tid("temperature-save").click();
  await tid("temperature-error").waitFor();
  await shot("s01-thermometer-wrong-unit");
  await tid("temperature-unit-c").click();
  await tid("temperature-save").click();
  await tid("result").waitFor();
  check((await tid("result").getAttribute("data-urgency")) === "same_day", `${vp.name} S-01: live answers should route same day`);
  const s01 = (await app.innerText()).toLowerCase();
  check(!/mastitis|you have an? (infection|breast infection)|possible breast infection/.test(s01), `${vp.name} S-01: result reads like a diagnosis`);
  check(s01.includes("call your care team today"), `${vp.name} S-01: missing "Call your care team today"`);
  check(s01.includes("my temperature was 38.4 °c"), `${vp.name} S-01: thermometer reading missing from what-to-say`);
  await tapTargets("S-01 result");
  await noDemoInApp("S-01 result");
  await shot("s01-result-same-day-live");

  // scrub back before the episode: the calm home returns
  await open("S-01", moment("S-01", /before/i), { clearLive: false });
  await calmText("S-01 scrubbed back");
  await shot("s01-scrubbed-back-calm");

  // red flag: feels very unwell. Call now, care team first, 911 as the fallback. Thermometer skipped.
  await open("S-01", moment("S-01", /check-in sent/i));
  await tid("checkin-start").click();
  await answer([false, false, true, true, false, false, true]);
  await tid("temperature-skip").click();
  await tid("result").waitFor();
  check((await tid("result").getAttribute("data-urgency")) === "now", `${vp.name} S-01: very unwell should route now`);
  check((await tid("result").getAttribute("data-emergency-first")) === "0", `${vp.name} S-01: very unwell is care team first`);
  {
    const order = await callOrder();
    check(order[0]?.href !== "tel:911" && order[1]?.href === "tel:911", `${vp.name} S-01 very unwell: expected care line then 911: ${JSON.stringify(order)}`);
    const t = await app.innerText();
    check(/call your care team now/i.test(t) && !/sepsis|infection/i.test(t), `${vp.name} S-01 very unwell: wording`);
    check(!/my temperature/i.test(t), `${vp.name} S-01: skipped thermometer should not appear`);
  }
  await fits("S-01 very unwell", ["result-hero", "call-care-team", "call-911"]);
  await shot("s01-result-very-unwell-call-now");

  // scripted answers have arrived, nobody touched the phone; then the care team has called
  await open("S-01", moment("S-01", /routed/i));
  await tid("result").waitFor();
  await shot("s01-result-scripted");
  await demo("demo-redo");
  await tid("checkin-card").waitFor();
  await shot("s01-after-answer-it-yourself");
  const s01Ack = patientFile("S-01").care.find((c) => c.type === "care_ack").t;
  await open("S-01", s01Ack + 10 * MIN);
  await tid("result").waitFor();
  check((await tid("result").getAttribute("data-acked")) === "1", `${vp.name} S-01: expected acknowledged result after the care team calls`);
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
  await answer([true, false, false, true]);
  // a headache alone already means a same-day call; the cuff still follows
  await tid("cuff-intro").waitFor();
  check(
    (await tid("cuff-routed-line").innerText()).includes("Your care team should hear from you today. Let's also get your blood pressure."),
    `${vp.name} S-02: cuff intro should say the care team should hear from her today`,
  );
  await tapTargets("S-02 cuff intro");
  await shot("s02-cuff-instructions-after-symptoms");
  await tid("cuff-start").click();
  await tid("cuff-entry").waitFor();
  await tapTargets("S-02 cuff entry");
  await shot("s02-cuff-reading-1-empty");
  await saveReading(300, 96);
  await tid("cuff-error").waitFor();
  await shot("s02-cuff-validation-unusual");
  await saveReading(96, 152);
  check(/The top number is usually the bigger one\. Are they swapped\?/.test(await tid("cuff-error").innerText()), `${vp.name} S-02: swapped numbers hint missing`);
  await tapTargets("S-02 cuff swap hint");
  await shot("s02-cuff-validation-swapped");
  await tid("cuff-swap").click();
  check((await tid("cuff-sys").inputValue()) === "152" && (await tid("cuff-dia").inputValue()) === "96", `${vp.name} S-02: "Swap them" should swap the fields`);
  await tid("cuff-sys").fill("152.5");
  await tid("cuff-save").click();
  check(/rounded/i.test(await tid("cuff-error").innerText()), `${vp.name} S-02: a decimal should be rounded with a message`);
  check((await tid("cuff-sys").inputValue()) === "153", `${vp.name} S-02: 152.5 should show as 153 before saving`);
  await shot("s02-cuff-validation-decimal");
  await enterReading(152, 96, 74);
  await shot("s02-cuff-reading-1-filled");
  await tid("cuff-save").click();
  await tid("cuff-wait").waitFor();
  check(
    /First reading: 152\/96\s+Saved\. We will look at both readings together\./.test(await tid("cuff-last").innerText()),
    `${vp.name} S-02: wait screen should show the first reading with the calm line`,
  );
  await tapTargets("S-02 cuff wait");
  await noDemoInApp("S-02 cuff wait");
  await shot("s02-cuff-wait");
  await demo("cuff-skip-wait");
  await tid("cuff-entry").waitFor();
  check((await tid("cuff-entry").getAttribute("data-reading")) === "2", `${vp.name} S-02: expected reading 2`);
  await demo("cuff-fill-script");
  check((await tid("cuff-sys").inputValue()) === "164", `${vp.name} S-02: scripted fill should give 164 for reading 2`);
  await noDemoInApp("S-02 cuff entry");
  await shot("s02-cuff-reading-2-scripted-fill");
  await tid("cuff-save").click();
  await tid("result").waitFor();
  check((await tid("result").getAttribute("data-urgency")) === "now", `${vp.name} S-02: 164/108 should route now`);
  check((await tid("result").getAttribute("data-emergency-first")) === "0", `${vp.name} S-02: severe range is care team first`);
  const s02 = await app.innerText();
  check(/call your care team now/i.test(s02), `${vp.name} S-02: missing "Call your care team now"`);
  check(/call 911/i.test(s02), `${vp.name} S-02: missing 911 copy`);
  check(s02.includes("152/96 and 164/108"), `${vp.name} S-02: what-to-say should carry both readings`);
  check(!/preeclampsia|hypertension/i.test(s02), `${vp.name} S-02: result names a condition`);
  {
    const stamps = await page.evaluate((k) => (JSON.parse(localStorage.getItem(k) || "{}")["S-02"] || []).filter((r) => r.type === "cuff").map((r) => r.t), LIVE_KEY);
    check(stamps.length === 2 && stamps[1] - stamps[0] >= 5 * MIN, `${vp.name} S-02: live readings should be stamped at least 5 minutes apart: ${stamps}`);
  }
  await tapTargets("S-02 result");
  await fits("S-02 call now", ["result-hero", "call-care-team", "call-911"]);
  await shot("s02-result-call-now");

  // first reading already severe: call now at once, second reading still possible but quiet
  await startBp([false, false, false, false]);
  await saveReading(166, 112);
  await tid("result").waitFor();
  check(await tid("add-second-reading").isVisible(), `${vp.name} S-02: severe first reading should still offer a second reading`);
  {
    const look = await tid("add-second-reading").evaluate((el) => {
      const cs = getComputedStyle(el);
      return { bg: cs.backgroundColor, border: cs.borderTopWidth, h: Math.round(el.getBoundingClientRect().height) };
    });
    check(look.border === "0px" && /rgba\(0, 0, 0, 0\)|transparent/.test(look.bg), `${vp.name} S-02: "Add your second reading" should be a quiet text action: ${JSON.stringify(look)}`);
    const order = await tid("result").evaluate((el) => [...el.querySelectorAll("[data-testid]")].map((n) => n.getAttribute("data-testid")));
    check(order.indexOf("add-second-reading") > order.indexOf("call-911"), `${vp.name} S-02: second reading should come after the call buttons`);
  }
  await tapTargets("S-02 severe first");
  await fits("S-02 severe first reading", ["result-hero", "call-care-team", "call-911"]);
  await shot("s02-severe-first-reading");

  // symptoms yes, both readings in range: still a same-day call (critique bug 1)
  await startBp([true, true, false, false]);
  await saveReading(118, 76);
  await tid("cuff-wait").waitFor();
  await demo("cuff-skip-wait");
  await saveReading(120, 78);
  await tid("result").waitFor();
  check((await tid("result").getAttribute("data-urgency")) === "same_day", `${vp.name} S-02: symptoms with an in-range cuff should route same day`);
  {
    const t = await app.innerText();
    check(/call your care team today/i.test(t), `${vp.name} S-02 symptoms: missing "Call your care team today"`);
    check(!/nothing more to do/i.test(t), `${vp.name} S-02 symptoms: must not say "Nothing more to do"`);
    check(t.includes("118/76 and 120/78") && /headache/.test(t) && /vision/.test(t), `${vp.name} S-02 symptoms: what-to-say should carry symptoms and readings`);
  }
  await shot("s02-symptoms-in-range-cuff-same-day");

  // symptoms yes, then a severe reading: the result steps up to call now
  await startBp([true, false, false, false]);
  await saveReading(168, 112);
  await tid("result").waitFor();
  check((await tid("result").getAttribute("data-urgency")) === "now", `${vp.name} S-02: symptoms then a severe reading should route now`);
  await shot("s02-symptoms-then-severe-call-now");

  // no symptoms, in range on both readings: reassured
  await startBp([false, false, false, false]);
  await saveReading(118, 76);
  await demo("cuff-skip-wait");
  await saveReading(121, 78);
  await tid("home").waitFor();
  check((await tid("home").getAttribute("data-status")) === "reassured", `${vp.name} S-02: in-range readings should reassure`);
  check(!/different from your usual/i.test(await app.innerText()), `${vp.name} S-02 reassured: "different from your usual" beside "Nothing more to do"`);
  await noDemoInApp("S-02 reassured");
  await shot("s02-in-range-reassured");

  // one of two high: repeat in 15 minutes
  await startBp([false, false, false, false]);
  await saveReading(144, 88);
  await demo("cuff-skip-wait");
  await saveReading(128, 82);
  await tid("checkin-card").waitFor();
  await shot("s02-one-high-repeat");

  // a single low reading: no call, a calm wait, then a repeat
  await startBp([false, false, false, false]);
  await saveReading(84, 50);
  await tid("cuff-wait").waitFor();
  {
    const t = await app.innerText();
    check(/Saved\. We will look at both readings together\./.test(t), `${vp.name} S-02 low: calm line missing on the wait screen`);
    check(!/911|call now|right away|low/i.test(t), `${vp.name} S-02 low: wait screen should stay calm: ${t}`);
  }
  await shot("s02-low-first-reading-wait");
  await demo("cuff-skip-wait");
  await saveReading(112, 70);
  await tid("checkin-card").waitFor();
  check(/repeat/i.test(await tid("checkin-card").innerText()) && !/high/i.test(await tid("checkin-card").innerText()), `${vp.name} S-02 low: should ask for a repeat without saying "high"`);
  await shot("s02-low-reading-repeat");

  // ---------- S-03: heavy bleeding. 911 first, care team second ----------
  await open("S-03", moment("S-03", /flagged/i));
  await tid("checkin-card").waitFor();
  check(!/weaker/i.test(await app.innerText()), `${vp.name} S-03: prompt says the pulse became weaker`);
  await shot("s03-checkin-prompt");
  await tid("checkin-start").click();
  await shot("s03-question-1");
  await answer([true, true, true]);
  await tid("result").waitFor();
  check((await tid("result").getAttribute("data-urgency")) === "now", `${vp.name} S-03: heavy bleeding should route now`);
  check((await tid("result").getAttribute("data-emergency-first")) === "1", `${vp.name} S-03: heavy bleeding should be 911 first`);
  {
    const order = await callOrder();
    check(order[0]?.href === "tel:911" && order[1]?.href !== "tel:911", `${vp.name} S-03: 911 should be the first call button: ${JSON.stringify(order)}`);
    check(order[0]?.h > order[1]?.h, `${vp.name} S-03: 911 should be the biggest button: ${JSON.stringify(order)}`);
    const t = await app.innerText();
    check(/call 911 now/i.test(t) && /then call your care team/i.test(t) && /what to tell them/i.test(t), `${vp.name} S-03: 911-first wording`);
  }
  await tapTargets("S-03 result");
  await fits("S-03 911 first", ["result-hero", "call-911", "call-care-team"]);
  await shot("s03-result-911-first");
  await tid("add-second-reading").click();
  await tid("cuff-start").click();
  await demo("cuff-fill-script");
  await shot("s03-cuff-scripted-fill");
  await tid("cuff-save").click();
  await tid("result").waitFor();
  check((await app.innerText()).includes("104/62"), `${vp.name} S-03: reading should appear in the result`);
  check((await tid("result").getAttribute("data-emergency-first")) === "1", `${vp.name} S-03: still 911 first after a reading`);
  await shot("s03-result-with-reading");

  // dizzy only: same-day by her answers, and the cuff still follows
  await open("S-03", moment("S-03", /flagged/i));
  await tid("checkin-start").click();
  await answer([false, true, false]);
  await tid("cuff-intro").waitFor();
  await tid("cuff-routed-line").waitFor();
  await tid("cuff-see-who").click();
  await tid("result").waitFor();
  check((await tid("result").getAttribute("data-urgency")) === "same_day", `${vp.name} S-03: dizziness alone should route same day`);
  await shot("s03-dizzy-only-same-day");

  // ---------- S-04: general check-in, then the targeted one ----------
  await open("S-04", moment("S-04", /first check-in/i));
  await tid("checkin-card").waitFor();
  await shot("s04-general-checkin-prompt");
  await tid("checkin-start").click();
  await shot("s04-general-question-1");
  await answer([false, false, true]);
  await tid("home").waitFor();
  check((await tid("home").getAttribute("data-status")) === "reassured", `${vp.name} S-04: general check-in with no concerns should reassure`);
  await shot("s04-general-reassured");
  await open("S-04", moment("S-04", /targeted check-in/i), { clearLive: false });
  await tid("checkin-card").waitFor();
  check(!/moving less/i.test(await app.innerText()), `${vp.name} S-04: prompt reads as a reproach`);
  await shot("s04-targeted-checkin-prompt");
  await tid("checkin-start").click();
  check((await tid("checkin-flow").getAttribute("data-question")) === "chest_pain_rest", `${vp.name} S-04: first question should be the red flag`);
  await shot("s04-question-1-red-flag");
  await answer([false, true, true, false, true]);
  await tid("result").waitFor();
  check((await tid("result").getAttribute("data-urgency")) === "same_day", `${vp.name} S-04: breathlessness lying flat should route same day`);
  check(!/heart failure|cardiomyopathy/i.test(await app.innerText()), `${vp.name} S-04: result names a condition`);
  await shot("s04-result-same-day");
  // chest pain or breathless at rest: 911 first
  await open("S-04", moment("S-04", /targeted check-in/i));
  await tid("checkin-start").click();
  await answer([true, true, false, false, true]);
  await tid("result").waitFor();
  check((await tid("result").getAttribute("data-emergency-first")) === "1", `${vp.name} S-04: chest pain at rest should be 911 first`);
  {
    const order = await callOrder();
    check(order[0]?.href === "tel:911", `${vp.name} S-04: 911 should be the first call button: ${JSON.stringify(order)}`);
    const t = await app.innerText();
    check(/call 911 now/i.test(t) && /chest pain or shortness of breath while resting/.test(t), `${vp.name} S-04: 911-first wording`);
    check(!/heart failure|cardiomyopathy|heart attack/i.test(t), `${vp.name} S-04: 911 result names a condition`);
  }
  await fits("S-04 911 first", ["result-hero", "call-911", "call-care-team"]);
  await shot("s04-result-chest-pain-911-first");

  // ---------- R-01: real band, general check-in at the end of the demo range ----------
  await open("R-01", moment("R-01", /typical night/i) + 2 * HOUR);
  check(!/stretches/.test(await tid("night-sleep").innerText()), `${vp.name} R-01: real band has no stretch count; wording should fall back`);
  await shot("r01-home");
  await open("R-01", index.demo.end);
  await tid("checkin-card").waitFor();
  const r01 = await app.innerText();
  check(/team wearer, real band data/i.test(r01), `${vp.name} R-01: missing "Team wearer, real band data"`);
  check(!/day \d+/i.test(r01), `${vp.name} R-01: should not show days postpartum`);
  await shot("r01-general-checkin-prompt");
  await tid("checkin-start").click();
  await shot("r01-general-question-1");
  await answer([false, false, true]);
  await tid("home").waitFor();
  check((await tid("home").getAttribute("data-status")) === "reassured", `${vp.name} R-01: no concerns should reassure`);
  await shot("r01-reassured");

  // ---------- night-feed mode: 3 am on the demo clock ----------
  await open("S-01", threeAm(2026, 11, 28));
  check((await app.getAttribute("data-night")) === "1" && (await app.getAttribute("data-level")) === "0", `${vp.name} night: expected the dim variant at level 0`);
  const nightQuiet = await neutral();
  check(/All steady\. Nothing needs your attention right now\./.test(nightQuiet), `${vp.name} night: one calm line expected`);
  check(/Not a medical device\. Demonstration only\./.test(nightQuiet) && /Simulated/i.test(nightQuiet), `${vp.name} night: tag or disclaimer missing`);
  check((await app.locator("button").count()) === 1, `${vp.name} night: expected exactly one button on the brief home`);
  await tapTargets("night home");
  await shot("night-3am-home-quiet");
  await open("S-01", threeAm(2026, 11, 30));
  check((await app.getAttribute("data-level")) === "1", `${vp.name} night: expected level 1 at 3 am Nov 30`);
  check(nightQuiet === (await neutral()), `${vp.name} night: level 1 differs from level 0 at 3 am`);
  await shot("night-3am-home-watch-same");
  await tid("night-more").click();
  await tid("last-night").waitFor();
  await tapTargets("night home expanded");
  await shot("night-3am-home-show-more");
  await tid("open-consent").click();
  await shot("night-3am-what-is-shared");

  // a non-urgent check-in at 3 am: it can wait until morning
  await open("R-01", threeAm(2026, 12, 4));
  await tid("checkin-card").waitFor();
  check(/This can wait until morning\. Or do it now: about a minute\./.test(await app.innerText()), `${vp.name} night: gentle framing missing on a non-urgent check-in`);
  await tapTargets("night check-in");
  await shot("night-3am-checkin-can-wait");
  await tid("night-more").click();
  await tid("can-wait").waitFor();
  await shot("night-3am-checkin-show-more");
  await tid("checkin-start").click();
  await shot("night-3am-question");
  await answer([true, false, false]);
  await tid("result").waitFor();
  check((await app.getAttribute("data-night")) === "0", `${vp.name} night: a call result must not be dimmed`);
  await shot("night-3am-result-unchanged");

  // an urgent check (bleeding) at night keeps its normal framing
  {
    const s03 = patientFile("S-03");
    const lateFlag = s03.timeline.find((e) => e.level >= 2 && new Date(e.t + index.tz_offset_min * MIN).getUTCHours() < 5);
    if (lateFlag) {
      await open("S-03", lateFlag.t + MIN);
      check(!/can wait until morning/i.test(await app.innerText()), `${vp.name} night: the bleeding check must not say it can wait`);
      await shot("night-urgent-check-not-softened");
    }
  }

  // ---------- consent and history ----------
  await open("S-01", moment("S-01", /before/i));
  await page.evaluate(() => localStorage.removeItem("herbaseline:mother:sharing:v1"));
  await page.reload();
  await app.waitFor();
  await tid("open-consent").click();
  await tid("consent").waitFor();
  check((await tid("sharing-switch").getAttribute("aria-checked")) === "true", `${vp.name} consent: sharing should start on`);
  {
    const t = await app.innerText();
    check(/Demo: this switch does not change what the demo shows\./.test(t), `${vp.name} consent: honest demo label missing`);
    check(!/by telling your care team/i.test(t), `${vp.name} consent: old "tell your care team" line still there`);
    check(/only your care team sees a quiet .watch. note/i.test(t), `${vp.name} consent: the watch line is missing`);
  }
  await tapTargets("consent");
  await shot("consent-sharing-on");
  await tid("sharing-switch").click();
  check((await tid("sharing-switch").getAttribute("aria-checked")) === "false", `${vp.name} consent: switch should turn off`);
  await tid("sharing-off-note").waitFor();
  await shot("consent-sharing-off");
  await page.reload();
  await app.waitFor();
  await tid("open-consent").click();
  check((await tid("sharing-switch").getAttribute("aria-checked")) === "false", `${vp.name} consent: switch should be remembered`);
  await tid("sharing-switch").click();
  await tid("back").click();
  await open("S-02", moment("S-02", /cuff reading requested/i));
  await tid("open-history").click();
  await tid("history").waitFor();
  await shot("history-sleep-only");
  await open("R-01", index.demo.end);
  await tid("open-history").click();
  await tid("history").waitFor();
  await shot("history-real-band");

  // ---------- the call-now screens at the size the demo video is recorded (1440x810) ----------
  if (!vp.isMobile) {
    await page.setViewportSize({ width: 1440, height: 810 });
    await open("S-02", moment("S-02", /severe range/i));
    await tid("result").waitFor();
    await fits("S-02 call now at 1440x810", ["result-hero", "call-care-team", "call-911"]);
    await shot("810-s02-result-call-now");
    await open("S-03", moment("S-03", /shock index/i));
    await tid("result").waitFor();
    check((await tid("result").getAttribute("data-emergency-first")) === "1", `${vp.name} S-03 scripted: expected 911 first`);
    await fits("S-03 911 first at 1440x810", ["result-hero", "call-911", "call-care-team"]);
    await shot("810-s03-result-911-first");
    await page.setViewportSize({ width: vp.width, height: vp.height });
  }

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
