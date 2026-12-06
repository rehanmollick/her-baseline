// Records the 90-second demo (docs/demo-path.md) from the running app, in the /presenter split view.
//   node scripts/record-demo.mjs        (app on http://localhost:3000, or set BASE_URL)
// Output: ../qa/video/her-baseline-demo.mp4 (1080p) and ../qa/video/her-baseline-loop.gif (12 s).
// The captions and the cursor are overlays drawn by this script for the recording only.
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const OUT = path.resolve("../qa/video");
const RAW = path.join(OUT, "raw");
const W = 1920;
const H = 1080;
fs.mkdirSync(RAW, { recursive: true });

const browser = await chromium.launch();

// ---- before you start (not recorded): sign in as Jordan Lee, Reset demo, warm every page once
{
  const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: W, height: H } });
  await ctx.request.post("/api/session", { data: { role: "clinician", id: "jlee" } });
  const r = await ctx.request.post("/api/presenter", { data: { op: "reset" }, timeout: 180_000 });
  if (!r.ok()) throw new Error(`reset failed: ${r.status()}`);
  const p = await ctx.newPage();
  for (const u of ["/presenter", "/care", "/care/patients", "/care/patients/R-01", "/care/patients/S-02", "/app"]) await p.goto(u);
  await ctx.close();
}

const ctx = await browser.newContext({
  baseURL: BASE,
  viewport: { width: W, height: H },
  recordVideo: { dir: RAW, size: { width: W, height: H } },
});
const tCtx = Date.now();
const page = await ctx.newPage();
const phone = page.frameLocator('iframe[title="Her app"]');
const care = page.frameLocator('iframe[title="Care console"]');
const wait = (ms) => page.waitForTimeout(ms);

await page.goto("/presenter");
await phone.getByTestId("today").waitFor({ timeout: 60_000 });
await care.getByTestId("worklist").waitFor({ timeout: 60_000 });
await wait(1500);

// overlays: a caption pill and a cursor that glides to each click
await page.evaluate(() => {
  const st = document.createElement("style");
  st.textContent =
    'html,body{background:#e9e7e1!important}main[data-testid="presenter"]{height:calc(100dvh - 78px)!important}' +
    'main[data-testid="presenter"] div[style*="866px"]{height:calc(100dvh - 78px - 136px)!important}';
  document.head.appendChild(st);
  const cap = document.createElement("div");
  cap.id = "__cap";
  cap.style.cssText =
    "position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:99999;max-width:1800px;" +
    "background:rgba(20,22,26,.92);color:#fff;font:600 27px/1.32 system-ui,-apple-system,sans-serif;letter-spacing:-.01em;" +
    "padding:10px 28px;border-radius:14px;box-shadow:0 8px 24px rgba(0,0,0,.18);text-align:center;pointer-events:none;" +
    "transition:opacity .35s ease;opacity:0;white-space:nowrap";
  document.body.appendChild(cap);
  const cur = document.createElement("div");
  cur.id = "__cur";
  cur.innerHTML =
    '<svg width="28" height="28" viewBox="0 0 24 24"><path d="M4 2l14 10-6.2 1.3L15 21l-3 1.4-3.3-7.7L4 19z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  cur.style.cssText =
    "position:fixed;left:1200px;top:640px;z-index:100000;pointer-events:none;transition:left .6s cubic-bezier(.4,0,.2,1),top .6s cubic-bezier(.4,0,.2,1);filter:drop-shadow(0 2px 3px rgba(0,0,0,.25))";
  document.body.appendChild(cur);
});

const t0 = Date.now(); // the demo's 0:00
const marks = [];
const at = () => (Date.now() - t0) / 1000;

async function caption(text, ms = 0) {
  marks.push({ s: at().toFixed(1), text });
  await page.evaluate((t) => {
    const el = document.getElementById("__cap");
    el.style.opacity = "0";
    setTimeout(() => {
      el.textContent = t;
      el.style.opacity = t ? "1" : "0";
    }, t ? 180 : 0);
  }, text);
  if (ms) await wait(ms);
}

async function click(loc, { pause = 650 } = {}) {
  await loc.scrollIntoViewIfNeeded();
  const b = await loc.boundingBox();
  if (!b) throw new Error("no box");
  const x = b.x + b.width / 2;
  const y = b.y + b.height / 2;
  await page.evaluate(([x, y]) => {
    const c = document.getElementById("__cur");
    c.style.left = `${x - 4}px`;
    c.style.top = `${y - 2}px`;
  }, [x, y]);
  await wait(pause);
  await page.evaluate(([x, y]) => {
    const r = document.createElement("div");
    r.style.cssText = `position:fixed;left:${x - 22}px;top:${y - 22}px;width:44px;height:44px;border-radius:50%;z-index:99998;pointer-events:none;background:rgba(91,84,214,.28);border:2px solid rgba(91,84,214,.7);transition:transform .5s ease,opacity .5s ease`;
    document.body.appendChild(r);
    requestAnimationFrame(() => {
      r.style.transform = "scale(1.6)";
      r.style.opacity = "0";
    });
    setTimeout(() => r.remove(), 600);
  }, [x, y]);
  await loc.click();
}

async function type(loc, text) {
  await click(loc, { pause: 500 });
  await loc.pressSequentially(text, { delay: 140 });
}

const idle = () => page.getByTestId("sim-reset").and(page.locator(":enabled")).waitFor({ timeout: 120_000 });

// ---- 0:00 Maya on her baseline
await caption("Maya (simulated) is on her own baseline. Her phone is calm.", 4000);

