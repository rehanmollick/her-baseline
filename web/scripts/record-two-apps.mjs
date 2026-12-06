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
  base: "Her baseline: the green band is her own usual, learned from her own nights.",
  watch: "Night 2: her heart rate and breathing rise together. Her care team sees “Watch”.",
  saw: "Her care team sees each night compared with her, not with an average.",
  drift: "Night 3: still rising. Her nights now sit above her own band.",
  ask: "Only now does her phone ask her anything: one short check-in.",
  answer: "She answers: yes, one breast is painful.",
  call: "Her care team sees her answer at once, then acknowledges it.",
  seen: "She sees that her care team has it.",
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
await png(
  "card-open.png",
  `<div style="width:1920px;height:1080px;background:${BG};${font};display:flex;flex-direction:column;align-items:center;justify-content:center;color:#FCEDF6;text-align:center">
    <div style="font-family:'Instrument Serif',Georgia,serif;font-size:96px;letter-spacing:-.02em">Her Baseline</div>
    <div style="margin-top:22px;font-size:40px;font-weight:600;max-width:1400px;line-height:1.3">A Sensor Bio band learns a new mother's own normal.<br/>When she drifts from it, her phone asks, and her care team sees it.</div>
    <div style="margin-top:34px;font-size:28px;color:#cfc6d6">Two real apps, recorded live: her phone, and her care team's console. Priya is a simulated patient.</div>
  </div>`,
);
await png(
  "card-end.png",
  `<div style="width:1920px;height:1080px;background:${BG};${font};display:flex;flex-direction:column;align-items:center;justify-content:center;color:#FCEDF6;text-align:center">
    <div style="font-size:64px;font-weight:650;letter-spacing:-.02em">Flag and route. Never diagnose.</div>
    <div style="margin-top:26px;font-family:'Instrument Serif',Georgia,serif;font-size:48px;color:#e8bcc1">Her Baseline</div>
  </div>`,
);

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
  const add = () => {
    if (document.getElementById("__rc")) return;
    const st = document.createElement("style");
    st.textContent = \`
      #__rc{position:fixed;left:-100px;top:-100px;z-index:2147483647;pointer-events:none;width:44px;height:44px;transform:translate(-6px,-4px)}
      .__rip{position:fixed;z-index:2147483646;pointer-events:none;border-radius:50%;transform:translate(-50%,-50%) scale(.3);animation:__r .7s ease-out forwards}
      @keyframes __r{0%{opacity:.9;transform:translate(-50%,-50%) scale(.3)}100%{opacity:0;transform:translate(-50%,-50%) scale(1.6)}}
      .__dot{position:fixed;z-index:2147483647;pointer-events:none;width:58px;height:58px;border-radius:50%;transform:translate(-50%,-50%);background:rgba(93,45,76,.30);border:3px solid rgba(255,255,255,.9);box-shadow:0 2px 10px rgba(0,0,0,.25);transition:opacity .35s}\`;
    document.head.appendChild(st);
    if (mode === "cursor") {
      const c = document.createElement("div");
      c.id = "__rc";
      c.innerHTML = '<svg width="44" height="44" viewBox="0 0 24 24"><path d="M4 2.5l15 10.6-6.6 1.4 3.4 7.2-3 1.4-3.4-7.3L4 20z" fill="#8C2C64" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
      document.body.appendChild(c);
      addEventListener("mousemove", (e) => { c.style.left = e.clientX + "px"; c.style.top = e.clientY + "px"; }, true);
    } else {
      const c = document.createElement("div");
      c.id = "__rc";
      document.body.appendChild(c);
    }
    addEventListener("mousedown", (e) => {
      const r = document.createElement("div");
      r.className = "__rip";
      const s = mode === "cursor" ? 70 : 90;
      r.style.cssText = \`left:\${e.clientX}px;top:\${e.clientY}px;width:\${s}px;height:\${s}px;border:4px solid #8C2C64;background:rgba(140,44,100,.18)\`;
      document.body.appendChild(r);
      setTimeout(() => r.remove(), 800);
      if (mode === "finger") {
        const d = document.createElement("div");
        d.className = "__dot";
        d.style.left = e.clientX + "px";
        d.style.top = e.clientY + "px";
        document.body.appendChild(d);
        setTimeout(() => (d.style.opacity = "0"), 380);
        setTimeout(() => d.remove(), 800);
      }
    }, true);
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", add); else add();
})();`;

const phoneCtx = await br.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: false, recordVideo: { dir: WORK, size: { width: 780, height: 1688 } } });
await phoneCtx.request.post("/api/session", { data: { role: "mother", id: "S-01" } });
await phoneCtx.addInitScript(overlay("finger"));
const careCtx = await br.newContext({ baseURL: BASE, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, recordVideo: { dir: WORK, size: { width: 1920, height: 1200 } } });
await careCtx.request.post("/api/session", { data: { role: "clinician", id: "jlee" } });
await careCtx.addInitScript(overlay("cursor"));
const tPhone = Date.now();
const phone = await phoneCtx.newPage();
const tCare = Date.now();
const care = await careCtx.newPage();
await Promise.all([phone.goto("/app"), care.goto("/care")]);
await phone.getByTestId("baseline-week").waitFor({ timeout: 60_000 });
await care.getByTestId("tier-summary").waitFor({ timeout: 60_000 });
await care.mouse.move(1100, 650);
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

