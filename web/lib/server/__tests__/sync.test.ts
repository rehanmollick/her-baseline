// A manual Sensor Bio pull right after the last one is refused without touching the API.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.HB_DB_PATH = join(mkdtempSync(join(tmpdir(), "hb-")), "test.db");

const { closeDb, db } = await import("../db");
const { ensurePatients, REAL } = await import("../registry");
const { syncBand } = await import("../sync");
const { syncHealth } = await import("../read");

beforeAll(() => ensurePatients());
afterAll(() => closeDb());

describe("syncBand", () => {
  it("refuses a manual pull within a minute of the last good one, and records no run", async () => {
    const id = REAL[0];
    db().prepare("INSERT INTO sync_runs (patient_id, started_at, finished_at, trigger, ok) VALUES (?, ?, ?, 'manual', 1)").run(id, Date.now() - 20_000, Date.now() - 15_000);
    const before = (db().prepare("SELECT COUNT(*) AS n FROM sync_runs").get() as { n: number }).n;
    const r = await syncBand(id, "http://127.0.0.1:1", "manual");
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/try again in \d+ s/);
    expect((db().prepare("SELECT COUNT(*) AS n FROM sync_runs").get() as { n: number }).n).toBe(before);
  });

  it("only real bands sync", async () => {
    expect((await syncBand("S-01", "http://127.0.0.1:1", "manual")).error).toBe("not a real band");
  });
});

describe("syncHealth", () => {
  it("is failing after three failed pulls in a row, and clears with one success", () => {
    process.env.SENSORBIO_API_KEY ||= "test-key-not-real"; // the check only runs where an integration is configured
    const run = db().prepare("INSERT INTO sync_runs (patient_id, started_at, finished_at, trigger, ok, error) VALUES (?, ?, ?, 'schedule', ?, ?)");
    const t = Date.now() + 1000;
    run.run("R-05", t, t + 1, 0, "API key refused");
    run.run("R-07", t + 2, t + 3, 0, "API key refused");
    expect(syncHealth().failing).toBe(false); // two is not yet a pattern
    run.run("R-17", t + 4, t + 5, 0, "API key refused");
    expect(syncHealth()).toMatchObject({ failing: true, error: "API key refused", since: t + 1 });
    run.run("R-19", t + 6, t + 7, 1, null);
    expect(syncHealth().failing).toBe(false);
  });
});
