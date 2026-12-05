import type { Metadata } from "next";
import Link from "next/link";
import { ConditionRunsPanel, HealthySimPanel } from "@/components/pages/EngineStatsPanel";
import { DocPage, Section } from "@/components/ui/DocPage";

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
      <Section title="The engine">
        <ul>
          <li>A baseline needs at least five nights. Before that the engine says the baseline is still forming and does not score.</li>
          <li>Pregnancy and the first weeks after birth shift a woman&apos;s normal values. A rolling baseline follows that drift, but it has not been tested on postpartum data.</li>
          <li>The multi-signal thresholds were tuned on one wearer&apos;s known rough nights. They are regression-tested, not validated.</li>
          <li>Short or disturbed nights lower confidence. New mothers have many of them, so real use would see more held-back nights than this ward does.</li>
          <li>Skin temperature comes from the raw export and is only available for the team wearer. Other real bands are scored on four signals.</li>
          <li>Blood oxygen is an estimate. Our own red and infrared index is uncalibrated and is reported as a relative index, not a percentage.</li>
        </ul>
      </Section>
      <HealthySimPanel />
      <ConditionRunsPanel />
      <Section title="The pulse-shape screen">
        <ul>
          <li>Trained on a small public set of fingertip recordings from seated hospital patients; none were pregnant or postpartum.</li>
          <li>On real wrist data from the band it abstains: the wrist pulse during sleep is outside what it was trained on. Positive screens appear only on simulated patients and are labeled as simulated output.</li>
          <li>It can only suggest a cuff reading. The cuff, not the band, is what routes her.</li>
          <li>The honest numbers are on the <Link className="link" href="/model-card">model card</Link>.</li>
        </ul>
      </Section>
      <Section title="The clinical rules">
        <ul>
          <li>Thresholds come from published criteria (see <Link className="link" href="/sources">Sources</Link>). They route; a clinician decides.</li>
          <li>Check-in questions are short by design and have not been tested with patients or reviewed by an obstetric team.</li>
          <li>Escalation depends on her answering. A missed check-in stays visible to the clinician as waiting, but nothing here calls her.</li>
          <li>The blood loss pattern is rules only. It flags the pattern; it does not predict bleeding.</li>
        </ul>
      </Section>
    </DocPage>
  );
}
