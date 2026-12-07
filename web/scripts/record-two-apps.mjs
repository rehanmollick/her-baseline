// The pitch video: her phone and her care team's console, recorded as two separate real sessions and
// edited side by side. The simulator is driven from a third, unrecorded session and never appears.
//   node scripts/record-two-apps.mjs        (production build on http://localhost:3000)
//   node scripts/record-two-apps.mjs post   (re-edit the last recording without recording again)
// Output: ../qa/video/demo-two-apps.mp4 (+ -small). Cursor, taps, frames, banners and cards are added
// by this script only. Loading waits are cut, every joint is a crossfade, and the whole edit plays 10% slower.
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const OUT = path.resolve("../qa/video");
const WORK = path.join(OUT, "raw", "two-apps");
const POST = process.argv[2] === "post";
if (!POST) fs.rmSync(WORK, { recursive: true, force: true });
fs.mkdirSync(WORK, { recursive: true });
const br = await chromium.launch();

// ---------- layout (1920x1080)
const L = {
  phone: { x: 132, y: 128, w: 370, h: 800, bezel: 12 },
  care: { x: 600, y: 164, w: 1240, h: 775, bar: 36 },
};
const BG = "#2E1B3C";

// ---------- static art: background with frames and labels, dims, banners, cards (rendered as PNG)
async function png(file, html, w = 1920, h = 1080, transparent = false) {
  const c = await br.newContext({ viewport: { width: w, height: h } });
  const p = await c.newPage();
  await p.setContent(`<html><body style="margin:0;${transparent ? "background:transparent" : ""}">${html}</body></html>`);
  await p.screenshot({ path: path.join(WORK, file), omitBackground: transparent });
  await c.close();
}
const font = `font-family:'Inter',system-ui,-apple-system,'Segoe UI',sans-serif`;
const P = L.phone;
const C = L.care;
await png(
  "bg.png",
  `<div style="position:relative;width:1920px;height:1080px;background:${BG};${font}">
    <div style="position:absolute;left:${P.x - P.bezel}px;top:${P.y - P.bezel}px;width:${P.w + 2 * P.bezel}px;height:${P.h + 2 * P.bezel}px;border-radius:56px;background:#140d18;box-shadow:0 0 0 2px #5d2d4c,0 30px 80px rgba(0,0,0,.45)"></div>
    <div style="position:absolute;left:${C.x}px;top:${C.y - C.bar}px;width:${C.w}px;height:${C.h + C.bar}px;border-radius:14px;background:#fdf3f9;box-shadow:0 30px 80px rgba(0,0,0,.45);overflow:hidden">
      <div style="height:${C.bar}px;background:#efe0ea;display:flex;align-items:center;gap:8px;padding:0 14px">
        <span style="width:12px;height:12px;border-radius:50%;background:#d98990"></span><span style="width:12px;height:12px;border-radius:50%;background:#e2b76a"></span><span style="width:12px;height:12px;border-radius:50%;background:#9cc4ae"></span>
        <span style="margin-left:18px;flex:1;max-width:520px;height:22px;border-radius:11px;background:#fffafd;color:#695a70;font-size:13px;line-height:22px;padding-left:12px">her-baseline · care console</span>
      </div>
    </div>
    <div style="position:absolute;left:${P.x - 40}px;width:${P.w + 80}px;top:82px;text-align:center;color:#FCEDF6;font-size:26px;font-weight:650;letter-spacing:-.01em">Her phone</div>
    <div style="position:absolute;left:${C.x}px;width:${C.w}px;top:90px;text-align:center;color:#FCEDF6;font-size:26px;font-weight:650;letter-spacing:-.01em">Her care team</div>
  </div>`,
);
// a dim over each side (used on whichever side is not the one to watch)
await png("dim-phone.png", `<div style="position:absolute;left:${P.x - P.bezel - 30}px;top:30px;width:${P.w + 2 * P.bezel + 60}px;height:920px;background:rgba(46,27,60,.62)"></div>`, 1920, 1080, true);
await png("dim-care.png", `<div style="position:absolute;left:${C.x - 20}px;top:40px;width:${C.w + 40}px;height:920px;background:rgba(46,27,60,.62)"></div>`, 1920, 1080, true);
// rounded phone screen mask
await png("mask.png", `<div style="width:${P.w}px;height:${P.h}px;background:#000"><div style="width:${P.w}px;height:${P.h}px;border-radius:44px;background:#fff"></div></div>`, P.w, P.h);

