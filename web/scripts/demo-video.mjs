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
// Client-side navigation keeps earlier pages mounted but hidden, so every lookup means "the visible one".
const byTestId = page.getByTestId.bind(page);
page.getByTestId = (id) => byTestId(id).filter({ visible: true }).first();
const t0 = Date.now();
const marks = [];

// Change page the way a click does (client-side), so the recording has no white "Loading" frame.
async function nav(pathAndQuery) {
  // the last caption belongs to the page we are leaving
  await page.evaluate(() => {
    const c = document.getElementById("__cap");
    if (c) c.style.display = "none";
  });
  const ok = await page.evaluate((u) => {
    const r = window.next && window.next.router;
    if (!r || typeof r.push !== "function") return false;
    r.push(u);
    return true;
  }, pathAndQuery);
  if (!ok) {
    await page.goto(`${BASE}${pathAndQuery}`);
    return;
  }
  await page.waitForURL((url) => url.pathname + url.search === pathAndQuery, { timeout: 15000 });
  await page.waitForLoadState("networkidle").catch(() => {});
}

async function caption(text) {
  marks.push({ s: ((Date.now() - t0) / 1000).toFixed(1), text });
  await page.evaluate((txt) => {
    let el = document.getElementById("__cap");
    if (!el) {
      el = document.createElement("div");
      el.id = "__cap";
      el.style.cssText =
        "position:fixed;left:50%;bottom:112px;transform:translateX(-50%);z-index:99999;max-width:1040px;width:max-content;" +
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
  await page.getByRole("button", { name: label }).filter({ visible: true }).first().click();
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
await caption("Her Baseline. The band alone can only ask her a question. Only her answers or a cuff reading reach a nurse.");
await wait(4200);

// ---- the thesis: one rough night is a watch for the clinician, and her phone stays calm
await nav("/patient/S-01");
await page.getByTestId("patient-detail").waitFor();
await moment(/Watch: first night/);
await caption("A simulated mother, day 7. Heart rate and breathing moved together against her own baseline: a watch, for the clinician only.");
await wait(4200);
await page.getByTestId("open-phone").click();
await app.getByTestId("home").waitFor();
await caption("Her phone at the same moment: exactly as calm as any other day.");
await wait(3400);
await moment(/Check-in sent/);
await caption("A second night, and temperature joins. Now it asks her, one plain question per screen.");
await wait(2200);
await app.getByTestId("checkin-start").click();
PACE_TAP = 360;
await answers([true, true, true, false, false, false, false]);
await app.getByTestId("temperature-skip").click();
await app.getByTestId("result").waitFor();
await caption("Her answers, not the signals, decide the routing: call your care team today.");
await wait(3600);

// ---- three seats, one moment
await nav("/together?patient=S-01");
await page.getByTestId("together").waitFor();
await page.getByTestId("together-moments").getByRole("button", { name: /Routed to care team/ }).click();
await page.getByTestId("seat-waiting").waitFor();
await caption("One loop, three people, one clock: her phone, whoever is awake with her, and her nurse.");
await wait(3200);
await page.getByTestId("partner-called").click();
await caption("Someone she trusts makes the call. Her phone and her care team both see it.");
await wait(3600);
await page.getByTestId("seat-acknowledge").click();
await caption("The nurse acknowledges, and her phone changes.");
await wait(3400);

// ---- the climax: pulse-shape drift, cuff, call now, and the loop closes
await nav("/patient/S-02");
await page.getByTestId("patient-detail").waitFor();
await moment(/Cuff reading requested/);
await caption("Another simulated mother, day 5. Heart rate normal. The shape of her pulse has drifted from her own baseline for two nights.");
await wait(4400);
await page.getByTestId("open-phone").click();
await app.getByTestId("checkin-start").waitFor();
await caption("So her phone asks for the real measurement: two cuff readings.");
await wait(1800);
await app.getByTestId("checkin-start").click();
PACE_TAP = 420;
await answers([false, false, false, false]);
await app.getByTestId("cuff-start").click();
await cuff(152, 96);
await page.getByTestId("cuff-skip-wait").click();
await cuff(164, 108);
await app.getByTestId("result").waitFor();
await caption("164 over 108 is severe range. Unmistakable guidance for her.");
await wait(3800);
await page.getByTestId("care-link").click();
await page.getByTestId("action-headline").waitFor();
await caption("The clinician sees the readings, the published criterion, and that her next routine visit was weeks away.");
await wait(4200);
await page.getByTestId("ack-button").scrollIntoViewIfNeeded();
await page.getByTestId("ack-button").hover();
await caption("The nurse acknowledges.");
await wait(1500);
await page.getByTestId("ack-button").click();
await wait(1800);
await page.getByTestId("open-phone").click();
await app.waitFor();
await caption("And her phone changes: your care team is on this.");
await wait(3800);

// ---- real band data: raw PPG, three wavelengths
await nav("/patient/R-01");
await page.getByTestId("patient-detail").waitFor();
await moment(/Mild watch/);
await scrollTo("ppg-panel");
await caption("Real band data: our own wearer. Raw 50 Hz PPG from the Sensor Bio band, three wavelengths, with the beats our own pipeline found.");
await wait(4300);
await nav("/sensor-bio");
await page.getByTestId("wavelength-agreement").waitFor();
await page.getByTestId("wavelength-agreement").getByText(/of 440/).first().waitFor();
await scrollTo("wavelength-agreement");
await wait(400);
await caption("Three colours, three independent heart rates. They agree when the wrist is still, not when it moves. A rule we set afterwards, adding pulse size, names the one night our numbers were off.");
await wait(4400);
await nav("/tonight?night=2026-11-26");
await page.getByTestId("replay-stage").waitFor();
await page.getByTestId("replay-restart").click();
await wait(300);
if ((await page.getByTestId("replay-play").getAttribute("aria-label")) !== "Pause") await page.getByTestId("replay-play").click();
await page.evaluate(() => {
  const el = document.querySelector('[data-testid="replay-play"]');
  window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - 80, behavior: "instant" });
});
await caption("One real night, replayed as it arrived: every burst of raw PPG checked by three wavelengths and by pulse size, our heart rate against Sensor Bio's.");
await wait(6500);

// ---- quiet by design
await nav("/quiet");
await page.getByTestId("quiet-headline").waitFor();
await page.getByTestId("threshold-row-S-04").waitFor();
await page.evaluate(() => {
  const el = document.querySelector('[data-testid="threshold-comparison"]');
  window.scrollTo({ top: window.scrollY + el.getBoundingClientRect().top - 70, behavior: "instant" });
});
await caption("Why her own baseline? On the same nights the awake heart rate and breathing limits stay silent for all four simulated mothers, and an oxygen limit would alarm 23 times on healthy volunteers.");
await wait(5200);
await scrollTo("sensitivity-dial");
await caption("Quiet by design. One signal moving alone never asks her anything. Move the threshold and the whole engine is re-scored on real nights.");
await page.getByTestId("sens-range").focus();
await wait(1200);
await page.keyboard.press("ArrowLeft");
await wait(1000);
await page.keyboard.press("ArrowLeft");
await wait(1200);
await page.keyboard.press("ArrowRight");
await wait(600);
await page.keyboard.press("ArrowRight");
await wait(1600);
await caption("");
await card(["Routed 10 to 16 days before her next routine visit.", "Four simulated mothers, simulated data. On 106 real nights from real bands, the phone asked 3 times."], 4200);
await card(["Her Baseline", "A postpartum monitor on the band she already wears. It flags and routes; it never diagnoses.", "Built on the Sensor Bio API and raw PPG · github.com/rehanmollick/her-baseline"], 4000);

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
