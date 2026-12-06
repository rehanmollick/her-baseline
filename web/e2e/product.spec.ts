import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { presenter, scenarioToCheckin, signIn } from "./helpers";

test("ingest refuses anything without the service token", async ({ request }) => {
  const r = await request.post("/api/ingest", { data: { patient: "S-02", source: "simulator", nights: [{ date: "2026-12-01", end_ms: 1 }] } });
  expect(r.status()).toBe(401);
});

test("both apps need sign-in, and a mother never sees another mother or a watch", async ({ page }) => {
  expect((await page.request.get("/api/patients")).status()).toBe(401);
  await signIn(page, "mother", "R-01");
  expect((await page.request.get("/api/patients")).status()).toBe(401);
  const me = await (await page.request.get("/api/me")).json();
  expect(me.patient.id).toBe("R-01");
  expect(me.flags.every((f: { kind: string }) => f.kind !== "watch")).toBeTruthy();
  expect(me.events.every((e: { type: string }) => !["watch_opened", "note", "night"].includes(e.type))).toBeTruthy();
});

test("the real wearer's two weeks, with the engine's reasoning on his rough nights", async ({ page }) => {
  await signIn(page, "clinician", "jlee");
  const d = await (await page.request.get("/api/patients/R-01")).json();
  expect(d.patient.kind).toBe("real");
  expect(d.nights.length).toBeGreaterThanOrEqual(14);
  const by = Object.fromEntries(d.nights.map((n: { date: string; result: { level: number; grade: string } }) => [n.date, n.result]));
  expect([by["2026-11-26"].level, by["2026-11-26"].grade]).toEqual([1, "mild"]); // night of Nov 25: a few drinks
  expect([by["2026-11-29"].level, by["2026-11-29"].grade]).toEqual([1, "strong"]); // night of Nov 28: drive, workout
  expect(by["2026-12-02"].level).toBe(0); // a rough night that stays quiet
  const nightEvents = d.events.filter((e: { type: string }) => e.type === "night");
  expect(nightEvents.length).toBeGreaterThanOrEqual(14);
  const csv = await (await page.request.get("/api/patients/R-01/export")).text();
  expect(csv.split("\n")[0]).toContain("date,hours,asleep_hours,hr,hrv");
  expect(csv).toContain("2026-11-26");
  await page.goto("/care/patients/R-01?tab=timeline");
  await expect(page.getByTestId("timeline")).toContainText("Night of Nov 25: mild change");
  await expect(page.getByTestId("timeline")).toContainText("Night of Nov 28: clear multi-signal change");
  // any night opens to the engine's computation, quiet ones included
  await page.getByTestId("night-row").filter({ hasText: "Night of Nov 25" }).first().click();
  await expect(page.getByTestId("night-why").first()).toContainText("sleeping heart rate");
});

test("patients: search, filter and sort", async ({ page }) => {
  await signIn(page, "clinician", "jlee");
  await page.goto("/care/patients");
  await page.getByTestId("search").fill("maya");
  await expect(page.locator('[data-testid^="patient-"]')).toHaveCount(1);
  await page.getByTestId("search").fill("");
  await page.getByTestId("pfilter-real").click();
  await expect(page.locator('[data-testid^="patient-R-"]')).toHaveCount(8);
  // every real band shows its battery and last upload, from /v1/device-info
  await expect(page.locator('[data-testid="patient-R-05"]').getByTestId("band-status").first()).toContainText("%");
  await expect(page.locator('[data-testid^="patient-S-"]')).toHaveCount(0);
  // sort by name: the rows come back in order
  await page.getByTestId("pfilter-all").click();
  await page.getByTestId("sort").selectOption("name");
  const names = await page.locator("li[data-name]").evaluateAll((els) => els.map((e) => e.getAttribute("data-name") ?? ""));
  expect(names.length).toBeGreaterThan(8);
  expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
});

test("her app: tabs, settings and consent persist", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page, "mother", "S-01");
  await page.goto("/app");
  await expect(page.getByTestId("tabs")).toBeVisible();
  for (const [tab, id] of [["Trends", "trends"], ["Check-ins", "checkins"], ["Care team", "care-tab"]]) {
    await page.getByTestId("tabs").getByText(tab).click();
    await expect(page.getByTestId(id)).toBeVisible();
    if (id === "trends") {
      // every night of sleep draws as a bar with a height
      const box = await page.getByTestId("sleep-bar").first().boundingBox();
      expect(box?.height ?? 0).toBeGreaterThan(10);
    }
  }
  await page.goto("/app/settings");
  await page.getByTestId("consent-mood").click();
  await page.reload();
  await expect(page.getByTestId("consent-mood")).toHaveAttribute("aria-checked", "false");
  await page.getByTestId("consent-mood").click();
});