const BANNERS = {
  quiet: "Day 1: this is her phone. On a normal night, it stays quiet.",
  tiers: "Her care team's console: every mother in one of three tiers.",
  watch: "Day 3: her heart rate and breathing rose overnight. She moves to Watch.",
  saw: "Each night is compared with her own usual, not an average.",
  held: "Day 4: the change held for another night.",
  ask: "Only now does her phone ask her anything.",
  answer: "A few plain questions. She says yes to breast pain.",
  result: "Her answer raises it: call today.",
  call: "Her care team sees it at once.",
  ack: "One click: acknowledged.",
  seen: "She knows someone has it.",
};
for (const [k, t] of Object.entries(BANNERS)) {
  await png(
    `b-${k}.png`,
    `<div style="width:1920px;height:120px;display:flex;align-items:center;justify-content:center"><div style="${font};background:#FCEDF6;color:#2D1D2C;font-size:38px;font-weight:600;letter-spacing:-.01em;padding:16px 38px;border-radius:999px;box-shadow:0 12px 30px rgba(0,0,0,.35)">${t}</div></div>`,
    1920,
    120,
    true,
  );
}
await png("card-open.png", `<div style="width:1920px;height:1080px;background:linear-gradient(135deg,#2E1B3C 0%,#5D2D4C 55%,#8C2C64 100%);display:flex;flex-direction:column;align-items:center;justify-content:center"><div style="font-family:'Instrument Serif','Iowan Old Style',Georgia,serif;font-size:132px;color:#FCEDF6;letter-spacing:-.01em">Her Baseline</div><div style="margin-top:18px;${font};font-size:38px;color:#E7A9CE;font-weight:500;letter-spacing:.01em">Powered by Sensor Bio</div></div>`);
await png("card-end.png", `<div style="width:1920px;height:1080px;background:linear-gradient(135deg,#2E1B3C 0%,#5D2D4C 55%,#8C2C64 100%);display:flex;flex-direction:column;align-items:center;justify-content:center"><div style="font-family:'Instrument Serif','Iowan Old Style',Georgia,serif;font-size:120px;color:#FCEDF6">Her Baseline</div><div style="margin-top:14px;${font};font-size:34px;color:#E7A9CE;font-weight:500">Hack the Waveform</div></div>`);

