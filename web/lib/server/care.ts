// What happens after the engine scores a night, after she answers, and when the care team acts.
// The engine decides levels; the clinical rules (lib/rules.ts, shared with the Python engine)
// decide what her answers and readings mean. This file only records and connects them.
//
// Flags are the care team's worklist:
//   watch    one night off her usual. Care team only; she is not told.
//   checkin  the engine asked her questions or a cuff reading. Open until she answers.
//   routed   her answers or readings met a rule: call today, call now, or 911 first.
// Each moves new -> acknowledged -> called -> resolved. A watch closes itself when her next night is
// back in range; a check-in she answers "in range" closes itself (stood down by the rules).

import { readSettings } from "./settings";
import { applyResponses, evaluateBp, RULES, shockIndex } from "../rules";
import type { Answers, CheckinKind } from "../types";
import { publish } from "./bus";
import { db, tx } from "./db";
import type { EngineNight, EngineResult, FastFlag } from "./engine";
import { notifyMother } from "./push";
import { CLINICIANS } from "./session";
import { nightReason } from "./words";

type Row = Record<string, unknown>;

export function addEvent(patient: string, t: number, type: string, actor: string, data?: unknown): number {
  const r = db()
    .prepare("INSERT INTO events (patient_id, t, type, actor, data) VALUES (?, ?, ?, ?, ?)")
    .run(patient, t, type, actor, data === undefined ? null : JSON.stringify(data));
  return Number(r.lastInsertRowid);
}

function openFlag(patient: string, kinds: string[]): Row | undefined {
  return db()
    .prepare(`SELECT * FROM flags WHERE patient_id = ? AND status != 'resolved' AND kind IN (${kinds.map(() => "?").join(",")}) ORDER BY id DESC LIMIT 1`)
    .get(patient, ...kinds) as Row | undefined;
}

function openCheckin(patient: string): Row | undefined {
  return db().prepare("SELECT * FROM checkins WHERE patient_id = ? AND status IN ('open', 'waiting') ORDER BY id DESC LIMIT 1").get(patient) as Row | undefined;
}

function resolveFlag(id: number, t: number, resolution: string, actor: string, patient: string) {
  db().prepare("UPDATE flags SET status = 'resolved', resolution = ?, updated_at = ? WHERE id = ?").run(resolution, t, id);
  addEvent(patient, t, "resolved", actor, { flag: id, resolution });
}