async function cclick(loc) {
  const b = await loc.boundingBox();
  await care.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 28 });
  await care.waitForTimeout(250);
  await loc.click();
}
async function tap(loc) {
  await loc.scrollIntoViewIfNeeded();
  const b = await loc.boundingBox();
  await phone.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await phone.waitForTimeout(200);
  await loc.click();
}

// 1. her phone on a normal night
begin("phone", "quiet");
await hold(3600);
end();

// 2. her baseline (before)
await tap(phone.getByRole("link", { name: "Trends" }));
await phone.getByTestId("trend-hr").waitFor();
await hold(300);
begin("phone", "base");
await hold(800);
await tap(phone.getByTestId("trend-hr")).catch(() => {});
await hold(3200);
end();

// night 1 and the mastitis onset happen off camera
await sim({ op: "advance", patient: "S-01" });
await sim({ op: "inject", patient: "S-01", scenario: "mastitis" });

// 3. night 2 arrives live on the worklist
begin("care", "watch");
await hold(600);
await sim({ op: "advance", patient: "S-01" });
const row = care.locator('[data-patient="S-01"]').first();
await row.waitFor({ timeout: 20_000 });
await hold(2600);
await cclick(row.locator("a").first());
await care.getByTestId("band-saw").waitFor({ timeout: 20_000 });
end();

// 4. what the band saw
await care.waitForTimeout(400);
begin("care", "saw");
await care.mouse.move(980, 330, { steps: 20 });
await hold(3600);
end();

// 5. night 3: her nights now sit above her band (phone Trends, live)
await sim({ op: "advance", patient: "S-01" });
await phone.reload();
await phone.getByTestId("trend-hr").waitFor();
await hold(400);
begin("phone", "drift");
await hold(3600);
end();

// 6. the one question
await tap(phone.getByRole("link", { name: "Today" }));
await phone.getByTestId("checkin-start").waitFor({ timeout: 20_000 });
await hold(300);
begin("phone", "ask");
await hold(2600);
end();

// 7. her answer
await tap(phone.getByTestId("checkin-start"));
await phone.getByTestId("intro-start").waitFor();
begin("phone", "answer");
await hold(900);
await tap(phone.getByTestId("intro-start"));
for (let i = 0; i < 14; i++) {
  await phone.getByTestId("question-text").or(phone.getByTestId("result")).or(phone.getByTestId("temp-skip")).first().waitFor({ timeout: 20_000 });
  if (await phone.getByTestId("result").isVisible()) break;
  if (await phone.getByTestId("temp-skip").isVisible()) {
    await hold(500);
    await tap(phone.getByTestId("temp-skip"));
    await phone.getByTestId("temp-skip").waitFor({ state: "detached", timeout: 10_000 }).catch(() => {});
    continue;
  }
  const q = (await phone.getByTestId("question-text").textContent()) ?? "";
  const yes = /breast/i.test(q) && /pain|tender/i.test(q);
  await hold(yes ? 1100 : 420);
  await tap(phone.getByTestId(yes ? "answer-yes" : "answer-no"));
}
await phone.getByTestId("result").waitFor();
await hold(2200);
end();

// 8. her care team sees it, and acknowledges
await care.locator('[data-testid="status-pill"][data-tier="call"]').waitFor({ timeout: 20_000 });
begin("care", "call");
await hold(2200);
const ack = care.locator('[data-testid^="flag-card-"][data-kind="routed"]').first().getByTestId("ack");
await cclick(ack);
await hold(1400);
end();

// 9. she sees it
await tap(phone.getByTestId("result-done"));
await phone.getByTestId("care-message").waitFor({ timeout: 20_000 });
await hold(300);
begin("phone", "seen");
await hold(3400);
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
for (const [k, d] of [["card-open", 4.5], ["card-end", 3]]) {
  sh(["-loop", "1", "-t", String(d), "-i", path.join(WORK, `${k}.png`), "-vf", `fps=30,format=yuv420p,fade=t=in:st=0:d=0.4,fade=t=out:st=${d - 0.4}:d=0.4`, "-c:v", "libx264", "-preset", "medium", "-crf", "17", path.join(WORK, `${k}.mp4`)]);
}
const list = [path.join(WORK, "card-open.mp4"), ...parts, path.join(WORK, "card-end.mp4")];
fs.writeFileSync(path.join(WORK, "list.txt"), list.map((f) => `file '${f}'`).join("\n"));
const out = path.join(OUT, "demo-two-apps.mp4");
sh(["-f", "concat", "-safe", "0", "-i", path.join(WORK, "list.txt"), "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", out]);
sh(["-i", out, "-c:v", "libx264", "-preset", "slow", "-crf", "25", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", path.join(OUT, "demo-two-apps-small.mp4")]);
const dur = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out]).toString().trim();
let t = 4.5;
const marks = segs.map((s) => {
  const m = { at: t.toFixed(1), banner: s.banner, focus: s.focus };
  t += s.b - s.a;
  return m;
});
console.log(JSON.stringify({ out, duration: Number(dur).toFixed(1), marks }, null, 1));
