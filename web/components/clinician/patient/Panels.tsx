"use client";

import { useMemo, useState } from "react";
import { LevelChip } from "@/components/ui/LevelChip";
import { fmtDateKey, fmtDateTime, fmtRelative, fmtTime, levelColors, levelName } from "@/lib/format";
import { RULES, shockIndex } from "@/lib/rules";
import type { CuffResponse, LiveEvent, Patient, PatientState } from "@/lib/types";
import { criterionLabel, feverThresholdC, fmtTempBoth } from "./fmt";
import { answersSummary, buildDayCells, buildEvents, cuffVerdict, type PatientEvent } from "./model";
import { InCareBadge, LiveBadge, PanelHead } from "./parts";
import { quickLine } from "./extra";

// ---------------------------------------------------------------- Timeline

const EVENT_LABEL: Record<PatientEvent["kind"], string> = {
  level: "Level change",
  checkin_sent: "Check-in sent",
  answers: "Her answers",
  cuff: "Cuff reading",
  care: "Care team",
};

const COLLAPSED_EVENTS = 3;

export function TimelinePanel({ patient, t, live, defaultOpen }: { patient: Patient; t: number; live: LiveEvent[]; defaultOpen: boolean }) {
  const cells = useMemo(() => buildDayCells(patient, t, live, 14), [patient, t, live]);
  const events = useMemo(() => buildEvents(patient, t, live), [patient, t, live]);
  const [user, setUser] = useState<boolean | null>(null);
  const open = user ?? defaultOpen;
  const shown = open ? events.slice(0, 60) : events.slice(0, COLLAPSED_EVENTS);
  return (
    <section className="card mt-5 p-4 sm:p-5" data-testid="timeline-panel">
      <PanelHead title="Timeline" sub="Highest level shown each day, up to the demo clock. The strip, the events and the ward all come from the same state." tag={patient.tag} />
      <div className="no-scrollbar mt-3 overflow-x-auto">
        <div className="grid min-w-[720px] gap-1" style={{ gridTemplateColumns: `repeat(${cells.length}, minmax(0, 1fr))` }} data-testid="day-strip">
          {cells.map((c) => {
            const col = levelColors(c.level);
            const urgent = c.level === 3 && c.urgency === "now" && !c.inCare;
            const neutral = c.inCare;
            return (
              <div key={c.date} className="min-w-0 text-center" data-cell-level={c.future ? "" : c.level} data-in-care={c.inCare ? "1" : "0"}>
                <div className="tnum mb-1 text-[0.75rem] text-muted">{fmtDateKey(c.date)}</div>
                {c.future ? (
                  <div className="flex h-[42px] items-center justify-center rounded-md border border-dashed border-hairline text-[0.7rem] text-hairline-strong">–</div>
                ) : neutral ? (
                  <div className="flex h-[42px] flex-col items-center justify-center rounded-md border-[1.5px] border-ink bg-surface px-0.5 text-[0.75rem] font-bold leading-[1.1] text-ink">
                    <span>In care</span>
                    <span className="font-normal text-muted">{c.closed ? "episode closed" : "being seen"}</span>
                  </div>
                ) : (
                  <div
                    className="flex h-[42px] flex-col items-center justify-center rounded-md border px-0.5 text-[0.75rem] font-bold leading-[1.1]"
                    style={{ background: urgent ? col.solid : col.bg, color: urgent ? "#fff" : col.fg, borderColor: urgent ? col.solid : col.border }}
                  >
                    <span>{c.level === 3 ? "Care team" : levelName(c.level)}</span>
                    {c.level === 3 ? <span className="font-normal">{c.urgency === "now" ? "call now" : "same day"}</span> : null}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <div className="eyebrow">{open ? `What happened (${events.length} events, newest first)` : events.length > COLLAPSED_EVENTS ? `Latest ${COLLAPSED_EVENTS} of ${events.length} events` : "What happened"}</div>
        {events.length > COLLAPSED_EVENTS ? (
          <button type="button" className="btn btn-sm" aria-expanded={open} data-testid="events-toggle" onClick={() => setUser(!open)}>
            {open ? "Show fewer" : `Show all ${events.length} events`}
          </button>
        ) : null}
      </div>
      <ol className={`mt-1 pr-1 ${open ? "max-h-[30rem] overflow-y-auto" : ""}`} data-testid="event-list">
        {events.length === 0 ? <li className="py-2 text-muted">Nothing has happened yet at this point on the demo clock.</li> : null}
        {shown.map((e, i) => (
          <li key={`${e.t}-${i}`} className="grid grid-cols-[6.6rem_1fr] gap-x-4 border-t border-hairline py-2 first:border-t-0 sm:grid-cols-[13rem_1fr]">
            <div className="tnum text-[0.84rem] leading-snug text-muted">
              <span className="text-ink-2">{fmtDateTime(e.t)}</span> <span className="max-sm:block">· {fmtRelative(e.t, t)}</span>
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {e.inCare ? (
                  <InCareBadge className="!text-[0.74rem]">{e.kind === "care" ? "Care team" : "In care"}</InCareBadge>
                ) : e.level !== undefined ? (
                  <LevelChip level={e.level} urgency={e.urgency ?? null} size="sm" className="!text-[0.74rem]" />
                ) : (
                  <span className="inline-block rounded-md border border-hairline-strong bg-surface-2 px-2 py-0.5 text-[0.75rem] font-bold text-ink-2">{EVENT_LABEL[e.kind]}</span>
                )}
                <span className="font-bold leading-snug">{e.title}</span>
                {e.live ? <LiveBadge /> : null}
              </div>
              {e.detail ? <div className="tnum mt-0.5 text-[0.9rem] leading-snug text-ink-2">{e.detail}</div> : null}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

// ---------------------------------------------------------------- Check-in answers and cuff readings

export function ResponsesPanel({
  patient,
  state,
  hasLive,
  onResetLive,
}: {
  patient: Patient;
  state: PatientState;
  hasLive: boolean;
  onResetLive: () => void;
}) {
  const kind = state.episode?.kind ?? null;
  const spec = kind ? RULES.checkins[kind] : null;
  const cuffs = state.cuff;
  const bp = RULES.blood_pressure;
  // Always for a bleeding check-in; for any other, only when a reading reaches the flag threshold (0.9).
  const showShock =
    kind === "hemorrhage" || cuffs.some((c) => c.heart_rate && c.systolic && c.heart_rate / c.systolic >= 0.9);
  const fever = feverThresholdC(RULES);
  const verdict = cuffVerdict(cuffs, kind);
  const quick = quickLine(state.quick);
  const liveCuffs = hasLive && cuffs.length > 1 && cuffs.every((c) => c.t === cuffs[0].t);
  return (
    <section className="card p-4 sm:p-5" data-testid="responses-panel">
      <PanelHead title="Her answers and cuff readings" tag={patient.tag} right={hasLive && spec ? <LiveBadge /> : undefined} />
      <p className="mt-1 text-[0.86rem] text-muted">Level 3 only ever comes from what she reports. Signals alone stop at a check-in.</p>
      {!spec ? (
        <p className="mt-3 text-[0.95rem] text-muted">
          {state.status === "under_care"
            ? "The episode was closed by the care team. Her earlier answers and readings are in the timeline."
            : "No check-in is open. A check-in goes to her phone only when a pattern is sustained (level 2)."}
        </p>
      ) : (
        <div className="mt-3 flex flex-col gap-4">
          <div>
            <div className="eyebrow">Check-in: {spec.title}</div>
            <p className="mt-0.5 text-[0.86rem] text-muted">Why she was asked: “{spec.why}”</p>
            {state.answers && quick ? (
              <p className="mt-2 rounded-lg border-[1.5px] border-ink bg-surface-2 px-3 py-2 text-[0.95rem] font-bold leading-snug" data-testid="quick-answer">
                {quick}.
                <span className="mt-0.5 block text-[0.84rem] font-normal text-ink-2">Her own words for the night. It routes like answering no to every question; nothing goes to the care team unless a later night or reading does.</span>
              </p>
            ) : state.answers ? (
              <>
                <ul className="mt-2 divide-y divide-hairline border-y border-hairline">
                  {spec.questions.map((q) => {
                    const a = state.answers?.[q.id];
                    return (
                      <li key={q.id} className="flex items-start justify-between gap-3 py-1.5">
                        <span className={`text-[0.92rem] leading-snug ${a ? "font-bold" : "text-ink-2"}`}>{q.text}</span>
                        <span className={`shrink-0 rounded-md px-2 py-0.5 text-[0.82rem] font-bold ${a ? "bg-ink text-white" : a === false ? "border border-hairline-strong text-muted" : "border border-dashed border-hairline-strong text-muted"}`}>
                          {a ? "Yes" : a === false ? "No" : "No answer"}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                {state.temperature_c !== null && state.temperature_c !== undefined ? (
                  <p className="tnum mt-2 rounded-lg border border-hairline-strong bg-surface-2 px-3 py-2 text-[0.95rem]" data-testid="thermometer">
                    Thermometer reading: <strong>{fmtTempBoth(state.temperature_c)}</strong>
                    {fever !== null && state.temperature_c >= fever ? (
                      <span className="block text-[0.84rem] text-ink-2">at or above {fever.toFixed(1)} °C: routes same-day on its own, published criterion</span>
                    ) : fever !== null ? (
                      <span className="block text-[0.84rem] text-muted">below {fever.toFixed(1)} °C: does not route on its own</span>
                    ) : null}
                  </p>
                ) : null}
                <p className="mt-1.5 text-[0.86rem] text-ink-2">{answersSummary(kind as NonNullable<typeof kind>, state.answers, false)}.</p>
              </>
            ) : (
              <div className="mt-2 rounded-lg border border-dashed border-hairline-strong p-3 text-[0.92rem] text-muted">
                {state.prompt ? `Waiting for her answers. The check-in has been on her phone since ${fmtDateTime(state.prompt.since_t)}.` : "No answers yet."}
              </div>
            )}
          </div>
          {spec.needs_cuff || cuffs.length ? (
            <div>
              <div className="eyebrow">Cuff readings{spec.needs_cuff ? ` (${bp.readings_required} required, ${bp.minutes_between} minutes apart)` : ""}</div>
              {cuffs.length ? (
                <>
                  <div className="overflow-x-auto">
                    <table className="table-hb tnum mt-1">
                      <thead>
                        <tr>
                          <th className="!px-1.5">Time</th>
                          <th className="!px-1.5">Pressure, mmHg</th>
                          <th className="!px-1.5">Heart rate</th>
                          {showShock ? <th className="!px-1.5">Shock index</th> : null}
                        </tr>
                      </thead>
                      <tbody>
                        {cuffs.map((c, i) => {
                          const si = showShock && c.heart_rate ? shockIndex(c.heart_rate, c.systolic) : null;
                          return (
                            <tr key={c.t + "-" + i}>
                              <td className="!px-1.5 whitespace-nowrap">
                                <span className="text-muted">{i + 1}.</span> {fmtTime(c.t)}
                              </td>
                              <td className="!px-1.5 whitespace-nowrap">
                                <span className="text-[1.2rem] font-bold">
                                  {c.systolic}/{c.diastolic}
                                </span>
                              </td>
                              <td className="!px-1.5 whitespace-nowrap">{c.heart_rate ? `${c.heart_rate} bpm` : "not entered"}</td>
                              {showShock ? (
                                <td className="!px-1.5">
                                  {si ? (
                                    <>
                                      <span className="text-[1.2rem] font-bold">{si.value.toFixed(2)}</span>
                                      <div className="text-[0.78rem] text-muted">
                                        {si.urgency === "now" ? `at or above ${RULES.shock_index.urgent.value.toFixed(1)}` : si.urgency === "same_day" ? `at or above ${RULES.shock_index.flag.value}` : `below ${RULES.shock_index.flag.value}`}
                                      </div>
                                    </>
                                  ) : (
                                    <span className="text-muted">n/a</span>
                                  )}
                                </td>
                              ) : null}
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {liveCuffs ? <p className="mt-1 text-[0.8rem] text-muted">Entered live with the wait skipped, so both readings carry the same demo-clock time.</p> : null}
                  <BpScale cuffs={cuffs} />
                  {verdict ? (
                    <p className="mt-2 text-[0.92rem] text-ink-2" data-testid="cuff-verdict">
                      <strong>Reading of the rule:</strong> {verdict.text}.{verdict.criterion ? <span className="text-muted"> {criterionLabel(verdict.criterion)}: {verdict.criterion}.</span> : null}
                    </p>
                  ) : null}
                  {showShock ? (
                    <p className="mt-1 text-[0.8rem] text-muted">
                      Shock index = heart rate ÷ systolic pressure. {RULES.shock_index.flag.value} or more is flagged; {RULES.shock_index.urgent.value.toFixed(1)} or more is urgent.
                    </p>
                  ) : null}
                </>
              ) : (
                <div className="mt-1 rounded-lg border border-dashed border-hairline-strong p-3 text-[0.92rem] text-muted">
                  No cuff reading yet. Her phone is asking for two readings, a few minutes apart.
                  <BpScale cuffs={[]} />
                </div>
              )}
            </div>
          ) : null}
          {hasLive ? (
            <button type="button" className="btn btn-sm self-start" onClick={onResetLive}>
              Clear what was entered live and return to the script
            </button>
          ) : null}
        </div>
      )}
    </section>
  );
}

/** Systolic and diastolic number lines with the routing thresholds drawn. */
function BpScale({ cuffs }: { cuffs: CuffResponse[] }) {
  const bp = RULES.blood_pressure;
  const rows = [
    { label: "Systolic", lo: 70, hi: 190, marks: [{ v: bp.low.systolic, text: `under ${bp.low.systolic}: call now` }, { v: bp.same_day.systolic, text: `${bp.same_day.systolic}: same day` }, { v: bp.urgent.systolic, text: `${bp.urgent.systolic}: call now` }], values: cuffs.map((c) => c.systolic) },
    { label: "Diastolic", lo: 40, hi: 130, marks: [{ v: bp.same_day.diastolic, text: `${bp.same_day.diastolic}: same day` }, { v: bp.urgent.diastolic, text: `${bp.urgent.diastolic}: call now` }], values: cuffs.map((c) => c.diastolic) },
  ];
  const W = 420;
  const padL = 66;
  const padR = 26;
  return (
    <svg viewBox={`0 0 ${W} 132`} className="mt-2 block w-full max-w-[520px]" role="img" aria-label="Cuff readings against the blood pressure thresholds">
      {rows.map((r, ri) => {
        const y = 40 + ri * 62;
        const sx = (v: number) => padL + ((Math.max(r.lo, Math.min(r.hi, v)) - r.lo) / (r.hi - r.lo)) * (W - padL - padR);
        return (
          <g key={r.label}>
            <text x={0} y={y + 4} fontSize="13" fontWeight={700} fill="#14211e">
              {r.label}
            </text>
            <line x1={padL} x2={W - padR} y1={y} y2={y} stroke="#b9c3bf" strokeWidth={5} strokeLinecap="round" />
            {r.marks.map((m, mi) => (
              <g key={m.v}>
                <line x1={sx(m.v)} x2={sx(m.v)} y1={y - 13} y2={y + 9} stroke="#14211e" strokeWidth={1.6} strokeDasharray="3 3" />
                <text x={sx(m.v)} y={y - 18} fontSize="13" textAnchor={mi === r.marks.length - 1 ? "start" : mi === 0 && r.marks.length > 2 ? "middle" : "end"} dx={mi === r.marks.length - 1 ? -8 : mi === 0 && r.marks.length > 2 ? 0 : 8} fill="#55635f">
                  {m.text}
                </text>
              </g>
            ))}
            {r.values.map((v, i) => (
              <g key={i}>
                <circle cx={sx(v)} cy={y} r={10} fill="#14211e" stroke="#fff" strokeWidth={2} />
                <text x={sx(v)} y={y + 3.8} fontSize="13" fontWeight={700} textAnchor="middle" fill="#fff">
                  {i + 1}
                </text>
                <text
                  x={sx(v)}
                  y={y + 25}
                  fontSize="13"
                  fontWeight={700}
                  fill="#14211e"
                  textAnchor={r.values.some((o, k) => k !== i && Math.abs(sx(o) - sx(v)) < 22) ? (r.values.some((o, k) => k !== i && (o > v || (o === v && k > i)) && Math.abs(sx(o) - sx(v)) < 22) ? "end" : "start") : "middle"}
                >
                  {v}
                </text>
              </g>
            ))}
          </g>
        );
      })}
    </svg>
  );
}