// ---------- the three sessions (skipped with "post": the last recording is re-edited)
let segs, offP, offC, rawP, rawC;
if (!POST) {
const ctl = await br.newContext({ baseURL: BASE });
await ctl.request.post("/api/session", { data: { role: "clinician", id: "jlee" } });
const sim = async (body) => {
  const r = await ctl.request.post("/api/presenter", { data: body, timeout: 180_000 });
  if (!r.ok()) throw new Error(`${JSON.stringify(body)} ${r.status()}`);
};
await sim({ op: "reset" });

// cursor (console) and finger taps (phone), drawn in each page by this script only
const overlay = (mode) => `
(() => {
  const mode = ${JSON.stringify(mode)};
  const ease = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
  const add = () => {
    if (document.getElementById("__rc")) return;
    const st = document.createElement("style");
    st.textContent = \`
      #__rc{position:fixed;z-index:2147483647;pointer-events:none}
      .__g{position:fixed;z-index:2147483646;pointer-events:none;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:#8C2C64;animation:__gf .4s ease-out forwards}
      @keyframes __gf{0%{opacity:.45;transform:scale(1)}100%{opacity:0;transform:scale(.2)}}
      .__rip{position:fixed;z-index:2147483646;pointer-events:none;border-radius:50%;transform:translate(-50%,-50%) scale(.3);animation:__r .7s ease-out forwards}
      @keyframes __r{0%{opacity:.9;transform:translate(-50%,-50%) scale(.3)}100%{opacity:0;transform:translate(-50%,-50%) scale(1.6)}}\`;
    document.head.appendChild(st);
    const c = document.createElement("div");
    c.id = "__rc";
    if (mode === "cursor") {
      c.style.cssText = "width:40px;height:40px;margin:-20px 0 0 -20px;border-radius:50%;background:#8C2C64;border:4px solid #fff;box-shadow:0 4px 14px rgba(46,27,60,.45);left:1100px;top:650px";
    } else {
      c.innerHTML = '<svg width="72" height="150" viewBox="0 0 72 150"><defs><filter id="s" x="-30%" y="-10%" width="160%" height="130%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-opacity=".28"/></filter></defs><path d="M8 40 C8 16 20 4 36 4 C52 4 64 16 64 40 L64 150 L8 150 Z" fill="#e9e5ea" fill-opacity=".82" stroke="#cfc8d1" stroke-width="1.5" filter="url(#s)"/><ellipse cx="36" cy="26" rx="17" ry="13" fill="#fff" fill-opacity=".55"/></svg>';
      c.style.cssText = "width:72px;height:150px;margin-left:-36px;left:195px;top:900px;transition:none";
    }
    document.body.appendChild(c);
    let cx = mode === "cursor" ? 1100 : 195, cy = mode === "cursor" ? 650 : 900;
    window.__glide = (x, y, ms) => new Promise((res) => {
      const x0 = cx, y0 = cy, t0 = performance.now();
      let lastG = 0;
      const step = (now) => {
        const k = Math.min(1, (now - t0) / ms), e = ease(k);
        cx = x0 + (x - x0) * e; cy = y0 + (y - y0) * e;
        if (mode === "cursor") { c.style.left = cx + "px"; c.style.top = cy + "px";
          if (now - lastG > 45 && k < 1) { lastG = now; const g = document.createElement("div"); g.className = "__g"; g.style.left = cx + "px"; g.style.top = cy + "px"; document.body.appendChild(g); setTimeout(() => g.remove(), 450); } }
        else { c.style.left = cx + "px"; c.style.top = (cy - 8) + "px"; }
        if (k < 1) requestAnimationFrame(step); else res();
      };
      requestAnimationFrame(step);
    });
    window.__press = (on) => { c.style.transition = "transform .12s ease"; c.style.transform = on ? "scale(.92)" : "none"; };
    addEventListener("mousedown", (e) => {
      const r = document.createElement("div");
      r.className = "__rip";
      const s = mode === "cursor" ? 76 : 88;
      r.style.cssText = \`left:\${e.clientX}px;top:\${e.clientY}px;width:\${s}px;height:\${s}px;border:4px solid #8C2C64;background:rgba(140,44,100,.18)\`;
      document.body.appendChild(r);
      setTimeout(() => r.remove(), 800);
    }, true);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", add); else add();
})();`;

const phoneCtx = await br.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: false, recordVideo: { dir: WORK, size: { width: 390, height: 844 } } });
await phoneCtx.request.post("/api/session", { data: { role: "mother", id: "S-01" } });
await phoneCtx.addInitScript(overlay("finger"));
const careCtx = await br.newContext({ baseURL: BASE, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, recordVideo: { dir: WORK, size: { width: 1440, height: 900 } } });
await careCtx.request.post("/api/session", { data: { role: "clinician", id: "jlee" } });
await careCtx.addInitScript(overlay("cursor"));
const tPhone = Date.now();
const phone = await phoneCtx.newPage();
const tCare = Date.now();
const care = await careCtx.newPage();
await Promise.all([phone.goto("/app"), care.goto("/care")]);
await phone.getByTestId("baseline-week").waitFor({ timeout: 60_000 });
await care.getByTestId("tier-summary").waitFor({ timeout: 60_000 });
await phone.waitForTimeout(1200);

const T0 = Date.now();
const now = () => (Date.now() - T0) / 1000;
segs = []; // { a, b, focus, banner }
let open = null;
const PAD = 400; // each joint is a 0.4 s crossfade: hold a little longer at both ends
const hold = (ms) => phone.waitForTimeout(ms);
const begin = async (focus, banner, pad = true) => {
  open = { a: now(), focus, banner };
  if (pad) await hold(PAD);
};
const end = async (pad = true) => {
  if (pad) await hold(PAD);
  open.b = now();
  segs.push(open);
  open = null;
};

