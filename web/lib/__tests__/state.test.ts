import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { applyResponses, evaluateBp, evaluateCheckin, RULES, shockIndex } from "../rules";
import { stateAt } from "../state";
import type { CheckinKind, LiveEvent, Patient, StateVector, WardIndex } from "../types";

const ART = join(__dirname, "..", "..", "public", "artifacts");
const read = <T,>(p: string): T => JSON.parse(readFileSync(join(ART, p), "utf8")) as T;

describe("stateAt reproduces the Python state_at", () => {
  const vectors = read<StateVector[]>("state_vectors.json");
  const index = read<WardIndex>("index.json");
  const patients = new Map<string, Patient>();
  for (const f of readdirSync(join(ART, "patients"))) {
    if (!f.endsWith(".json")) continue;
    const p = read<Patient>(`patients/${f}`);
    patients.set(p.id, p);
  }

  it("has vectors for every patient", () => {
    expect(vectors.length).toBeGreaterThan(100);
    const ids = new Set(vectors.map((v) => v.id));
    for (const p of index.patients) expect(ids.has(p.id)).toBe(true);
  });

  it("matches every row from the patient files", () => {
    const bad: string[] = [];
    for (const v of vectors) {
      const p = patients.get(v.id);
      if (!p) {
        bad.push(`${v.id}: no patient file`);
        continue;
      }
      const s = stateAt(p, v.t, null);
      if (s.level !== v.level || s.status !== v.status || s.urgency !== v.urgency) {
        bad.push(`${v.id}@${v.t}: got ${s.level}/${s.status}/${s.urgency}, want ${v.level}/${v.status}/${v.urgency}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("matches every row from the index entries too", () => {
    const byId = new Map(index.patients.map((p) => [p.id, p]));
    let n = 0;
    for (const v of vectors) {
      const p = byId.get(v.id)!;
      const s = stateAt(p, v.t);
      expect([s.level, s.status, s.urgency]).toEqual([v.level, v.status, v.urgency]);
      n++;
    }
    expect(n).toBe(vectors.length);
  });

  it("live responses replace the script for an episode", () => {
    const p = patients.get("S-01")!;
    const ep = p.timeline.find((e) => e.level >= 2)!;
    const t = ep.t + 3600_000 * 3;
    expect(stateAt(p, t).level).toBe(3);
    const none = Object.fromEntries(Object.keys((p.scripted[0] as { answers: object }).answers).map((k) => [k, false]));
    const s = stateAt(p, t, [{ t: ep.t + 60_000, type: "checkin", kind: "infection", answers: none }]);
    expect([s.level, s.status]).toEqual([1, "reassured"]);
    const before = stateAt(p, ep.t + 30_000, [{ t: ep.t + 60_000, type: "checkin", kind: "infection", answers: none }]);
    expect([before.level, before.status]).toEqual([2, "checkin"]);
    expect(before.prompt?.kind).toBe("infection");
  });

  // mirrors engine/tests/test_state.py
  const T = (iso: string) => Date.parse(`${iso}:00-06:00`);

  it("S-02: symptoms route even with an in-range cuff", () => {
    const p = patients.get("S-02")!;
    const live: LiveEvent[] = [
      { t: T("2026-12-01T07:25"), type: "checkin", kind: "hypertensive", answers: { headache: true, vision: true } },
      { t: T("2026-12-01T07:27"), type: "cuff", systolic: 118, diastolic: 76 },
      { t: T("2026-12-01T07:33"), type: "cuff", systolic: 120, diastolic: 78 },
    ];
    const s = stateAt(p, T("2026-12-01T07:40"), live);
    expect([s.level, s.urgency]).toEqual([3, "same_day"]);
    const calm: LiveEvent[] = [
      { t: T("2026-12-01T07:25"), type: "checkin", kind: "hypertensive", answers: {} },
      { t: T("2026-12-01T07:27"), type: "cuff", systolic: 118, diastolic: 76 },
      { t: T("2026-12-01T07:33"), type: "cuff", systolic: 121, diastolic: 78 },
    ];
    const c = stateAt(p, T("2026-12-01T07:40"), calm);
    expect([c.level, c.status]).toEqual([1, "reassured"]);
  });

  it("live acknowledgement from the clinician view", () => {
    const p = patients.get("S-01")!;
    const live: LiveEvent[] = [
      { t: T("2026-11-30T07:25"), type: "checkin", kind: "infection", answers: { breast_red: true } },
      { t: T("2026-11-30T07:31"), type: "care_ack", text: "Acknowledged in the clinician view" },
    ];
    const s = stateAt(p, T("2026-11-30T07:35"), live);
    expect(s.status).toBe("routed");
    expect(s.acknowledged_t).toBe(T("2026-11-30T07:31"));
    expect(stateAt(p, T("2026-11-30T07:28"), live).acknowledged_t).toBeNull();
    // an acknowledgement alone does not replace her scripted answers
    const onlyAck: LiveEvent[] = [{ t: T("2026-11-30T08:20"), type: "care_ack", text: "ok" }];
    const a = stateAt(p, T("2026-11-30T08:30"), onlyAck);
    expect([a.level, a.status]).toEqual([3, "routed"]);
  });

  it("emergency_first is set only when routed on an emergency rule", () => {
    const s3 = patients.get("S-03")!;
    const flag = s3.timeline.find((e) => e.kind === "intraday")!;
    expect(stateAt(s3, flag.t + 60_000).emergency_first).toBe(false);
    const s = stateAt(s3, flag.t + 20 * 60_000);
    expect([s.level, s.urgency, s.emergency_first]).toEqual([3, "now", true]);
    expect(stateAt(patients.get("S-01")!, T("2026-11-30T08:10")).emergency_first).toBe(false);
  });
});

describe("clinical rules (mirrors engine/tests/test_engine.py)", () => {
  it("blood pressure thresholds", () => {
    expect(evaluateBp([{ systolic: 152, diastolic: 96 }]).level).toBe(2);
    const two = evaluateBp([{ systolic: 152, diastolic: 96 }, { systolic: 148, diastolic: 94 }]);
    expect([two.level, two.urgency]).toEqual([3, "same_day"]);
    const sev = evaluateBp([{ systolic: 152, diastolic: 96 }, { systolic: 164, diastolic: 108 }]);
    expect([sev.level, sev.urgency]).toEqual([3, "now"]);
    expect(evaluateBp([{ systolic: 139, diastolic: 89 }, { systolic: 138, diastolic: 88 }]).level).toBe(1);
    expect(evaluateBp([{ systolic: 118, diastolic: 112 }]).urgency).toBe("now");
    expect(evaluateBp([{ systolic: 140, diastolic: 80 }, { systolic: 141, diastolic: 79 }]).urgency).toBe("same_day");
    expect(evaluateBp([]).level).toBe(2);
  });

  it("low blood pressure is confirmed before it routes", () => {
    expect(evaluateBp([{ systolic: 84, diastolic: 50 }]).level).toBe(2);
    expect(evaluateBp([{ systolic: 84, diastolic: 50 }, { systolic: 112, diastolic: 70 }]).level).toBe(2);
    const out = evaluateBp([{ systolic: 84, diastolic: 50 }, { systolic: 86, diastolic: 52 }]);
    expect([out.level, out.urgency]).toEqual([3, "now"]);
  });

  it("red flag answers route now", () => {
    let r = evaluateCheckin("infection", { breast_pain: true, very_unwell: true });
    expect([r.level, r.urgency]).toEqual([3, "now"]);
    expect(r.emergency_first).toBe(false);
    r = evaluateCheckin("heart_failure", { chest_pain_rest: true });
    expect([r.urgency, r.emergency_first]).toEqual(["now", true]);
    r = evaluateCheckin("hemorrhage", { bleeding_heavy: true });
    expect([r.urgency, r.emergency_first]).toEqual(["now", true]);
  });

  it("symptoms route even with an in-range cuff", () => {
    const out = applyResponses(2, "hypertensive", { headache: true, vision: true }, [
      { systolic: 118, diastolic: 76 },
      { systolic: 120, diastolic: 78 },
    ]);
    expect([out.level, out.urgency, out.status]).toEqual([3, "same_day", "routed"]);
    const calm = applyResponses(2, "hypertensive", {}, [
      { systolic: 118, diastolic: 76 },
      { systolic: 121, diastolic: 78 },
    ]);
    expect([calm.level, calm.status]).toEqual([1, "reassured"]);
  });

  it("every routing rule only names question groups that exist (no hardcoded ids)", () => {
    for (const [kind, spec] of Object.entries(RULES.checkins)) {
      const groups = new Set(spec.questions.map((q) => q.group));
      for (const r of spec.routing) for (const g of r.when_any_group) expect(groups.has(g), `${kind}: ${g}`).toBe(true);
      const all = Object.fromEntries(spec.questions.map((q) => [q.id, true]));
      expect(evaluateCheckin(kind as CheckinKind, all).level).toBe(3);
      const none = Object.fromEntries(spec.questions.map((q) => [q.id, false]));
      expect(evaluateCheckin(kind as CheckinKind, none).level).toBe(1);
    }
  });

  it("shock index rule of ones", () => {
    expect(shockIndex(80, 120).level).toBeNull();
    expect(shockIndex(108, 118).urgency).toBe("same_day");
    expect(shockIndex(108, 118).value).toBe(0.92);
    expect(shockIndex(118, 104).urgency).toBe("now");
  });

  it("check-in routing separates sources", () => {
    let r = evaluateCheckin("infection", { breast_pain: true, fever_chills: true });
    expect(r.level).toBe(3);
    expect(r.route).toContain("breast");
    r = evaluateCheckin("infection", { uterine: true });
    expect(r.route).toContain("uterine");
    r = evaluateCheckin("infection", { wound: true });
    expect(r.route).toContain("wound");
    r = evaluateCheckin("infection", {});
    expect(r.level).toBe(1);
  });

  it("level 3 only from responses", () => {
    expect(applyResponses(2, "infection").level).toBe(2);
    expect(applyResponses(2, "infection", { breast_red: true }).level).toBe(3);
    expect(applyResponses(2, "infection", {}).level).toBe(1);
    expect(applyResponses(1, null, { breast_red: true }).level).toBe(1);
    let out = applyResponses(2, "hypertensive", { swelling: true });
    expect([out.level, out.status]).toEqual([2, "waiting"]);
    out = applyResponses(2, "hypertensive", {}, [
      { systolic: 152, diastolic: 96 },
      { systolic: 164, diastolic: 108 },
    ]);
    expect([out.level, out.urgency]).toEqual([3, "now"]);
    out = applyResponses(2, "hemorrhage", {}, [
      { systolic: 104, diastolic: 60 },
      { systolic: 102, diastolic: 60 },
    ], 112);
    expect([out.level, out.urgency]).toEqual([3, "now"]);
  });
});