/** One newly scored night: open, update or close flags and check-ins. Returns events written. */
export function applyNight(patient: string, night: EngineNight, r: EngineResult, t: number, backfill: boolean): number {
  const d = db();
  let n = 0;
  addEvent(patient, t, "night", "engine", { date: night.date, level: r.level, grade: r.grade, score: r.score, headline: r.headline, reason: r.level ? nightReason(r) : null });
  n++;
  const reason = nightReason(r);
  if (r.level >= 2 && r.checkin_kind) {
    if (openCheckin(patient) || openFlag(patient, ["routed"])) return n; // already asking her, or already with the care team
    if (!readSettings(patient).checkins) return n + withholdCheckin(patient, reason, night.date, t, false);
    const kind = r.checkin_kind as CheckinKind;
    const c = d.prepare("INSERT INTO checkins (patient_id, kind, night_date, sent_at) VALUES (?, ?, ?, ?)").run(patient, kind, night.date, t);
    const cid = Number(c.lastInsertRowid);
    const watch = openFlag(patient, ["watch"]);
    if (watch) {
      d.prepare("UPDATE flags SET kind = 'checkin', level = 2, checkin_id = ?, reason = ?, night_date = ?, updated_at = ? WHERE id = ?").run(cid, reason, night.date, t, watch.id as number);
    } else {
      d.prepare("INSERT INTO flags (patient_id, kind, night_date, checkin_id, level, reason, opened_at, updated_at) VALUES (?, 'checkin', ?, ?, 2, ?, ?, ?)").run(patient, night.date, cid, reason, t, t);
    }
    addEvent(patient, t, "checkin_sent", "engine", { checkin: cid, kind, reason, night: night.date });
    n++;
    if (!backfill) notifyMother(patient, RULES.checkins[kind]?.needs_cuff ? "Time for a blood pressure check" : "A quick check-in", "Your band noticed a change. About 2 minutes.", `/app/checkin/${cid}`);
    return n;
  }
  if (r.level === 1) {
    const watch = openFlag(patient, ["watch"]);
    if (watch) {
      d.prepare("UPDATE flags SET reason = ?, night_date = ?, updated_at = ? WHERE id = ?").run(reason, night.date, t, watch.id as number);
    } else if (!openFlag(patient, ["checkin", "routed"])) {
      d.prepare("INSERT INTO flags (patient_id, kind, night_date, level, reason, opened_at, updated_at) VALUES (?, 'watch', ?, 1, ?, ?, ?)").run(patient, night.date, reason, t, t);
      addEvent(patient, t, "watch_opened", "engine", { reason, night: night.date });
      n++;
    }
    return n;
  }
  // level 0: a watch clears; an unanswered check-in lapses (she is back in range before answering)
  const watch = openFlag(patient, ["watch"]);
  if (watch) {
    resolveFlag(watch.id as number, t, "Back within her usual range", "engine", patient);
    n++;
  }
  const c = d.prepare("SELECT * FROM checkins WHERE patient_id = ? AND status = 'open' ORDER BY id DESC LIMIT 1").get(patient) as Row | undefined;
  if (c) {
    d.prepare("UPDATE checkins SET status = 'expired' WHERE id = ?").run(c.id as number);
    const f = d.prepare("SELECT id FROM flags WHERE checkin_id = ? AND status != 'resolved'").get(c.id as number) as Row | undefined;
    if (f) resolveFlag(f.id as number, t, "Check-in lapsed: back within her usual range before she answered", "engine", patient);
    addEvent(patient, t, "checkin_expired", "engine", { checkin: c.id });
    n++;
  }
  return n;
}

/** She has check-ins turned off: the band never asks her. The care team gets the change as a
 * check-in flag to decide on, without stacking a second one; a more urgent change (the fast daytime
 * pattern) re-surfaces the existing flag as new. */
function withholdCheckin(patient: string, reason: string, nightDate: string | null, t: number, urgent: boolean): number {
  const d = db();
  const why = `${reason} · she has check-ins off: reach out${urgent ? " now" : ""}`;
  const held = openFlag(patient, ["checkin"]);
  if (held && !urgent) return 0;
  if (held) d.prepare("UPDATE flags SET reason = ?, status = 'new', updated_at = ? WHERE id = ?").run(why, t, held.id as number);
  else {
    const watch = openFlag(patient, ["watch"]);
    if (watch) d.prepare("UPDATE flags SET kind = 'checkin', level = 2, reason = ?, night_date = COALESCE(?, night_date), updated_at = ? WHERE id = ?").run(why, nightDate, t, watch.id as number);
    else d.prepare("INSERT INTO flags (patient_id, kind, night_date, level, reason, opened_at, updated_at) VALUES (?, 'checkin', ?, 2, ?, ?, ?)").run(patient, nightDate, why, t, t);
  }
  addEvent(patient, t, "checkin_withheld", "engine", { reason, night: nightDate });
  return 1;
}

