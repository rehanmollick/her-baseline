// Consent is enforced where the data flows, not just stored.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.HB_DB_PATH = join(mkdtempSync(join(tmpdir(), "hb-")), "test.db");

const { closeDb, db } = await import("../db");
const { ensurePatients } = await import("../registry");
const { applyNight, addMood, applyFastPattern } = await import("../care");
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

  it("check-ins off holds for the fast daytime pattern too, and it re-surfaces the flag as urgent", () => {
    db().prepare("UPDATE flags SET status = 'acknowledged' WHERE patient_id = 'S-03'").run();
    applyFastPattern("S-03", { hr_rise_bpm: 24, amp_drop_pct: 35, hours: 3 } as never, Date.now(), false);
    expect((db().prepare("SELECT COUNT(*) AS n FROM checkins WHERE patient_id = 'S-03'").get() as { n: number }).n).toBe(0);
    const open = db().prepare("SELECT status, reason FROM flags WHERE patient_id = 'S-03' AND status != 'resolved'").all() as { status: string; reason: string }[];
    expect(open).toHaveLength(1);
    expect(open[0].status).toBe("new");
    expect(open[0].reason).toMatch(/reach out now/);
  });

  it("check-ins on: she is asked", () => {
    applyNight("S-04", { date: "2026-12-05" }, level2, Date.now(), true);
    expect((db().prepare("SELECT COUNT(*) AS n FROM checkins WHERE patient_id = 'S-04'").get() as { n: number }).n).toBe(1);
  });

  it("mood sharing off: her mood is kept for her, and the console is never told", () => {
    writeSettings("S-03", { ...readSettings("S-03"), share_mood: false });
    const seen: { type: string; audience?: string }[] = [];
    const off = subscribe((c) => seen.push({ type: c.type, audience: c.audience }));
    addMood("S-03", 2);
    off();
    expect(seen).toEqual([{ type: "mood", audience: "mother" }]);
    const ev = db().prepare("SELECT json_extract(data, '$.shared') AS shared FROM events WHERE patient_id = 'S-03' AND type = 'mood'").get() as { shared: number };
    expect(ev.shared).toBe(0);
    expect((db().prepare("SELECT COUNT(*) AS n FROM events WHERE patient_id = 'S-03' AND type = 'mood'").get() as { n: number }).n).toBe(1);
  });
});

describe("her view never carries care-team-only content", () => {
  it("no clinician note or resolution text, and nothing about a watch", async () => {
    const { actOnFlag } = await import("../care");
    const { motherView } = await import("../read");
    const t = Date.now();
    const ins = db().prepare("INSERT INTO flags (patient_id, kind, level, reason, opened_at, updated_at) VALUES ('S-01', ?, ?, 'test', ?, ?)");
    const watch = Number(ins.run("watch", 1, t, t).lastInsertRowid);
    const seen = Number(ins.run("checkin", 2, t, t).lastInsertRowid);
    actOnFlag(watch, { action: "acknowledge" }, "jlee");
    actOnFlag(watch, { action: "note", text: "SECRET-1 partner sounded unwell" }, "jlee");
    actOnFlag(seen, { action: "called", note: "SECRET-2" } as never, "jlee");
    actOnFlag(seen, { action: "resolve", note: "SECRET-3 internal" }, "jlee");
    const v = JSON.stringify(motherView("S-01"));
    expect(v).not.toMatch(/SECRET/);
    const events = motherView("S-01")!.events;
    expect(events.some((e) => Number(e.data?.flag) === watch)).toBe(false);
    expect(events.filter((e) => Number(e.data?.flag) === seen).map((e) => e.type).sort()).toEqual(["called", "resolved"]);
  });
});

describe("push subscriptions follow the account signed in on the phone", () => {
  it("another mother cannot remove it; signing in re-binds it", async () => {
    const { saveSubscription, removeSubscription } = await import("../push");
    const sub = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: "p", auth: "a" } };
    const owner = () => (db().prepare("SELECT patient_id FROM push_subs WHERE endpoint = ?").get(sub.endpoint) as { patient_id: string } | undefined)?.patient_id;
    saveSubscription("S-01", sub);
    removeSubscription(sub.endpoint, "S-02");
    expect(owner()).toBe("S-01");
    saveSubscription("S-02", sub); // B signs in on the same phone: her app re-posts it
    expect(owner()).toBe("S-02");
    removeSubscription(sub.endpoint, "S-02"); // B signs out
    expect(owner()).toBeUndefined();
    // only the browsers' push services: never a host of her choosing (an internal one, say)
    for (const endpoint of ["https://internal-host:8443/x", "http://fcm.googleapis.com/x", "https://fcm.googleapis.com.evil.example/x"]) {
      expect(() => saveSubscription("S-01", { endpoint, keys: { p256dh: "p", auth: "a" } })).toThrow(/bad subscription/);
    }
    // and a few phones each
    for (let i = 0; i < 8; i++) saveSubscription("S-01", { endpoint: `https://fcm.googleapis.com/fcm/send/p${i}`, keys: { p256dh: "p", auth: "a" } });
    expect((db().prepare("SELECT COUNT(*) AS n FROM push_subs WHERE patient_id = 'S-01'").get() as { n: number }).n).toBe(5);
  });
});

describe("a watch acted on, then turned into a check-in", () => {
  it("the earlier acknowledge stays out of her view", async () => {
    const { actOnFlag } = await import("../care");
    const { motherView } = await import("../read");
    const t = Date.now();
    const id = Number(db().prepare("INSERT INTO flags (patient_id, kind, level, reason, opened_at, updated_at) VALUES ('S-02', 'watch', 1, 'test', ?, ?)").run(t, t).lastInsertRowid);
    actOnFlag(id, { action: "acknowledge" }, "jlee");
    db().prepare("UPDATE flags SET kind = 'checkin', level = 2 WHERE id = ?").run(id); // a later night promotes it
    expect(motherView("S-02")!.events.some((e) => Number(e.data?.flag) === id)).toBe(false);
  });
});