// onPress runs at the moment of the press, before the click lands: a shot that should end on this click
// ends there, so the next screen never leaks into its crossfade
async function cclick(loc, pause = 300, onPress = null) {
  const b = await loc.boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await care.evaluate(([x, y]) => window.__glide(x, y, 760), [x, y]);
  await care.waitForTimeout(pause);
  if (onPress) await onPress();
  await care.mouse.click(x, y);
}
async function tap(loc, onPress = null) {
  await loc.scrollIntoViewIfNeeded();
  const b = await loc.boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await phone.evaluate(([x, y]) => window.__glide(x, y, 480), [x, y]);
  await phone.waitForTimeout(120);
  await phone.evaluate(() => window.__press(true));
  await phone.waitForTimeout(90);
  if (onPress) await onPress();
  await phone.mouse.click(x, y);
  await phone.waitForTimeout(140);
  await phone.evaluate(() => { window.__press(false); window.__glide(195, 900, 420); });
}

// Every click that opens a new screen ends its shot on the press; the next shot starts once the
// new screen has finished loading, and the crossfade between them hides the load.

// 1. her phone, calm
await begin("phone", "quiet");
await hold(2400);
await end();

// 2. the console's tiers
await begin("care", "tiers");
await hold(2300);
await end();

// night 1 and the onset, off camera; night 2 lands on the worklist
await sim({ op: "advance", patient: "S-01" });
await sim({ op: "inject", patient: "S-01", scenario: "mastitis" });
await sim({ op: "advance", patient: "S-01" });
const row = care.locator('[data-patient="S-01"]').first();
await row.waitFor({ timeout: 20_000 });
await hold(400);

// 3. drift: Watch, her chart, what the band saw
await begin("care", "watch");
await hold(900);
await cclick(row.locator("a").first(), 300, () => end(false));
await care.getByTestId("band-saw").waitFor({ timeout: 20_000 });
await hold(900);
await begin("care", "saw");
await care.evaluate(() => window.__glide(1000, 300, 800));
await hold(2000);
await end();
await sim({ op: "advance", patient: "S-01" });
await care.locator('[data-testid="band-saw-3"][data-tier="watch"]').waitFor({ timeout: 20_000 });
await phone.getByTestId("checkin-start").waitFor({ timeout: 20_000 });
await hold(1300);
await begin("care", "held");
await hold(1700);
await end();

// 4. her phone asks, she opens it
await begin("phone", "ask");
await hold(1000);
await tap(phone.getByTestId("checkin-start"), () => end(false));
await phone.getByTestId("intro-start").waitFor();
await hold(700);
await begin("phone", "ask");
await hold(500);
await tap(phone.getByTestId("intro-start"), () => end(false));

// 5. four questions on screen, then on to the result (every question is answered for real; the rest are cut)
const SHOW = [/breast/i, /red area|warm spot/i, /fever or chills/i, /very unwell/i];
for (let i = 0; i < 16; i++) {
  await phone.getByTestId("question-text").or(phone.getByTestId("result")).or(phone.getByTestId("temp-skip")).first().waitFor({ timeout: 20_000 });
  if (await phone.getByTestId("result").isVisible()) break;
  if (await phone.getByTestId("temp-skip").isVisible()) {
    await tap(phone.getByTestId("temp-skip"));
    await phone.getByTestId("temp-skip").waitFor({ state: "detached", timeout: 10_000 }).catch(() => {});
    continue;
  }
  await hold(450); // let the screen's own entrance finish before the shot starts
  const q = (await phone.getByTestId("question-text").textContent()) ?? "";
  const yes = /breast/i.test(q) && /pain|tender/i.test(q);
  const show = SHOW.some((r) => r.test(q)) && (yes || !/breast/i.test(q) || /red area|warm spot/i.test(q));
  if (show) await begin("phone", "answer");
  if (show) await hold(700);
  // cut on the press, before the app moves to the next question
  await tap(phone.getByTestId(yes ? "answer-yes" : "answer-no"), show ? () => end(false) : null);
}

// 6. the result on her phone
await phone.getByTestId("result").waitFor();
await hold(700);
await begin("phone", "result");
await hold(1800);
await end();