/** The fast daytime pattern: heart rate climbing for hours while her pulse weakens. A bleeding check-in. */
export function applyFastPattern(patient: string, f: FastFlag, t: number, backfill: boolean): number {
  if (openCheckin(patient) || openFlag(patient, ["routed"])) return 0;
  const d = db();
  const reason = `Heart rate up ${Math.round(f.hr_rise_bpm)} bpm over ${f.hours} h, pulse ${Math.round(f.amp_drop_pct)}% weaker`;
  if (!readSettings(patient).checkins) return withholdCheckin(patient, reason, null, t, true);
  const cid = Number(d.prepare("INSERT INTO checkins (patient_id, kind, sent_at) VALUES (?, 'hemorrhage', ?)").run(patient, t).lastInsertRowid);
  const watch = openFlag(patient, ["watch"]);
  if (watch) d.prepare("UPDATE flags SET kind = 'checkin', level = 2, checkin_id = ?, reason = ?, updated_at = ? WHERE id = ?").run(cid, reason, t, watch.id as number);
  else d.prepare("INSERT INTO flags (patient_id, kind, checkin_id, level, reason, opened_at, updated_at) VALUES (?, 'checkin', ?, 2, ?, ?, ?)").run(patient, cid, reason, t, t);
  addEvent(patient, t, "checkin_sent", "engine", { checkin: cid, kind: "hemorrhage", reason, fast: f });
  if (!backfill) notifyMother(patient, "Please check in now", "Your band noticed a fast change. Two quick questions and your cuff.", `/app/checkin/${cid}`);
  return 1;
}

// ---------------------------------------------------------------- her answers and readings

const YES_WORD: Record<string, string> = {
  breast_pain: "breast pain", breast_red: "a red, warm spot", fever_chills: "fever or chills", uterine: "belly pain",
  very_unwell: "feeling very unwell", breathless: "short of breath", wound: "wound worse", headache: "headache",
  vision: "vision changes", swelling: "new swelling", upper_pain: "upper belly pain",
};

function routedReason(answers: Answers | null, readings: { systolic: number; diastolic: number }[], temp: number | null): string {
  const yes = Object.keys(answers ?? {}).filter((k) => answers![k] && YES_WORD[k]).map((k) => YES_WORD[k]);
  const top = [...readings].sort((a, b) => b.systolic - a.systolic)[0];
  const parts = [...(top ? [`Cuff ${top.systolic}/${top.diastolic}`] : []), ...yes.slice(0, 2), ...(temp ? [`${temp.toFixed(1)} °C (${((temp * 9) / 5 + 32).toFixed(1)} °F)`] : [])];
  return parts.length ? parts.join(", ").replace(/^./, (c) => c.toUpperCase()) : "Her answers met a rule";
}

/** Run the clinical rules over everything she has given for this check-in, and act on the outcome. */
const URGENCY_RANK = (u: unknown): number => (u === "emergency" ? 3 : u === "now" ? 2 : u === "same_day" ? 1 : 0);

