// Clinical threshold rules: cuff readings, shock index and check-in routing.
// Faithful port of engine/herbaseline/engine/rules.py and apply_responses in levels.py.
// Thresholds live in clinical_rules.json, shared with the Python engine, so both sides route identically.
// Flag and route only. Nothing here is a diagnosis.

import rulesJson from "../public/artifacts/clinical_rules.json";
import type {
  Answers,
  CheckinKind,
  ClinicalRules,
  CuffReading,
  ResponseOutcome,
  RuleOutcome,
  Urgency,
} from "./types";

export const RULES = rulesJson as unknown as ClinicalRules;

export function rules(): ClinicalRules {
  return RULES;
}

function high(r: CuffReading, th: { systolic: number; diastolic: number }): boolean {
  return r.systolic >= th.systolic || r.diastolic >= th.diastolic;
}

/** Route on cuff readings. Any single severe reading is urgent. Otherwise the last two readings
 * decide: a low or a high reading is confirmed by a second one before it routes. */
export function evaluateBp(readings: CuffReading[]): RuleOutcome {
  const bp = RULES.blood_pressure;
  if (!readings || readings.length === 0) {
    return { level: 2, urgency: null, route: "waiting for a cuff reading", criterion: null };
  }
  const sev = bp.urgent;
  const same = bp.same_day;
  const low = bp.low;
  if (readings.some((r) => high(r, sev))) {
    return { level: 3, urgency: "now", route: "severe-range blood pressure: call now", criterion: sev.criterion };
  }
  if (readings.length < bp.readings_required) {
    const r = readings[readings.length - 1];
    if (high(r, same)) {
      return { level: 2, urgency: null, route: "first reading is high: second reading needed", criterion: null };
    }
    return { level: 2, urgency: null, route: "second reading needed", criterion: null };
  }
  const last2 = readings.slice(-2);
  // a low reading is confirmed by a second one before it routes (a single odd reading is repeated)
  if (last2.every((r) => r.systolic < low.systolic)) {
    return { level: 3, urgency: "now", route: "low blood pressure on two readings: call now", criterion: low.criterion };
  }
  if (last2.some((r) => r.systolic < low.systolic)) {
    return { level: 2, urgency: null, route: "one of two readings was low: repeat in 15 minutes", criterion: null };
  }
  if (last2.every((r) => high(r, same))) {
    return {
      level: 3,
      urgency: "same_day",
      route: "blood pressure above range on two readings, same-day call recommended",
      criterion: same.criterion,
    };
  }
  if (last2.some((r) => high(r, same))) {
    return { level: 2, urgency: null, route: "one of two readings was high: repeat in 15 minutes", criterion: null };
  }
  return { level: 1, urgency: null, route: "blood pressure in range; care team keeps watching", criterion: null };
}

/** Shock index = heart rate / systolic. 0.9 or more is flagged, 1.0 or more is urgent. */
export function shockIndex(heartRate: number, systolic: number): RuleOutcome & { value: number } {
  const si = RULES.shock_index;
  const v = Number((heartRate / systolic).toFixed(2));
  if (v >= si.urgent.value) return { value: v, level: 3, urgency: "now", criterion: si.urgent.criterion };
  if (v >= si.flag.value) return { value: v, level: 3, urgency: "same_day", criterion: si.flag.criterion };
  return { value: v, level: null, urgency: null, criterion: null };
}

/** Route on check-in answers ({question_id: true/false}). First matching routing rule wins. */
export function evaluateCheckin(kind: CheckinKind, answers: Answers): RuleOutcome {
  const spec = RULES.checkins[kind];
  const groups = new Set(spec.questions.filter((q) => answers[q.id]).map((q) => q.group));
  const positive = Object.keys(answers)
    .filter((k) => answers[k])
    .sort();
  for (const r of spec.routing) {
    if (r.when_any_group.some((g) => groups.has(g))) {
      return {
        level: r.level,
        urgency: r.urgency,
        route: r.route,
        criterion: r.criterion,
        emergency_first: Boolean(r.emergency_first),
        positive,
      };
    }
  }
  return { level: spec.none.level, urgency: null, route: spec.none.route, criterion: null, positive };
}

const URGENCY_RANK: Record<string, number> = { same_day: 1, now: 2 };

function urgencyRank(u: Urgency | undefined): number {
  return u ? (URGENCY_RANK[u] ?? 0) : 0;
}

