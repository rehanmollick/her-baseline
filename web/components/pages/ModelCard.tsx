"use client";

import { DataTag } from "@/components/ui/DataTag";
import { DocPage, Section } from "@/components/ui/DocPage";
import { fmtDateKey } from "@/lib/format";
import { useIndex, usePatient, usePulseModel, useSnippets } from "@/lib/hooks";
import type { BeatTemplate } from "@/lib/types";

const COMPARISON_LABEL: Record<string, string> = {
  waveform: "Pulse shape (the shipped model)",
  waveform_without_heart_rate: "Pulse shape without heart rate",
  demographics: "Age, sex, BMI and heart rate alone",
  age_only: "Age alone",
  waveform_plus_demographics: "Pulse shape plus demographics",
  waveform_gradient_boosting: "Pulse shape, gradient boosting",
};

function num(v: unknown, d = 2): string {
  return typeof v === "number" && Number.isFinite(v) ? v.toFixed(d) : "n/a";
}

function Roc({ points }: { points: { fpr: number; tpr: number }[] }) {
  const S = 280;
  const pad = 38;
  const sx = (v: number) => pad + v * (S - pad - 10);
  const sy = (v: number) => S - pad - v * (S - pad - 10);
  return (
    <svg viewBox={`0 0 ${S} ${S}`} className="block w-full max-w-[320px]" role="img" aria-label="ROC curve from out-of-fold predictions">
      <rect x={pad} y={10} width={S - pad - 10} height={S - pad - 10} fill="#f8faf9" stroke="#d9dfdc" />
      <line x1={sx(0)} y1={sy(0)} x2={sx(1)} y2={sy(1)} stroke="#b9c3bf" strokeDasharray="4 4" />
      <path d={points.map((p, i) => `${i ? "L" : "M"}${sx(p.fpr).toFixed(1)},${sy(p.tpr).toFixed(1)}`).join("")} fill="none" stroke="#0e5a54" strokeWidth={2.4} strokeLinejoin="round" />
      {[0, 0.5, 1].map((v) => (
        <g key={v}>
          <text x={sx(v)} y={S - pad + 15} fontSize="10.5" textAnchor="middle" fill="#55635f">
            {v}
          </text>
          <text x={pad - 6} y={sy(v) + 3.5} fontSize="10.5" textAnchor="end" fill="#55635f">
            {v}
          </text>
        </g>
      ))}
      <text x={(pad + S - 10) / 2} y={S - 5} fontSize="11" fontWeight={700} textAnchor="middle" fill="#14211e">
        False positive rate
      </text>
      <text transform={`translate(11 ${(S - pad) / 2 + 5}) rotate(-90)`} fontSize="11" fontWeight={700} textAnchor="middle" fill="#14211e">
        True positive rate
      </text>
      <text x={sx(0.62)} y={sy(0.5)} fontSize="10" fill="#55635f">
        chance
      </text>
    </svg>
  );
}

function Templates({ band, normal, hyper }: { band: BeatTemplate[]; normal?: BeatTemplate; hyper?: BeatTemplate }) {
  const W = 520;
  const H = 230;
  const pad = 14;
  const path = (pts: number[]) => pts.map((v, i) => `${i ? "L" : "M"}${(pad + (i / (pts.length - 1)) * (W - 2 * pad)).toFixed(1)},${(H - 26 - v * (H - 50)).toFixed(1)}`).join("");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full max-w-[620px]" role="img" aria-label="Average beat shapes: band nights against the PPG-BP training groups">
      <line x1={pad} x2={W - pad} y1={H - 26} y2={H - 26} stroke="#d9dfdc" />
      {band.map((b, i) => (
        <path key={i} d={path(b.points)} fill="none" stroke="#14211e" strokeOpacity={0.28} strokeWidth={1.3} />
      ))}
      {normal?.points ? <path d={path(normal.points)} fill="none" stroke="#0e5a54" strokeWidth={2.6} /> : null}
      {hyper?.points ? <path d={path(hyper.points)} fill="none" stroke="#0e5a54" strokeWidth={2.6} strokeDasharray="7 5" /> : null}
      <text x={pad} y={H - 8} fontSize="11" fill="#55635f">
        beat foot
      </text>
      <text x={W - pad} y={H - 8} fontSize="11" fill="#55635f" textAnchor="end">
        next beat foot
      </text>
    </svg>
  );
}