function evaluate(cid: number, t: number): Row {
  const d = db();
  const c = d.prepare("SELECT * FROM checkins WHERE id = ?").get(cid) as Row;
  const pid = c.patient_id as string;
  const answers = c.answers ? (JSON.parse(c.answers as string) as Answers) : null;
  const readings = d.prepare("SELECT systolic, diastolic, heart_rate FROM readings WHERE checkin_id = ? ORDER BY t, id").all(cid) as { systolic: number; diastolic: number; heart_rate: number | null }[];
  const hr = [...readings].reverse().find((x) => x.heart_rate)?.heart_rate ?? null;
  const o = applyResponses(2, c.kind as CheckinKind, answers, readings.length ? readings : null, hr, (c.temperature_c as number | null) ?? null);
  const status = o.status === "routed" ? "routed" : o.status === "reassured" ? "reassured" : "waiting";
  d.prepare("UPDATE checkins SET status = ?, outcome = ? WHERE id = ?").run(answers === null && !readings.length ? "open" : status, JSON.stringify(o), cid);
  const flag = d.prepare("SELECT * FROM flags WHERE checkin_id = ? ORDER BY id DESC LIMIT 1").get(cid) as Row | undefined;
  if (c.status === "routed" && status !== "routed") {
    // already routed: a later reading in range never stands it down; the care team decides
    d.prepare("UPDATE checkins SET status = 'routed' WHERE id = ?").run(cid);
    return { ...o, status: "routed" };
  }
  if (status === "routed" && flag) {
    const reason = routedReason(answers, readings, (c.temperature_c as number | null) ?? null);
    const urgency = o.emergency_first ? "emergency" : o.urgency;
    if (c.status !== "routed") {
      // first routing: the check-in becomes a call for the care team
      d.prepare("UPDATE flags SET kind = 'routed', level = 3, urgency = ?, reason = ?, status = 'new', updated_at = ? WHERE id = ?").run(urgency, reason, t, flag.id as number);
      addEvent(pid, t, "routed", "rules", { flag: flag.id, checkin: cid, urgency: o.urgency, emergency_first: Boolean(o.emergency_first), route: o.route, criterion: o.criterion, reason });
    } else if (URGENCY_RANK(urgency) > URGENCY_RANK(flag.urgency)) {
      // a later reading that is more urgent: back in front of the care team; a closed flag stays closed and a new one opens
      if (flag.status === "resolved") {
        const fid = Number(d.prepare("INSERT INTO flags (patient_id, kind, checkin_id, level, urgency, reason, opened_at, updated_at) VALUES (?, 'routed', ?, 3, ?, ?, ?, ?)").run(pid, cid, urgency, reason, t, t).lastInsertRowid);
        addEvent(pid, t, "routed", "rules", { flag: fid, checkin: cid, urgency: o.urgency, emergency_first: Boolean(o.emergency_first), route: o.route, criterion: o.criterion, reason, escalated: true });
      } else {
        d.prepare("UPDATE flags SET urgency = ?, reason = ?, status = 'new', updated_at = ? WHERE id = ?").run(urgency, reason, t, flag.id as number);
        addEvent(pid, t, "routed", "rules", { flag: flag.id, checkin: cid, urgency: o.urgency, emergency_first: Boolean(o.emergency_first), route: o.route, criterion: o.criterion, reason, escalated: true });
      }
    } else if (flag.status !== "resolved") {
      // no more urgent: the latest readings, without resetting what the care team has done
      d.prepare("UPDATE flags SET reason = ?, updated_at = ? WHERE id = ?").run(reason, t, flag.id as number);
    }
  } else if (status === "reassured" && flag && flag.status !== "resolved") {
    resolveFlag(flag.id as number, t, `Stood down by the rules: ${o.route ?? "in range"}`, "rules", pid);
  }
  return { ...o, status };
}

export function answerCheckin(cid: number, body: { answers?: Answers; temperature_c?: number | null; quick?: string | null }): Row {
  // the one-tap answers the app offers, nothing else
  if (body.quick !== undefined && body.quick !== null && body.quick !== "rough_night") throw new Error("unknown quick answer");
  const d = db();
  const t = Date.now();
  return tx(() => {
    const c = d.prepare("SELECT * FROM checkins WHERE id = ?").get(cid) as Row | undefined;
    if (!c) throw new Error("no such check-in");
    if (!["open", "waiting"].includes(c.status as string)) throw new Error("this check-in is closed");
    const spec = RULES.checkins[c.kind as CheckinKind];
    // every question gets a stored answer; a one-tap "rough night" means no to all
    const answers: Answers = {};
    for (const q of spec.questions) answers[q.id] = Boolean(body.answers?.[q.id]);
    const temp = typeof body.temperature_c === "number" && body.temperature_c > 30 && body.temperature_c < 45 ? Math.round(body.temperature_c * 10) / 10 : null;
    d.prepare("UPDATE checkins SET answers = ?, answered_at = ?, temperature_c = ?, quick = ? WHERE id = ?").run(JSON.stringify(answers), t, temp, body.quick ?? null, cid);
    addEvent(c.patient_id as string, t, "checkin_answered", "her", { checkin: cid, answers, temperature_c: temp, quick: body.quick ?? null });
    const out = evaluate(cid, t);
    publish({ patient: c.patient_id as string, type: "checkin_answered", text: `${c.patient_id} answered her check-in` });
    return { checkin: cid, ...out };
  });
}