export function worst(...outcomes: (RuleOutcome | null | undefined)[]): RuleOutcome | null {
  let best: RuleOutcome | null = null;
  for (const o of outcomes) {
    if (!o || o.level === null || o.level === undefined) continue;
    if (best === null) {
      best = o;
      continue;
    }
    const bl = best.level as number;
    const ou = urgencyRank(o.urgency);
    const bu = urgencyRank(best.urgency);
    if (o.level > bl || (o.level === bl && ou > bu)) best = o;
  }
  return best;
}

/** A thermometer reading she typed in: 38.0 C or more routes same-day, 39.0 C or more routes now, under 36.0 C routes same-day. */
/** Symptoms and readings judged together (for example headache plus a raised cuff reading). */
export function evaluateCombination(kind: CheckinKind, answers: Answers | null | undefined, readings: CuffReading[] | null | undefined): RuleOutcome | null {
  if (!answers || !readings || readings.length === 0) return null;
  const spec = RULES.checkins[kind];
  const groups = new Set(spec.questions.filter((q) => answers[q.id]).map((q) => q.group));
  for (const c of RULES.combinations ?? []) {
    if (c.kind !== kind || !c.when_any_group.some((g) => groups.has(g))) continue;
    const th = c.any_reading_at_or_above;
    if (readings.some((x) => x.systolic >= th.systolic || x.diastolic >= th.diastolic)) {
      return { level: c.level, urgency: c.urgency, route: c.route, criterion: c.criterion };
    }
  }
  return null;
}

export function evaluateTemperature(temperatureC?: number | null): RuleOutcome | null {
  if (temperatureC === null || temperatureC === undefined) return null;
  type Tier = { urgency: Urgency; route: string; criterion: string };
  const tr = (RULES as unknown as {
    temperature?: { same_day_c: number; now_c: number; low_c: number; level: number; same_day: Tier; now: Tier; low: Tier };
  }).temperature;
  if (!tr) return null;
  const tier = temperatureC >= tr.now_c ? tr.now : temperatureC >= tr.same_day_c ? tr.same_day : temperatureC < tr.low_c ? tr.low : null;
  if (!tier) return null;
  return { level: tr.level, urgency: tier.urgency, route: tier.route, criterion: tier.criterion };
}

/** Combine the signal-based level with what the mother reported. This is the only path to Level 3. */
export function applyResponses(
  engineLevel: number,
  checkinKind: CheckinKind | null | undefined,
  answers?: Answers | null,
  cuff?: CuffReading[] | null,
  heartRate?: number | null,
  temperatureC?: number | null,
): ResponseOutcome {
  if (engineLevel < 2 || !checkinKind) {
    return { level: engineLevel, urgency: null, route: null, criterion: null, status: "none" };
  }
  const spec = RULES.checkins[checkinKind];
  const needsCuff = Boolean(spec.needs_cuff);
  const gotAnswers = answers !== null && answers !== undefined;
  const outcomes: RuleOutcome[] = [];
  if (gotAnswers) {
    outcomes.push(evaluateCheckin(checkinKind, answers));
    const temp = evaluateTemperature(temperatureC);
    if (temp) outcomes.push(temp);
  }
  let bp: RuleOutcome | null = null;
  const hasCuff = Boolean(cuff && cuff.length > 0);
  if (cuff && hasCuff) {
    bp = evaluateBp(cuff);
    outcomes.push(bp);
    // symptoms and readings together can be more urgent than either alone
    const combo = evaluateCombination(checkinKind, answers, cuff);
    if (combo) outcomes.push(combo);
    // the postpartum shock index applies whatever prompted the cuff reading
    if (heartRate) {
      const si = shockIndex(heartRate, cuff[cuff.length - 1].systolic);
      if (si.level) {
        outcomes.push({
          ...si,
          route: `shock index ${si.value}: ` + (si.urgency === "now" ? "call now" : "same-day call recommended"),
        });
      }
    }
  }
  const waiting =
    !gotAnswers || (needsCuff && (!cuff || !hasCuff || cuff.length < RULES.blood_pressure.readings_required));
  const best = worst(...outcomes);
  if (best && (best.level as number) >= 3) {
    return {
      ...best,
      level: best.level as number,
      route: best.route ?? null,
      status: "routed",
    };
  }
  if (waiting || (bp && bp.level === 2)) {
    return {
      level: 2,
      urgency: null,
      route: (bp && bp.route) || "waiting for her answers",
      criterion: null,
      status: "waiting",
    };
  }
  return {
    level: 1,
    urgency: null,
    route: (best && best.route) || spec.none.route,
    criterion: null,
    status: "reassured",
  };
}
