// Walks the mother's app like a presenter would and saves screenshots at desktop and phone sizes.
// Usage (dev server on :3000):  node scripts/mother-screens.mjs [baseUrl]
// Output: ../qa/screens/cycle2-mother/{desktop,phone}/NN-name.jpg  (override the folder name with OUT_NAME)
// Short run, new states only:  ONLY=new node scripts/mother-screens.mjs   (writes ../qa/screens/cycle3-mother)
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
// ONLY=new runs just the cycle-3 walks (one-tap rough night, the waiting check-in, the fit coach) into cycle3-mother.
const ONLY_NEW = process.env.ONLY === "new";
const OUT = path.resolve(here, "../../qa/screens", process.env.OUT_NAME || (ONLY_NEW ? "cycle3-mother" : "cycle2-mother"));
fs.rmSync(OUT, { recursive: true, force: true });
const patientFile = (id) => JSON.parse(fs.readFileSync(path.join(here, `../public/artifacts/patients/${id}.json`), "utf8"));
const MIN = 60 * 1000;
const HOUR = 60 * MIN;
// 3:00 AM Central on a given date of the demo (December is UTC-6).
const threeAm = (y, m, d) => Date.UTC(y, m - 1, d, 3) - index.tz_offset_min * MIN;
const rules = JSON.parse(fs.readFileSync(path.join(here, "../public/artifacts/clinical_rules.json"), "utf8"));
// The first 3:00 AM after the real wearer's general check-in was sent (the date moves when artifacts are rebuilt).
const r01Night = (() => {
  const ask = patientFile("R-01").timeline.find((e) => e.level >= 2);
  if (!ask) throw new Error("R-01 has no check-in in the artifacts");
  const d = new Date(ask.t + index.tz_offset_min * MIN);
  let t = threeAm(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  if (t <= ask.t) t += 24 * HOUR;
  return t;
})();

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
  // "Send this to someone": the desktop run has no share sheet and must fall back to the clipboard;
  // the phone run gets a stand-in share sheet that records what was shared. Neither touches the network.
  if (vp.isMobile) {
    await ctx.addInitScript(() => {
      window.__shared = [];
      Object.defineProperty(Navigator.prototype, "share", { configurable: true, value: async (d) => void window.__shared.push(d) });
    });
  } else {
    await ctx.grantPermissions(["clipboard-read", "clipboard-write"]);
    await ctx.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, "share", { configurable: true, value: undefined });
    });
  }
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

  // Same as open(), with her replies already on file (the live store), as if she had answered earlier.
  async function openSeeded(id, t, responses) {
    await page.goto(`${BASE}/mother?patient=${id}`);
    await page.evaluate(
      ([ck, lk, tt, pid, rs]) => {
        localStorage.setItem(ck, JSON.stringify({ t: tt }));
        localStorage.setItem(lk, JSON.stringify({ [pid]: rs }));
      },
      [CLOCK_KEY, LIVE_KEY, t, id, responses],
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
      // Back to the top first, or the sticky header is drawn in the middle of the full-page capture.
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(80);
      await page.screenshot({ path: path.join(dir, `${base}.jpg`), type: "jpeg", quality: 82, fullPage: true });
    } else {
      await page.screenshot({ path: path.join(dir, `${base}.jpg`), type: "jpeg", quality: 82 });
      // The phone frame scrolls inside itself: capture the lower half too when there is one.
      const more = await app.evaluate((el) => {
        const sc = el.parentElement;
        if (!sc || sc.scrollHeight - sc.clientHeight < 24) return false;
        sc.scrollTop = sc.scrollHeight;
        return true;
      });
      if (more) {
        await page.waitForTimeout(100);
        await page.screenshot({ path: path.join(dir, `${base}-scrolled.jpg`), type: "jpeg", quality: 82 });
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
      // A red-flag yes ends the questions at once, so later answers may have nothing to tap.
      const btn = tid(yes ? "answer-yes" : "answer-no");
      try {
        await btn.waitFor({ timeout: 1500 });
      } catch {
        break;
      }
      await btn.click();
    }
  }

  async function enterReading(sys, dia, pulse) {
    await tid("cuff-sys").fill(String(sys));
    await tid("cuff-dia").fill(String(dia));
    await tid("cuff-pulse").fill(pulse ? String(pulse) : "");
  }

  // S-01 at the infection check-in: answer the seven questions, stop on the thermometer step.
  async function toThermometer(answers = [false, false, false, false, false, false, false]) {
    await open("S-01", moment("S-01", /check-in sent/i));
    await tid("checkin-start").click();
    await answer(answers);
    await tid("temperature-step").waitFor();
  }
  async function typeTemperature(value, unit) {
    await tid(unit === "C" ? "temperature-unit-c" : "temperature-unit-f").click();
    await tid("temperature-input").fill(String(value));
    await tid("temperature-save").click();
  }
  const reload = async () => {
    await page.reload();
    await app.waitFor();
    await page.waitForTimeout(250);
  };
  // "Your band keeps learning..." is said once, on the calm home only.
  const learningLines = async () => ((await app.innerText()).match(/keeps learning what is normal/g) || []).length;
  // What "Send this to someone" handed over: the share sheet on the phone run, the clipboard on desktop.
  async function handoff(label, { now, includes }) {
    await tid("send-to-someone").scrollIntoViewIfNeeded();
    await tid("send-to-someone").click();
    await tid("send-confirm").waitFor();
    const how = await tid("send-confirm").getAttribute("data-sent");
    check(how === (vp.isMobile ? "shared" : "copied"), `${vp.name} ${label}: expected ${vp.isMobile ? "the share sheet" : "the clipboard"}, got "${how}"`);
    if (!vp.isMobile) check(/Copied\./.test(await tid("send-confirm").innerText()), `${vp.name} ${label}: visible "Copied." confirmation missing`);
    const text = vp.isMobile ? await page.evaluate(() => window.__shared.at(-1)?.text ?? "") : await page.evaluate(() => navigator.clipboard.readText());
    check(/Care team line: \(555\) 555-0100/.test(text), `${vp.name} ${label}: hand-off should carry the care line: ${text}`);
    check(/What to tell them: "/.test(text), `${vp.name} ${label}: hand-off should carry what to tell them: ${text}`);
    check(now ? /call my care team now|call 911 for me/i.test(text) : /should hear from me today/i.test(text), `${vp.name} ${label}: hand-off urgency wording: ${text}`);
    for (const inc of includes) check(text.includes(inc), `${vp.name} ${label}: hand-off should include "${inc}": ${text}`);
    check(!/mastitis|sepsis|preeclampsia|hypertension|infection|hemorrhage/i.test(text), `${vp.name} ${label}: hand-off names a condition: ${text}`);
    return text;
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

  // ---------- cycle 3: one-tap "rough night", the waiting check-in, the fit coach ----------
  const localT = (y, m, d, h, min = 0) => Date.UTC(y, m - 1, d, h, min) - index.tz_offset_min * MIN;
  const noCondition = async (label) =>
    check(!/mastitis|sepsis|preeclampsia|hypertension|infection|hemorrhage|heart failure|cardiomyopathy/i.test(await app.innerText()), `${vp.name} ${label}: names a condition`);
  async function newWalks() {
    // S-04, the general check-in: Start is still the first action, the one-tap answer is second.
    await open("S-04", moment("S-04", /first check-in/i));
    await tid("checkin-card").waitFor();
    {
      const order = await tid("checkin-card").evaluate((el) => [...el.querySelectorAll("button, a")].map((b) => b.getAttribute("data-testid")));
      check(order[0] === "checkin-start" && order[1] === "quick-rough-night", `${vp.name} S-04: Start should come first, then the one-tap answer: ${order}`);
      check((await tid("quick-rough-night").innerText()).trim() === "Rough night, the baby was up. I'm fine.", `${vp.name} S-04: one-tap wording`);
      check((await tid("nothing-sent").innerText()).trim() === "Nothing is sent until you finish.", `${vp.name} S-04: "Nothing is sent until you finish." missing`);
      check((await tid("call-any-time").count()) === 1, `${vp.name} S-04: "Call your care team any time" missing on home`);
      check((await tid("checkin-card").getAttribute("data-wait")) === "fresh", `${vp.name} S-04: a new check-in should not read as waiting`);
    }
    await tapTargets("S-04 general card");
    await shot("s04-general-card-with-one-tap");
    await tid("quick-rough-night").click();
    await tid("rough-night-thanks").waitFor();
    check((await tid("home").getAttribute("data-status")) === "reassured", `${vp.name} S-04: one tap should reassure`);
    check((await app.getAttribute("data-level")) !== "3", `${vp.name} S-04: one tap must not route`);
    check(
      (await tid("rough-night-thanks").innerText()).trim() ===
        "Thanks. Your care team can see you said it was a rough night. If that changes, the full check-in is still here.",
      `${vp.name} S-04: rough-night thanks wording`,
    );
    check((await tid("reassured-why").count()) === 0, `${vp.name} S-04: one tap should not claim "your answers say you are okay"`);
    {
      const stored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "{}"), LIVE_KEY);
      const r = (stored["S-04"] || []).at(-1);
      check(r && r.type === "checkin" && r.kind === "general" && r.quick === "rough_night" && Object.keys(r.answers || {}).length === 0, `${vp.name} S-04: stored one-tap answer: ${JSON.stringify(r)}`);
    }
    await tapTargets("S-04 rough night reassured");
    await noCondition("S-04 rough night");
    await shot("s04-rough-night-reassured");
    // It survives a reload, and the clinician link still goes to her record.
    await reload();
    await tid("rough-night-thanks").waitFor();
    if (!vp.isMobile) {
      const link = page.getByTestId("care-link");
      check((await link.getAttribute("href")) === "/patient/S-04", `${vp.name} S-04: care link href`);
      await link.click();
      await page.waitForURL(/\/patient\/S-04/);
      await page.waitForTimeout(1500);
      // The patient page belongs to the clinician build: a note, not a failure of the phone.
      const body = await page.locator("body").innerText();
      const said = body.split("\n").filter((l) => /rough night/i.test(l));
      console.log(said.length ? `  clinician view says: ${said.slice(0, 3).join(" | ")}` : `  note: the clinician view does not mention the rough night yet`);
      n += 1;
      await page.screenshot({ path: path.join(dir, `${String(n).padStart(2, "0")}-s04-rough-night-clinician-view.jpg`), type: "jpeg", quality: 82 });
      await page.goBack();
      await app.waitFor();
      await tid("rough-night-thanks").waitFor();
    }
    // "Answer the full questions instead" reopens the same questions; her full answers replace the one tap.
    await tid("quick-full-instead").click();
    await tid("checkin-flow").waitFor();
    await shot("s04-rough-night-full-questions-instead");
    await answer([false, false, true]);
    await tid("home").waitFor();
    check((await tid("home").getAttribute("data-status")) === "reassured", `${vp.name} S-04: full answers after the one tap should still reassure`);
    check((await tid("rough-night-thanks").count()) === 0 && (await tid("reassured-why").count()) === 1, `${vp.name} S-04: full answers should replace the one-tap card`);

    // Targeted check-ins never offer the one tap.
    await open("S-04", moment("S-04", /targeted check-in/i));
    await tid("checkin-card").waitFor();
    check((await tid("quick-rough-night").count()) === 0, `${vp.name} S-04 targeted: the one-tap answer must not be offered`);
    await open("S-01", moment("S-01", /check-in sent/i));
    await tid("checkin-card").waitFor();
    check((await tid("quick-rough-night").count()) === 0, `${vp.name} S-01 infection check-in: the one-tap answer must not be offered`);
    check((await tid("nothing-sent").count()) === 1, `${vp.name} S-01: "Nothing is sent until you finish." missing`);
    await shot("s01-infection-card-no-one-tap");
    await open("S-02", moment("S-02", /cuff reading requested/i));
    await tid("checkin-card").waitFor();
    check((await tid("quick-rough-night").count()) === 0, `${vp.name} S-02 cuff check-in: the one-tap answer must not be offered`);
    await shot("s02-cuff-card-no-one-tap");
    await open("S-03", moment("S-03", /pattern flagged/i));
    if (await tid("checkin-card").count()) check((await tid("quick-rough-night").count()) === 0, `${vp.name} S-03 bleeding check: the one-tap answer must not be offered`);

    // R-01, real band: no baby in the sentence.
    const r01Ask = patientFile("R-01").timeline.find((e) => e.level >= 2).t;
    await open("R-01", r01Ask + 30 * MIN);
    await tid("checkin-card").waitFor();
    check((await tid("quick-rough-night").innerText()).trim() === "Rough night. I'm fine.", `${vp.name} R-01: one-tap wording for a wearer with no delivery date`);
    check((await tid("checkin-title").innerText()).trim() === "A quick check-in", `${vp.name} R-01: a new check-in keeps its title`);
    await shot("r01-general-card-with-one-tap");

    // Waiting past half of the 12-hour window: a softer card, the same Start.
    await open("R-01", r01Ask + 7 * HOUR);
    await tid("checkin-card").waitFor();
    check((await tid("checkin-card").getAttribute("data-wait")) === "nudge", `${vp.name} R-01 +7h: expected the nudge`);
    check((await tid("checkin-title").innerText()).trim() === "Still here when you have a minute.", `${vp.name} R-01 +7h: nudge title`);
    check((await tid("checkin-waiting").count()) === 0, `${vp.name} R-01 +7h: no care-team line before the window has passed`);
    check((await app.getAttribute("data-level")) === "2", `${vp.name} R-01 +7h: still level 2`);
    await tapTargets("R-01 nudge");
    await shot("r01-checkin-waiting-half-window");

    // Past the window (the next morning): she is told a call may come.
    const r01Late = Math.min(index.demo.end, localT(2026, 12, 5, 9));
    await open("R-01", r01Late);
    await tid("checkin-card").waitFor();
    check(r01Late - r01Ask >= 12 * HOUR, `${vp.name} R-01: the late moment is not past the 12-hour window`);
    check((await tid("checkin-card").getAttribute("data-wait")) === "overdue", `${vp.name} R-01 late: expected the overdue card`);
    check(
      (await tid("checkin-waiting").innerText()).trim() === "Your care team may call or message you to check in. You can still answer here.",
      `${vp.name} R-01 late: overdue wording`,
    );
    {
      const t = (await app.innerText()).toLowerCase();
      for (const w of ["overdue", "urgent", "alert", "warning", "911", "missed"]) check(!t.includes(w), `${vp.name} R-01 late: the waiting card contains "${w}"`);
      const order = await tid("checkin-card").evaluate((el) => [...el.querySelectorAll("button, a")].map((b) => b.getAttribute("data-testid")));
      check(order[0] === "checkin-start", `${vp.name} R-01 late: Start should stay the first action: ${order}`);
    }
    await shot("r01-checkin-waiting-past-window");
    await tid("checkin-start").click();
    await tid("question-text").waitFor();

    // The care team left a message yesterday afternoon.
    const leftT = r01Ask + 13 * HOUR > r01Late ? r01Late - HOUR : localT(2026, 12, 4, 16, 15);
    await openSeeded("R-01", r01Late, [{ t: leftT, type: "care_outreach", text: "Left a message" }]);
    await tid("checkin-card").waitFor();
    check((await tid("checkin-card").getAttribute("data-wait")) === "outreach", `${vp.name} R-01 outreach: expected the outreach card`);
    {
      const line = (await tid("checkin-waiting").innerText()).trim();
      check(/^Your care team tried to reach you (today|yesterday) at \d+:\d\d [AP]M\. Please call them back or answer here\.$/.test(line), `${vp.name} R-01 outreach wording: ${line}`);
      check((await tid("call-back").getAttribute("href")) === "tel:+15555550100", `${vp.name} R-01 outreach: call-back link`);
    }
    await tapTargets("R-01 outreach");
    await noCondition("R-01 outreach");
    await shot("r01-checkin-care-team-tried");
    // "Reached her": they got through, so the phone does not say "tried".
    await openSeeded("R-01", r01Late, [{ t: leftT, type: "care_outreach", text: "Reached her" }]);
    await tid("checkin-card").waitFor();
    check(/^Your care team spoke with you /.test((await tid("checkin-waiting").innerText()).trim()), `${vp.name} R-01 reached: wording`);
    check((await tid("call-back").count()) === 0, `${vp.name} R-01 reached: no call-back link when they got through`);

    // R-32: three days without an answer.
    await open("R-32", localT(2026, 12, 4, 12));
    if (await tid("checkin-card").count()) {
      check((await tid("checkin-card").getAttribute("data-wait")) === "overdue", `${vp.name} R-32 day 3: expected the overdue card`);
      await shot("r32-checkin-unanswered-three-days");
    } else {
      console.log(`  note: R-32 has no open check-in at Dec 4 noon in these artifacts`);
    }

    // At 3 am the waiting check-in is no louder than the usual night line.
    await open("R-01", localT(2026, 12, 5, 3));
    await tid("night-brief-line").waitFor();
    check((await tid("night-brief-line").innerText()).trim() === "This can wait until morning. Or do it now: about a minute.", `${vp.name} R-01 3 am: night line changed`);
    check((await tid("checkin-waiting").count()) === 0, `${vp.name} R-01 3 am: the night brief should not carry the care-team line`);
    await shot("r01-checkin-waiting-3am-brief");

    // Fit coach: the evening after the one night the real band's pulse signal was weak.
    await open("R-01", localT(2026, 12, 1, 18));
    await tid("home").waitFor();
    check((await tid("checkin-card").count()) === 0, `${vp.name} R-01 Dec 1: expected a calm home`);
    check(
      (await tid("fit-coach").innerText()).trim() === "Your band was a little loose last night, so some readings were skipped. Sliding it one notch tighter helps.",
      `${vp.name} R-01 Dec 1: fit-coach wording`,
    );
    await shot("r01-fit-coach-dec1");
    // Only for that night: the next evening it is gone. Never on a check-in home, never for a simulated mother.
    await open("R-01", localT(2026, 12, 2, 18));
    check((await tid("fit-coach").count()) === 0, `${vp.name} R-01 Dec 2: the fit coach should be gone`);
    await open("R-01", r01Ask + 30 * MIN);
    check((await tid("fit-coach").count()) === 0, `${vp.name} R-01 check-in: no fit coach beside a check-in`);
    await open("S-01", moment("S-01", /before/i));
    const l0 = await neutral();
    check((await tid("fit-coach").count()) === 0, `${vp.name} S-01: no fit coach for a simulated mother`);
    await open("S-01", moment("S-01", /^watch/i));
    check((await neutral()) === l0, `${vp.name} S-01: level 1 phone text differs from level 0`);
  }

  if (ONLY_NEW) {
    await newWalks();
    check(/Not a medical device\. Demonstration only\./.test(await page.locator("body").innerText()), `${vp.name}: disclaimer missing`);
    check(errors.length === 0, `${vp.name}: console errors: ${errors.slice(0, 5).join(" | ")}`);
    await browser.close();
    return;
  }

  // ---------- S-01: quiet, watch (still calm), check-in, live answers, same-day result ----------
  await open("S-01", moment("S-01", /before/i));
  await calmText("S-01 quiet");
  const quiet = await neutral();
  const sleepLine = await tid("night-sleep").innerText();
  check(/of sleep in \d+ stretches\. Your longest stretch was (about|less than)/i.test(sleepLine), `${vp.name} S-01: sleep line should use stretches: ${sleepLine}`);
  const n0 = patientFile("S-01").nights.filter((n) => n.t <= moment("S-01", /before/i)).pop();
  check(!/about 8 hours/i.test(sleepLine) || Math.round(n0.asleep_hours * 2) / 2 === 8, `${vp.name} S-01: "about 8 hours" without data: ${sleepLine}`);
  check((await learningLines()) === 1, `${vp.name} S-01 quiet: "keeps learning" should appear exactly once on the calm home`);
  {
    // The greeting is the headline; the day count is the small line under it.
    const sizes = await app.evaluate((el) => {
      const px = (id) => parseFloat(getComputedStyle(el.querySelector(`[data-testid="${id}"]`)).fontSize);
      return { greeting: px("greeting"), day: px("day-line"), tag: el.querySelector('[data-testid="greeting"]').tagName };
    });
    check(sizes.tag === "H1" && sizes.greeting > sizes.day * 1.6, `${vp.name} S-01 home: greeting should be the headline and the day small: ${JSON.stringify(sizes)}`);
    check(/^Day \d+$/.test((await tid("day-line").innerText()).trim()), `${vp.name} S-01 home: day line should read "Day N"`);
  }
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
  check(/7 short questions · about 1 minute/i.test(await tid("checkin-card").innerText()), `${vp.name} S-01 prompt: "about 1 minute" missing at the start`);
  check((await learningLines()) === 0, `${vp.name} S-01 prompt: "keeps learning" should not be on the check-in home`);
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
  check((await tid("checkin-flow").getAttribute("data-question")) === "breathless", `${vp.name} S-01: last question should be the emergency one`);
  await shot("s01-question-7-red-flag");
  await answer([false]);
  await tid("temperature-step").waitFor();
  await tapTargets("S-01 thermometer");
  await shot("s01-thermometer-empty");
  await tid("temperature-input").fill("38.4");
  await tid("temperature-save").click();
  await tid("temperature-error").waitFor();
  check(await tid("temperature-step").isVisible(), `${vp.name} S-01: a wrong-unit entry must stay on the thermometer step`);
  check(/Yes, it is 38\.4 °C/.test(await tid("temperature-fix").innerText()), `${vp.name} S-01: one-tap unit correction missing`);
  await tapTargets("S-01 thermometer wrong unit");
  await shot("s01-thermometer-wrong-unit");
  await tid("temperature-unit-c").click();
  await tid("temperature-save").click();
  await tid("result").waitFor();
  check((await tid("result").getAttribute("data-urgency")) === "same_day", `${vp.name} S-01: live answers should route same day`);
  const s01 = (await app.innerText()).toLowerCase();
  check(!/mastitis|you have an? (infection|breast infection)|possible breast infection/.test(s01), `${vp.name} S-01: result reads like a diagnosis`);
  check(s01.includes("call your care team today"), `${vp.name} S-01: missing "Call your care team today"`);
  check(s01.includes("my temperature was 38.4 °c"), `${vp.name} S-01: thermometer reading missing from what-to-say`);
  check((await learningLines()) === 0, `${vp.name} S-01 result: "keeps learning" should not be on a result`);
  check((await tid("calm-line").count()) === 0, `${vp.name} S-01 same-day: the "most women who call" line belongs to call-now only`);
  await tapTargets("S-01 result");
  await noDemoInApp("S-01 result");
  await shot("s01-result-same-day-live");
  // Nobody answered, same day: try again, and 911 if she feels worse.
  await tid("nobody-answered").click();
  check(/Try again in 15 minutes\.\s+If you feel worse, call 911\./.test(await tid("no-answer-next").innerText()), `${vp.name} S-01 same-day: "Nobody answered" next step wording`);
  await tapTargets("S-01 same-day nobody answered");
  await shot("s01-same-day-nobody-answered");
  await handoff("S-01 same-day", { now: false, includes: ["a painful or tender breast", "My last readings: temperature 38.4 °C."] });
  await tapTargets("S-01 same-day sent");
  await shot("s01-same-day-sent-to-someone");

  // scrub back before the episode: the calm home returns
  await open("S-01", moment("S-01", /before/i), { clearLive: false });
  await calmText("S-01 scrubbed back");
  await shot("s01-scrubbed-back-calm");

  // red flag: feels very unwell. Call now, care team first, 911 as the fallback. Thermometer skipped.
  await open("S-01", moment("S-01", /check-in sent/i));
  await tid("checkin-start").click();
  await answer([false, false, true, false, false, true]);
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
  check(
    (await tid("calm-line").innerText()).trim() === "Please call now, even if you feel all right. Most women who call are fine after being checked.",
    `${vp.name} S-01 very unwell: calm line under the hero missing`,
  );
  await fits("S-01 very unwell", ["result-hero", "calm-line", "call-care-team", "nobody-answered", "call-911"]);
  await shot("s01-result-very-unwell-call-now");

  // ---------- thermometer tiers (rules version 3) ----------
  // 39.5 °C with every answer "no": call now, care team first.
  await toThermometer();
  await typeTemperature("39.5", "C");
  await tid("result").waitFor();
  check((await tid("result").getAttribute("data-urgency")) === "now", `${vp.name} thermometer: 39.5 °C with all-no answers should route now`);
  check((await tid("result").getAttribute("data-emergency-first")) === "0", `${vp.name} thermometer: 39.5 °C is care team first`);
  {
    const t = await app.innerText();
    check(t.includes("Your temperature reading is high enough that your care team should hear from you now."), `${vp.name} thermometer 39.5: reason sentence: ${t}`);
    check(t.includes("My temperature was 39.5 °C."), `${vp.name} thermometer 39.5: what-to-say should carry the reading`);
    check(/CONTACT CARE TEAM · NOW/i.test(await tid("result-eyebrow").innerText()), `${vp.name} thermometer 39.5: eyebrow`);
    check(!/sepsis|infection|fever/i.test(t), `${vp.name} thermometer 39.5: names a condition`);
  }
  await tapTargets("thermometer 39.5 result");
  await fits("thermometer 39.5 call now", ["result-hero", "calm-line", "call-care-team", "nobody-answered", "call-911"]);
  await shot("thermo-39-5-all-no-call-now");
  // Nobody answered on a call-now screen: 911 is the next step.
  await tid("nobody-answered").click();
  check(/Nobody answered: call 911 now\./.test(await tid("no-answer-next").innerText()), `${vp.name} call-now: "Nobody answered" next step wording`);
  {
    const order = await callOrder();
    check(order[1]?.href === "tel:911" && order[1]?.h >= 64, `${vp.name} call-now nobody answered: 911 should become a big button: ${JSON.stringify(order)}`);
    const solid = await tid("call-911").evaluate((el) => getComputedStyle(el).backgroundColor);
    check(!/rgba\(0, 0, 0, 0\)|rgb\(255, 255, 255\)/.test(solid), `${vp.name} call-now nobody answered: 911 should turn solid: ${solid}`);
  }
  await tapTargets("call-now nobody answered");
  await fits("call-now nobody answered", ["result-hero", "call-care-team", "no-answer-next", "call-911"]);
  await shot("call-now-nobody-answered");
  await handoff("thermometer 39.5", { now: true, includes: ["My last readings: temperature 39.5 °C.", "If nobody answers, call 911."] });
  await shot("call-now-sent-to-someone");

  // 35.2 °C with every answer "no": same-day.
  await toThermometer();
  await typeTemperature("35.2", "C");
  await tid("result").waitFor();
  check((await tid("result").getAttribute("data-urgency")) === "now", `${vp.name} thermometer: 35.2 °C should route now`);
  check(
    (await app.innerText()).includes("Your temperature reading is lower than expected. This needs to be checked right away."),
    `${vp.name} thermometer 35.2: reason sentence`,
  );
  await shot("thermo-35-2-same-day");

  // 38.0 °C exactly is the same-day tier; 37.4 °C with all-no answers reassures.
  await toThermometer();
  await typeTemperature("38.0", "C");
  await tid("result").waitFor();
  check((await tid("result").getAttribute("data-urgency")) === "same_day", `${vp.name} thermometer: 38.0 °C should route same day`);
  check(
    (await app.innerText()).includes("Your temperature reading is high enough that your care team should hear from you today."),
    `${vp.name} thermometer 38.0: reason sentence`,
  );
  await toThermometer();
  await typeTemperature("37.4", "C");
  await tid("home").waitFor();
  check((await tid("home").getAttribute("data-status")) === "reassured", `${vp.name} thermometer: 37.4 °C with all-no answers should reassure`);
  check(
    /Your band noticed a change, and you told us you have none of the symptoms we asked about\./.test(await tid("reassured-why").innerText()),
    `${vp.name} reassured: the line that explains why she was asked is missing`,
  );
  check((await learningLines()) === 0, `${vp.name} reassured: "keeps learning" should not be on the reassured home`);
  await shot("thermo-37-4-reassured-with-why");

  // Wrong unit, "39" typed in °F mode: she stays on the step with a one-tap correction.
  await toThermometer();
  await typeTemperature("39", "F");
  await tid("temperature-error").waitFor();
  check(await tid("temperature-step").isVisible(), `${vp.name} wrong unit: must stay on the thermometer step`);
  check((await tid("temperature-fix").innerText()).trim() === "Yes, it is 39 °C", `${vp.name} wrong unit: expected "Yes, it is 39 °C"`);
  check(await tid("temperature-retype").isVisible(), `${vp.name} wrong unit: "type it again" choice missing`);
  check(/Skip/.test(await tid("temperature-skip").innerText()), `${vp.name} wrong unit: Skip missing`);
  await tapTargets("wrong unit 39 F");
  await shot("thermo-wrong-unit-39-in-f");
  await tid("temperature-fix").click();
  await tid("result").waitFor();
  check((await tid("result").getAttribute("data-urgency")) === "now", `${vp.name} wrong unit: 39 corrected to °C should route now`);
  check((await app.innerText()).includes("My temperature was 39 °C."), `${vp.name} wrong unit: corrected reading should be in what-to-say`);
  await shot("thermo-wrong-unit-39-corrected-call-now");

  // "102" typed in °C mode: corrected to °F with one tap (38.9 °C, same-day).
  await toThermometer();
  await typeTemperature("102", "C");
  await tid("temperature-error").waitFor();
  check((await tid("temperature-fix").innerText()).trim() === "Yes, it is 102 °F", `${vp.name} wrong unit: expected "Yes, it is 102 °F"`);
  await shot("thermo-wrong-unit-102-in-c");
  await tid("temperature-fix").click();
  await tid("result").waitFor();
  check((await tid("result").getAttribute("data-urgency")) === "same_day", `${vp.name} wrong unit: 102 °F should route same day`);
  check((await app.innerText()).includes("My temperature was 102 °F."), `${vp.name} wrong unit: reading should stay in her unit`);

  // "No, let me type it again" clears the field and keeps her on the step.
  await toThermometer();
  await typeTemperature("39", "F");
  await tid("temperature-retype").click();
  check((await tid("temperature-input").inputValue()) === "" && (await tid("temperature-error").count()) === 0, `${vp.name} wrong unit: retype should clear the field and the hint`);
  // A number that fits neither unit: no correction offered, still on the step; Skip continues as before.
  await tid("temperature-input").fill("55");
  await tid("temperature-save").click();
  await tid("temperature-error").waitFor();
  check((await tid("temperature-fix").count()) === 0 && (await tid("temperature-step").isVisible()), `${vp.name} unreadable temperature: stays on the step with no correction`);
  await shot("thermo-unreadable-stays-on-step");
  await tid("temperature-skip").click();
  await tid("home").waitFor();
  check((await tid("home").getAttribute("data-status")) === "reassured", `${vp.name} thermometer skipped after a hint: flow should continue as before`);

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
  check(/4 short questions · about 1 minute/i.test(await tid("checkin-card").innerText()), `${vp.name} S-02 prompt: "about 1 minute" missing at the start`);
  check(/a blood pressure reading comes after/i.test(await tid("checkin-card").innerText()), `${vp.name} S-02 prompt: should say a blood pressure reading follows`);
  await shot("s02-checkin-prompt");
  await tid("checkin-start").click();
  await shot("s02-question-1");
  await answer([false, false, false, true]);
  // new swelling alone already means a same-day call; the cuff still follows
  // (a headache with a raised first reading would route call-now at once: covered by the engine tests)
  await tid("cuff-intro").waitFor();
  check(
    (await tid("cuff-routed-line").innerText()).includes("Your care team should hear from you today. Let's also get your blood pressure."),
    `${vp.name} S-02: cuff intro should say the care team should hear from her today`,
  );
  check(/about 10 minutes in total/i.test(await app.innerText()), `${vp.name} S-02 cuff intro: "about 10 minutes in total" missing`);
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
  check((await tid("calm-line").count()) === 1, `${vp.name} S-02 call now: calm line missing`);
  await fits("S-02 call now", ["result-hero", "calm-line", "call-care-team", "nobody-answered", "call-911"]);
  await shot("s02-result-call-now");
  await handoff("S-02 call now", { now: true, includes: ["new swelling in my face or hands", "My last readings: blood pressure 152/96 and 164/108, pulse 76."] });
  await shot("s02-call-now-sent-to-someone");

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

  // new swelling alone, both readings in range: still a same-day call (rules version 3)
  await startBp([false, false, false, true]);
  await saveReading(118, 76);
  await tid("cuff-wait").waitFor();
  await demo("cuff-skip-wait");
  await saveReading(120, 78);
  await tid("result").waitFor();
  check((await tid("result").getAttribute("data-urgency")) === "same_day", `${vp.name} S-02: swelling alone with an in-range cuff should route same day`);
  {
    const t = await app.innerText();
    check(/call your care team today/i.test(t) && !/nothing more to do/i.test(t), `${vp.name} S-02 swelling: wording`);
    check(t.includes("new swelling in my face or hands") && t.includes("118/76 and 120/78"), `${vp.name} S-02 swelling: what-to-say should carry the symptom and readings`);
    check(t.includes("What you told us should be checked by your care team today, whatever your cuff shows."), `${vp.name} S-02 swelling: reason sentence`);
  }
  await shot("s02-swelling-alone-normal-cuff-same-day");

  // 118/76 with a pulse of 150 and no symptoms: shock index, call now on the first reading
  await startBp([false, false, false, false]);
  await enterReading(118, 76, 150);
  await shot("s02-cuff-118-76-pulse-150");
  await tid("cuff-save").click();
  await tid("result").waitFor();
  check((await tid("result").getAttribute("data-urgency")) === "now", `${vp.name} S-02: 118/76 with pulse 150 should route now (shock index)`);
  {
    const t = await app.innerText();
    check(t.includes("Your pulse is fast compared with your blood pressure. This needs to be checked right away."), `${vp.name} S-02 shock index: reason sentence`);
    check(t.includes("My blood pressure reading was 118/76. My pulse was 150."), `${vp.name} S-02 shock index: what-to-say should carry the pulse: ${t}`);
    check(!/shock/i.test(t), `${vp.name} S-02 shock index: clinical term shown to her`);
  }
  await fits("S-02 shock index call now", ["result-hero", "calm-line", "call-care-team", "nobody-answered", "call-911"]);
  await shot("s02-shock-index-call-now");

  // she leaves during the wait and comes back: no starting over
  await startBp([false, false, false, false]);
  await saveReading(118, 76);
  await tid("cuff-wait").waitFor();
  check(/pick up at your second reading/i.test(await tid("cuff-leave-note").innerText()), `${vp.name} resume: the wait screen should say she can leave`);
  await page.waitForTimeout(2200);
  await reload(); // the app was closed and opened again
  await tid("cuff-wait").waitFor();
  {
    const left = await tid("cuff-countdown").innerText();
    check(/^4:5\d$/.test(left.trim()), `${vp.name} resume: the rest should keep counting while she is away, got ${left}`);
    check(/First reading: 118\/76/.test(await tid("cuff-last").innerText()), `${vp.name} resume: first reading should still be shown`);
  }
  await shot("resume-reopened-during-wait");
  await tid("back").click(); // she taps Home on purpose
  await tid("checkin-card").waitFor();
  {
    const t = await tid("checkin-card").innerText();
    check(/Your first reading \(118\/76\) is saved, so you do not need to start over\./.test(t), `${vp.name} resume: home card should say the first reading is saved: ${t}`);
    check(/About 5 minutes of rest left\./.test(t) && /Pick up where I left off/.test(t), `${vp.name} resume: home card should offer to pick up: ${t}`);
  }
  await tapTargets("resume home card");
  await shot("resume-home-card-rest-left");
  await reload();
  await tid("home").waitFor(); // she left on purpose, so a reload stays on home
  await tid("checkin-start").click();
  await tid("cuff-wait").waitFor();
  // the rest is over by the time she is back (the baby needed her): straight to the second reading
  await page.evaluate(() => {
    const k = "herbaseline:mother:cuff-place:v1";
    const v = JSON.parse(localStorage.getItem(k));
    for (const key of Object.keys(v)) v[key].waitUntil = Date.now() - 1000;
    localStorage.setItem(k, JSON.stringify(v));
  });
  await reload();
  await tid("cuff-entry").waitFor();
  check((await tid("cuff-entry").getAttribute("data-reading")) === "2", `${vp.name} resume: should reopen at reading 2 of 2`);
  check(/Your first reading \(118\/76\) is saved\./.test(await tid("cuff-resume-note").innerText()), `${vp.name} resume: second reading screen should confirm the first is saved`);
  await shot("resume-straight-to-second-reading");
  await tid("back").click();
  await tid("checkin-card").waitFor();
  check(/Add second reading/.test(await tid("checkin-card").innerText()), `${vp.name} resume: with the rest over, the home card should offer the second reading`);
  await tid("checkin-start").click();
  await tid("cuff-entry").waitFor();
  await saveReading(120, 78);
  await tid("home").waitFor();
  check((await tid("home").getAttribute("data-status")) === "reassured", `${vp.name} resume: two in-range readings should reassure`);
  check(
    /none of the symptoms we asked about\. Your readings were in the usual range\./.test(await tid("reassured-why").innerText()),
    `${vp.name} resume: reassured line with readings`,
  );
  await reload();
  await tid("home").waitFor(); // nothing left to resume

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
  check(/Rest for 15 minutes, then take one more/.test(await tid("checkin-card").innerText()), `${vp.name} S-02 repeat: the short "why" is missing`);
  await shot("s02-one-high-repeat");

  // a single low reading: no call, a calm wait, then a repeat
  await startBp([false, false, false, false]);
  await saveReading(84, 50, 62);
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
    const eyebrow = (await tid("result-eyebrow").innerText()).trim();
    check(/^emergency$/i.test(eyebrow), `${vp.name} S-03: eyebrow above "Call 911 now" should read EMERGENCY, got "${eyebrow}"`);
    check(!/contact care team · now/i.test(t), `${vp.name} S-03: old eyebrow still on the emergency screen`);
    check((await tid("calm-line").count()) === 0 && (await tid("nobody-answered").count()) === 0, `${vp.name} S-03: 911-first screen should stay as it is`);
  }
  await tapTargets("S-03 result");
  await fits("S-03 911 first", ["result-hero", "call-911", "call-care-team"]);
  await shot("s03-result-911-first");
  await handoff("S-03 911 first", { now: true, includes: ["Please call 911 for me, then my care team.", "heavy bleeding or large clots"] });
  await shot("s03-911-first-sent-to-someone");
  await tid("add-second-reading").click();
  await tid("cuff-start").click();
  await demo("cuff-fill-script");
  await shot("s03-cuff-scripted-fill");
  await tid("cuff-save").click();
  await tid("result").waitFor();
  check((await app.innerText()).includes("104/62"), `${vp.name} S-03: reading should appear in the result`);
  check((await tid("result").getAttribute("data-emergency-first")) === "1", `${vp.name} S-03: still 911 first after a reading`);
  await shot("s03-result-with-reading");

  // dizzy only: call now by her answers (the questions end there; care team first, not 911 first)
  await open("S-03", moment("S-03", /flagged/i));
  await tid("checkin-start").click();
  await answer([false, true]);
  await tid("result").waitFor();
  check((await tid("result").getAttribute("data-urgency")) === "now", `${vp.name} S-03: dizziness alone should route now`);
  check((await tid("result").getAttribute("data-emergency-first")) === "0", `${vp.name} S-03: dizziness alone is care team first`);
  await shot("s03-dizzy-only-call-now");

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
  check(
    /none of the symptoms we asked about\.$/.test((await tid("reassured-why").innerText()).trim()) && !/birth/i.test(await tid("reassured-why").innerText()),
    `${vp.name} R-01: reassured line should not mention a birth for a wearer who is not postpartum`,
  );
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
  await open("R-01", r01Night);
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
  await tid("nobody-answered").click();
  await handoff("night result", { now: false, includes: [] });
  check((await app.getAttribute("data-night")) === "0", `${vp.name} night: still not dimmed after the new actions`);
  await shot("night-3am-result-nobody-answered-and-sent");

  // reassured at 3 am: the brief line first, the new "why" line behind Show more, in the dark palette
  await open("R-01", r01Night);
  await tid("checkin-start").click();
  await answer([false, false, true]);
  await tid("home").waitFor();
  check((await app.getAttribute("data-night")) === "1", `${vp.name} night: the reassured home should be dim`);
  await tid("night-more").click();
  await tid("reassured-why").waitFor();
  {
    // new copy must be readable on the dark palette
    const c = await tid("reassured-why").evaluate((el) => {
      const rgb = (s) => s.match(/[\d.]+/g).slice(0, 3).map(Number);
      const lum = (s) => {
        const [r, g, b] = rgb(s).map((v) => {
          const x = v / 255;
          return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      let bgEl = el;
      while (bgEl && /rgba\(0, 0, 0, 0\)|transparent/.test(getComputedStyle(bgEl).backgroundColor)) bgEl = bgEl.parentElement;
      const a = lum(getComputedStyle(el).color);
      const b = lum(getComputedStyle(bgEl).backgroundColor);
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    });
    check(c >= 7, `${vp.name} night: reassured line contrast on the dark palette is ${c.toFixed(1)}:1`);
  }
  await shot("night-3am-reassured-show-more");

  // Call-now and emergency results at 3 am are never dimmed. No simulated check-in is sent before
  // 5 am, so her answers are seeded as if she had replied during a night feed (stamped 2 minutes ago).
  {
    const allNo = (kind) => Object.fromEntries(rules.checkins[kind].questions.map((q) => [q.id, false]));
    const night1 = threeAm(2026, 12, 1); // S-01: infection check-in open since the morning before
    await openSeeded("S-01", night1, [{ t: night1 - 2 * MIN, type: "checkin", kind: "infection", answers: allNo("infection"), temperature_c: 39.5 }]);
    await tid("result").waitFor();
    check(
      (await tid("result").getAttribute("data-urgency")) === "now" && (await tid("result").getAttribute("data-acked")) === "0",
      `${vp.name} night: seeded 39.5 °C should be an open call-now result`,
    );
    check((await app.getAttribute("data-night")) === "0", `${vp.name} night: a call-now result must not be dimmed`);
    check((await tid("calm-line").count()) === 1 && (await tid("nobody-answered").count()) === 1, `${vp.name} night call-now: new copy missing`);
    await fits("night call now", ["result-hero", "calm-line", "call-care-team", "nobody-answered", "call-911"]);
    await shot("night-3am-call-now-not-dimmed");

    const night2 = threeAm(2026, 12, 2); // S-03: bleeding check open since the afternoon before
    await openSeeded("S-03", night2, [{ t: night2 - 2 * MIN, type: "checkin", kind: "hemorrhage", answers: { ...allNo("hemorrhage"), bleeding_heavy: true } }]);
    await tid("result").waitFor();
    check((await tid("result").getAttribute("data-emergency-first")) === "1", `${vp.name} night: seeded heavy bleeding should be 911 first`);
    check((await app.getAttribute("data-night")) === "0", `${vp.name} night: an emergency result must not be dimmed`);
    check(/^emergency$/i.test((await tid("result-eyebrow").innerText()).trim()), `${vp.name} night emergency: eyebrow should read EMERGENCY`);
    await shot("night-3am-emergency-not-dimmed");
  }

  // an urgent check (bleeding) at night keeps its normal framing
  {
    const s03 = patientFile("S-03");
    const lateFlag = s03.timeline.find((e) => e.level >= 2 && new Date(e.t + index.tz_offset_min * MIN).getUTCHours() < 5);
    if (lateFlag) {
      await open("S-03", lateFlag.t + MIN);
      check(!/can wait until morning/i.test(await app.innerText()), `${vp.name} night: the bleeding check must not say it can wait`);
      await shot("night-urgent-check-not-softened");
      await tid("checkin-start").click();
      await answer([true, true, true]);
      await tid("result").waitFor();
      check(
        (await tid("result").getAttribute("data-emergency-first")) === "1" && (await app.getAttribute("data-night")) === "0",
        `${vp.name} night: an emergency result must not be dimmed`,
      );
      await shot("night-emergency-not-dimmed");
    } else {
      console.log("  (no night-time bleeding flag for S-03: night emergency walk skipped)");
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

  await newWalks();

  // ---------- the call-now screens at the size the demo video is recorded (1440x810) ----------
  if (!vp.isMobile) {
    await page.setViewportSize({ width: 1440, height: 810 });
    await open("S-02", moment("S-02", /severe range/i));
    await tid("result").waitFor();
    await fits("S-02 call now at 1440x810", ["result-hero", "calm-line", "call-care-team", "nobody-answered", "call-911"]);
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
