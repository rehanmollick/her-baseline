// Consent is enforced where the data flows, not just stored.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.HB_DB_PATH = join(mkdtempSync(join(tmpdir(), "hb-")), "test.db");

const { closeDb, db } = await import("../db");
const { ensurePatients } = await import("../registry");
const { applyNight, addMood } = await import("../care");
const { readSettings, writeSettings } = await import("../settings");
const { subscribe } = await import("../bus");
type R = Parameters<typeof applyNight>[2];

const level2 = { level: 2, grade: "strong", score: 85, headline: "Several signals moved", checkin_kind: "general", pattern: null, moved: ["hr", "resp"], signals: [] } as unknown as R;

beforeAll(() => ensurePatients());
afterAll(() => closeDb());

describe("consent", () => {
  it("check-ins off: the band never asks her; the care team gets the change to decide on", () => {
    writeSettings("S-03", { ...readSettings("S-03"), checkins: false });
    applyNight("S-03", { date: "2026-12-05" }, level2, Date.now(), false);
    expect((db().prepare("SELECT COUNT(*) AS n FROM checkins WHERE patient_id = 'S-03'").get() as { n: number }).n).toBe(0);
    const f = db().prepare("SELECT kind, checkin_id, reason FROM flags WHERE patient_id = 'S-03' AND status != 'resolved'").get() as { kind: string; checkin_id: number | null; reason: string };
    expect(f.kind).toBe("checkin");
    expect(f.checkin_id).toBeNull();
    expect(f.reason).toMatch(/check-ins off/);
    // a second night does not stack another flag
    applyNight("S-03", { date: "2026-12-06" }, level2, Date.now(), false);
    expect((db().prepare("SELECT COUNT(*) AS n FROM flags WHERE patient_id = 'S-03' AND status != 'resolved'").get() as { n: number }).n).toBe(1);
  });

  it("check-ins on: she is asked", () => {
    applyNight("S-04", { date: "2026-12-05" }, level2, Date.now(), true);
    expect((db().prepare("SELECT COUNT(*) AS n FROM checkins WHERE patient_id = 'S-04'").get() as { n: number }).n).toBe(1);
  });

  it("mood sharing off: her mood is kept for her, and the console is never told", () => {
    writeSettings("S-03", { ...readSettings("S-03"), share_mood: false });
    const seen: string[] = [];
    const off = subscribe((c) => seen.push(c.type));
    addMood("S-03", 2);
    off();
    expect(seen).toEqual(["mood_private"]);
    expect((db().prepare("SELECT COUNT(*) AS n FROM events WHERE patient_id = 'S-03' AND type = 'mood'").get() as { n: number }).n).toBe(1);
  });
});