test("the installable app: manifest and icons", async ({ request }) => {
  const m = await (await request.get("/manifest.webmanifest")).json();
  expect(m.display).toBe("standalone");
  expect(m.start_url).toBe("/app");
  expect((await request.get("/icons/192")).headers()["content-type"]).toContain("image/png");
  expect((await request.get("/sw.js")).ok()).toBeTruthy();
});

test("Signal tab: the raw-PPG pipeline on the wearer's real data, drawn as computed", async ({ page }) => {
  await signIn(page, "clinician", "jlee");
  await page.goto("/care/patients/R-01?tab=signal");
  await expect(page.getByTestId("processing-stats")).toContainText("raw samples processed");
  const lab = await (await page.request.get("/artifacts/signal_lab.json")).json();
  expect(lab.totals.samples).toBeGreaterThan(1_000_000);
  expect(lab.totals.beats_kept).toBeGreaterThan(1000);
  expect(lab.totals.beats_kept).toBeLessThan(lab.totals.beats_detected);
  const raw = page.getByTestId("raw-ppg");
  await expect(raw.locator('[data-kept="1"]').first()).toBeAttached();
  await expect(raw.locator('[data-kept="0"]').first()).toBeAttached();
  await expect(raw.getByTestId("motion-bin").first()).toBeAttached();
  await expect(page.getByTestId("shape-features")).toContainText("Reflection index");
  await expect(page.getByTestId("panel-oxygen")).toContainText("Not SpO2");
  // our heart rate from raw PPG, checked against Sensor Bio's own API value, night by night
  await expect(page.getByTestId("hr-validation")).toContainText("Sensor Bio API");
  await expect(page.getByTestId("panel-agreement")).toContainText("still bursts");
  // a simulated mother says plainly that she has no raw signal
  await page.goto("/care/patients/S-02?tab=signal");
  await expect(page.getByTestId("signal-tab")).toContainText("no raw light signal");
});

test("her installed app opens offline with her last data", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await signIn(page, "mother", "S-01");
  await page.goto("/app");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload(); // now the worker controls the page and has seen her data
  await expect(page.getByTestId("today")).toBeVisible();
  await page.waitForTimeout(800);
  await ctx.setOffline(true);
  await page.reload();
  await expect(page.getByTestId("today")).toBeVisible();
  await expect(page.getByTestId("offline")).toBeVisible();
  await ctx.setOffline(false);
  await ctx.close();
});

test("System: the pipeline's own health is visible to the care team", async ({ page }) => {
  await signIn(page, "clinician", "jlee");
  await page.goto("/care/system");
  await expect(page.getByTestId("system-stats")).toContainText("engine worker round trip");
  await expect(page.getByTestId("ingests")).toContainText(/Simulator|First-start seed|Sensor Bio API/);
  const h = await (await page.request.get("/api/health")).json();
  expect(h).toMatchObject({ ok: true, db: true, engine: true });
});

test("her app says so when a write does not reach the server", async ({ browser }) => {
  // the offline cache's service worker would sit between the page and the interception
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  const page = await ctx.newPage();
  await signIn(page, "mother", "S-01");
  await page.goto("/app/log");
  await page.route("**/api/me/readings", (r) => r.abort());
  await page.getByTestId("cuff-sys").fill("120");
  await page.getByTestId("cuff-dia").fill("80");
  await page.getByTestId("cuff-save").click();
  await expect(page.getByTestId("send-error")).toBeVisible();
  await ctx.close();
});

test("the worklist works from the keyboard: j moves, a acknowledges, Enter opens", async ({ page }) => {
  await signIn(page, "clinician", "jlee");
  await page.goto("/care");
  await expect(page.locator("[data-row]").first()).toBeVisible();
  // first row that is new
  const rows = page.locator("[data-row]");
  const n = await rows.count();
  let target = -1;
  for (let i = 0; i < n; i++) if ((await rows.nth(i).getAttribute("data-status")) === "new") { target = i; break; }
  expect(target).toBeGreaterThanOrEqual(0);
  for (let i = 0; i <= target; i++) await page.keyboard.press("j");
  await expect(rows.nth(target)).toHaveAttribute("data-current", "true");
  const id = await rows.nth(target).getAttribute("data-testid");
  await page.keyboard.press("a");
  await expect(page.getByTestId(id!)).toHaveAttribute("data-status", "acknowledged");
  const patient = await page.getByTestId(id!).getAttribute("data-patient");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`/care/patients/${patient}`));
});