// 7. her care team: the red row, her chart, her answers
await care.goto("/care");
await care.locator('[data-patient="S-01"][data-kind="routed"]').first().waitFor({ timeout: 20_000 });
await hold(900);
await begin("care", "call");
await hold(600);
await cclick(care.locator('[data-patient="S-01"] a').first(), 300, () => end(false));
await care.getByTestId("band-saw").waitFor({ timeout: 20_000 });
await hold(1000);
await begin("care", "call");
await care.evaluate(() => {
  const h = [...document.querySelectorAll("div,section")].find((e) => e.textContent?.trim().startsWith("What she reported"));
  const y = h ? h.getBoundingClientRect().top + scrollY - 260 : 300;
  const y0 = scrollY, t0 = performance.now(), ms = 1500;
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const step = (n) => { const k = Math.min(1, (n - t0) / ms); scrollTo(0, y0 + (y - y0) * ease(k)); if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
});
await hold(1500);
await hold(800);
await end();

// 8. acknowledge
const ack = care.locator('[data-testid^="flag-card-"][data-kind="routed"]').first().getByTestId("ack");
await begin("care", "ack");
await cclick(ack, 400);
await hold(1300);
await end();

// 9. she sees it
await begin("phone", "seen");
await hold(200);
await tap(phone.getByTestId("result-done"), () => end(false));
await phone.getByTestId("care-message").waitFor({ timeout: 20_000 });
await hold(700);
await begin("phone", "seen");
await hold(1800);
await end();

const vp = phone.video();
const vc = care.video();
await phoneCtx.close();
await careCtx.close();
await sim({ op: "reset" });
await ctl.close();
await br.close();
rawP = await vp.path();
rawC = await vc.path();
offP = (T0 - tPhone) / 1000;
offC = (T0 - tCare) / 1000;
fs.writeFileSync(path.join(WORK, "segments.json"), JSON.stringify({ segs, offPhone: offP, offCare: offC }, null, 1));
} else {
  ({ segs, offPhone: offP, offCare: offC } = JSON.parse(fs.readFileSync(path.join(WORK, "segments.json"), "utf8")));
  for (const f of fs.readdirSync(WORK).filter((f) => f.endsWith(".webm"))) {
    const w = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width", "-of", "csv=p=0", path.join(WORK, f)]).toString().trim();
    if (w === "390") rawP = path.join(WORK, f);
    else rawC = path.join(WORK, f);
  }
  await br.close();
}

// ---------- edit: compose the full timeline, then keep the segments, then add the cards
const sh = (args) => execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...args]);
const parts = [];
for (const [i, s] of segs.entries()) {
  const d = (s.b - s.a).toFixed(3);
  const f = path.join(WORK, `seg${i}.mp4`);
  const dim = s.focus === "phone" ? "dim-care.png" : "dim-phone.png";
  sh([
    "-ss", (s.a + offP).toFixed(3), "-t", d, "-i", rawP,
    "-ss", (s.a + offC).toFixed(3), "-t", d, "-i", rawC,
    "-loop", "1", "-t", d, "-i", path.join(WORK, "bg.png"),
    "-loop", "1", "-t", d, "-i", path.join(WORK, "mask.png"),
    "-loop", "1", "-t", d, "-i", path.join(WORK, dim),
    "-loop", "1", "-t", d, "-i", path.join(WORK, `b-${s.banner}.png`),
    "-filter_complex",
    [
      `[0:v]crop=390:844:0:0,fps=25,scale=${P.w}:${P.h}:flags=lanczos,format=rgba[ph0]`,
      `[3:v]scale=${P.w}:${P.h},format=gray[m]`,
      `[ph0][m]alphamerge[ph]`,
      `[1:v]crop=1440:900:0:0,fps=25,scale=${C.w}:${C.h}:flags=lanczos[cv]`,
      `[2:v]fps=25,format=rgba[bg]`,
      `[bg][ph]overlay=${P.x}:${P.y}:shortest=1[a]`,
      `[a][cv]overlay=${C.x}:${C.y}:shortest=1[b]`,
      `[b][4:v]overlay=0:0:shortest=1[c]`,
      `[5:v]fps=25,format=rgba[bn]`,
      `[c][bn]overlay=0:948:shortest=1,format=yuv420p[out]`,
    ].join(";"),
    "-map", "[out]", "-r", "25", "-c:v", "libx264", "-preset", "medium", "-crf", "16", f,
  ]);
  parts.push(f);
}
for (const [k, d] of [["card-open", 2.4], ["card-end", 2.2]]) {
  sh(["-loop", "1", "-t", String(d), "-i", path.join(WORK, `${k}.png`), "-vf", "fps=25,format=yuv420p", "-r", "25", "-c:v", "libx264", "-preset", "medium", "-crf", "16", path.join(WORK, `${k}.mp4`)]);
}
const list = [path.join(WORK, "card-open.mp4"), ...parts, path.join(WORK, "card-end.mp4")];
const lens = list.map((f) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString().trim()));
const FD = 0.4;
const chain = list.map((_, i) => `[${i}:v]fps=25,settb=AVTB,format=yuv420p[v${i}]`);
let last = "v0";
let acc = lens[0];
for (let i = 1; i < list.length; i++) {
  chain.push(`[${last}][v${i}]xfade=transition=fade:duration=${FD}:offset=${(acc - FD).toFixed(3)}[x${i}]`);
  acc += lens[i] - FD;
  last = `x${i}`;
}
// the whole edit 10% slower, then frames blended up to an even 30 fps (no duplicated-frame judder)
chain.push(`[${last}]setpts=PTS/0.9,framerate=fps=30,format=yuv420p[out]`);
const base = path.join(WORK, "base.mp4");
sh([...list.flatMap((f) => ["-i", f]), "-filter_complex", chain.join(";"), "-map", "[out]", "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-pix_fmt", "yuv420p", "-an", base]);

