"use client";

// The engine's work behind a flag, with its real numbers: each signal's value against her baseline,
// the deviation, which rule fired, how many body systems agreed, and the confidence. For a flag her
// answers raised, the clinical rule and what she reported.

import { nightLabel } from "@/components/app/common";
import { RULES } from "@/lib/rules";
import { ENGINE_Z_MILD, ENGINE_Z_STRONG } from "@/lib/config";
import type { CheckinView, FlagView } from "@/lib/client/types";
import type { Night } from "@/lib/types";

// clinical precision: whole beats, breaths to a tenth, temperature to a tenth
const DIGITS: Record<string, number> = { hr: 0, hrv: 0, resp: 1, temp: 1, spo2: 0 };
const fix = (key: string, v: number) => (typeof v === "number" ? v.toFixed(DIGITS[key] ?? 1) : v);

const SYS: Record<string, string> = { hr: "heart", hrv: "heart", resp: "breathing", temp: "temperature", spo2: "oxygen" };

export function Why({ flag, night, checkin, threshold, routing }: { flag: FlagView; night: Night | null; checkin: CheckinView | null; threshold?: number; routing?: Record<string, unknown> | null }) {
  const r = night?.result;
  const strongSystems = new Set((r?.signals ?? []).filter((s) => s.z >= 1.5).map((s) => SYS[s.key] ?? s.key));
  const anySystems = new Set((r?.signals ?? []).filter((s) => s.z >= ENGINE_Z_MILD).map((s) => SYS[s.key] ?? s.key));
  if (night?.pulse_screen_positive) {
    strongSystems.add("pulse shape");
    anySystems.add("pulse shape");
  }
  const spec = checkin ? RULES.checkins[checkin.kind as keyof typeof RULES.checkins] : null;
  const yes = spec && checkin?.answers ? spec.questions.filter((q) => checkin.answers![q.id]) : [];
  const no = spec && checkin?.answers ? spec.questions.filter((q) => checkin.answers![q.id] === false) : [];
  return (
    <div className="space-y-4 text-[0.88rem]" data-testid="why-panel">
      {checkin && (checkin.answers || checkin.readings.length) ? (
        <div className="rounded-xl bg-[#fcedf6] px-4 py-3" data-testid="why-answers">
          <div className="font-semibold">What she reported</div>
          <ul className="mt-1.5 space-y-0.5 text-ink-2">
            {yes.map((q) => (
              <li key={q.id}>Yes: {q.text}</li>
            ))}
            {checkin.answers && !yes.length ? <li>No to every question{checkin.quick === "rough_night" ? " (one tap: rough night, she's fine)" : ""}</li> : null}
            {yes.length && no.length ? (
              <li className="text-[0.82rem] text-muted" data-testid="why-no">
                No: {no.map((q) => q.text.replace(/\?$/, "")).join(" · ")}
              </li>
            ) : null}
            {checkin.readings.map((x, i) => (
              <li key={i} className="tnum">
                Cuff {x.systolic}/{x.diastolic}
              </li>
            ))}
            {checkin.temperatureC ? (
              <li className="tnum">
                Thermometer {checkin.temperatureC.toFixed(1)} °C ({((checkin.temperatureC * 9) / 5 + 32).toFixed(1)} °F)
              </li>
            ) : null}
          </ul>
          {checkin.outcome?.route ? (
            <p className="mt-2">
              <span className="text-muted">Rule outcome: </span>
              {checkin.outcome.route}
            </p>
          ) : null}
          {checkin.outcome?.criterion ? <p className="mt-0.5 text-[0.8rem] text-muted">{checkin.outcome.criterion}</p> : null}
        </div>
      ) : null}
      {r ? (
        <div>
          <div className="mb-1 text-[0.72rem] font-semibold uppercase tracking-[0.06em] text-muted">What the band saw</div>
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-semibold">{night ? nightLabel(night.date) : ""} · {r.headline}</span>
            <span className="tnum text-muted">score {r.score} · grade {r.grade} · level {r.level}</span>
          </div>
          {/* on a phone: one stacked row per signal */}
          <ul className="tnum divide-y divide-[#5d2d4c]/[0.05] sm:hidden" data-testid="why-list">
            {r.signals.map((s) => (
              <li key={s.key} className="py-2">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-medium">{s.label}</span>
                  <span style={{ color: s.z >= ENGINE_Z_STRONG ? "#a53b43" : s.z >= ENGINE_Z_MILD ? "#74490f" : undefined }}>
                    {Math.abs(s.z).toFixed(1)} σ {s.value >= s.baseline_median ? "above" : "below"}
                  </span>
                </div>
                <div className="text-[0.82rem] text-ink-2">
                  {fix(s.key, s.value)} {s.unit.replace("breaths/min", "/min")} · usual {fix(s.key, s.usual_low)}–{fix(s.key, s.usual_high)}
                </div>
              </li>
            ))}
            {night?.pulse_drift !== undefined && night?.pulse_drift !== null ? (
              <li className="py-2">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-medium">Pulse shape (raw PPG)</span>
                  <span style={{ color: night.pulse_screen_positive ? "#a53b43" : undefined }}>
                    {night.pulse_screen_positive ? "past" : "under"} {threshold ?? 2}
                  </span>
                </div>
                <div className="text-[0.82rem] text-ink-2">drift {night.pulse_drift.toFixed(2)} against her own beats</div>
              </li>
            ) : null}
          </ul>
          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full min-w-[520px] text-left" data-testid="why-table">
              <thead className="text-[0.72rem] uppercase tracking-[0.05em] text-muted">
                <tr>
                  <th className="py-1.5 pr-3 font-semibold">Signal</th>
                  <th className="py-1.5 pr-3 font-semibold">Last night</th>
                  <th className="py-1.5 pr-3 font-semibold">Her baseline</th>
                  <th className="py-1.5 pr-3 font-semibold">Off her usual</th>
                  <th className="py-1.5 font-semibold">Counts as</th>
                </tr>
              </thead>
              <tbody className="tnum divide-y divide-[#5d2d4c]/[0.05]">
                {r.signals.map((s) => {
                  const b = r.baseline?.[s.key];
                  const counts = s.z >= ENGINE_Z_STRONG ? "clearly off" : s.z >= ENGINE_Z_MILD ? "slightly off" : s.z <= -ENGINE_Z_MILD ? "better than usual" : "usual";
                  return (
                    <tr key={s.key} data-signal={s.key}>
                      <td className="py-1.5 pr-3 font-medium">{s.label}</td>
                      <td className="py-1.5 pr-3">
                        {fix(s.key, s.value)} {s.unit.replace("breaths/min", "/min")}
                      </td>
                      <td className="py-1.5 pr-3 text-ink-2">
                        {fix(s.key, s.baseline_median)} ({fix(s.key, s.usual_low)}–{fix(s.key, s.usual_high)}){b ? <span className="text-muted"> · {b.n} nights</span> : null}
                      </td>
                      <td className="py-1.5 pr-3" style={{ color: s.z >= ENGINE_Z_STRONG ? "#a53b43" : s.z >= ENGINE_Z_MILD ? "#74490f" : undefined }}>
                        {/* z is scored in the direction that matters (lower HRV and oxygen count as off); say which way it went */}
                        {Math.abs(s.z).toFixed(1)} σ {s.value >= s.baseline_median ? "above" : "below"}
                      </td>
                      <td className="py-1.5 text-ink-2">{counts}</td>
                    </tr>
                  );
                })}
                {night?.pulse_drift !== undefined && night?.pulse_drift !== null ? (
                  <tr data-signal="pulse">
                    <td className="py-1.5 pr-3 font-medium">Pulse shape (raw PPG)</td>
                    <td className="py-1.5 pr-3">drift {night.pulse_drift.toFixed(2)}</td>
                    <td className="py-1.5 pr-3 text-ink-2">her own earlier nights’ beats</td>
                    <td className="py-1.5 pr-3" style={{ color: night.pulse_screen_positive ? "#a53b43" : undefined }}>
                      {night.pulse_screen_positive ? "past" : "under"} {threshold ?? 2}
                    </td>
                    <td className="py-1.5 text-ink-2">{night.pulse_screen_positive ? "drifted" : "usual"}</td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
          <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2">
            <div>
              <dt className="inline text-muted">Rule: </dt>
              <dd className="inline" data-testid="why-rule">
                {r.pattern && r.level >= 1 && !["mild", "strong"].includes(r.grade) && r.pattern_evidence?.length ? `pattern rule (${r.pattern.replace("_", " ")}): ${r.pattern_evidence.join("; ")}` : r.rule}
              </dd>
            </div>
            <div>
              <dt className="inline text-muted">Systems agreeing: </dt>
              <dd className="inline tnum" data-testid="why-systems">
                {strongSystems.size} clearly, {anySystems.size} in all ({[...anySystems].join(", ") || "none"})
              </dd>
            </div>
            <div>
              <dt className="inline text-muted">Confidence: </dt>
              <dd className="inline tnum" data-testid="why-confidence">
                {r.confidence.label} ({r.confidence.value.toFixed(2)}){r.confidence.reasons.length ? `: ${r.confidence.reasons.join(", ")}` : ""}
              </dd>
            </div>
            <div>
              <dt className="inline text-muted">Baseline: </dt>
              <dd className="inline">{r.baseline_mode === "causal" ? "earlier nights only (live)" : "her other nights (history)"}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="inline text-muted">Level: </dt>
              <dd className="inline">{r.level_reason}</dd>
            </div>
          </dl>
        </div>
      ) : null}
      {routing && !checkin ? (
        <div className="rounded-xl bg-[#fcedf6] px-4 py-3" data-testid="why-routing">
          <div className="font-semibold">{routing.self_logged ? "Readings she logged on her own" : "Rule outcome"}</div>
          <ul className="tnum mt-1.5 space-y-0.5 text-ink-2">
            {((routing.readings as { systolic: number; diastolic: number }[] | undefined) ?? []).map((x, i) => (
              <li key={i}>
                Cuff {x.systolic}/{x.diastolic}
              </li>
            ))}
            {routing.heart_rate ? <li>Pulse {String(routing.heart_rate)} bpm</li> : null}
          </ul>
          <p className="mt-2">
            <span className="text-muted">Rule outcome: </span>
            {String(routing.route ?? "")}
            {routing.escalated ? " (escalated an open flag)" : ""}
          </p>
          {routing.criterion ? <p className="mt-0.5 text-[0.8rem] text-muted">{String(routing.criterion)}</p> : null}
        </div>
      ) : null}
      {!r && !checkin && !routing ? <p className="text-muted">{flag.reason}</p> : null}
    </div>
  );
}