test("an unanswered check-in says why it was sent and how long she has not answered", async ({ page }) => {
  const id = await scenarioToCheckin(page.request, "S-01", "mastitis");
  // locally, age it past the 12 h answer window (the deployed suite has no database to reach)
  const local = !process.env.BASE_URL;
  if (local) {
    const { DatabaseSync } = await import("node:sqlite");
    const d = new DatabaseSync(join(process.cwd(), "..", "data", "test.db"));
    d.prepare("UPDATE checkins SET sent_at = sent_at - 20 * 3600000 WHERE id = ?").run(id);
    d.close();
  }
  await signIn(page, "clinician", "jlee");
  await page.goto("/care/patients/S-01?tab=checkins");
  const row = page.locator('[data-testid^="checkin-row-"][data-status="open"]').first();
  await expect(row.getByTestId("checkin-why")).toContainText("off her usual");
  await expect(row.getByTestId("checkin-waiting")).toContainText(local ? /No answer for \d+ h/ : /Waiting for her answers|No answer for/);
  // once overdue, one click to reach out (only the local run can age a check-in that far)
  if (local) {
    await row.getByTestId("checkin-message").click();
    await expect(page.getByTestId("conversation")).toBeInViewport();
  }
});

test("closing a tab releases its live connection", async ({ browser, playwright, baseURL }) => {
  const api = await playwright.request.newContext({ baseURL });
  await api.post("/api/session", { data: { role: "clinician", id: "jlee" } });
  const live = async () => ((await (await api.get("/api/system")).json()).counts.live_connections as number);
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await signIn(page, "clinician", "jlee");
  await page.goto("/care");
  await expect(page.getByTestId("live-indicator")).toContainText("Live");
  const open = await live();
  expect(open).toBeGreaterThanOrEqual(1);
  await ctx.close();
  // behind a proxy the disconnect can reach the server only at the next 15 s heartbeat
  await expect.poll(live, { timeout: 45_000 }).toBeLessThan(open);
  await api.dispose();
});

test("she can download her whole record, and it holds nothing care-team-only", async ({ playwright, baseURL }) => {
  const r = await playwright.request.newContext({ baseURL });
  await r.post("/api/session", { data: { role: "mother", id: "R-01" } });
  const res = await r.get("/api/me/export");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-disposition"]).toContain("attachment");
  const d = await res.json();
  expect(d.nights.length).toBeGreaterThan(10);
  expect(d.patient.id).toBe("R-01");
  expect((d.flags as { kind: string }[]).some((f) => f.kind === "watch")).toBe(false);
  expect((d.events as { type: string }[]).some((e) => ["note", "watch_opened", "assigned"].includes(e.type))).toBe(false);
  expect(d.careLine).toBeUndefined();
  await r.dispose();
});

test("with mood sharing off, her mood stays on her phone", async ({ playwright, baseURL }) => {
  const her = await playwright.request.newContext({ baseURL });
  await her.post("/api/session", { data: { role: "mother", id: "S-01" } });
  await her.post("/api/me/settings", { data: { share_mood: false } });
  await her.post("/api/me/mood", { data: { value: 2 } });
  const mine = await (await her.get("/api/me")).json();
  expect((mine.events as { type: string }[]).some((e) => e.type === "mood")).toBe(true);
  const care = await playwright.request.newContext({ baseURL });
  await care.post("/api/session", { data: { role: "clinician", id: "jlee" } });
  const moods = async () => ((await (await care.get("/api/patients/S-01")).json()).events as { type: string }[]).filter((e) => e.type === "mood").length;
  const before = await moods();
  await her.post("/api/me/mood", { data: { value: 2 } });
  expect(await moods()).toBe(before);
  // turning sharing back on never reveals the mood she kept private
  await her.post("/api/me/settings", { data: { share_mood: true } });
  expect(await moods()).toBe(before);
  await Promise.all([her.dispose(), care.dispose()]);
});

test("her temperature unit in Settings changes what her app shows", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await signIn(page, "mother", "S-02");
  await page.request.post("/api/me/settings", { data: { units: "C" } });
  await page.goto("/app/trends");
  await expect(page.getByTestId("trend-temp")).toContainText("°C");
  await page.request.post("/api/me/settings", { data: { units: "F" } });
  await page.reload();
  await expect(page.getByTestId("trend-temp")).toContainText("°F");
  await ctx.close();
});

test("her app fits a 320x568 phone: nothing overflows sideways, and the keypad clears Save", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 320, height: 568 } });
  const page = await ctx.newPage();
  await signIn(page, "mother", "S-02");
  for (const u of ["/app", "/app/trends", "/app/checkins", "/app/care", "/app/settings", "/app/log"]) {
    await page.goto(u);
    await page.waitForLoadState("networkidle");
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(wide, u).toBe(false);
  }
  const zero = await page.locator("[aria-hidden] button").filter({ hasText: /^0$/ }).boundingBox();
  const save = await page.getByTestId("cuff-save").boundingBox();
  expect(zero!.y + zero!.height).toBeLessThanOrEqual(save!.y);
  expect(save!.y + save!.height).toBeLessThanOrEqual(568);
  await ctx.close();
});

