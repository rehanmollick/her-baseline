import type { Metadata } from "next";
import Link from "next/link";
import { DocPage, Section } from "@/components/ui/DocPage";
import { WardGaps } from "@/components/pages/WardGaps";
import { LevelChip } from "@/components/ui/LevelChip";
import { PRODUCT_NAME } from "@/lib/config";
import { CHECKIN_OVERDUE_BLEEDING_MS, CHECKIN_OVERDUE_MS, CHECKIN_OVERDUE_URGENT_MS } from "@/lib/derive";
import { RULES } from "@/lib/rules";

const LIMITS = RULES.band_limits;
const TEMP = RULES.temperature;
const H_GENERAL = CHECKIN_OVERDUE_MS / 3_600_000;
const H_URGENT = CHECKIN_OVERDUE_URGENT_MS / 3_600_000;
const MIN_BLEEDING = CHECKIN_OVERDUE_BLEEDING_MS / 60_000;

export const metadata: Metadata = { title: "How it works" };

function Arrow({ label }: { label: string }) {
  return (
    <div className="flex shrink-0 items-center justify-center gap-2 py-1 text-[0.82rem] font-bold text-muted lg:w-[6.5rem] lg:flex-col lg:py-0">
      <span className="lg:hidden" aria-hidden>
        ↓
      </span>
      <span className="max-w-[9rem] text-center leading-tight">{label}</span>
      <svg className="hidden lg:block" width="56" height="16" viewBox="0 0 56 16" aria-hidden>
        <path d="M2 8h46" stroke="#55635f" strokeWidth="2" strokeLinecap="round" />
        <path d="M44 3l6 5-6 5" fill="none" stroke="#55635f" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

function Layer({ n, title, children, picture }: { n: number; title: string; children: React.ReactNode; picture: React.ReactNode }) {
  return (
    <div className="card flex min-w-0 flex-1 basis-0 flex-col p-5">
      <div className="flex items-center gap-3">
        <span className="tnum flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent font-title text-[1.2rem] font-semibold text-white">{n}</span>
        <h2 className="section-title !text-[1.3rem]">{title}</h2>
      </div>
      <div className="my-4 rounded-xl border border-hairline bg-surface-2 p-3">{picture}</div>
      <div className="prose-hb text-[0.95rem]">{children}</div>
    </div>
  );
}

function BaselinePicture() {
  const pts = [22, 20, 24, 21, 23, 20, 22, 24, 21, 23, 22, 20, 23, 21];
  const x = (i: number) => 14 + i * 19;
  return (
    <svg viewBox="0 0 280 96" className="block w-full" role="img" aria-label="Nightly values sitting inside a personal baseline band">
      <rect x="8" y="34" width="264" height="26" rx="5" fill="#cfe3e0" />
      <path d={pts.map((p, i) => `${i ? "L" : "M"}${x(i)},${70 - p}`).join("")} fill="none" stroke="#14211e" strokeWidth="1.8" />
      {pts.map((p, i) => (
        <circle key={i} cx={x(i)} cy={70 - p} r="2.8" fill="#14211e" />
      ))}
      <text x="8" y="22" fontSize="11" fontWeight="700" fill="#55635f">
        HER USUAL RANGE, PER SIGNAL
      </text>
      <text x="8" y="86" fontSize="10.5" fill="#55635f">
        previous 14 nights · median and spread
      </text>
    </svg>
  );
}

function DeviationPicture() {
  const rows = [
    { label: "Heart rate", moved: true, dx: 46 },
    { label: "Skin temp", moved: true, dx: 52 },
    { label: "Breathing", moved: true, dx: 34 },
    { label: "HRV", moved: false, dx: 6 },
  ];
  return (
    <svg viewBox="0 0 280 96" className="block w-full" role="img" aria-label="Several signals outside the usual range on the same night">
      {rows.map((r, i) => {
        const y = 14 + i * 21;
        return (
          <g key={r.label}>
            <text x="8" y={y + 4} fontSize="11" fontWeight="700" fill="#14211e">
              {r.label}
            </text>
            <line x1="84" x2="272" y1={y} y2={y} stroke="#d9dfdc" strokeWidth="2" strokeLinecap="round" />
            <rect x="140" y={y - 6} width="44" height="12" rx="4" fill="#cfe3e0" />
            <circle cx={162 + r.dx} cy={y} r="5.5" fill={r.moved ? "#14211e" : "#fff"} stroke="#14211e" strokeWidth="2" />
          </g>
        );
      })}
    </svg>
  );
}

function LadderPicture() {
  return (
    <div className="flex flex-col gap-1.5">
      {[0, 1, 2, 3].map((lv) => (
        <div key={lv} className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
          <LevelChip level={lv} urgency={lv === 3 ? "same_day" : null} size="sm" showNumber />
          <span className="text-right text-[0.76rem] leading-tight text-muted">
            {lv === 0 ? "nobody is bothered" : lv === 1 ? "clinician only" : lv === 2 ? "her phone asks" : "both sides, urgency stated"}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function Page() {
  return (
    <DocPage
      wide
      eyebrow="How it works"
      title="Three layers, one question at a time"
      lead={`${PRODUCT_NAME} learns a new mother's own baseline from the band she already wears, notices when several signals drift from it together, asks her the right follow-up, and puts her in front of her care team before she feels sick enough to call.`}
    >
      <div className="card flex flex-wrap items-center gap-x-6 gap-y-2 p-4 sm:px-6">
        <div className="eyebrow !text-accent">From the Sensor Bio band, every night</div>
        <ul className="flex flex-wrap gap-2 text-[0.92rem]">
          {["Sleeping heart rate", "Heart rate variability", "Breathing rate", "Skin temperature", "Blood oxygen estimate", "Raw PPG at 50 Hz"].map((x) => (
            <li key={x} className="rounded-full border border-hairline-strong bg-surface-2 px-3 py-1">
              {x}
            </li>
          ))}
        </ul>
      </div>
      <div className="flex flex-col items-stretch gap-2 lg:flex-row">
        <Layer n={1} title="Her personal baseline" picture={<BaselinePicture />}>
          <p>
            For each signal, a rolling median and spread over her previous 14 nights (at least 5). Each new night is
            compared with <strong>her</strong> range, not a population chart.
          </p>
        </Layer>
        <Arrow label="how far, in which direction" />
        <Layer n={2} title="Multi-signal deviation and pattern" picture={<DeviationPicture />}>
          <p>
            A night counts only when at least two signals move clearly in the adverse direction, or three move
            moderately. <strong>One signal alone is ignored.</strong> Short or disturbed nights are stepped down one grade.
          </p>
          <p>Simple rules then name the pattern, which decides what to ask her.</p>
        </Layer>
        <Arrow label="sustained or rising" />
        <Layer n={3} title="Staged escalation" picture={<LadderPicture />}>
          <p>
            Signals alone never go past a check-in. <strong>Contact care team</strong> comes only from what she
            reports: her answers, two cuff readings, or a hard clinical threshold.
          </p>
        </Layer>
      </div>
      <div className="card flex flex-wrap items-center gap-x-6 gap-y-2 p-4 sm:px-6">
        <div className="eyebrow !text-accent">To the care team, with the criterion</div>
        <p className="text-[0.95rem]">A ranked ward, the reason in real units, her answers and cuff readings, and the clinical criterion that routed her.</p>
      </div>

      <WardGaps />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 xl:grid-cols-3">
        <Section title="Patterns and what they ask">
          <ul>
            <li>
              <strong>Infection pattern.</strong> Warmer, faster heart rate, with lower variability or faster breathing,
              building over one to three days. Asks about breast, uterine and wound symptoms so the check-in separates
              sources.
            </li>
            <li>
              <strong>Hypertensive pattern.</strong> Her pulse shape, computed from raw PPG, drifts from her own
              pulse-shape baseline on two or more nights (personal pulse-shape drift; one night is only a watch). Asks
              for two cuff readings a few minutes apart, and about headache, vision and upper belly pain, which route the
              same day whatever the cuff shows.
            </li>
            <li>
              <strong>Blood loss pattern.</strong> Heart rate up within hours while pulse amplitude falls and
              temperature does not rise. Asks about bleeding and for a cuff reading; shock index is heart rate divided
              by systolic pressure.
            </li>
            <li>
              <strong>Heart strain trend.</strong> Resting heart rate and night breathing creeping up over a week or
              more. Asks about breathlessness lying down, swelling and sudden weight gain.
            </li>
          </ul>
        </Section>
        <Section title="Seven rules beside the baseline">
          <ul>
            <li>
              <strong>Absolute limits on one night.</strong>{" "}
              {LIMITS
                ? `A sleeping heart rate of ${LIMITS.sleeping_hr_bpm} bpm or a sleeping breathing rate of ${LIMITS.sleeping_resp_brpm} a minute sends a check-in on its own`
                : "A sleeping heart rate or breathing rate past a hard limit sends a check-in on its own"}
              , whatever her baseline and without waiting for a second night.
            </li>
            <li>
              <strong>One signal, three nights.</strong> A single signal on a single night is ignored. The same signal clearly off
              for three nights running becomes a watch for the clinician.
            </li>
            <li>
              <strong>Thermometer tiers.</strong>{" "}
              {TEMP
                ? `In the infection check-in a typed reading of ${TEMP.same_day_c.toFixed(1)} °C or more routes the same day, ${TEMP.now_c.toFixed(1)} °C or more routes now, and under ${TEMP.low_c.toFixed(1)} °C with a changed pattern routes now.`
                : "In the infection check-in a typed thermometer reading routes by tier."}
            </li>
            <li>
              <strong>Symptoms and readings together.</strong> A persistent headache, vision changes or upper belly pain routes the same
              day by itself, and so do two raised cuff readings. Together they route now, on the first raised reading.
            </li>
            <li>
              <strong>Unanswered check-ins.</strong> A check-in she has not answered is the care team&apos;s to chase after {H_GENERAL} hours,
              after {H_URGENT} hours when it asks for a cuff reading, and after {MIN_BLEEDING} minutes when it is the bleeding check. The ward counts it, shows since when, and
              records whether someone reached her or left a message.
            </li>
            <li>
              <strong>The trust rule on raw PPG.</strong> A burst is trusted when green, red and infrared agree on the heart rate and the
              pulse is large enough (at least 40% of her own median). An untrusted night gives no pulse-shape drift value and is kept out
              of the drift baselines. See <Link className="link" href="/sensor-bio">Sensor Bio</Link>.
            </li>
            <li>
              <strong>One tap: &ldquo;Rough night, I&apos;m fine&rdquo;.</strong> On a check-in she can answer in one tap. It routes like no to
              every question, and the clinician&apos;s row says she said so.
            </li>
          </ul>
        </Section>
        <Section title="What it never does">
          <ul>
            <li>It flags and routes. It never diagnoses. Copy reads “her patterns have changed”, not “she has”.</li>
            <li>It does not alert her on a watch. One odd night is the clinician&apos;s to see, not hers to worry about.</li>
            <li>It does not act on a single signal on a single night. See <Link className="link" href="/quiet">Quiet by design</Link>.</li>
            <li>
              It does not hide what is simulated. Every patient and every chart is tagged Real band data or Simulated.
            </li>
          </ul>
        </Section>
      </div>
    </DocPage>
  );
}
