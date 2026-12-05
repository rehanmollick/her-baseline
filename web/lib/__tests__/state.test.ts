import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { applyResponses, evaluateBp, evaluateCheckin, shockIndex } from "../rules";
import { stateAt } from "../state";
import type { Patient, StateVector, WardIndex } from "../types";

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
    expect(evaluateBp([{ systolic: 85, diastolic: 50 }]).urgency).toBe("now");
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
    let out = applyResponses(2, "hypertensive", { headache: true });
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
