// Records Priya's mastitis demo (docs/demo-path.md part a) in the /presenter split view at 1080p.
//   node scripts/record-mastitis.mjs [plain]     (app on http://localhost:3000, a production build)
// Polished (default): a plum cursor ring for console clicks, a finger dot for phone taps, five callouts
// and one zoom on "What the band saw", all drawn by this script only. "plain": none of that.
// Loading waits are cut out afterwards; the footage is never sped up.
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const PLAIN = process.argv[2] === "plain";
const OUT = path.resolve("../qa/video");
const RAW = path.join(OUT, "raw");
fs.mkdirSync(RAW, { recursive: true });
const browser = await chromium.launch();

// ---- before recording: Reset demo, warm the pages
{
  const ctx = await browser.newContext({ baseURL: BASE });
  await ctx.request.post("/api/session", { data: { role: "clinician", id: "jlee" } });
  const r = await ctx.request.post("/api/presenter", { data: { op: "reset" }, timeout: 180_000 });
  if (!r.ok()) throw new Error(`reset ${r.status()}`);
  const p = await ctx.newPage();
  for (const u of ["/presenter", "/care", "/care/patients/S-01", "/app"]) await p.goto(u);
  await ctx.close();
}

const ctx = await browser.newContext({ baseURL: BASE, viewport: { width: 1920, height: 1080 }, recordVideo: { dir: RAW, size: { width: 1920, height: 1080 } } });
const tCtx = Date.now();
const page = await ctx.newPage();
const phone = page.frameLocator('iframe[title="Her app"]');
const care = page.frameLocator('iframe[title="Care console"]');
const wait = (ms) => page.waitForTimeout(ms);
await page.goto("/presenter");
await phone.getByTestId("baseline-week").waitFor({ timeout: 60_000 });
await care.getByTestId("tier-summary").waitFor({ timeout: 60_000 });
await wait(800);

if (!PLAIN) {
  await page.evaluate(() => {
    const st = document.createElement("style");
    st.textContent = `
      #__cap{position:fixed;left:calc(50% + 225px);bottom:40px;transform:translateX(-50%);z-index:99999;background:#2E1B3C;color:#FCEDF6;
        font:600 34px/1.25 "Inter Variable",Inter,system-ui,sans-serif;letter-spacing:-.01em;padding:16px 34px;border-radius:999px;white-space:nowrap;
        box-shadow:0 18px 40px -12px rgba(46,27,60,.45);opacity:0;transition:opacity .45s ease;pointer-events:none}
      #__ring{position:fixed;z-index:100000;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:3px solid #8C2C64;background:rgba(140,44,100,.10);
        pointer-events:none;transition:left .55s cubic-bezier(.4,0,.2,1),top .55s cubic-bezier(.4,0,.2,1),opacity .3s;opacity:0}
      #__ring.pulse{animation:__p .5s ease-out}
      @keyframes __p{0%{transform:scale(1)}40%{transform:scale(1.45)}100%{transform:scale(1)}}
      .__tap{position:fixed;z-index:100000;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:rgba(253,242,248,.55);
        border:2px solid rgba(93,45,76,.35);pointer-events:none;animation:__t .6s ease-out forwards}
      @keyframes __t{0%{transform:scale(.6);opacity:0}30%{opacity:1}100%{transform:scale(1.15);opacity:0}}
      main[data-testid="presenter"]{transition:transform 1s cubic-bezier(.4,0,.2,1)}`;
    document.head.appendChild(st);
    for (const id of ["__cap", "__ring"]) {
      const d = document.createElement("div");
      d.id = id;
      document.body.appendChild(d);
    }
  });
}

const t0 = Date.now();
const at = () => (Date.now() - t0) / 1000;
const cuts = []; // [from, to] seconds of loading to drop
async function cut(fn) {
  const a = at();
  await fn();
  const b = at();
  if (b - a > 0.4) cuts.push([a + 0.15, b - 0.1]);
}
const idle = () => cut(() => page.getByTestId("sim-reset").and(page.locator(":enabled")).waitFor({ timeout: 120_000 }));

async function callout(text, ms) {
  if (PLAIN) return wait(ms);
  await page.evaluate((t) => {
    const el = document.getElementById("__cap");
    el.textContent = t;
    el.style.opacity = "1";
  }, text);
  await wait(ms);
  await page.evaluate(() => (document.getElementById("__cap").style.opacity = "0"));
  await wait(450);
}

async function click(loc, onPhone = false) {
  await loc.scrollIntoViewIfNeeded();
  const b = await loc.boundingBox();
  const x = b.x + b.width / 2;
  const y = b.y + b.height / 2;
  if (!PLAIN) {
    if (onPhone) {
      await wait(250);
      await page.evaluate(([x, y]) => {
        const d = document.createElement("div");
        d.className = "__tap";
        d.style.left = `${x}px`;
        d.style.top = `${y}px`;
        document.body.appendChild(d);
        setTimeout(() => d.remove(), 700);
      }, [x, y]);
    } else {
      await page.evaluate(([x, y]) => {
        const r = document.getElementById("__ring");
        r.style.opacity = "1";
        r.style.left = `${x}px`;
        r.style.top = `${y}px`;
      }, [x, y]);
      await wait(600);
      await page.evaluate(() => {
        const r = document.getElementById("__ring");
        r.classList.remove("pulse");
        void r.offsetWidth;
        r.classList.add("pulse");
      });
    }
  }
  await loc.click();
  await wait(onPhone ? 350 : 250);
}

