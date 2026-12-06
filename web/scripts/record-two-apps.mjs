// The pitch video: her phone and her care team's console, recorded as two separate real sessions and
// edited side by side. The simulator is driven from a third, unrecorded session and never appears.
//   node scripts/record-two-apps.mjs        (production build on http://localhost:3000)
// Output: ../qa/video/demo-two-apps.mp4 (+ -small). Cursor, taps, frames, banners and cards are added
// by this script only. Loading waits are cut; nothing is sped up.
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const OUT = path.resolve("../qa/video");
const WORK = path.join(OUT, "raw", "two-apps");
fs.rmSync(WORK, { recursive: true, force: true });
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
    <div style="position:absolute;left:${P.x - 40}px;width:${P.w + 80}px;top:44px;text-align:center;color:#FCEDF6;font-size:30px;font-weight:650;letter-spacing:-.01em">Her phone</div>
    <div style="position:absolute;left:${C.x}px;width:${C.w}px;top:62px;text-align:center;color:#FCEDF6;font-size:30px;font-weight:650;letter-spacing:-.01em">Her care team</div>
  </div>`,
);
// a dim over each side (used on whichever side is not the one to watch)
await png("dim-phone.png", `<div style="position:absolute;left:${P.x - P.bezel - 30}px;top:30px;width:${P.w + 2 * P.bezel + 60}px;height:920px;background:rgba(46,27,60,.62)"></div>`, 1920, 1080, true);
await png("dim-care.png", `<div style="position:absolute;left:${C.x - 20}px;top:40px;width:${C.w + 40}px;height:920px;background:rgba(46,27,60,.62)"></div>`, 1920, 1080, true);
// rounded phone screen mask
await png("mask.png", `<div style="width:${P.w}px;height:${P.h}px;background:#000"><div style="width:${P.w}px;height:${P.h}px;border-radius:44px;background:#fff"></div></div>`, P.w, P.h);

const BANNERS = {
  quiet: "This is her phone. On a normal night, it stays quiet.",
  tiers: "Her care team's console: every mother in one of three tiers.",
  watch: "Night 2: her heart rate and breathing rise together. She moves to Watch.",
  saw: "Each night is compared with her own usual, not an average.",
  ask: "Night 3: only now does her phone ask her anything.",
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
await png("card-open.png", `<div style="width:1920px;height:1080px;background:linear-gradient(135deg,#2E1B3C 0%,#5D2D4C 55%,#8C2C64 100%);display:flex;align-items:center;justify-content:center"><div style="font-family:'Instrument Serif','Iowan Old Style',Georgia,serif;font-size:76px;color:#FCEDF6;letter-spacing:-.01em;text-align:center;padding:0 80px">Postpartum monitoring on the Sensor Bio band</div></div>`);
await png("card-end.png", `<div style="width:1920px;height:1080px;background:linear-gradient(135deg,#2E1B3C 0%,#5D2D4C 55%,#8C2C64 100%);display:flex;flex-direction:column;align-items:center;justify-content:center"><div style="font-family:'Instrument Serif','Iowan Old Style',Georgia,serif;font-size:120px;color:#FCEDF6">Her Baseline</div><div style="margin-top:14px;${font};font-size:34px;color:#E7A9CE;font-weight:500">Hack the Waveform</div></div>`);

// ---------- the three sessions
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
    window.__press = (on) => { c.style.transform = on ? "scale(.9)" : "none"; };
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

const phoneCtx = await br.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: false, recordVideo: { dir: WORK, size: { width: 390, height: 844 } } });
await phoneCtx.request.post("/api/session", { data: { role: "mother", id: "S-01" } });
await phoneCtx.addInitScript(overlay("finger"));
const careCtx = await br.newContext({ baseURL: BASE, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, recordVideo: { dir: WORK, size: { width: 1440, height: 900 } } });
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
const segs = []; // { a, b, focus, banner }
let open = null;
const begin = (focus, banner) => (open = { a: now(), focus, banner });
const end = () => {
  open.b = now();
  segs.push(open);
  open = null;
};
const hold = (ms) => phone.waitForTimeout(ms);

async function cclick(loc, pause = 300) {
  const b = await loc.boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await care.evaluate(([x, y]) => window.__glide(x, y, 620), [x, y]);
  await care.waitForTimeout(pause);
  await care.mouse.click(x, y);
}
async function tap(loc) {
  await loc.scrollIntoViewIfNeeded();
  const b = await loc.boundingBox();
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await phone.evaluate(([x, y]) => window.__glide(x, y, 400), [x, y]);
  await phone.evaluate(() => window.__press(true));
  await phone.mouse.click(x, y);
  await phone.waitForTimeout(160);
  await phone.evaluate(() => { window.__press(false); window.__glide(195, 900, 300); });
}

// 1. her phone, calm
begin("phone", "quiet");
await hold(3000);
end();

// 2. the console's tiers
begin("care", "tiers");
await hold(2900);
end();

// night 1 and the onset, off camera; night 2 lands on the worklist
await sim({ op: "advance", patient: "S-01" });
await sim({ op: "inject", patient: "S-01", scenario: "mastitis" });
await sim({ op: "advance", patient: "S-01" });
const row = care.locator('[data-patient="S-01"]').first();
await row.waitFor({ timeout: 20_000 });
await hold(300);

// 3. drift: Watch, her chart, what the band saw
begin("care", "watch");
await hold(1100);
await cclick(row.locator("a").first());
await care.getByTestId("band-saw").waitFor({ timeout: 20_000 });
end();
await hold(300);
begin("care", "saw");
await care.evaluate(() => window.__glide(1000, 300, 600));
await hold(2600);
end();
await sim({ op: "advance", patient: "S-01" });
await care.locator('[data-testid="band-saw-3"][data-tier="watch"]').waitFor({ timeout: 20_000 });
await phone.getByTestId("checkin-start").waitFor({ timeout: 20_000 });
await hold(500);
begin("care", "saw");
await hold(2100);
end();

// 4. her phone asks, she opens it
begin("phone", "ask");
await hold(1300);
await tap(phone.getByTestId("checkin-start"));
await phone.getByTestId("intro-start").waitFor();
await hold(500);
await tap(phone.getByTestId("intro-start"));
end();

// 5. four questions shown (all are answered for real; the rest are cut)
const SHOW = [/breast/i, /red area|warm spot/i, /fever or chills/i, /very unwell/i];
for (let i = 0; i < 16; i++) {
  await phone.getByTestId("question-text").or(phone.getByTestId("result")).or(phone.getByTestId("temp-skip")).first().waitFor({ timeout: 20_000 });
  if (await phone.getByTestId("result").isVisible()) break;
  if (await phone.getByTestId("temp-skip").isVisible()) {
    await tap(phone.getByTestId("temp-skip"));
    await phone.getByTestId("temp-skip").waitFor({ state: "detached", timeout: 10_000 }).catch(() => {});
    continue;
  }
  await hold(250);
  const q = (await phone.getByTestId("question-text").textContent()) ?? "";
  const yes = /breast/i.test(q) && /pain|tender/i.test(q);
  const show = SHOW.some((r) => r.test(q)) && (yes || !/breast/i.test(q) || /red area|warm spot/i.test(q));
  if (show) begin("phone", "answer");
  if (show) await hold(650);
  await tap(phone.getByTestId(yes ? "answer-yes" : "answer-no"));
  if (show) {
    await hold(120);
    end();
  }
}

// 6. the result on her phone
await phone.getByTestId("result").waitFor();
await hold(300);
begin("phone", "result");
await hold(2000);
end();

// 7. her care team: the red row, her chart, her answers
await care.goto("/care");
await care.locator('[data-patient="S-01"][data-kind="routed"]').first().waitFor({ timeout: 20_000 });
await care.evaluate(() => window.__glide(1100, 650, 10));
await hold(400);
begin("care", "call");
await hold(800);
await cclick(care.locator('[data-patient="S-01"] a').first());
await care.getByTestId("band-saw").waitFor({ timeout: 20_000 });
end();
await hold(300);
begin("care", "call");
await care.evaluate(() => {
  const h = [...document.querySelectorAll("div,section")].find((e) => e.textContent?.trim().startsWith("What she reported"));
  const y = h ? h.getBoundingClientRect().top + scrollY - 260 : 300;
  scrollTo({ top: y, behavior: "smooth" });
});
await hold(1500);
await hold(1000);
end();

// 8. acknowledge
const ack = care.locator('[data-testid^="flag-card-"][data-kind="routed"]').first().getByTestId("ack");
begin("care", "ack");
await hold(200);
await cclick(ack, 400);
await hold(1500);
end();

// 9. she sees it
begin("phone", "seen");
await hold(300);
await tap(phone.getByTestId("result-done"));
await phone.getByTestId("care-message").waitFor({ timeout: 20_000 });
await hold(2000);
end();

const vp = phone.video();
const vc = care.video();
await phoneCtx.close();
await careCtx.close();
await sim({ op: "reset" });
await ctl.close();
await br.close();
const rawP = await vp.path();
const rawC = await vc.path();
fs.writeFileSync(path.join(WORK, "segments.json"), JSON.stringify({ segs, offPhone: (T0 - tPhone) / 1000, offCare: (T0 - tCare) / 1000 }, null, 1));

// ---------- edit: compose the full timeline, then keep the segments, then add the cards
const sh = (args) => execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...args]);
const parts = [];
for (const [i, s] of segs.entries()) {
  const d = (s.b - s.a).toFixed(3);
  const f = path.join(WORK, `seg${i}.mp4`);
  const dim = s.focus === "phone" ? "dim-care.png" : "dim-phone.png";
  sh([
    "-ss", (s.a + (T0 - tPhone) / 1000).toFixed(3), "-t", d, "-i", rawP,
    "-ss", (s.a + (T0 - tCare) / 1000).toFixed(3), "-t", d, "-i", rawC,
    "-loop", "1", "-t", d, "-i", path.join(WORK, "bg.png"),
    "-loop", "1", "-t", d, "-i", path.join(WORK, "mask.png"),
    "-loop", "1", "-t", d, "-i", path.join(WORK, dim),
    "-loop", "1", "-t", d, "-i", path.join(WORK, `b-${s.banner}.png`),
    "-filter_complex",
    [
      `[0:v]crop=390:844:0:0,fps=30,scale=${P.w}:${P.h}:flags=lanczos,format=rgba[ph0]`,
      `[3:v]scale=${P.w}:${P.h},format=gray[m]`,
      `[ph0][m]alphamerge[ph]`,
      `[1:v]crop=1440:900:0:0,fps=30,scale=${C.w}:${C.h}:flags=lanczos[cv]`,
      `[2:v]fps=30,format=rgba[bg]`,
      `[bg][ph]overlay=${P.x}:${P.y}:shortest=1[a]`,
      `[a][cv]overlay=${C.x}:${C.y}:shortest=1[b]`,
      `[b][4:v]overlay=0:0:shortest=1[c]`,
      `[5:v]format=rgba,fade=t=in:st=0:d=0.35:alpha=1[bn]`,
      `[c][bn]overlay=0:948:shortest=1,format=yuv420p[out]`,
    ].join(";"),
    "-map", "[out]", "-r", "30", "-c:v", "libx264", "-preset", "medium", "-crf", "17", f,
  ]);
  parts.push(f);
}
for (const [k, d] of [["card-open", 1.5], ["card-end", 1.5]]) {
  sh(["-loop", "1", "-t", String(d), "-i", path.join(WORK, `${k}.png`), "-vf", `fps=30,format=yuv420p,fade=t=in:st=0:d=0.25,fade=t=out:st=${d - 0.25}:d=0.25`, "-c:v", "libx264", "-preset", "medium", "-crf", "17", path.join(WORK, `${k}.mp4`)]);
}
const list = [path.join(WORK, "card-open.mp4"), ...parts, path.join(WORK, "card-end.mp4")];
fs.writeFileSync(path.join(WORK, "list.txt"), list.map((f) => `file '${f}'`).join("\n"));
const out = path.join(OUT, "demo-two-apps.mp4");
sh(["-f", "concat", "-safe", "0", "-i", path.join(WORK, "list.txt"), "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", out]);
sh(["-i", out, "-c:v", "libx264", "-preset", "slow", "-crf", "25", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", path.join(OUT, "demo-two-apps-small.mp4")]);
const dur = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out]).toString().trim();
let t = 1.5;
const marks = segs.map((s) => {
  const m = { at: t.toFixed(1), banner: s.banner, focus: s.focus };
  t += s.b - s.a;
  return m;
});
console.log(JSON.stringify({ out, duration: Number(dur).toFixed(1), marks }, null, 1));
