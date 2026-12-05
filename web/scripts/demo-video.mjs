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
        "position:fixed;left:50%;bottom:118px;transform:translateX(-50%);z-index:99999;max-width:1100px;width:max-content;" +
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
async function answers(list) {
  for (const yes of list) {
    await app.getByTestId("question-text").waitFor();
    await wait(650);
    await app.getByTestId(yes ? "answer-yes" : "answer-no").click();
  }
}
async function cuff(sys, dia) {
  await app.getByTestId("cuff-sys").fill(String(sys));
  await app.getByTestId("cuff-dia").fill(String(dia));
  await wait(900);
  await app.getByTestId("cuff-save").click();
}

// ---- start clean
await page.goto(`${BASE}/ward`);
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.getByTestId("ward-list").waitFor();
await caption("Her Baseline: a postpartum ward, ranked by what changed against each mother's own baseline");
await wait(4200);

// ---- story 1: infection pattern
await page.getByTestId("ward-row-S-01").click();
await page.getByTestId("patient-detail").waitFor();
await moment(/Before anything shows/);
await caption("Patient S-01 (simulated), day 6 after birth. Everything within her usual range.");
await wait(3600);
await moment(/Watch: first night off baseline/);
await caption("One night later: heart rate and breathing move together. A watch, for the clinician only.");
await wait(4600);
await page.getByTestId("open-phone").click();
await app.getByTestId("home").waitFor();
await caption("Her phone at the same moment: calm. One rough night never alerts her.");
await wait(4000);
await moment(/Check-in sent to her phone/);
await caption("A second night, and temperature joins. Now her phone asks a few plain questions.");
await wait(3800);
await app.getByTestId("checkin-start").click();
await answers([true, true, true, false, false, false, false]);
await app.getByTestId("temperature-unit-c").click();
await app.getByTestId("temperature-input").fill("38.4");
await wait(900);
await app.getByTestId("temperature-save").click();
await app.getByTestId("result").waitFor();
await caption("Her answers, not the signals, decide the routing: call your care team today.");
await wait(4600);
await page.getByTestId("care-link").click();
await page.getByTestId("action-headline").waitFor();
await caption("The clinician sees the reason in real units, her answers, and the criterion behind the action.");
await wait(5200);
await scrollTo("signals-panel");
await caption("Every signal is judged against her own baseline band, not a population threshold.");
await wait(4600);

// ---- story 2: blood pressure pattern
await page.goto(`${BASE}/patient/S-02`);
await page.getByTestId("patient-detail").waitFor();
await moment(/Cuff reading requested/);
await caption("Patient S-02 (simulated), day 5. Heart rate is normal. The shape of her pulse has drifted for two nights.");
await wait(5000);
await page.getByTestId("open-phone").click();
await app.getByTestId("checkin-start").waitFor();
await caption("So the app asks for the real measurement: two cuff readings.");
await wait(2600);
await app.getByTestId("checkin-start").click();
await answers([true, false, false, true]);
await app.getByTestId("cuff-start").click();
await cuff(152, 96);
await page.getByTestId("cuff-skip-wait").click();
await cuff(164, 108);
await app.getByTestId("result").waitFor();
await caption("164 over 108 is severe range. Unmistakable guidance for her, and the care team is notified.");
await wait(5200);
await page.goto(`${BASE}/ward`);
await page.getByTestId("ward-list").waitFor();
await caption("Back on the ward, she is at the top with the reason and the threshold it crossed.");
await wait(4200);

// ---- the quiet patient: real band data
await page.goto(`${BASE}/patient/R-01`);
await page.getByTestId("patient-detail").waitFor();
await moment(/Short sleep: stepped down/);
await caption("Real band data: our own wearer. Two rough nights were watched and cleared. The phone stayed silent.");
await wait(3000);
await scrollTo("signals-panel");
await wait(3600);
await scrollTo("ppg-panel");
await caption("Raw 50 Hz PPG from the Sensor Bio band, with the beats our own pipeline found.");
await wait(4400);
await page.goto(`${BASE}/quiet`);
await page.getByTestId("quiet-headline").waitFor();
await caption("Quiet by design: one signal moving alone never raises anything. Every ignored night is listed.");
await wait(4800);
await page.goto(`${BASE}/sensor-bio`);
await caption("Built on the Sensor Bio REST API and raw PPG, checked against Sensor Bio's own numbers.");
await wait(4600);
await caption("Her Baseline flags and routes. It does not diagnose. Not a medical device.");
await wait(3000);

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
