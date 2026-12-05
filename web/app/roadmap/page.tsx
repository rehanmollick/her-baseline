import type { Metadata } from "next";
import { DocPage, Section } from "@/components/ui/DocPage";

export const metadata: Metadata = { title: "Roadmap" };

export default function Page() {
  return (
    <DocPage eyebrow="Roadmap" title="What comes next" lead="None of this is built. It is where the same baseline-then-ask approach goes after the hackathon.">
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
          <li>Today the pulse-shape screen can only suggest a cuff reading, and it abstains on wrist data.</li>
          <li>A band with a validated blood pressure signal would replace the screen with a measurement, and the cuff becomes the confirmation step.</li>
        </ul>
      </Section>
      <Section title="Validation with an academic medical center">
        <ul>
          <li>A prospective study with postpartum patients wearing the band from late pregnancy through the first weeks home.</li>
          <li>Outcomes: time from first flag to clinical contact, false-alarm burden per patient-week, and what mothers think of the check-ins.</li>
          <li>Obstetric review of every check-in question and routing criterion before any patient sees them.</li>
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
