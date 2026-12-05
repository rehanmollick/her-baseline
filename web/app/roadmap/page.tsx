import type { Metadata } from "next";
import { PulseDriftFact } from "@/components/pages/PulseDriftFact";
import { DocPage, Section } from "@/components/ui/DocPage";

export const metadata: Metadata = { title: "Roadmap" };

export default function Page() {
  return (
    <DocPage eyebrow="Roadmap" title="What comes next" lead="None of this is built. It is where the same baseline-then-ask approach goes after the hackathon, starting with the study that would test it.">
      <Section title="Validation study" sub="A plan, not a result. This is the study an academic medical center would run before any of this is used in care.">
        <ul>
          <li><strong>Question.</strong> In the six weeks after birth, does baseline-then-ask bring women with infection, a hypertensive disorder, delayed bleeding or heart failure to clinical contact sooner than usual care, at a check-in burden mothers accept?</li>
          <li><strong>Design.</strong> Prospective observational cohort first: women wear the band from late pregnancy (so a baseline exists before birth) through six weeks postpartum. The engine runs silently and its flags are compared with the chart afterwards. Only if that holds, a second phase where flags reach a triage nurse.</li>
          <li><strong>Outcomes.</strong> Primary: time from the first flag to the clinical contact that actually happened, per confirmed case. Secondary: sensitivity per condition, check-ins per patient-week in women with no complication, how many check-ins are answered and how fast, and what mothers and nurses say about them.</li>
          <li><strong>Reference standard.</strong> Diagnoses, cuff readings, temperatures and readmissions from the medical record, reviewed by clinicians who do not see the engine output.</li>
          <li><strong>Size.</strong> Set by the rarest condition the site wants an answer on and the site&apos;s own complication rates. We have not computed a sample size and do not quote one.</li>
          <li><strong>Sensor Bio fields it needs.</strong> Nightly sleep sessions with heart rate, HRV, breathing rate and blood oxygen (/v1/sleep, /v1/sleep/details/day); daytime heart rate and breathing (/v1/biometrics); steps (/v1/steps); and the raw export: 50 Hz green, red and infrared PPG, accelerometer and skin temperature. Raw PPG is what the pulse-shape drift and pulse amplitude are computed from, so the study cannot run on scores alone.</li>
          <li><strong>What it would settle.</strong> Whether pulse-shape drift tracks cuff blood pressure in postpartum women, how to pool fragmented sleep, and whether the baseline should keep learning through the weeks when her normal is shifting.</li>
          <li><strong>Before the first patient.</strong> Obstetric review of every check-in question and routing rule, ethics approval and consent, and a plan for what happens when a check-in goes unanswered.</li>
        </ul>
      </Section>
      <Section title="Mental health check-in" sub="Not built. No mental health detection exists in this app.">
        <ul>
          <li>The band picks the moment: a run of short, broken nights or a drop in activity is a reason to ask, not a finding.</li>
          <li>The Edinburgh Postnatal Depression Scale does the measuring. The band never infers mood.</li>
          <li>She sees her result first and chooses whether to share it with her care team.</li>
          <li>One disclosed exception: the self-harm item. A positive answer shows crisis resources straight away and alerts the care team. She is told this before she starts.</li>
        </ul>
      </Section>
      <Section title="Continuous blood pressure on future bands">
        <ul>
          <li>
            Today the app uses personal pulse-shape drift, because the fingertip-trained classifier abstains on wrist data. Drift can only suggest a cuff reading. <PulseDriftFact />
          </li>
          <li>Next for drift: check it against cuff readings in the same person, which the validation study would do.</li>
          <li>A band with a validated blood pressure signal would replace the screen with a measurement, and the cuff becomes the confirmation step.</li>
        </ul>
      </Section>
      <Section title="The postpartum dataset opportunity">
        <ul>
          <li>There is very little open, continuous wearable data from the weeks after birth.</li>
          <li>A consented, de-identified set of nightly signals and raw PPG across pregnancy and postpartum, with outcomes, would let baselines and patterns be trained on the right population instead of borrowed from others.</li>
        </ul>
      </Section>
    </DocPage>
  );
}
