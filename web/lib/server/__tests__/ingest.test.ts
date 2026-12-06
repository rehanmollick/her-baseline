// The ingest pipeline end to end on a throwaway database, with the real engine worker.
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.HB_DB_PATH = join(mkdtempSync(join(tmpdir(), "hb-")), "test.db");

const { closeDb, db } = await import("../db");
const { ingest } = await import("../ingest");
const { ensurePatients } = await import("../registry");
const { answerCheckin, actOnFlag, sweepOverdue, addReading } = await import("../care");
const { flags } = await import("../read");

type Night = Record<string, unknown> & { date: string; end_ms: number };
const seed = JSON.parse(readFileSync(join(process.cwd(), "..", "engine", "seed", "real_nights.json"), "utf8")) as Record<string, Night[]>;

/** A clear change on her last k nights (heart rate, breathing and HRV together), on top of her real history:
 * the ingest mechanics below need a check-in, and healthy volunteers' real nights rarely give one. */
function rough(nights: Night[], k: number): Night[] {
  return nights.map((n, i) =>
    i < nights.length - k ? n : { ...n, hr: Number(n.hr) + 12, resp: Number(n.resp) + 3.5, hrv: Number(n.hrv) * 0.6 },
  );
}

beforeAll(() => ensurePatients());
afterAll(() => closeDb());

