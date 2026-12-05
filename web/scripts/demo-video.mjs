// Records the demo video from the real app: both lead scenarios, then the quiet patient.
//   npm run demo                            (production build, so no dev overlay)
//   node scripts/demo-video.mjs             (or BASE_URL=http://localhost:3100 node scripts/demo-video.mjs)
// Output: ../qa/video/demo-<timestamp>.webm (+ .mp4 if ffmpeg is installed)
// Captions are an overlay added by this script for the recording only; they are not part of the app.
import { chromium } from "@playwright/test";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const OUT = path.resolve("../qa/video");
const W = 1920;
const H = 1080;
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
// Recorded at 1440x810 so the layout is the one the app is designed for, then upscaled to 1080p.
const VW = 1440;
const VH = 810;
const ctx = await browser.newContext({
  viewport: { width: VW, height: VH },
  recordVideo: { dir: path.join(OUT, "raw"), size: { width: VW, height: VH } },
});
const page = await ctx.newPage();
const t0 = Date.now();
const marks = [];

async function caption(text) {
  marks.push({ s: ((Date.now() - t0) / 1000).toFixed(1), text });
  await page.evaluate((txt) => {
    let el = document.getElementById("__cap");
    if (!el) {
      el = document.createElement("div");
      el.id = "__cap";
      el.style.cssText =
        "position:fixed;left:50%;top:66px;transform:translateX(-50%);z-index:99999;max-width:1040px;width:max-content;" +
        "background:#14211e;color:#fff;font:600 23px/1.3 'Atkinson Hyperlegible Next',system-ui,sans-serif;" +
        "padding:14px 26px;border-radius:14px;box-shadow:0 10px 40px rgba(0,0,0,.28);text-align:center;pointer-events:none";
      document.body.appendChild(el);
    }
    el.textContent = txt;
    el.style.display = txt ? "block" : "none";
  }, text);
}
const wait = (ms) => page.waitForTimeout(ms);
const app = page.getByTestId("mother-app");
async function moment(label) {
  await page.getByRole("button", { name: label }).first().click();
}
async function scrollTo(testid) {
  await page.getByTestId(testid).first().scrollIntoViewIfNeeded();
}
let PACE_TAP = 620;
async function answers(list) {
  for (const yes of list) {
    await app.getByTestId("question-text").waitFor();
    await wait(PACE_TAP);
    await app.getByTestId(yes ? "answer-yes" : "answer-no").click();
  }
}
async function cuff(sys, dia) {
  await app.getByTestId("cuff-sys").fill(String(sys));
  await app.getByTestId("cuff-dia").fill(String(dia));
  await wait(900);
  await app.getByTestId("cuff-save").click();
}

async function card(lines, ms) {
  await page.evaluate((ls) => {
    let el = document.getElementById("__card");
    if (!el) {
      el = document.createElement("div");
      el.id = "__card";
      el.style.cssText =
        "position:fixed;inset:0;z-index:100000;background:#f3f5f3;display:flex;flex-direction:column;align-items:center;" +
        "justify-content:center;gap:22px;padding:0 12%;text-align:center;color:#14211e";
      document.body.appendChild(el);
    }
    el.innerHTML = "";
    ls.forEach((l, i) => {
      const d = document.createElement("div");
      d.textContent = l;
      d.style.cssText =
        i === 0
          ? "font:500 46px/1.2 'Newsreader Variable',Georgia,serif;max-width:1000px"
          : "font:400 25px/1.4 'Atkinson Hyperlegible Next',system-ui,sans-serif;color:#55635f;max-width:900px";
      el.appendChild(d);
    });
    el.style.display = "flex";
  }, lines);
  await wait(ms);
}
async function hideCard() {
  await page.evaluate(() => {
    const el = document.getElementById("__card");
    if (el) el.style.display = "none";
  });
}
async function clockTo(iso) {
  // set the demo clock directly (Central time), then let the page pick it up
  const t = Date.parse(iso + "-06:00");
  await page.evaluate((tt) => localStorage.setItem("herbaseline:clock:v1", JSON.stringify({ t: tt })), t);
}

// ---- start clean, behind the opening card
await page.goto(`${BASE}/ward`);
await card(["Many serious complications after birth begin at home, after discharge.", "The next routine visit can be weeks away. The band she already wears sees every night."], 300);
await page.evaluate(() => {
  localStorage.removeItem("herbaseline:live:v1");
  localStorage.removeItem("herbaseline:clock:v1");
});
await page.reload();
await card(["Many serious complications after birth begin at home, after discharge.", "The next routine visit can be weeks away. The band she already wears sees every night."], 4200);
await page.getByTestId("ward-list").waitFor();
await hideCard();
await caption("Her Baseline. A postpartum ward where every row is measured against that mother's own baseline.");
await wait(3600);