// ---------- the day tracker across the top: Day 1 to Day 4. It glides on the same crossfade that brings in
// the banner naming the new day (it is drawn over the finished edit, so the length never changes)
const SLOW = 1 / 0.9;
const starts = []; // where each segment begins in the edit, before the slowdown
{
  let a = lens[0];
  for (let i = 1; i < list.length; i++) {
    starts.push(a - FD);
    a += lens[i] - FD;
  }
}
const STAGES = ["Day 1", "Day 2", "Day 3", "Day 4"];
// Day 1: before anything changes. Day 3: the morning after night 2 (the first changed night). Day 4: after night 3.
const stageOf = segs.map((s) => (s.banner === "quiet" || s.banner === "tiers" ? 0 : s.banner === "watch" || s.banner === "saw" ? 2 : 3));
const easeIO = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const keys = []; // [t0, t1, p0, p1]
for (let k = 1; k < segs.length; k++) {
  if (stageOf[k] === stageOf[k - 1]) continue;
  // the label switches to the new day (the playhead passes halfway into its cell) at the middle of the
  // crossfade that brings in that day's banner
  const c = (starts[k] + FD / 2) * SLOW;
  const steps = stageOf[k] - stageOf[k - 1];
  const D = Math.max(1.3, 0.8 * steps);
  const target = (steps - 0.5) / steps;
  let f = 0.5;
  for (let lo = 0, hi = 1, i = 0; i < 40; i++) {
    f = (lo + hi) / 2;
    if (easeIO(f) < target) lo = f;
    else hi = f;
  }
  keys.push([c - f * D, c + (1 - f) * D, stageOf[k - 1], stageOf[k], c]);
}
const tIn = starts[0] * SLOW;
const tOut = starts[list.length - 2] * SLOW; // the end card's crossfade
const dur = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", base]).toString().trim());
// the playhead glides through any day in between; the lit label goes straight from the old day to the
// new one at the moment the new day's banner comes in
const progressAt = (t) => {
  let p = stageOf[0];
  let cur = stageOf[0];
  for (const [a, b, p0, p1, c] of keys) {
    if (t >= b) {
      p = p1;
      cur = p1;
    } else if (t > a) return [p0 + (p1 - p0) * easeIO((t - a) / (b - a)), t >= c ? p1 : p0];
  }
  return [p, cur];
};
const alphaAt = (t) => Math.max(0, Math.min(1, (t - tIn) / 0.45, (tOut + 0.44 * SLOW - t) / (0.44 * SLOW)));
const BARDIR = path.join(WORK, "bar");
fs.rmSync(BARDIR, { recursive: true, force: true });
fs.mkdirSync(BARDIR);
{
  const b2 = await chromium.launch();
  const pg = await (await b2.newContext({ viewport: { width: 1920, height: 80 } })).newPage();
  const X0 = 440, TW = 1040, CW = TW / STAGES.length;
  await pg.setContent(`<html><body style="margin:0;background:transparent;${font}"><div id="w" style="position:relative;width:1920px;height:80px">
    ${STAGES.map((s, i) => `<div style="position:absolute;left:${X0 + i * CW + 2}px;top:18px;width:${CW - 4}px;height:14px;border-radius:7px;background:rgba(252,237,246,.22);box-shadow:inset 0 0 0 1px rgba(252,237,246,.18)"></div>`).join("")}
    <div id="fill" style="position:absolute;left:${X0 + 2}px;top:18px;height:14px;border-radius:7px;background:linear-gradient(90deg,#8C2C64,#E7A9CE);opacity:.95"></div>
    ${STAGES.map((s, i) => `<div class="lb" style="position:absolute;left:${X0 + i * CW}px;width:${CW}px;top:42px;text-align:center;font-size:22px;font-weight:600;color:rgba(252,237,246,.45);letter-spacing:.01em;transition:none">${s}</div>`).join("")}
    <div id="ph" style="position:absolute;top:7px;width:36px;height:36px;margin-left:-18px;border-radius:50%;background:#FCEDF6;box-shadow:0 0 0 4px rgba(231,169,206,.45),0 6px 16px rgba(0,0,0,.4)">
      <svg id="sun" width="36" height="36" viewBox="0 0 36 36" style="position:absolute;inset:0"><circle cx="18" cy="18" r="6" fill="#C9963F"/>${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<line x1="18" y1="7" x2="18" y2="10" stroke="#C9963F" stroke-width="2.2" stroke-linecap="round" transform="rotate(${a} 18 18)"/>`).join("")}</svg>
    </div></div></body></html>`);
  await pg.evaluate(([X0, CW]) => {
    window.draw = (p, a, cur) => {
      const x = X0 + (p + 0.5) * CW;
      document.getElementById("w").style.opacity = a;
      document.getElementById("ph").style.left = x + "px";
      document.getElementById("fill").style.width = Math.max(0, x - X0 - 2) + "px";
      document.querySelectorAll(".lb").forEach((el, i) => {
        el.style.color = i === cur ? "#FCEDF6" : i < cur ? "rgba(252,237,246,.7)" : "rgba(252,237,246,.4)";
        el.style.fontWeight = i === cur ? "750" : "600";
        el.style.transform = i === cur ? "scale(1.12)" : "none";
      });
    };
  }, [X0, CW]);
  const frames = Math.round(dur * 30);
  let prev = null;
  for (let i = 0; i < frames; i++) {
    const t = i / 30;
    const [pRaw, cur] = progressAt(t);
    const p = +pRaw.toFixed(4);
    const a = +alphaAt(t).toFixed(3);
    const key = `${p}|${a}|${cur}`;
    const f = path.join(BARDIR, `${String(i).padStart(5, "0")}.png`);
    if (key === prev) {
      fs.copyFileSync(path.join(BARDIR, `${String(i - 1).padStart(5, "0")}.png`), f);
      continue;
    }
    await pg.evaluate(([p, a, cur]) => window.draw(p, a, cur), [p, a, cur]);
    await pg.screenshot({ path: f, omitBackground: true });
    prev = key;
  }
  await b2.close();
}
const out = path.join(OUT, "demo-two-apps.mp4");
sh(["-i", base, "-framerate", "30", "-i", path.join(BARDIR, "%05d.png"), "-filter_complex", "[0:v][1:v]overlay=0:0:eof_action=pass:format=auto,format=yuv420p[out]", "-map", "[out]", "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", out]);
sh(["-i", out, "-c:v", "libx264", "-preset", "slow", "-crf", "25", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", path.join(OUT, "demo-two-apps-small.mp4")]);
const finalDur = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out]).toString().trim();
let t = 2.4;
const marks = segs.map((s) => {
  const m = { at: t.toFixed(1), banner: s.banner, focus: s.focus };
  t += s.b - s.a;
  return m;
});
console.log(JSON.stringify({ out, duration: Number(finalDur).toFixed(1), timeline: keys.map(([a, b, p0, p1]) => `${a.toFixed(1)}-${b.toFixed(1)}s ${STAGES[p0]} -> ${STAGES[p1]}`), marks }, null, 1));
