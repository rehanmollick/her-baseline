// No night is not a quiet night: a band with nothing for over 36 h is listed for the care team.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.HB_DB_PATH = join(mkdtempSync(join(tmpdir(), "hb-")), "test.db");

const { closeDb, db } = await import("../db");
const { ensurePatients } = await import("../registry");
const { silentBands } = await import("../read");

const NOW = Date.UTC(2026, 11, 6, 12);
const night = (id: string, date: string, t: number) =>
  db().prepare("INSERT INTO nights (patient_id, date, t, input, source, ingested_at) VALUES (?, ?, ?, '{}', 'seed', ?)").run(id, date, t, t);

beforeAll(() => ensurePatients());
afterAll(() => closeDb());

describe("silentBands", () => {
  it("lists bands with no night for over 36 h, longest silent first, and never-synced ones", () => {
    night("R-05", "2026-12-06", NOW - 6 * 3600_000); // last night: fine
    night("R-07", "2026-12-04", NOW - 50 * 3600_000); // missed a night
    night("R-17", "2026-12-02", NOW - 98 * 3600_000); // missed several
    const ids = silentBands(NOW).map((s) => s.id);
    expect(ids).not.toContain("R-05");
    expect(ids.indexOf("R-17")).toBeLessThan(ids.indexOf("R-07"));
    expect(ids).toContain("R-01"); // no nights at all in this database
    // a simulated patient's nights come from the presenter: never listed, however old
    night("S-01", "2026-11-20", NOW - 400 * 3600_000);
    expect(silentBands(NOW).map((x) => x.id)).not.toContain("S-01");
  });
});

describe("sweepSilent", () => {
  it("tells her once per gap, and again only after a new night and a new gap", async () => {
    const { sweepSilent } = await import("../care");
    const told = (id: string) => (db().prepare("SELECT COUNT(*) AS n FROM events WHERE patient_id = ? AND type = 'band_silent'").get(id) as { n: number }).n;
    sweepSilent(NOW);
    expect(told("R-07")).toBe(1);
    expect(told("R-05")).toBe(0); // synced last night
    sweepSilent(NOW + 3600_000);
    expect(told("R-07")).toBe(1); // same gap: once
    night("R-07", "2026-12-07", NOW + 10 * 3600_000); // her band comes back
    sweepSilent(NOW + 30 * 3600_000);
    expect(told("R-07")).toBe(1);
    sweepSilent(NOW + 60 * 3600_000); // and goes quiet again
    expect(told("R-07")).toBe(2);
  });
});
