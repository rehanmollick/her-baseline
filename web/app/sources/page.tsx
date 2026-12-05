import type { Metadata } from "next";
import { DocPage, Section } from "@/components/ui/DocPage";

export const metadata: Metadata = { title: "Sources" };

export default function Page() {
  return (
    <DocPage eyebrow="Sources" title="Where the data and the thresholds come from" lead="Every dataset and clinical rule used in this demonstration, and what each one is used for.">
      <Section title="Band data">
        <ul>
          <li>
            <strong>Sensor Bio REST API</strong> (developers.sensorbio.com). Nightly sleep metrics, biometrics, scores and
            steps for the bands in the hackathon organization. Members are mapped to stable pseudonyms at ingestion.
          </li>
          <li>
            <strong>Sensor Bio raw export</strong> for the team wearer: 50 Hz green, red and infrared PPG, accelerometer
            and skin temperature. Used for beat detection, the relative oxygen index and the pulse-shape pipeline.
          </li>
        </ul>
      </Section>
      <Section title="Public datasets">
        <ul>
          <li>
            <strong>PPG-BP Database.</strong> Liang Y, Chen Z, Liu G, Elgendi M. A new, short-recorded photoplethysmogram
            dataset for blood pressure monitoring in China. Scientific Data 5, 180020 (2018). Figshare, DOI
            10.6084/m9.figshare.5459299. Used to train the pulse-shape screen.
          </li>
          <li>
            <strong>PhysioNet/Computing in Cardiology Challenge 2019</strong> (early prediction of sepsis from clinical
            data), physionet.org/content/challenge-2019/1.0.0. Used for the shape of a deterioration trajectory in the
            infection simulation.
          </li>
          <li>
            <strong>VitalDB</strong>, physionet.org/content/vitaldb/1.0.0. Considered for the bleeding simulation and
            not used: the simulated bleeding patient follows a parametric trajectory (heart rate up, pulse amplitude
            down over hours) and says so on her page.
          </li>
        </ul>
      </Section>
      <Section title="Clinical rules">
        <ul>
          <li>
            <strong>Maternal Early Warning Criteria.</strong> Mhyre JM et al., 2014. Heart rate under 50 or over 120,
            respiratory rate under 10 or over 30, oxygen saturation under 95, systolic pressure under 90 or over 160,
            diastolic over 100.
          </li>
          <li>
            <strong>ACOG blood pressure thresholds.</strong> Systolic 140 or diastolic 90 for hypertension; systolic 160
            or diastolic 110 for severe range.
          </li>
          <li>
            <strong>Postpartum shock index, the rule of 1s.</strong> Heart rate divided by systolic pressure; 0.9 or more
            is flagged, 1.0 or more is urgent.
          </li>
          <li>
            <strong>UK national postnatal maternity early warning score</strong> (PMC11097818), as a cross-check on the
            vital sign ranges.
          </li>
          <li>
            <strong>AWHONN POST-BIRTH warning signs.</strong> Chest pain or obstructed breathing: call emergency
            services. Headache that does not get better, vision changes, temperature of 100.4 °F (38.0 °C) or higher,
            heavy bleeding: call the care team. Used for the red-flag questions, the symptom routing and the
            thermometer threshold.
          </li>
          <li>
            <strong>Maternal sepsis warning signs.</strong> Obstetric sepsis screens (for example the CMQCC maternal
            sepsis toolkit) look for a temperature of 38.0 °C or more or under 36.0 °C, a fast heart rate and fast
            breathing together. Our infection routes, the low-temperature tier and the &ldquo;short of breath or
            confused&rdquo; question borrow that idea, not its exact cut-offs, so the app labels them &ldquo;Our
            rule&rdquo; and not &ldquo;Published criterion&rdquo;.
          </li>
        </ul>
        <p>The thresholds the app routes on are in one shared file, clinical_rules.json, read by both the Python engine and this app.</p>
      </Section>
    </DocPage>
  );
}