// ---- real raw PPG first: the team wearer
await page.goto(`${BASE}/patient/R-01`);
await page.getByTestId("patient-detail").waitFor();
await moment(/Mild watch/);
await caption("Real band data: our own wearer, the night after a few drinks. Heart rate up, HRV down: a mild watch, for the clinician only.");
await wait(4600);
await scrollTo("ppg-panel");
await caption("Raw 50 Hz PPG from the Sensor Bio band, three wavelengths, with the beats our own pipeline found.");
await wait(5200);
await caption("That night's average beat against the baseline beat: the pulse shape drifted. One night, one person. An anecdote, and the computation behind the next patient.");
await wait(6000);

// ---- story: blood pressure pattern on a simulated mother
await page.goto(`${BASE}/patient/S-02`);
await page.getByTestId("patient-detail").waitFor();
await moment(/Cuff reading requested/);
await caption("A simulated mother, day 5. Normal blood pressure all pregnancy, heart rate normal. Her pulse shape has drifted for two nights.");
await wait(4800);
await page.getByTestId("open-phone").click();
await app.getByTestId("checkin-start").waitFor();
await caption("So her phone asks a few questions, then for the real measurement: two cuff readings.");
await wait(2200);
await app.getByTestId("checkin-start").click();
await answers([false, false, false, false]);
await app.getByTestId("cuff-start").click();
await cuff(152, 96);
await page.getByTestId("cuff-skip-wait").click();
await cuff(164, 108);
await app.getByTestId("result").waitFor();
await caption("164 over 108 is severe range. Unmistakable guidance for her.");
await wait(4000);
await page.getByTestId("care-link").click();
await page.getByTestId("action-headline").waitFor();
await caption("The clinician sees the readings, the published criterion, and that her next routine visit was weeks away.");
await wait(4600);
await page.getByTestId("ack-button").click();
await caption("The nurse acknowledges.");
await wait(1800);
await page.getByTestId("open-phone").click();
await app.waitFor();
await caption("And her phone changes: your care team is on this.");
await wait(3600);

// ---- story: infection pattern, staged
await page.goto(`${BASE}/mother?patient=S-01`);
await app.waitFor();
await moment(/Watch: first night/);
await caption("Another simulated mother. One rough night is a watch for the clinician. Her phone stays exactly as calm as any other day.");
await wait(4400);
await moment(/Check-in sent/);
await caption("A second night, and temperature joins. Now it asks her, one plain question per screen.");
await wait(2400);
await app.getByTestId("checkin-start").click();
PACE_TAP = 380;
await answers([true, true, true, false, false, false, false]);
await app.getByTestId("temperature-skip").click();
await app.getByTestId("result").waitFor();
await caption("Her answers, not the signals, decide the routing: call your care team today.");
await wait(3800);
await page.getByTestId("care-link").click();
await page.getByTestId("action-headline").waitFor();
await scrollTo("signals-panel");
await caption("Every signal against her own usual range. The infection shape comes from 288 real sepsis patients: heart rate first, temperature last.");
await wait(5200);

// ---- quiet by design, and the evidence
await page.goto(`${BASE}/quiet`);
await page.getByTestId("quiet-headline").waitFor();
await caption("Quiet by design. One signal moving alone never asks her anything. Every ignored real night is listed.");
await wait(3800);
await scrollTo("sensitivity-dial");
await page.getByTestId("sens-range").focus();
await page.keyboard.press("ArrowLeft");
await wait(1300);
await page.keyboard.press("ArrowLeft");
await caption("Move the threshold and the whole engine is re-scored on the real nights.");
await wait(2600);
await page.keyboard.press("ArrowRight");
await page.keyboard.press("ArrowRight");
await wait(1200);
await page.goto(`${BASE}/sensor-bio`);
await page.getByTestId("recovery-agreement").waitFor();
await caption("Built on the Sensor Bio REST API and raw PPG, and checked against Sensor Bio's own numbers.");
await wait(4200);
await caption("");
await card(["Her Baseline", "Flags and routes. Never diagnoses. Not a medical device. Built on the Sensor Bio band."], 3600);

const video = page.video();
await ctx.close();
await browser.close();
const stamp = new Date().toISOString().replace(/[:T]/g, "-").slice(0, 16);
const webm = path.join(OUT, `demo-${stamp}.webm`);
fs.renameSync(await video.path(), webm);
fs.rmSync(path.join(OUT, "raw"), { recursive: true, force: true });
fs.writeFileSync(path.join(OUT, `demo-${stamp}.captions.json`), JSON.stringify(marks, null, 1));
const secs = ((Date.now() - t0) / 1000).toFixed(0);
console.log(`recorded ${secs}s -> ${webm}`);
try {
  const mp4 = webm.replace(/\.webm$/, ".mp4");
  execSync(`ffmpeg -y -loglevel error -i "${webm}" -vf "scale=${W}:${H}:flags=lanczos" -c:v libx264 -pix_fmt yuv420p -crf 18 -movflags +faststart "${mp4}"`);
  console.log(`mp4 -> ${mp4}`);
} catch {
  console.log("ffmpeg not available: kept the webm only");
}