// ---- inject, night 1
await caption("Give her preeclampsia, then play the nights forward.");
await click(page.getByTestId("inject-S-02"));
await idle();
await click(page.getByTestId("advance-S-02"));
await idle();
await caption("Night 1: nothing changes, anywhere.", 3400);

// ---- night 2: a watch, clinicians only
await click(page.getByTestId("advance-S-02"));
await idle();
await care.locator('[data-patient="S-02"]').first().waitFor({ timeout: 15_000 });
await caption("Night 2: her pulse shape drifts. A watch for her nurse; her phone has nothing for her to do.", 5400);

// ---- night 3: the check-in
await click(page.getByTestId("advance-S-02"));
await idle();
await phone.getByTestId("checkin-start").waitFor({ timeout: 15_000 });
await caption("Night 3: the change holds, so her phone asks for a blood pressure check.", 3800);
await click(phone.getByTestId("checkin-start"));
await phone.getByTestId("intro-start").waitFor();
await wait(800);
await caption("It tells her why: the shape of her pulse changed on 2 nights.", 3200);

// ---- her answers
await caption("One question per screen. Yes to a headache that won't go away.");
await click(phone.getByTestId("intro-start"));
for (let i = 0; i < 12; i++) {
  await phone.getByTestId("question-text").or(phone.getByTestId("cuff-start")).first().waitFor();
  await wait(450);
  if (await phone.getByTestId("cuff-start").isVisible()) break;
  const txt = (await phone.getByTestId("question-text").textContent()) ?? "";
  await click(phone.getByTestId(/headache/i.test(txt) ? "answer-yes" : "answer-no"), { pause: 400 });
}

// ---- rest, then the cuff
await phone.getByTestId("cuff-start").waitFor();
await caption("Sit and rest (the 5-minute timer is skipped for the demo).", 1600);
await click(phone.getByTestId("cuff-start"));
const tGif = at() - 1.0;
await caption("Then her cuff: 165 over 110.");
await type(phone.getByTestId("cuff-sys"), "165");
await type(phone.getByTestId("cuff-dia"), "110");
await wait(400);
await click(phone.getByTestId("cuff-save"));
await phone.getByTestId("result").waitFor();
await caption("Severe range: call your care team now, with the words to say.", 4200);

// ---- the console turns red
await care.locator('[data-patient="S-02"][data-urgent]').first().waitFor({ timeout: 15_000 });
await caption("Her nurse's worklist: Maya jumps to the top, in red. Call now.", 4200);

// ---- acknowledge
await click(care.locator('[data-patient="S-02"][data-urgent] a').first());
await care.getByTestId("patient-chart").waitFor();
await caption("Her answers, her reading and the rule are on the flag. The nurse acknowledges.", 3400);
await click(care.locator('[data-testid^="flag-card-"][data-kind="routed"]').first().getByTestId("ack"));
await wait(1800);

// ---- her phone
await click(phone.getByTestId("result-done"));
await phone.getByTestId("care-message").waitFor({ timeout: 15_000 });
await caption("Her phone: your care team has seen this. They will call you.", 4600);

// ---- real data
await caption("Now a real band: R-01, a teammate who wore it.");
await click(care.getByRole("link", { name: /^Patients/ }).first());
await click(care.getByTestId("patient-R-01").first());
await care.getByTestId("chart-tab-signal").waitFor();
await click(care.getByTestId("chart-tab-signal"));
await care.getByTestId("raw-ppg").waitFor({ timeout: 30_000 });
await caption("Raw PPG from Sensor Bio: green, red and infrared light at 50 Hz, with the beats we kept.", 4400);
// pick by the label on screen ("Nov 28" is the night of Nov 28)
const picker = care.locator('[role="tablist"][aria-label="Night"]');
await click(picker.getByRole("tab", { name: "Nov 28", exact: true }));
await wait(500);
await picker.evaluate((el) => el.scrollIntoView({ behavior: "smooth", block: "start" }));
await caption("The night of Nov 28: her average beat against her usual.", 3800);
await care.getByTestId("hr-validation").evaluate((el) => el.scrollIntoView({ behavior: "smooth", block: "center" }));
await caption("Our heart rate from raw light, against Sensor Bio's, night by night.", 3800);
await caption("", 600);
const tEnd = at();

const video = page.video();
await ctx.close();
await browser.close();
const raw = await video.path();
const lead = (t0 - tCtx) / 1000;

// ---- encode: trim the page load, 1080p H.264
const mp4 = path.join(OUT, "her-baseline-demo.mp4");
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", lead.toFixed(2), "-i", raw, "-t", tEnd.toFixed(2), "-vf", "fps=30", "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", mp4]);
fs.writeFileSync(path.join(OUT, "her-baseline-demo.captions.json"), JSON.stringify({ marks, gif_from: tGif, duration: tEnd }, null, 1));

// ---- the GIF: 12 s from the cuff reading to the red worklist row
const gif = path.join(OUT, "her-baseline-loop.gif");
const gifW = Number(process.env.GIF_W || 1440);
const fps = Number(process.env.GIF_FPS || 15);
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", tGif.toFixed(2), "-t", "12", "-i", mp4, "-vf", `fps=${fps},scale=${gifW}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=256:stats_mode=full[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`, gif]);
console.log(JSON.stringify({ mp4, gif, duration: tEnd.toFixed(1), gif_mb: (fs.statSync(gif).size / 1e6).toFixed(2), lead: lead.toFixed(2) }));