export function ModelCard() {
  const { data: m, error } = usePulseModel();
  const { data: snip } = useSnippets();
  if (error) {
    return (
      <DocPage eyebrow="Model card" title="Pulse-shape screen">
        <div className="card p-6 text-muted">The model card file has not been written yet. Train the pulse-shape model to create it.</div>
      </DocPage>
    );
  }
  const cv = m?.cv ?? {};
  const td = m?.training_data ?? {};
  const ba = m?.band_application ?? {};
  const comparisons: [string, Record<string, number>][] = Object.entries(cv.comparisons ?? {});
  const roc = Array.isArray(cv.roc_points) ? (cv.roc_points as { fpr: number; tpr: number }[]) : [];
  const nights: Record<string, unknown>[] = Array.isArray(ba.nights) ? ba.nights : [];
  const tpl = snip?.templates;
  const bandTemplates = Object.values(tpl?.band_nights ?? {}).filter((b) => Array.isArray(b.points));
  const limits: string[] = Array.isArray(m?.limits) ? m.limits : [];
  const demoFeatures: string[] = Array.isArray(cv.baseline_demographics_features) ? cv.baseline_demographics_features : [];

  // The reading, written from the numbers (the artifact's own sentence does not say that the gain
  // from adding the waveform sits inside the fold-to-fold spread).
  const both = cv.comparisons?.waveform_plus_demographics?.auc_mean;
  const demoAuc = cv.baseline_demographics_auc;
  const gain = typeof both === "number" && typeof demoAuc === "number" ? both - demoAuc : null;
  const sd = typeof cv.auc_sd === "number" ? cv.auc_sd : null;
  const reading: string | null =
    typeof cv.waveform_only_auc === "number"
      ? `Pulse shape alone gives AUC ${num(cv.waveform_only_auc)} (sd ${num(cv.auc_sd)} across folds), about the same as ${
          demoFeatures.length ? demoFeatures.join(", ") : "demographics"
        } alone (${num(demoAuc)}).${
          gain !== null
            ? ` Adding the waveform to demographics gives ${num(both)}, a difference of ${gain >= 0 ? "+" : "\u2212"}${Math.abs(gain).toFixed(2)}${
                sd !== null ? (Math.abs(gain) <= sd + 0.005 ? `, which is within the fold-to-fold spread (sd ${num(sd)}): not a demonstrated gain` : `, against a fold-to-fold spread of sd ${num(sd)}`) : ""
              }.`
            : ""
        } Fold-to-fold spread is large at this sample size.`
      : (cv.reading ?? null);

  return (
    <DocPage wide eyebrow="Model card" title="Pulse-shape screen" lead={m?.purpose ?? "Loading the model card…"}>
      <section className="card border-l-[6px] border-l-ink p-4 sm:p-6" data-testid="honest-result">
        <div className="eyebrow">The honest result</div>
        <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-3">
          <Big n={num(cv.waveform_only_auc)} label="AUC, pulse shape alone" sub={`cross-validated, sd ${num(cv.auc_sd)} across folds (range ${num(cv.auc_min)} to ${num(cv.auc_max)})`} />
          <Big n={num(cv.baseline_demographics_auc)} label={`AUC, ${demoFeatures.length ? demoFeatures.join(", ") : "demographics"} alone`} sub="no waveform at all. The pulse shape does no better than this" />
          <Big
            n={typeof ba.n_ood_nights === "number" ? `${ba.n_ood_nights} of ${ba.n_nights}` : "n/a"}
            label="real band nights where the screen abstained"
            sub="wrist pulse during sleep is outside the training data"
          />
        </div>
        {reading ? (
          <p className="tnum mt-4 max-w-[90ch] text-[1.05rem]" data-testid="honest-reading">
            {reading}
          </p>
        ) : null}
        {cv.probability_note ? <p className="mt-2 max-w-[90ch] text-[0.92rem] text-muted">{cv.probability_note}</p> : null}
        <p className="mt-2 max-w-[90ch] text-[0.92rem] text-muted">
          So the app does not use this classifier&apos;s probability on the wrist. It keeps the direction the classifier
          learned and applies it to change against her own pulse-shape baseline (personal drift, below). Either way the
          screen can only suggest a cuff reading. On simulated patients the drift is simulated and labeled as such.
        </p>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_360px]">
        <section className="card p-4 sm:p-6">
          <h2 className="section-title">Cross-validation</h2>
          <p className="mt-1 text-[0.92rem] text-muted">{cv.scheme}</p>
          <div className="mt-3 overflow-x-auto">
            <table className="table-hb tnum min-w-[560px]">
              <thead>
                <tr>
                  <th>Inputs</th>
                  <th>AUC</th>
                  <th>sd</th>
                  <th>Range</th>
                  <th>Sensitivity</th>
                  <th>Specificity</th>
                </tr>
              </thead>
              <tbody>
                {comparisons.map(([k, v]) => (
                  <tr key={k} className={k === "waveform" ? "bg-accent-soft" : ""}>
                    <td className={k === "waveform" ? "font-bold" : ""}>{COMPARISON_LABEL[k] ?? k.replaceAll("_", " ")}</td>
                    <td className="text-[1.05rem] font-bold">{num(v.auc_mean)}</td>
                    <td>{num(v.auc_sd)}</td>
                    <td>
                      {num(v.auc_min)} to {num(v.auc_max)}
                    </td>
                    <td>{num(v.sensitivity)}</td>
                    <td>{num(v.specificity)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="tnum mt-3 text-[0.88rem] text-muted">
            Threshold {num(cv.threshold, 1)}: {cv.threshold_rule}.
            {cv.without_prehypertension?.waveform
              ? ` With prehypertension dropped (${cv.without_prehypertension.n_positive} positive, ${cv.without_prehypertension.n_negative} negative): pulse shape AUC ${num(cv.without_prehypertension.waveform.auc_mean)}, demographics ${num(cv.without_prehypertension.demographics?.auc_mean)}.`
              : ""}
          </p>
        </section>
        <section className="card p-4 sm:p-6">
          <h2 className="section-title">ROC, out of fold</h2>
          <div className="mt-3">{roc.length > 1 ? <Roc points={roc} /> : <p className="text-muted">No ROC points in the file.</p>}</div>
          <p className="tnum mt-2 text-[0.84rem] text-muted">Pooled out-of-fold AUC {num(cv.auc_pooled_out_of_fold)}.</p>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Section title="Training data" sub={td.citation}>
          <ul className="tnum">
            <li>{td.description}</li>
            <li>
              {td.n_subjects} subjects; {td.n_segments_used} of {td.n_segments_available} segments used; {td.n_beats_used} beats.
            </li>
            <li>
              {td.n_positive} positive, {td.n_negative} negative.{" "}
              {td.class_counts ? Object.entries(td.class_counts as Record<string, number>).map(([k, v]) => `${k.replaceAll("_", " ")} ${v}`).join(", ") + "." : ""}
            </li>
            <li>{td.label_definition}</li>
          </ul>
        </Section>
        <Section title="Model" sub={m?.model?.kind}>
          <ul className="tnum">
            <li>Inputs: {m?.model?.inputs}.</li>
            <li>
              Regularisation C {m?.model?.regularisation_C}, class weight {m?.model?.class_weight}. Model hash {m?.model_hash}, version {m?.version}.
            </li>
            <li>
              Out-of-distribution guard: {m?.ood_guard?.rule}. It flags {num((m?.ood_guard?.training_flagged_rate ?? NaN) * 100, 1)}% of the training rows.
            </li>
          </ul>
        </Section>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Section title="Preprocessing">
          <ol className="!list-decimal pl-5">
            {(Array.isArray(m?.preprocessing) ? (m.preprocessing as string[]) : []).map((s, i) => (
              <li key={i} className="text-[0.93rem]">
                {s}
              </li>
            ))}
          </ol>
        </Section>
        <section className="card p-4 sm:p-6">
          <h2 className="section-title">Features</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="table-hb tnum">
              <thead>
                <tr>
                  <th>Feature</th>
                  <th>What it is</th>
                  <th>Coefficient</th>
                </tr>
              </thead>
              <tbody>
                {(Array.isArray(m?.features) ? (m.features as { name: string; description: string; coefficient: number }[]) : []).map((f) => (
                  <tr key={f.name}>
                    <td className="font-mono text-[0.84rem] font-bold">{f.name}</td>
                    <td className="text-[0.9rem]">{f.description}</td>
                    <td>{num(f.coefficient, 4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="card p-4 sm:p-6" data-testid="band-application">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 className="section-title">Applied to the Sensor Bio band</h2>
          <DataTag tag="Real band data" size="sm" />
        </div>
        {ba.summary ? <p className="mt-2 max-w-[100ch] text-[1rem]">{ba.summary}</p> : null}
        <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_minmax(0,620px)]">
          <div className="overflow-x-auto">
            <table className="table-hb tnum min-w-[520px]">
              <thead>
                <tr>
                  <th>Night</th>
                  <th>Clean beats</th>
                  <th>Raw probability</th>
                  <th>Furthest feature</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {nights.map((n) => (
                  <tr key={String(n.date)}>
                    <td>{fmtDateKey(String(n.date))}</td>
                    <td>{String(n.n_clean_beats ?? "n/a")}</td>
                    <td>{num(n.probability)}</td>
                    <td className="font-mono text-[0.82rem]">{String(n.furthest_feature ?? "")}</td>
                    <td className="font-bold">{n.abstained ? "Abstained" : n.positive ? "Suggests a cuff check" : "No flag"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div>
            {bandTemplates.length ? (
              <>
                <Templates band={bandTemplates} normal={tpl?.ppg_bp_normal} hyper={tpl?.ppg_bp_hypertension} />
                <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[0.82rem] text-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-[2px] w-6 bg-ink opacity-40" /> band, one line per night (wrist, {String(ba.channel ?? "")})
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-[3px] w-6 bg-accent" /> PPG-BP normal ({tpl?.ppg_bp_normal?.n_subjects} subjects)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-0 w-6 border-t-[3px] border-dashed border-accent" /> PPG-BP hypertension ({tpl?.ppg_bp_hypertension?.n_subjects} subjects)
                  </span>
                </div>
                <p className="mt-2 text-[0.84rem] text-muted">
                  {tpl?.note} The wrist beats are a visibly different shape from the fingertip beats the model learned from, which is why the screen abstains.
                </p>
              </>
            ) : (
              <p className="text-muted">Beat templates are not available yet.</p>
            )}
          </div>
        </div>
        <p className="mt-4 text-[0.86rem] text-muted" data-testid="r-ratio-note">
          Red/infrared ratio R: uncalibrated. R = (AC/DC of red) / (AC/DC of infrared) in still bursts with a clean infrared pulse. The
          app reports R as itself, not as a percentage and not as an index: lower R goes with higher oxygen, and only night-to-night
          change in the same person means anything.
        </p>
      </section>

      <DriftSection />

      <Section title="Limits">
        <ul>
          {limits.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      </Section>
    </DocPage>
  );
}

function Big({ n, label, sub }: { n: string; label: string; sub: string }) {
  return (
    <div>
      <div className="tnum font-title text-[3.2rem] font-medium leading-none">{n}</div>
      <div className="mt-2 text-[1rem] font-bold leading-tight">{label}</div>
      <div className="tnum mt-0.5 text-[0.86rem] leading-snug text-muted">{sub}</div>
    </div>
  );
}


const DRIFT_FEATURE_LABEL: Record<string, string> = {
  rise_time_s: "rise time",
  rise_frac: "rise time, share of beat",
  area_ratio: "area before the peak",
  refl_index: "reflected wave height",
  dia_delay_s: "delay to reflected wave",
  apg_b_a: "second-derivative b/a",
  apg_d_a: "second-derivative d/a",
};

/** Personal pulse-shape drift on the real wearer: what the app actually uses on wrist data. */
function DriftSection() {
  const { data: idx } = useIndex();
  const { data: p } = usePatient("R-01");
  const thr = idx?.pulse_threshold ?? 2;
  const nights = (p?.nights ?? []).filter((n) => n.pulse_drift !== null && n.pulse_drift !== undefined);
  const positives = nights.filter((n) => n.pulse_screen_positive);
  const { data: model } = usePulseModel();
  // Prospective: each night against EARLIER nights only, which is all a live system has.
  const pro = nights.map((n, i) => ({ i, n, p: n.pulse_drift_detail?.prospective ?? null })).filter((x) => x.p && typeof x.p.drift === "number") as {
    i: number;
    n: (typeof nights)[number];
    p: { drift: number; positive: boolean; n_baseline_nights: number };
  }[];
  const proPositives = pro.filter((x) => x.p.positive);
  const sameNights = proPositives.length === positives.length && proPositives.every((x) => positives.some((n) => n.date === x.n.date));
  const C: unknown = model?.model?.regularisation_C;
  const coefs = (Array.isArray(model?.features) ? (model.features as { coefficient?: number }[]) : [])
    .map((f) => Math.abs(f.coefficient ?? NaN))
    .filter((v) => Number.isFinite(v));
  const W = 640;
  const H = 210;
  const padL = 40;
  const padR = 12;
  const padT = 14;
  const padB = 30;
  const vals = [...nights.map((n) => n.pulse_drift as number), ...pro.map((x) => x.p.drift)];
  const lo = Math.min(-3, ...vals) - 0.3;
  const hi = Math.max(3, ...vals) + 0.3;
  const x = (i: number) => padL + (nights.length > 1 ? (i / (nights.length - 1)) * (W - padL - padR) : 0);
  const y = (v: number) => padT + ((hi - v) / (hi - lo)) * (H - padT - padB);
  return (
    <section className="card p-4 sm:p-6" data-testid="drift-section">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className="section-title">Personal pulse-shape drift: what the app uses on the wrist</h2>
        <DataTag tag="Real band data" />
      </div>
      <p className="mt-2 max-w-[90ch]">
        A sleeping wrist pulse does not look like a seated fingertip pulse, so an absolute classifier abstains. Drift asks a
        question that survives the change of sensor site: how far has tonight&apos;s pulse shape moved from this
        person&apos;s own baseline, along the direction that separated hypertensive from normal subjects in PPG-BP? Each
        stable beat feature is scored against her own nights, weighted by the trained coefficient, and combined into one
        number that behaves like a z-score. A night at <span className="tnum">+{thr.toFixed(1)}</span> or more is positive. One
        positive night is only watched; two within four nights ask for a cuff reading.
      </p>
      {nights.length ? (
        <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Pulse-shape drift per night for the team wearer">
              <line x1={padL} x2={W - padR} y1={y(0)} y2={y(0)} stroke="var(--color-hairline-strong, #b9c2be)" />
              <line x1={padL} x2={W - padR} y1={y(thr)} y2={y(thr)} stroke="var(--color-muted, #55635f)" strokeDasharray="5 4" />
              <text x={W - padR} y={y(thr) - 5} textAnchor="end" fontSize="12" fill="var(--color-muted, #55635f)">
                positive at +{thr.toFixed(1)}
              </text>
              {[lo + 0.3, 0, hi - 0.3].map((v) => (
                <text key={v} x={padL - 6} y={y(v) + 4} textAnchor="end" fontSize="12" fill="var(--color-muted, #55635f)">
                  {v > 0 ? "+" : ""}
                  {v.toFixed(0)}
                </text>
              ))}
              <polyline fill="none" stroke="var(--color-ink, #14211e)" strokeWidth="1.6" points={nights.map((n, i) => `${x(i)},${y(n.pulse_drift as number)}`).join(" ")} />
              {pro.length ? (
                <g data-testid="drift-prospective">
                  <polyline fill="none" stroke="var(--color-accent, #0e5a54)" strokeWidth="2" strokeDasharray="6 4" points={pro.map((d) => `${x(d.i)},${y(d.p.drift)}`).join(" ")} />
                  {pro.map((d) => (
                    <rect
                      key={d.n.date}
                      x={x(d.i) - (d.p.positive ? 5 : 3.5)}
                      y={y(d.p.drift) - (d.p.positive ? 5 : 3.5)}
                      width={d.p.positive ? 10 : 7}
                      height={d.p.positive ? 10 : 7}
                      transform={`rotate(45 ${x(d.i)} ${y(d.p.drift)})`}
                      fill={d.p.positive ? "var(--color-accent, #0e5a54)" : "#fff"}
                      stroke="var(--color-accent, #0e5a54)"
                      strokeWidth="1.6"
                    >
                      <title>{`${d.n.date}: earlier nights only ${d.p.drift} (${d.p.n_baseline_nights} baseline nights)`}</title>
                    </rect>
                  ))}
                </g>
              ) : null}
              {nights.map((n, i) => (
                <g key={n.date}>
                  <circle cx={x(i)} cy={y(n.pulse_drift as number)} r={n.pulse_screen_positive ? 5.5 : 3.5} fill={n.pulse_screen_positive ? "var(--color-ink, #14211e)" : "#fff"} stroke="var(--color-ink, #14211e)" strokeWidth="1.6" />
                  {i % 2 === 0 || n.pulse_screen_positive ? (
                    <text x={x(i)} y={H - 10} textAnchor={i === nights.length - 1 ? "end" : i === 0 ? "start" : "middle"} fontSize="12" fill="var(--color-muted, #55635f)">
                      {fmtDateKey(n.date)}
                    </text>
                  ) : null}
                </g>
              ))}
            </svg>
            <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-[0.86rem]">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-[2px] w-6 bg-ink" /> Hindsight: leave-one-out over all other nights
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-0 w-6 border-t-2 border-dashed border-accent" /> Prospective: earlier nights only
                {pro.length ? `, from night ${pro[0].i + 1}` : ""}
              </span>
            </div>
            <p className="mt-1 text-[0.86rem] text-muted">
              Team wearer, {nights.length} nights of raw infrared PPG. Filled marker: positive night. The hindsight line scores each night
              against nights that came after it too, which a live system cannot do; the prospective line is what the product would
              have computed that morning{pro.length ? `, starting once ${pro[0].p.n_baseline_nights} earlier nights exist` : ""}.
            </p>
          </div>
          <div>
            <p className="tnum max-w-[62ch]" data-testid="drift-counts">
              <strong>
                Hindsight: {positives.length} of {nights.length} nights positive
              </strong>
              {positives.length ? ` (${positives.map((n) => fmtDateKey(n.date)).join(", ")})` : ""}.{" "}
              {pro.length ? (
                <>
                  <strong>
                    Prospective, earlier nights only: {proPositives.length} of {pro.length} nights positive
                  </strong>
                  {proPositives.length ? ` (${proPositives.map((d) => `${fmtDateKey(d.n.date)}, drift ${d.p.drift > 0 ? "+" : ""}${d.p.drift.toFixed(1)}`).join("; ")})` : ""}
                  {`; the first ${nights.length - pro.length} nights have too few earlier nights to score. `}
                  {sameNights && positives.length ? "Both ways point at the same night." : "The two ways do not point at the same nights."}
                </>
              ) : (
                "No prospective values are in the file yet."
              )}
            </p>
            {positives.some((n) => n.date === "2026-11-26") ? (
              <p className="mt-2 max-w-[62ch]">
                Nov 26 is the night after a few drinks, the same night the engine graded a mild watch from heart rate and HRV.{" "}
                <strong>One night, one person: an anecdote, not evidence that drift tracks blood pressure.</strong> With a
                threshold of +{thr.toFixed(1)} and this few nights, one positive night is also what chance alone could give. One positive
                night is never acted on, and this one cleared.
              </p>
            ) : null}
            {typeof C === "number" ? (
              <p className="tnum mt-2 max-w-[62ch] text-[0.92rem] text-muted" data-testid="drift-direction-note">
                About &ldquo;the direction the classifier learned&rdquo;: with regularisation C = {C}
                {coefs.length ? ` the coefficients are tiny (${Math.min(...coefs)} to ${Math.max(...coefs)})` : " the coefficients are tiny"}, so the learned
                direction is close to a difference of class means between the hypertensive and normal groups, not a finely fitted boundary.
              </p>
            ) : null}
            {positives[0]?.pulse_drift_detail ? (
              <div className="mt-3 overflow-x-auto">
                <table className="table-hb tnum min-w-[380px]">
                  <thead>
                    <tr>
                      <th>Feature, {fmtDateKey(positives[0].date)}</th>
                      <th>That night</th>
                      <th>Her usual</th>
                      <th>z</th>
                    </tr>
                  </thead>
                  <tbody>
                    {positives[0].pulse_drift_detail.features.map((f) => (
                      <tr key={f.feature}>
                        <td>{DRIFT_FEATURE_LABEL[f.feature] ?? f.feature}</td>
                        <td>{f.value.toFixed(3)}</td>
                        <td>{f.usual.toFixed(3)}</td>
                        <td>
                          {f.z > 0 ? "+" : ""}
                          {f.z.toFixed(1)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            <p className="mt-3 text-[0.9rem] text-muted">
              Limits: the direction comes from fingertip data and has not been validated on the wrist or against cuff readings
              in this person. Rise time as a share of the beat moves with heart rate, so part of a drift can be a heart rate
              effect. {nights.length} nights is a small baseline, so a night can sit several spreads from it without meaning much. The 50% pulse width is left out because on the wrist it flips
              between two values depending on where the reflected wave sits.
            </p>
          </div>
        </div>
      ) : (
        <p className="mt-3 text-muted">No raw-PPG nights in the artifacts.</p>
      )}
    </section>
  );
}
