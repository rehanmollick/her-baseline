"use client";

import { DataTag } from "@/components/ui/DataTag";
import { DocPage, Section } from "@/components/ui/DocPage";
import { fmtDateKey } from "@/lib/format";
import { usePulseModel, useSnippets } from "@/lib/hooks";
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
        {cv.reading ? <p className="mt-4 max-w-[90ch] text-[1.05rem]">{cv.reading}</p> : null}
        {cv.probability_note ? <p className="mt-2 max-w-[90ch] text-[0.92rem] text-muted">{cv.probability_note}</p> : null}
        <p className="mt-2 max-w-[90ch] text-[0.92rem] text-muted">
          In the app the screen can only suggest a cuff reading. On simulated patients its output is simulated and
          labeled as such; on real band data it abstains.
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
        {ba.relative_oxygen_index_note ? <p className="mt-4 text-[0.86rem] text-muted">Relative oxygen index: {ba.relative_oxygen_index_note}</p> : null}
      </section>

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
