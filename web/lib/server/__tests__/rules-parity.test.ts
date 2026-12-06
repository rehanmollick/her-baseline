// The clinical rules exist twice: in the Python engine and in the TypeScript port that answers her
// check-ins in the web server. Both read clinical_rules.json; this test makes sure they also decide
// the same way, over every single-symptom answer, many cuff readings, the shock index and the thermometer.
import { describe, expect, it } from "vitest";
import { RULES, applyResponses } from "../../rules";
import type { CheckinKind } from "../../types";

const { pythonRules } = await import("../engine");

type Case = { kind: CheckinKind; answers: Record<string, boolean> | null; cuff: { systolic: number; diastolic: number }[] | null; heart_rate: number | null; temperature_c: number | null };

function cases(): Case[] {
  const out: Case[] = [];
  const readings = [[118, 76], [139, 89], [140, 90], [150, 95], [159, 109], [160, 100], [165, 110], [88, 55], [95, 60]];
  for (const kind of Object.keys(RULES.checkins) as CheckinKind[]) {
    const qs = RULES.checkins[kind].questions.map((q) => q.id);
    const none = Object.fromEntries(qs.map((q) => [q, false]));
    out.push({ kind, answers: null, cuff: null, heart_rate: null, temperature_c: null });
    out.push({ kind, answers: none, cuff: null, heart_rate: null, temperature_c: null });
    for (const q of qs) out.push({ kind, answers: { ...none, [q]: true }, cuff: null, heart_rate: null, temperature_c: null });
    for (const [s, d] of readings) {
      out.push({ kind, answers: none, cuff: [{ systolic: s, diastolic: d }], heart_rate: null, temperature_c: null });
      out.push({ kind, answers: none, cuff: [{ systolic: s, diastolic: d }, { systolic: s - 2, diastolic: d - 1 }], heart_rate: null, temperature_c: null });
      out.push({ kind, answers: { ...none, [qs[0]]: true }, cuff: [{ systolic: s, diastolic: d }, { systolic: s, diastolic: d }], heart_rate: 105, temperature_c: null });
    }
    for (const t of [36.8, 37.9, 38.0, 38.6, 39.5]) out.push({ kind, answers: none, cuff: null, heart_rate: null, temperature_c: t });
  }
  return out;
}

describe("clinical rules: Python engine and TypeScript port agree", () => {
  it("on every case", async () => {
    const cs = cases();
    const py = await pythonRules(cs as unknown as Record<string, unknown>[]);
    const pick = (o: Record<string, unknown>) => ({ level: o.level, urgency: o.urgency ?? null, status: o.status, emergency_first: Boolean(o.emergency_first) });
    const diffs: string[] = [];
    cs.forEach((c, i) => {
      const ts = pick(applyResponses(2, c.kind, c.answers, c.cuff, c.heart_rate, c.temperature_c) as unknown as Record<string, unknown>);
      const p = pick(py[i]);
      if (JSON.stringify(ts) !== JSON.stringify(p)) diffs.push(`${JSON.stringify(c)}\n  ts ${JSON.stringify(ts)}\n  py ${JSON.stringify(p)}`);
    });
    expect(cs.length).toBeGreaterThan(150);
    expect(diffs, diffs.slice(0, 5).join("\n")).toEqual([]);
  }, 60_000);
});