export function addReading(patient: string, body: { systolic: number; diastolic: number; heart_rate?: number | null; checkin?: number | null }): Row {
  const d = db();
  const t = Date.now();
  const s = Math.round(body.systolic);
  const di = Math.round(body.diastolic);
  if (!(s >= 60 && s <= 260 && di >= 30 && di <= 170 && s > di)) throw new Error("reading out of range");
  if (body.heart_rate !== undefined && body.heart_rate !== null && !(typeof body.heart_rate === "number" && body.heart_rate >= 25 && body.heart_rate <= 250)) throw new Error("pulse out of range");
  return tx(() => {
    const cid = body.checkin ?? null;
    if (cid) {
      const c = d.prepare("SELECT status, patient_id, kind FROM checkins WHERE id = ?").get(cid) as Row | undefined;
      // a blood pressure check-in keeps taking readings after it routes: a worse reading can escalate it
      const cuffKind = Boolean(RULES.checkins[c?.kind as CheckinKind]?.needs_cuff);
      const ok = c && c.patient_id === patient && (["open", "waiting"].includes(c.status as string) || (cuffKind && c.status === "routed"));
      if (!ok) throw new Error("this check-in is closed");
    }
    // the same numbers again within 30 s is a double tap, not a second measurement: two readings
    // of 85/55 from one would read as "low twice" and route her to a call
    const dup = d.prepare("SELECT 1 FROM readings WHERE patient_id = ? AND checkin_id IS ? AND systolic = ? AND diastolic = ? AND t >= ?").get(patient, cid, s, di, t - 30_000);
    if (!dup) {
      d.prepare("INSERT INTO readings (patient_id, checkin_id, t, systolic, diastolic, heart_rate, source) VALUES (?, ?, ?, ?, ?, ?, ?)").run(patient, cid, t, s, di, body.heart_rate ?? null, cid ? "checkin" : "self");
      addEvent(patient, t, "reading", "her", { systolic: s, diastolic: di, checkin: cid });
    }
    let out: Row;
    if (cid) out = evaluate(cid, t);
    else {
      // a reading she takes on her own: the same blood pressure rule, over this sitting (the last hour)
      const sitting = d.prepare("SELECT systolic, diastolic FROM readings WHERE patient_id = ? AND source = 'self' AND t >= ? ORDER BY t, id").all(patient, t - 3600_000) as { systolic: number; diastolic: number }[];
      let o = evaluateBp(sitting);
      // the postpartum shock index applies to any reading with a pulse
      if (body.heart_rate) {
        const si = shockIndex(body.heart_rate, s);
        if ((si.level ?? 0) >= 3 && (o.level ?? 0) < 3) o = { ...si, route: `shock index ${si.value}: ${si.urgency === "now" ? "call now" : "same-day call recommended"}` };
      }
      out = { ...o, readings: sitting };
      if ((o.level ?? 0) >= 3) {
        const reason = `Logged ${s}/${di} on her own`;
        const existing = openFlag(patient, ["routed"]);
        const rank = URGENCY_RANK;
        if (!existing) {
          const fid = Number(d.prepare("INSERT INTO flags (patient_id, kind, level, urgency, reason, opened_at, updated_at) VALUES (?, 'routed', 3, ?, ?, ?, ?)").run(patient, o.urgency, reason, t, t).lastInsertRowid);
          addEvent(patient, t, "routed", "rules", { flag: fid, urgency: o.urgency, route: o.route, criterion: o.criterion, reason, self_logged: true, readings: sitting, heart_rate: body.heart_rate ?? null });
        } else if (rank(o.urgency) > rank(existing.urgency)) {
          // more urgent than what the care team already has: escalate and put it back in front of them
          d.prepare("UPDATE flags SET urgency = ?, reason = ?, status = 'new', updated_at = ? WHERE id = ?").run(o.urgency, reason, t, existing.id as number);
          addEvent(patient, t, "routed", "rules", { flag: existing.id, urgency: o.urgency, route: o.route, criterion: o.criterion, reason, self_logged: true, escalated: true, readings: sitting, heart_rate: body.heart_rate ?? null });
        }
      }
    }
    publish({ patient, type: "reading", text: `${patient} sent a reading: ${s}/${di}` });
    return out;
  });
}

