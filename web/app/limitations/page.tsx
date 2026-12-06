import type { Metadata } from "next";
import Link from "next/link";
import { ConditionRunsPanel, FalseAlarmComparison } from "@/components/pages/EngineStatsPanel";
import { PulseDriftFact } from "@/components/pages/PulseDriftFact";
import { DocPage, Section } from "@/components/ui/DocPage";
import { CHECKIN_OVERDUE_BLEEDING_MS, CHECKIN_OVERDUE_MS, CHECKIN_OVERDUE_URGENT_MS } from "@/lib/derive";
import { RULES } from "@/lib/rules";

const LIMITS = RULES.band_limits;
const TEMP = RULES.temperature;
const H_GENERAL = CHECKIN_OVERDUE_MS / 3_600_000;
const H_URGENT = CHECKIN_OVERDUE_URGENT_MS / 3_600_000;
const MIN_BLEEDING = CHECKIN_OVERDUE_BLEEDING_MS / 60_000;

export const metadata: Metadata = { title: "Limitations" };

export default function Page() {
  return (
    <DocPage eyebrow="Limitations" title="What this demonstration does not show" lead="Built in a weekend on real band data and labeled simulations. It is not a medical device and has not been clinically validated.">
      <Section title="The people in the ward">
        <ul>
          <li>No one in this ward is a real postpartum patient. The simulated patients are written vignettes with an injected condition trajectory.</li>
          <li>The real bands are worn by hackathon volunteers. Their flags show how the engine behaves on real data; they say nothing about postpartum physiology.</li>
          <li>Simulation seeds were searched so that the healthy period stays quiet and scripted moments land on the scripted days. Each simulated patient page states its seed.</li>
          <li>The mother&apos;s answers and cuff readings for simulated patients are scripted, unless you enter them live in her phone view.</li>
        </ul>
      </Section>
      <Section title="Fragmented sleep is only partly handled">
        <ul>
          <li>New mothers sleep in short stretches. For real bands the engine pools every sleep session that ended on the same day into one night, weighted by time asleep, so heart rate, HRV, breathing and oxygen come from all of her sleep. Raw-signal features (pulse shape, skin temperature) still come from the longest session only.</li>
          <li>When that sleep is short the night is low confidence, and the engine steps it down one grade instead of silencing it: a clear multi-signal night becomes a watch, a mild one becomes no action.</li>
          <li>Pooling has only been exercised on hackathon volunteers, where about one night in nine had more than one session. A woman who is unwell and up most of the night would still be scored on less sleep, and so later, than one who slept.</li>
          <li>The simulated mothers now sleep in several stretches a night, but they are still simulations. No real postpartum sleep has been through this engine.</li>
        </ul>
      </Section>
      <Section title="The engine">
        <ul>
          <li>A baseline needs at least five nights. A live system cannot score before that. Simulated patients are left unscored until then; for the real bands this demonstration scores each band&apos;s first nights in hindsight against the nights around them (42 of the 108 real nights), and Quiet by design shows the counts with and without those nights.</li>
          <li>Pregnancy and the first weeks after birth shift a woman&apos;s normal values. A rolling baseline follows that drift, but it has not been tested on postpartum data.</li>
          <li>The multi-signal thresholds were tuned on one wearer&apos;s known rough nights. They are regression-tested, not validated.</li>
          <li>Short or disturbed nights lower confidence. New mothers have many of them, so real use would see more nights stepped down one grade than this ward does.</li>
          <li>Nights that were flagged are kept out of later baselines, so a baseline can stop learning if her normal really shifts.</li>
          <li>A live system only has earlier nights to compare with. Here, the first nights of each real band are scored against a leave-one-out baseline that includes later nights, because two weeks of data leave no other way to score them. Pulse-shape drift on the real wearer is leave-one-out throughout. Simulated patients are scored causally, on earlier nights only.</li>
          <li>
            Absolute limits on one night{LIMITS ? ` (a sleeping heart rate of ${LIMITS.sleeping_hr_bpm} bpm or a sleeping breathing rate of ${LIMITS.sleeping_resp_brpm} a minute)` : ""} send
            a check-in whatever her baseline says. They are our own numbers, set below the awake Maternal Early Warning Criteria
            because these are sleeping averages, and no real night in this ward has reached them, so that path is only exercised by tests.
          </li>
          <li>
            The same single signal clearly off for three nights running now becomes a watch instead of being ignored. Three is our
            choice; a slow rise that stays inside her range is still missed, and a watch reaches only the clinician.
          </li>
          <li>Simulated healthy patients inherit one person&apos;s night-to-night noise: one healthy sleeper is the noise model for every simulated mother, so simulated false-alarm rates are lower than real ones.</li>
          <li>Skin temperature comes from the raw export and is only available for the team wearer. Other real bands are scored on four signals.</li>
          <li>Blood oxygen is an estimate. Our own red and infrared measure is uncalibrated and is reported as the ratio R itself, not a percentage.</li>
          <li>
            <strong>Green PPG is known to weaken on darker skin, and this pipeline has only been run on one wearer.</strong> Beat
            detection, pulse amplitude, pulse-shape drift and the wavelength agreement check have not been tested across skin tones,
            wrist sizes or band fits. Maternal mortality is highest among Black women, so this is the first thing a real study must check.
          </li>
        </ul>
      </Section>
      <FalseAlarmComparison />
      <ConditionRunsPanel />
      <Section title="The pulse-shape screen">
        <ul>
          <li>The classifier was trained on a small public set of fingertip recordings from seated hospital patients; none were pregnant or postpartum.</li>
          <li>On wrist data from the band that classifier abstains on every night: a sleeping wrist pulse is outside what it was trained on. The app does not use its probability.</li>
          <li>
            What the app uses instead is <strong>personal pulse-shape drift</strong>: how far a night&apos;s pulse shape has moved from her own pulse-shape baseline, along the direction the classifier learned. <PulseDriftFact />
          </li>
          <li>A positive real night shows the computation runs on real raw PPG. It is not evidence that drift tracks blood pressure, and it has never been checked against a cuff.</li>
          <li>
            <strong>The trust rule is ours and has one person behind it.</strong> A burst is trusted when green, red and infrared agree on
            the heart rate and the infrared pulse is at least 40% of her own median pulse size; a night with too few trusted bursts gets no
            pulse-shape drift value and stays out of the drift baselines. On the team wearer it marks one night (Dec 1) and no other.
            Agreement alone did not flag that night, and keeping only the trusted bursts does not correct its heart rate, so the rule
            withholds a number; it does not repair one. The 40% floor was chosen after seeing that night.
          </li>
          <li>On simulated patients the drift values are simulated and labeled as such.</li>
          <li>Drift can only suggest a cuff reading. The cuff and her symptoms, not the band, are what route her.</li>
          <li>The honest numbers are on the <Link className="link" href="/model-card">model card</Link>.</li>
        </ul>
      </Section>
      <Section title="The clinical rules">
        <ul>
          <li>Blood pressure, shock index, the 38.0 °C temperature and the warning-sign symptoms (persistent headache, vision changes, upper belly pain, chest pain or breathlessness at rest) come from published criteria (see <Link className="link" href="/sources">Sources</Link>). The rules that combine a baseline change with her answers, including the infection, bleeding and low-temperature routes, are our own, and the app labels them &quot;Our rule&quot;. They route; a clinician decides.</li>
          <li><strong>The check-in questions have not been reviewed by an obstetric team</strong>, and have not been tested with patients. They are short by design.</li>
          <li>
            Escalation depends on her answering. An unanswered check-in becomes the care team&apos;s to chase after {H_GENERAL} hours, {H_URGENT} hours
            when it asks for a cuff reading, or {MIN_BLEEDING} minutes for the bleeding check: the clinician view says so, but nothing here calls or messages her, and
            all three windows are our own choice.
          </li>
          <li>
            Thermometer tiers{TEMP ? `: ${TEMP.same_day_c.toFixed(1)} °C or more routes the same day, ${TEMP.now_c.toFixed(1)} °C or more routes now, and under ${TEMP.low_c.toFixed(1)} °C with a changed pattern routes now` : ""}.
            The reading is typed in by her and is optional; a reading in the wrong unit or a broken thermometer is not caught beyond a range check.
          </li>
          <li>
            The one-tap answer &ldquo;Rough night, I&apos;m fine&rdquo; routes like answering no to every question: nothing goes to the care team
            beyond the note that she said so. It is her word, unverified, and a woman who is unwell can tap it too; the next flagged night
            asks again, and the symptom questions stay one tap away.
          </li>
          <li>The blood loss pattern is rules only. It flags the pattern; it does not predict bleeding.</li>
        </ul>
      </Section>
      <Section title="What our own reviews caught" sub="Eight kinds of independent review were run against the app during the build (scored critiques, first-time judges told nothing, a phone-size pass, an adversarial bug hunt, and a clinical review from an obstetric nurse's seat), each looking for what was unsafe or overclaimed. These are the findings that mattered, and what changed. The critique files are in the repository under qa/.">
        <div className="overflow-x-auto" data-testid="error-log">
          <table className="table-hb min-w-[760px]">
            <thead>
              <tr>
                <th>Review</th>
                <th>What it found</th>
                <th>What changed</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="whitespace-nowrap">1</td>
                <td>A headache and vision changes with a normal cuff reading ended in &ldquo;nothing more to do&rdquo;.</td>
                <td>Symptoms route on their own. Red-flag answers end the questions and route call-now; emergency services come first for heavy bleeding and chest pain.</td>
              </tr>
              <tr>
                <td className="whitespace-nowrap">1</td>
                <td>Simulated mothers slept eight unbroken hours, and nights under 4.5 hours were silenced.</td>
                <td>Simulated sleep is about five and a half hours in four stretches. Sleep sessions are pooled, and a short night is stepped down one grade instead of silenced.</td>
              </tr>
              <tr>
                <td className="whitespace-nowrap">1</td>
                <td>&ldquo;Usually 90 to 92&rdquo; on a signal that really ranges from 39 to 147; a value printed inside its range but flagged as moved.</td>
                <td>The printed range is the band the scoring uses, with a dead zone at its edge, and a test fails if any sentence contradicts its flag.</td>
              </tr>
              <tr>
                <td className="whitespace-nowrap">2</td>
                <td>&ldquo;A consistent offset, not scatter&rdquo; was claimed while one night was 3.6 bpm off. Pulse-shape drift used later nights in its baseline. An uncalibrated index was printed like a percentage.</td>
                <td>The night is named and explained. Drift is shown both in hindsight and from earlier nights only. The ratio R is shown as itself.</td>
              </tr>
              <tr>
                <td className="whitespace-nowrap">2</td>
                <td>One signal alone was ignored forever, and nothing absolute could raise a level.</td>
                <td>The same single signal off three nights running becomes a watch. An absolute limit on one night sends a check-in.</td>
              </tr>
              <tr>
                <td className="whitespace-nowrap">3</td>
                <td>The three-wavelength check passed the one night our own pipeline got wrong.</td>
                <td>Trust now needs agreement and pulse size. That names the night, and the engine drops its pulse-shape result. Both cuts were set after seeing that night, and the page says so.</td>
              </tr>
              <tr>
                <td className="whitespace-nowrap">3</td>
                <td>Two panels on one page gave different counts for the same real nights.</td>
                <td>Every statistic scores exactly the nights the app ships, and a test asserts the dial matches.</td>
              </tr>
              <tr>
                <td className="whitespace-nowrap">3</td>
                <td>An unanswered check-in had no state on either side.</td>
                <td>It is counted, becomes a task for the care team after 12 hours (4 for a cuff check), and her phone shows a gentler second card.</td>
              </tr>
              <tr>
                <td className="whitespace-nowrap">4</td>
                <td>A red-flag answer still waited behind an optional thermometer screen; a bleeding check could end in reassurance without a pulse; the one-tap answer read as &ldquo;no symptoms reported&rdquo;.</td>
                <td>A red-flag yes ends the questions at once. The bleeding check needs the pulse. The one-tap answer is labeled as what it is.</td>
              </tr>
              <tr>
                <td className="whitespace-nowrap">5</td>
                <td>A first-time judge, told nothing, could not say what the product was from the home page, and never saw the unacknowledged state because the clock ran past it.</td>
                <td>The ward opens with the pitch and a guided demo button. The clock pauses the moment someone is routed.</td>
              </tr>
              <tr>
                <td className="whitespace-nowrap">6</td>
                <td>A nurse pressing Acknowledge took &ldquo;Call 911 now&rdquo; off her phone in an emergency, and her phone said the care team was &ldquo;in touch&rdquo; when nobody had called.</td>
                <td>An emergency screen never changes on an acknowledgement. After one, her phone says a nurse saw it and will call, and what to do if the phone does not ring.</td>
              </tr>
              <tr>
                <td className="whitespace-nowrap">7</td>
                <td>On a call-now patient who had reported that nobody picked up, a nurse&apos;s acknowledgement removed the 911 button.</td>
                <td>After an acknowledgement on call-now her phone keeps a 911 button and says when to use it. A test covers it.</td>
              </tr>
              <tr>
                <td className="whitespace-nowrap">8</td>
                <td>From the nurse&apos;s seat: a headache with 150/98 read &ldquo;call today&rdquo;; dizziness in the bleeding check read &ldquo;today&rdquo;; shortness of breath went to a phone line; &ldquo;your answers say you are okay&rdquo; was false reassurance.</td>
                <td>Symptoms and a raised reading together route now. Dizziness in the bleeding check routes now. Shortness of breath or confusion goes to 911. The reassurance sentence is gone and the screen says to call if anything changes.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Section>
    </DocPage>
  );
}