describe("ingest", () => {
  it("stores nights, scores them with the engine, and writes a timeline event per night", async () => {
    const r = await ingest({ patient: "R-01", source: "seed", nights: seed["R-01"], backfill: true });
    expect(r.nights).toBe(seed["R-01"].length);
    expect(r.added).toHaveLength(seed["R-01"].length);
    const row = db().prepare("SELECT level, grade FROM nights WHERE patient_id = 'R-01' AND date = '2026-11-26'").get() as { level: number; grade: string };
    expect(row).toEqual({ level: 1, grade: "mild" }); // the ground-truth night of drinks
    const n = db().prepare("SELECT COUNT(*) AS n FROM events WHERE patient_id = 'R-01' AND type = 'night'").get() as { n: number };
    expect(n.n).toBe(seed["R-01"].length);
  }, 60_000);

  it("is idempotent: the same nights again add nothing and send nothing", async () => {
    const before = (db().prepare("SELECT COUNT(*) AS n FROM events").get() as { n: number }).n;
    const r = await ingest({ patient: "R-01", source: "sensorbio", nights: seed["R-01"].slice(-3) });
    expect(r.added).toEqual([]);
    expect((db().prepare("SELECT COUNT(*) AS n FROM events").get() as { n: number }).n).toBe(before);
  }, 60_000);

  it("rejects bad requests before touching the database", async () => {
    await expect(ingest({ patient: "nobody", source: "seed", nights: [] })).rejects.toThrow();
    await expect(ingest({ patient: "R-05", source: "seed", nights: [{ date: "Dec 1" } as unknown as Night] })).rejects.toThrow(/date/);
  });

  it("a level-2 night opens one check-in and one flag; answers run the rules; the care team resolves", async () => {
    // R-19's real history with a clear change on its last two nights: a check-in night
    await ingest({ patient: "R-19", source: "seed", nights: rough(seed["R-19"], 2), backfill: true });
    const ck = db().prepare("SELECT * FROM checkins WHERE patient_id = 'R-19' AND status = 'open'").all() as { id: number; kind: string }[];
    expect(ck).toHaveLength(1);
    const flag = db().prepare("SELECT * FROM flags WHERE checkin_id = ?").get(ck[0].id) as { id: number; kind: string; status: string };
    expect([flag.kind, flag.status]).toEqual(["checkin", "new"]);
    const out = answerCheckin(ck[0].id, { answers: {}, quick: "rough_night" });
    expect(out.status).toBe("reassured");
    const after = db().prepare("SELECT status, resolution FROM flags WHERE id = ?").get(flag.id) as { status: string; resolution: string };
    expect(after.status).toBe("resolved");
    expect(after.resolution).toMatch(/Stood down by the rules/);
  }, 60_000);

  it("worklist actions move a flag through its states and leave a trail", async () => {
    await ingest({ patient: "R-32", source: "seed", nights: rough(seed["R-32"], 1), backfill: true });
    const f = db().prepare("SELECT id FROM flags WHERE patient_id = 'R-32' AND status = 'new' ORDER BY id DESC").get() as { id: number };
    expect(actOnFlag(f.id, { action: "acknowledge" }, "jlee").status).toBe("acknowledged");
    expect(actOnFlag(f.id, { action: "assign", to: "srivera" }, "jlee").assignee).toBe("srivera");
    actOnFlag(f.id, { action: "note", text: "Left a voicemail" }, "jlee");
    expect(actOnFlag(f.id, { action: "called" }, "srivera").status).toBe("called");
    expect(actOnFlag(f.id, { action: "resolve", note: "Feeling fine" }, "srivera").status).toBe("resolved");
    expect(() => actOnFlag(f.id, { action: "resolve" }, "srivera")).toThrow(/already/);
    expect(() => actOnFlag(f.id, { action: "delete" } as never, "srivera")).toThrow(/unknown action/);
    expect(() => actOnFlag(f.id, { action: "assign", to: "mallory" }, "srivera")).toThrow(/unknown clinician/);
    const types = (db().prepare("SELECT type FROM events WHERE patient_id = 'R-32' AND actor IN ('jlee','srivera') ORDER BY id").all() as { type: string }[]).map((e) => e.type);
    expect(types).toEqual(["acknowledged", "assigned", "note", "called", "resolved"]);
  }, 60_000);

  it("an unanswered check-in becomes the care team's to chase, once", async () => {
    await ingest({ patient: "R-17", source: "seed", nights: seed["R-17"].slice(0, 8), backfill: true });
    db().prepare("INSERT INTO checkins (patient_id, kind, night_date, sent_at) VALUES ('R-17', 'general', '2026-11-30', ?)").run(Date.now() - 13 * 3600_000);
    const cid = Number((db().prepare("SELECT MAX(id) AS id FROM checkins").get() as { id: number }).id);
    db().prepare("INSERT INTO flags (patient_id, kind, checkin_id, level, reason, opened_at, updated_at) VALUES ('R-17', 'checkin', ?, 2, 'test', ?, ?)").run(cid, Date.now(), Date.now());
    expect(flags({ patient: "R-17", open: true }).find((f) => f.checkinId === cid)?.overdue).toBe(true);
    expect(sweepOverdue()).toBeGreaterThanOrEqual(1);
    expect(sweepOverdue()).toBe(0);
    // already past overdue when first seen: no late reminder to her
    const reminded = db().prepare("SELECT COUNT(*) AS n FROM events WHERE type = 'checkin_reminded' AND json_extract(data, '$.checkin') = ?").get(cid) as { n: number };
    expect(reminded.n).toBe(0);
  }, 60_000);

  it("reminds her halfway to overdue, before the care team is asked to chase", () => {
    db().prepare("INSERT INTO checkins (patient_id, kind, night_date, sent_at) VALUES ('R-17', 'general', '2026-12-01', ?)").run(Date.now() - 7 * 3600_000);
    const cid = Number((db().prepare("SELECT MAX(id) AS id FROM checkins").get() as { id: number }).id);
    expect(sweepOverdue()).toBe(0); // 7 h of 12: not overdue yet
    const types = (db().prepare("SELECT type FROM events WHERE json_extract(data, '$.checkin') = ? ORDER BY id").all(cid) as { type: string }[]).map((e) => e.type);
    expect(types).toEqual(["checkin_reminded"]);
    sweepOverdue();
    expect((db().prepare("SELECT COUNT(*) AS n FROM events WHERE type = 'checkin_reminded' AND json_extract(data, '$.checkin') = ?").get(cid) as { n: number }).n).toBe(1);
  });

  it("acts only on her current night: an older night that arrives late or re-scores is logged, not acted on", async () => {
    const nights = seed["R-21"];
    const gap = nights[nights.length - 3];
    await ingest({ patient: "R-21", source: "seed", nights: nights.filter((n) => n !== gap), backfill: true });
    const count = () => (db().prepare("SELECT COUNT(*) AS n FROM checkins WHERE patient_id = 'R-21'").get() as { n: number }).n;
    const before = count();
    // the missing night arrives late, and over the absolute heart-rate limit
    await ingest({ patient: "R-21", source: "sensorbio", nights: [{ ...gap, hr: 118 }] });
    expect(count()).toBe(before);
    const late = db().prepare("SELECT json_extract(data, '$.late') AS late FROM events WHERE patient_id = 'R-21' AND type = 'night' AND json_extract(data, '$.date') = ?").get(gap.date) as { late: number } | undefined;
    expect(late?.late).toBe(1);
    // an older night already stored is re-posted with a value that changes its level
    const older = nights[nights.length - 4];
    await ingest({ patient: "R-21", source: "sensorbio", nights: [{ ...older, hr: 118 }] });
    expect(count()).toBe(before);
  }, 60_000);

  it("a check-in waiting on her cuff reading is reminded and goes overdue like an unanswered one", () => {
    const cid = Number(db().prepare("INSERT INTO checkins (patient_id, kind, night_date, sent_at, status, answers) VALUES ('R-34', 'hypertensive', '2026-12-01', ?, 'waiting', '{\"headache\":false}')").run(Date.now() - 5 * 3600_000).lastInsertRowid);
    db().prepare("INSERT INTO flags (patient_id, kind, checkin_id, level, reason, opened_at, updated_at) VALUES ('R-34', 'checkin', ?, 2, 'test', ?, ?)").run(cid, Date.now(), Date.now());
    expect(flags({ patient: "R-34", open: true }).find((f) => f.checkinId === cid)?.overdue).toBe(true); // a cuff check is due in 4 h
    sweepOverdue();
    const types = (db().prepare("SELECT type FROM events WHERE json_extract(data, '$.checkin') = ? ORDER BY id").all(cid) as { type: string }[]).map((e) => e.type);
    expect(types).toContain("checkin_overdue");
  });

  it("a routed check-in escalates only when a later reading is more urgent, and never undoes the care team's work", () => {
    const cid = Number(db().prepare("INSERT INTO checkins (patient_id, kind, night_date, sent_at) VALUES ('R-07', 'hypertensive', '2026-12-01', ?)").run(Date.now()).lastInsertRowid);
    db().prepare("INSERT INTO flags (patient_id, kind, checkin_id, level, reason, opened_at, updated_at) VALUES ('R-07', 'checkin', ?, 2, 'test', ?, ?)").run(cid, Date.now(), Date.now());
    const flag = () => db().prepare("SELECT id, status, urgency FROM flags WHERE checkin_id = ? ORDER BY id DESC LIMIT 1").get(cid) as { id: number; status: string; urgency: string };
    answerCheckin(cid, { answers: { headache: false, vision: false, upper_pain: false, swelling: false } });
    addReading("R-07", { systolic: 150, diastolic: 95, checkin: cid });
    addReading("R-07", { systolic: 148, diastolic: 94, checkin: cid });
    expect(flag()).toMatchObject({ status: "new", urgency: "same_day" });
    actOnFlag(flag().id, { action: "acknowledge" }, "jlee");
    addReading("R-07", { systolic: 152, diastolic: 96, checkin: cid }); // no more urgent
    expect(flag()).toMatchObject({ status: "acknowledged", urgency: "same_day" });
    addReading("R-07", { systolic: 166, diastolic: 112, checkin: cid }); // severe: escalate
    expect(flag()).toMatchObject({ status: "new", urgency: "now" });
    const first = flag().id;
    actOnFlag(first, { action: "resolve" }, "jlee");
    addReading("R-07", { systolic: 168, diastolic: 112, checkin: cid }); // same urgency after resolve: stays closed
    expect(flag()).toMatchObject({ id: first, status: "resolved" });
  });

  it("a double tap on Save is one reading, not two (two 85/55s would route her to a call)", () => {
    const cid = Number(db().prepare("INSERT INTO checkins (patient_id, kind, night_date, sent_at) VALUES ('R-05', 'hemorrhage', '2026-12-01', ?)").run(Date.now()).lastInsertRowid);
    answerCheckin(cid, { answers: { bleeding_heavy: false, dizzy: false, racing: false } });
    addReading("R-05", { systolic: 85, diastolic: 55, checkin: cid });
    const out = addReading("R-05", { systolic: 85, diastolic: 55, checkin: cid });
    expect((db().prepare("SELECT COUNT(*) AS n FROM readings WHERE checkin_id = ?").get(cid) as { n: number }).n).toBe(1);
    expect(out.status).not.toBe("routed");
  });

  it("recovers from an ingest that stored nights but failed before scoring them: every night is acted on", async () => {
    const nights = seed["R-34"];
    const ins = db().prepare("INSERT INTO nights (patient_id, date, t, input, source, ingested_at) VALUES ('R-34', ?, ?, ?, 'seed', ?)");
    for (const n of nights) ins.run(n.date, n.end_ms, JSON.stringify(n), Date.now()); // stored, never scored
    await ingest({ patient: "R-34", source: "seed", nights, backfill: true });
    const events = (db().prepare("SELECT COUNT(*) AS n FROM events WHERE patient_id = 'R-34' AND type = 'night'").get() as { n: number }).n;
    expect(events).toBe(nights.length);
  }, 60_000);

  it("a catch-up sync (several new nights at once) acts live only on the newest: no push for a check-in a later night closed", async () => {
    const { pushLog } = await import("../push");
    const hist = seed["R-01"]; // ingested in full by the first test; no check-in open
    expect((db().prepare("SELECT COUNT(*) AS n FROM checkins WHERE patient_id = 'R-01' AND status IN ('open','waiting')").get() as { n: number }).n).toBe(0);
    const last = hist[hist.length - 1];
    const next = (k: number) => {
      const d = new Date(Date.parse(last.date + "T12:00:00Z") + k * 86400_000).toISOString().slice(0, 10);
      return { ...last, date: d, end_ms: last.end_ms + k * 86400_000 };
    };
    const before = pushLog().filter((x) => x.patient === "R-01").length;
    // the band was offline: D+1 is over the absolute heart-rate limit (a check-in), D+2 is back to normal
    await ingest({ patient: "R-01", source: "sensorbio", nights: [{ ...next(1), hr: 118 }, next(2)] });
    await new Promise((r) => setTimeout(r, 50));
    const sent = db().prepare("SELECT t FROM events WHERE patient_id = 'R-01' AND type = 'checkin_sent' ORDER BY id DESC LIMIT 1").get() as { t: number } | undefined;
    expect(sent?.t).toBe(next(1).end_ms); // the check-in is history, at its night's own time
    expect(pushLog().filter((x) => x.patient === "R-01").length).toBe(before); // and she was never pushed about it
  }, 60_000);

  it("an older night whose grade moves when later nights arrive is logged, not changed silently", async () => {
    const before = (db().prepare("SELECT COUNT(*) AS n FROM events WHERE type = 'night_regraded'").get() as { n: number }).n;
    // re-score R-34's history with one older night made unmistakably different: its grade moves
    const nights = seed["R-34"];
    const old = nights[2];
    await ingest({ patient: "R-34", source: "sensorbio", nights: [nights[nights.length - 1]] });
    db().prepare("UPDATE nights SET input = ? WHERE patient_id = 'R-34' AND date = ?").run(JSON.stringify({ ...old, hr: 118 }), old.date);
    await ingest({ patient: "R-34", source: "sensorbio", nights: [nights[nights.length - 1]] });
    const after = (db().prepare("SELECT COUNT(*) AS n FROM events WHERE type = 'night_regraded'").get() as { n: number }).n;
    expect(after).toBeGreaterThan(before);
  }, 60_000);

  it("survives a restart: close the database and everything is still there", () => {
    const count = (db().prepare("SELECT COUNT(*) AS n FROM nights").get() as { n: number }).n;
    closeDb();
    expect((db().prepare("SELECT COUNT(*) AS n FROM nights").get() as { n: number }).n).toBe(count);
  });
});