export function addMood(patient: string, value: number): void {
  if (!(value >= 1 && value <= 5)) throw new Error("mood is 1 to 5");
  // consent is fixed when she logs it: turning sharing on later never reveals what she kept private
  const shared = readSettings(patient).share_mood;
  addEvent(patient, Date.now(), "mood", "her", { value: Math.round(value), shared });
  // a private mood is still hers (her Trends shows it), but the console never hears of it, not even that it happened
  publish({ patient, type: "mood", audience: shared ? undefined : "mother" });
}

export function addMessage(patient: string, text: string): void {
  if (typeof text !== "string") throw new Error("message text required");
  const clean = text.trim().slice(0, 500);
  if (!clean) throw new Error("empty message");
  addEvent(patient, Date.now(), "message", "her", { text: clean });
  const who = db().prepare("SELECT CASE WHEN kind = 'real' THEN id ELSE name END AS name FROM patients WHERE id = ?").get(patient) as { name: string } | undefined;
  publish({ patient, type: "message", text: `${who?.name ?? patient}: “${clean}”` });
}

// ---------------------------------------------------------------- the care team

/** A message from the care team to her: shows in her Care team thread and notifies her phone. */
export function careMessage(patient: string, clinician: string, text: string): void {
  const clean = String(text).trim().slice(0, 1000);
  if (!clean) throw new Error("empty message");
  addEvent(patient, Date.now(), "care_message", clinician, { text: clean });
  publish({ patient, type: "care_message" });
  // the text stays in the app: a push service (or a public ntfy topic) never carries what the team wrote
  notifyMother(patient, "Message from your care team", "Open Her Baseline to read it.", "/app/care");
}

export type FlagAction = { action: "acknowledge" | "called" | "resolve"; note?: string } | { action: "assign"; to: string | null } | { action: "note"; text: string };

export function actOnFlag(id: number, a: FlagAction, clinician: string): Row {
  const d = db();
  const t = Date.now();
  return tx(() => {
    const f = d.prepare("SELECT * FROM flags WHERE id = ?").get(id) as Row | undefined;
    if (!f) throw new Error("no such flag");
    if (!["acknowledge", "called", "resolve", "assign", "note"].includes(a.action)) throw new Error("unknown action");
    if (a.action === "assign" && a.to !== null && !CLINICIANS.some((c) => c.id === a.to)) throw new Error("unknown clinician");
    const pid = f.patient_id as string;
    if (a.action === "assign") {
      d.prepare("UPDATE flags SET assignee = ?, updated_at = ? WHERE id = ?").run(a.to, t, id);
      addEvent(pid, t, "assigned", clinician, { flag: id, to: a.to });
    } else if (a.action === "note") {
      const text = String(a.text ?? "").trim().slice(0, 2000);
      if (!text) throw new Error("empty note");
      d.prepare("INSERT INTO notes (flag_id, patient_id, author, text, t) VALUES (?, ?, ?, ?, ?)").run(id, pid, clinician, text, t);
      addEvent(pid, t, "note", clinician, { flag: id, text });
    } else {
      if (f.status === "resolved") throw new Error("already resolved");
      const status = a.action === "acknowledge" ? "acknowledged" : a.action === "called" ? "called" : "resolved";
      d.prepare("UPDATE flags SET status = ?, assignee = COALESCE(assignee, ?), resolution = ?, updated_at = ? WHERE id = ?").run(status, clinician, a.action === "resolve" ? a.note || "Resolved by the care team" : null, t, id);
      // the flag's kind at this moment: a watch acknowledged now stays hidden from her even if it becomes a check-in later
      addEvent(pid, t, status, clinician, { flag: id, kind: f.kind, note: a.note ?? null });
      if (a.action === "resolve" && f.checkin_id) d.prepare("UPDATE checkins SET status = CASE WHEN status IN ('open','waiting') THEN 'expired' ELSE status END WHERE id = ?").run(f.checkin_id as number);
      // a watch is the care team's alone: acting on one never reaches her phone
      if (f.kind !== "watch") notifyMother(pid, "Your care team", a.action === "acknowledge" ? "Your care team has seen this. They will call you." : a.action === "called" ? "Your care team called you." : "Your care team has closed this. Follow what they told you.", "/app/care");
    }
    publish({ patient: pid, type: `flag_${a.action}` });
    return d.prepare("SELECT * FROM flags WHERE id = ?").get(id) as Row;
  });
}

