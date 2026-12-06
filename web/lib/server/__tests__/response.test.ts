// The worklist's response time: from a flag that needs a call opening to the first clinician action.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.HB_DB_PATH = join(mkdtempSync(join(tmpdir(), "hb-")), "test.db");

const { closeDb, db } = await import("../db");
const { ensurePatients } = await import("../registry");
const { responseStats } = await import("../read");

const NOW = Date.UTC(2026, 11, 6, 12);
const MIN = 60_000;

function flag(opened: number): number {
  const r = db()
    .prepare("INSERT INTO flags (patient_id, kind, level, reason, opened_at, updated_at) VALUES ('S-01', 'routed', 3, 'test', ?, ?)")
    .run(opened, opened);
  return Number(r.lastInsertRowid);
}
function event(t: number, type: string, actor: string, f: number) {
  db().prepare("INSERT INTO events (patient_id, t, type, actor, data) VALUES ('S-01', ?, ?, ?, ?)").run(t, type, actor, JSON.stringify({ flag: f }));
}

beforeAll(() => ensurePatients());
afterAll(() => closeDb());

describe("responseStats", () => {
  it("counts only clinician actions, takes the first, and ignores flags older than a week", () => {
    const a = flag(NOW - 60 * MIN);
    event(NOW - 50 * MIN, "acknowledged", "jlee", a); // 10 min
    event(NOW - 20 * MIN, "called", "jlee", a); // later action: ignored
    const b = flag(NOW - 120 * MIN);
    event(NOW - 90 * MIN, "resolved", "engine", b); // the engine closing it is not a response
    event(NOW - 90 * MIN, "called", "srivera", b); // 30 min
    const c = flag(NOW - 30 * MIN); // still waiting
    void c;
    const old = flag(NOW - 8 * 86400_000);
    event(NOW - 8 * 86400_000 + MIN, "acknowledged", "jlee", old);
    expect(responseStats(NOW)).toEqual({ routed: 3, acknowledged: 2, median_minutes: 20 });
    // a watch opened days ago becomes a call now: the clock starts at the call, and the earlier acknowledge of the watch does not count
    const w = flag(NOW - 9 * 86400_000);
    event(NOW - 9 * 86400_000 + 60_000, "acknowledged", "jlee", w);
    event(NOW - 40 * MIN, "routed", "rules", w);
    event(NOW - 30 * MIN, "called", "jlee", w); // 10 min after it became a call
    expect(responseStats(NOW)).toEqual({ routed: 4, acknowledged: 3, median_minutes: 10 });
  });
});