// 1. reset state: her phone calm, 0 Call now
await wait(3000);

// 2. night 1: nothing
await click(page.getByTestId("advance-S-01"));
await idle();
await callout("Night 1: on her baseline. Her phone is silent.", 2400);

// 3. inject, night 2: Watch, open her chart
await click(page.getByTestId("inject-S-01"));
await idle();
await click(page.getByTestId("advance-S-01"));
await idle();
const row = care.locator('[data-patient="S-01"]').first();
await cut(() => row.waitFor({ timeout: 20_000 }));
await wait(1200);
await click(row.locator("a").first());
await cut(() => care.getByTestId("band-saw").waitFor({ timeout: 20_000 }));
await wait(900);
if (!PLAIN) {
  const sb = await care.getByTestId("band-saw").boundingBox();
  await page.evaluate(([x, y]) => {
    const m = document.querySelector('main[data-testid="presenter"]');
    m.style.transformOrigin = `${x}px ${y}px`;
    m.style.transform = "scale(1.15)";
  }, [sb.x + sb.width / 2, sb.y + sb.height / 2]);
}
await callout("Breathing and heart rate rise together. Her card moves to Watch.", 3400);
if (!PLAIN) {
  await page.evaluate(() => (document.querySelector('main[data-testid="presenter"]').style.transform = "none"));
  await wait(1000);
}

// 4. night 3: the check-in
await click(page.getByTestId("advance-S-01"));
await idle();
await cut(() => phone.getByTestId("checkin-start").waitFor({ timeout: 20_000 }));
await callout("A third night. Her phone asks one question.", 3000);

// 5. her answers, the red console, acknowledge
await click(phone.getByTestId("checkin-start"), true);
await cut(() => phone.getByTestId("intro-start").waitFor());
await wait(700);
await click(phone.getByTestId("intro-start"), true);
let said = false;
for (let i = 0; i < 14; i++) {
  await cut(() => phone.getByTestId("question-text").or(phone.getByTestId("result")).or(phone.getByTestId("temp-skip")).first().waitFor({ timeout: 20_000 }));
  if (await phone.getByTestId("result").isVisible()) break;
  if (await phone.getByTestId("temp-skip").isVisible()) {
    await click(phone.getByTestId("temp-skip"), true);
    await phone.getByTestId("temp-skip").waitFor({ state: "detached", timeout: 10_000 }).catch(() => {});
    continue;
  }
  const q = (await phone.getByTestId("question-text").textContent()) ?? "";
  const yes = /breast/i.test(q) && /pain|tender/i.test(q);
  await wait(yes ? 600 : 250);
  await click(phone.getByTestId(yes ? "answer-yes" : "answer-no"), true);
  if (yes) said = true;
}
if (!said) throw new Error("never saw the breast pain question");
await cut(() => phone.getByTestId("result").waitFor());
await cut(() => care.locator('[data-testid="status-pill"][data-tier="call"]').waitFor({ timeout: 20_000 }));
await callout("She taps breast pain. Her care team sees it at once.", 3400);
const ack = care.locator('[data-testid^="flag-card-"][data-kind="routed"]').first().getByTestId("ack");
await click(ack);
await wait(600);
await click(phone.getByTestId("result-done"), true);
await cut(() => phone.getByTestId("care-message").waitFor({ timeout: 20_000 }));
await callout("Acknowledged. She knows someone has it.", 3600);
await wait(400);
const tEnd = at();

const video = page.video();
await ctx.close();
await browser.close();
const raw = await video.path();
const lead = (t0 - tCtx) / 1000;

// keep [0, tEnd] minus the cuts
const keep = [];
let from = 0;
for (const [a, b] of cuts.sort((x, y) => x[0] - y[0])) {
  if (a > from) keep.push([from, a]);
  from = Math.max(from, b);
}
keep.push([from, tEnd]);
const sel = keep.map(([a, b]) => `between(t,${(a + lead).toFixed(3)},${(b + lead).toFixed(3)})`).join("+");
const name = PLAIN ? "demo-mastitis-plain.mp4" : "demo-mastitis.mp4";
const mp4 = path.join(OUT, name);
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", raw, "-vf", `fps=30,select='${sel}',setpts=N/30/TB`, "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", mp4]);
const dur = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp4]).toString().trim();
console.log(JSON.stringify({ mp4, raw_s: tEnd.toFixed(1), cut_s: cuts.reduce((s, [a, b]) => s + (b - a), 0).toFixed(1), final_s: Number(dur).toFixed(1) }));