// ---------------------------------------------------------------- unanswered check-ins

/** An unanswered check-in becomes the care team's to chase after this long (a cuff check sooner). */
export function overdueAfterMs(kind: string): number {
  return RULES.checkins[kind as CheckinKind]?.needs_cuff ? 4 * 3600_000 : 12 * 3600_000;
}

/** Record each check-in that has gone unanswered too long, once, and tell the console. */
export function sweepOverdue(now = Date.now()): number {
  const d = db();
  // "waiting" too: she answered but the cuff reading she owes never came
  const open = d.prepare("SELECT id, patient_id, kind, sent_at, status FROM checkins WHERE status IN ('open', 'waiting')").all() as { id: number; patient_id: string; kind: string; sent_at: number; status: string }[];
  let n = 0;
  const told = d.prepare("SELECT 1 FROM events WHERE type = ? AND patient_id = ? AND json_extract(data, '$.checkin') = ?");
  for (const c of open) {
    const age = now - c.sent_at;
    // halfway to overdue: one gentle reminder on her phone (not once it is already the care team's)
    if (age >= overdueAfterMs(c.kind) / 2 && age < overdueAfterMs(c.kind) && !told.get("checkin_reminded", c.patient_id, c.id)) {
      addEvent(c.patient_id, now, "checkin_reminded", "engine", { checkin: c.id });
      notifyMother(c.patient_id, c.status === "waiting" ? "Your cuff reading is still needed" : "A quick check-in is waiting", c.status === "waiting" ? "Take your blood pressure and enter it. Your care team is waiting for it." : "It takes about a minute. Your care team will see your answers.", `/app/checkin/${c.id}`);
    }
    if (age < overdueAfterMs(c.kind)) continue;
    const seen = d.prepare("SELECT 1 FROM events WHERE type = 'checkin_overdue' AND patient_id = ? AND json_extract(data, '$.checkin') = ?").get(c.patient_id, c.id);
    if (seen) continue;
    const hours = Math.round(overdueAfterMs(c.kind) / 3600_000);
    addEvent(c.patient_id, now, "checkin_overdue", "engine", { checkin: c.id, hours });
    // back in front of the care team, unless they are already on it (acknowledged or called)
    d.prepare("UPDATE flags SET status = CASE WHEN status IN ('resolved', 'acknowledged', 'called') THEN status ELSE 'new' END, updated_at = ? WHERE checkin_id = ?").run(now, c.id);
    publish({ patient: c.patient_id, type: "checkin_overdue", text: `${c.patient_id} has not answered a check-in for ${hours} h` });
    n++;
  }
  return n;
}

/** A band that has sent no night for over 36 h: tell her once per gap (charge it, wear it). The care
 * team sees the same gap on the worklist. Returns how many were told. */
export function sweepSilent(now = Date.now()): number {
  const d = db();
  // real bands only (simulated patients' nights come from the presenter)
  const rows = d.prepare("SELECT n.patient_id AS id, MAX(n.t) AS last FROM nights n JOIN patients p ON p.id = n.patient_id WHERE p.kind = 'real' GROUP BY n.patient_id").all() as { id: string; last: number }[];
  let n = 0;
  for (const r of rows) {
    if (now - r.last <= 36 * 3600_000) continue;
    const told = d.prepare("SELECT 1 FROM events WHERE patient_id = ? AND type = 'band_silent' AND t > ?").get(r.id, r.last);
    if (told) continue;
    addEvent(r.id, now, "band_silent", "engine", { since: r.last });
    notifyMother(r.id, "Your band hasn't sent a night", "Check it's charged and on your wrist. Your care team can only see what it sends.", "/app");
    n++;
  }
  return n;
}