test("the worklist lists bands with no night in over a day, and each opens the chart", async ({ page }) => {
  await signIn(page, "clinician", "jlee");
  await page.goto("/care");
  const strip = page.getByTestId("silent");
  await expect(strip).toBeVisible();
  const first = strip.locator('[data-testid^="silent-"]').first();
  const id = (await first.getAttribute("data-testid"))!.replace("silent-", "");
  await first.click();
  await expect(page).toHaveURL(new RegExp(`/care/patients/${id}`));
});

test("when her band has sent nothing for over a day, Today says it is waiting, not 'on your baseline'", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await signIn(page, "mother", "R-01"); // the seeded real nights end days before today
  await page.goto("/app");
  await expect(page.getByTestId("orb-label")).toHaveText("Waiting for your band");
  await expect(page.getByTestId("orb-sub")).toContainText("charged and on your wrist");
  await ctx.close();
});

test("after an account switch on the same phone, the offline copy is never the last account's", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  await signIn(page, "mother", "S-02"); // Maya
  await page.goto("/app");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await expect(page.getByTestId("today")).toContainText("Maya");
  await page.waitForTimeout(800);
  // Priya signs in on the same phone, through the app (so the worker sees it), then the signal drops
  await page.evaluate(() => fetch("/api/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role: "mother", id: "S-01" }) }));
  await page.waitForTimeout(300);
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForTimeout(1500);
  await expect(page.locator("body")).not.toContainText("Hello, Maya");
  await ctx.setOffline(false);
  await ctx.close();
});

test("a nurse takes a flag from the worklist in one click", async ({ page }) => {
  await signIn(page, "clinician", "jlee");
  await page.goto("/care");
  const take = page.locator('[data-testid^="take-"]').first();
  const id = (await take.getAttribute("data-testid"))!.replace("take-", "");
  await take.click();
  await expect(page.getByTestId(`flag-${id}`)).toContainText("You");
  await page.getByTestId("tab-mine").click();
  await expect(page.getByTestId(`flag-${id}`)).toBeVisible();
});

test("Today asks her to turn on notifications until a check-in can reach her", async ({ browser }) => {
  // it sets an ntfy topic: against a deployed site that would be the real ntfy.sh, so only locally (the mock)
  test.skip(Boolean(process.env.BASE_URL), "local only");
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
  const page = await ctx.newPage();
  await signIn(page, "mother", "R-01");
  await page.request.post("/api/me/settings", { data: { ntfy_topic: null } });
  await page.goto("/app");
  await expect(page.getByTestId("not-reachable")).toBeVisible();
  await page.request.post("/api/me/settings", { data: { ntfy_topic: "herbaseline-e2e-reach01" } });
  await page.reload();
  await expect(page.getByTestId("today")).toBeVisible();
  await expect(page.getByTestId("not-reachable")).toHaveCount(0);
  await page.request.post("/api/me/settings", { data: { ntfy_topic: null } });
  await ctx.close();
});

test("her sheets are dialogs: focus moves in, Escape closes, focus comes back", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  // the night card is on her calm home: put Priya back on her baseline first (earlier tests move her off it)
  await signIn(page, "clinician", "jlee");
  await presenter(page.request, { op: "reset" });
  await signIn(page, "mother", "S-01");
  await page.goto("/app");
  const card = page.getByTestId("last-night");
  await card.focus();
  await page.keyboard.press("Enter");
  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible();
  await expect(sheet).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(card).toBeFocused();
  await ctx.close();
});

test("the worklist marks what changed since this nurse last looked", async ({ page, playwright, baseURL }) => {
  await signIn(page, "clinician", "jlee");
  await page.goto("/care");
  const row = page.locator('[data-testid^="flag-"][data-status="new"]').first();
  const id = (await row.getAttribute("data-testid"))!.replace("flag-", "");
  await page.goto("/care/patients"); // she leaves the worklist: what she saw is recorded
  await page.waitForTimeout(50);
  // a colleague acts on one flag meanwhile
  const other = await playwright.request.newContext({ baseURL });
  await other.post("/api/session", { data: { role: "clinician", id: "srivera" } });
  await other.post(`/api/flags/${id}`, { data: { action: "note", text: "Left her a voicemail" } });
  await other.post(`/api/flags/${id}`, { data: { action: "acknowledge" } });
  await page.goto("/care");
  await expect(page.getByTestId(`flag-${id}`).locator('[data-testid="changed"]:visible')).toHaveCount(1);
  await other.dispose();
});
