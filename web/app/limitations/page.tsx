import type { Metadata } from "next";

export const metadata: Metadata = { title: "Limitations and roadmap" };

const LIMITS = [
  "No real postpartum patients yet. Mothers are simulated; bands are real volunteers.",
  "Thresholds come from a handful of healthy volunteers, not a clinical trial.",
  "Pulse-shape drift is tested on public data, not postpartum wrists.",
  "Newborn-broken sleep is only partly handled.",
  "Not a medical device. It flags and routes; it never diagnoses.",
];

const NEXT = [
  { title: "A mental health check-in", sub: "Mood, sleep and worry, next to the body signals. Postpartum depression is the most common complication." },
  { title: "Continuous blood pressure", sub: "If a future band reads blood pressure through the night, the cuff only confirms." },
  { title: "A postpartum dataset for Sensor Bio", sub: "Consented, labelled outcomes from new mothers. Nothing like it exists at wearable scale." },
  { title: "A pilot with one care team", sub: "Real patients, real nurses, measured against usual follow-up." },
];

export default function Page() {
  return (
    <main className="mx-auto max-w-[1100px] px-5 pb-16 pt-10" data-testid="limitations">
      <div className="eyebrow">Limitations and roadmap</div>
      <h1 className="page-title mt-1">What this is not, yet</h1>
      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <section className="rounded-[24px] bg-white p-6 ring-1 ring-black/[0.05]">
          <h2 className="text-[1.1rem] font-semibold">Limitations</h2>
          <ul className="mt-4 space-y-3">
            {LIMITS.map((l) => (
              <li key={l} className="flex gap-3 text-[0.98rem] text-ink-2">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#e2a336]" />
                {l}
              </li>
            ))}
          </ul>
        </section>
        <section className="rounded-[24px] bg-ink p-6 text-white">
          <h2 className="text-[1.1rem] font-semibold">Next</h2>
          <ol className="mt-4 space-y-4">
            {NEXT.map((n, i) => (
              <li key={n.title} className="flex gap-3">
                <span className="tnum mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-[0.8rem] font-semibold">{i + 1}</span>
                <span>
                  <span className="block font-semibold">{n.title}</span>
                  <span className="block text-[0.9rem] text-white/60">{n.sub}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </main>
  );
}
