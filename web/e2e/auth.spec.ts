import { expect, test } from "@playwright/test";

// Every route refuses without the right session, and one mother can never touch another's data.

const CLINICIAN_GET = ["/api/patients", "/api/patients/S-01", "/api/patients/S-01/export", "/api/flags", "/api/system", "/api/clinic", "/api/stream?as=clinician"];
const CLINICIAN_POST = ["/api/patients/S-01/messages", "/api/flags/1", "/api/sync", "/api/presenter", "/api/clinic"];
const MOTHER_GET = ["/api/me", "/api/me/settings", "/api/me/export", "/api/stream?as=mother"];
const MOTHER_POST = ["/api/me/mood", "/api/me/readings", "/api/me/messages", "/api/me/checkins/1", "/api/me/settings"];

test("no session: every route says 401", async ({ playwright, baseURL }) => {
  const r = await playwright.request.newContext({ baseURL });
  for (const u of [...CLINICIAN_GET, ...MOTHER_GET]) expect((await r.get(u)).status(), u).toBe(401);
  for (const u of [...CLINICIAN_POST, ...MOTHER_POST, "/api/ingest"]) expect((await r.post(u, { data: {} })).status(), u).toBe(401);
  await r.dispose();
});

test("a mother's session opens nothing on the care side", async ({ playwright, baseURL }) => {
  const r = await playwright.request.newContext({ baseURL });
  await r.post("/api/session", { data: { role: "mother", id: "S-01" } });
  for (const u of CLINICIAN_GET) expect((await r.get(u)).status(), u).toBe(401);
  for (const u of CLINICIAN_POST) expect((await r.post(u, { data: {} })).status(), u).toBe(401);
  await r.dispose();
});

test("one mother cannot answer or see another mother's check-in", async ({ playwright, baseURL }) => {
  const care = await playwright.request.newContext({ baseURL });
  await care.post("/api/session", { data: { role: "clinician", id: "jlee" } });
  // R-19's band opened a check-in from the seeded real nights
  const detail = await (await care.get("/api/patients/R-19")).json();
  const theirs = (detail.checkins as { id: number }[])[0]?.id;
  expect(theirs).toBeTruthy();
  const r = await playwright.request.newContext({ baseURL });
  await r.post("/api/session", { data: { role: "mother", id: "S-01" } });
  const me = await (await r.get("/api/me")).json();
  expect(JSON.stringify(me)).not.toContain('"R-19"');
  const res = await r.post(`/api/me/checkins/${theirs}`, { data: { answers: {} } });
  expect(res.status()).toBeGreaterThanOrEqual(400);
  const res2 = await r.post("/api/me/readings", { data: { systolic: 120, diastolic: 80, checkin: theirs } });
  expect(res2.status()).toBeGreaterThanOrEqual(400);
  // and her check-in is untouched
  const after = await (await care.get("/api/patients/R-19")).json();
  expect((after.checkins as { id: number; status: string }[]).find((c) => c.id === theirs)?.status).toBe("open");
  await Promise.all([care.dispose(), r.dispose()]);
});

test("an oversized body is refused before it is read in full", async ({ playwright, baseURL }) => {
  const r = await playwright.request.newContext({ baseURL });
  await r.post("/api/session", { data: { role: "mother", id: "S-01" } });
  const res = await r.post("/api/me/messages", { data: { text: "x".repeat(3 * 1024 * 1024) } });
  expect(res.status()).toBe(413);
  // and a normal one still goes through
  expect((await r.post("/api/me/mood", { data: { value: 4 } })).status()).toBe(200);
  await r.dispose();
});

test("security headers on every page, and the old demo pages are gone", async ({ playwright, baseURL }) => {
  const r = await playwright.request.newContext({ baseURL });
  for (const u of ["/", "/app/signin", "/care/signin", "/api/health"]) {
    const h = (await r.get(u)).headers();
    expect(h["x-content-type-options"], u).toBe("nosniff");
    expect(h["content-security-policy"], u).toContain("frame-ancestors 'self'");
    expect(h["referrer-policy"], u).toBe("strict-origin-when-cross-origin");
  }
  for (const u of ["/quiet", "/roadmap", "/story/maya", "/how-it-works"]) expect((await r.get(u, { maxRedirects: 0 })).status(), u).toBe(404);
  await r.dispose();
});

test("the engine's data files are for the care team only", async ({ playwright, baseURL }) => {
  const anon = await playwright.request.newContext({ baseURL });
  for (const u of ["/artifacts/patients/R-05.json", "/artifacts/signal_lab.json", "/artifacts/index.json"]) expect((await anon.get(u)).status(), u).toBe(401);
  // a differently cased path is still the care team's (a case-insensitive disk would serve the same file)
  for (const u of ["/Artifacts/patients/R-05.json", "/ARTIFACTS/signal_lab.json", "/%61rtifacts/index.json"]) expect([401, 404], u).toContain((await anon.get(u)).status());
  const mother = await playwright.request.newContext({ baseURL });
  await mother.post("/api/session", { data: { role: "mother", id: "S-01" } });
  expect((await mother.get("/artifacts/patients/R-05.json")).status()).toBe(401);
  const care = await playwright.request.newContext({ baseURL });
  await care.post("/api/session", { data: { role: "clinician", id: "jlee" } });
  expect((await care.get("/artifacts/signal_lab.json")).status()).toBe(200);
  await Promise.all([anon.dispose(), mother.dispose(), care.dispose()]);
});

test("state-changing requests refuse what a cross-site form could send", async ({ playwright, baseURL }) => {
  const r = await playwright.request.newContext({ baseURL });
  await r.post("/api/session", { data: { role: "mother", id: "S-01" } });
  // a <form enctype="text/plain"> on another site
  expect((await r.post("/api/me/settings", { headers: { "Content-Type": "text/plain" }, data: '{"share_mood":false}' })).status()).toBe(415);
  // JSON, but from somewhere else
  expect((await r.post("/api/me/settings", { headers: { Origin: "https://evil.example" }, data: { share_mood: false } })).status()).toBe(403);
  // and junk input gets a plain refusal
  expect((await r.post("/api/me/messages", { data: {} })).status()).toBe(400);
  expect((await r.post("/api/me/readings", { data: { systolic: 120, diastolic: 80, heart_rate: 9999 } })).status()).toBe(400);
  const bad = await r.post("/api/session", { data: null });
  expect(await bad.text()).not.toMatch(/Cannot read properties/);
  await r.dispose();
});
