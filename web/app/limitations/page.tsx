import type { Metadata } from "next";
import Link from "next/link";
import { ConditionRunsPanel, FalseAlarmComparison } from "@/components/pages/EngineStatsPanel";
import { PulseDriftFact } from "@/components/pages/PulseDriftFact";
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
      <Section title="Fragmented sleep is a known gap">
        <ul>
          <li>New mothers sleep in short stretches. The engine does not pool those fragments: it scores the longest sleep of the night and ignores the rest.</li>
          <li>When that sleep is short the night is low confidence, and the engine steps it down one grade instead of silencing it: a clear multi-signal night becomes a watch, a mild one becomes no action.</li>
          <li>So a woman who is unwell and up most of the night with her baby would be flagged later than one who slept. Pooling the fragments of a night, weighted by length, is the fix and it is not built.</li>
          <li>The simulated mothers now sleep in several stretches a night, but they are still simulations. No real postpartum sleep has been through this engine.</li>
        </ul>
      </Section>
      <Section title="The engine">
        <ul>
          <li>A baseline needs at least five nights. Before that the engine says the baseline is still forming and does not score.</li>
          <li>Pregnancy and the first weeks after birth shift a woman&apos;s normal values. A rolling baseline follows that drift, but it has not been tested on postpartum data.</li>
          <li>The multi-signal thresholds were tuned on one wearer&apos;s known rough nights. They are regression-tested, not validated.</li>
          <li>Short or disturbed nights lower confidence. New mothers have many of them, so real use would see more nights stepped down one grade than this ward does.</li>
          <li>Nights that were flagged are kept out of later baselines, so a baseline can stop learning if her normal really shifts.</li>
          <li>Skin temperature comes from the raw export and is only available for the team wearer. Other real bands are scored on four signals.</li>
          <li>Blood oxygen is an estimate. Our own red and infrared index is uncalibrated and is reported as a relative index, not a percentage.</li>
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
          <li>On simulated patients the drift values are simulated and labeled as such.</li>
          <li>Drift can only suggest a cuff reading. The cuff and her symptoms, not the band, are what route her.</li>
          <li>The honest numbers are on the <Link className="link" href="/model-card">model card</Link>.</li>
        </ul>
      </Section>
      <Section title="The clinical rules">
        <ul>
          <li>Blood pressure, shock index and the red-flag symptom rules come from published criteria (see <Link className="link" href="/sources">Sources</Link>). The rules that combine a baseline change with her answers are our own, and the app labels them &quot;Our rule&quot;. They route; a clinician decides.</li>
          <li><strong>The check-in questions have not been reviewed by an obstetric team</strong>, and have not been tested with patients. They are short by design.</li>
          <li>Escalation depends on her answering. A missed check-in stays visible to the clinician as waiting, but nothing here calls her.</li>
          <li>The blood loss pattern is rules only. It flags the pattern; it does not predict bleeding.</li>
        </ul>
      </Section>
    </DocPage>
  );
}
