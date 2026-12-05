import { fmtDay } from "@/lib/format";
import type { Patient } from "@/lib/types";
import { historyWord, hoursInWords } from "./copy";
import { BackBar, Card } from "./parts";

function Item({ children, yes }: { children: React.ReactNode; yes: boolean }) {
  return (
    <li className="flex items-start gap-2.5 text-[1.05rem] leading-snug text-ink">
      <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden className={`mt-[2px] shrink-0 ${yes ? "text-accent" : "text-muted"}`}>
        {yes ? (
          <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        )}
      </svg>
      <span>{children}</span>
    </li>
  );
}

/** Consent and data sharing: what goes to the care team on its own, and what does not. */
export function Consent({ onBack }: { onBack: () => void }) {
  return (
    <div className="flex flex-1 flex-col px-5 pb-5" data-testid="consent">
      <BackBar onBack={onBack} />
      <h1 className="font-title mt-2 text-[1.85rem] font-medium leading-[1.15]">What is shared</h1>
      <p className="mt-2 text-[1.05rem] leading-snug text-ink-2">
        You agreed to share your band&apos;s readings with your care team when you set up the band. Here is exactly what that means.
      </p>

      <Card className="mt-4">
        <h2 className="text-[1.1rem] font-bold">Sent to your care team automatically</h2>
        <ul className="mt-2.5 space-y-2">
          <Item yes>When your patterns change from your usual, and when they settle again</Item>
          <Item yes>The readings behind a change: heart rate, breathing, temperature, sleep and pulse shape</Item>
          <Item yes>Your check-in answers</Item>
          <Item yes>Blood pressure readings you enter</Item>
        </ul>
      </Card>

      <Card className="mt-3">
        <h2 className="text-[1.1rem] font-bold">Not collected, not shared</h2>
        <ul className="mt-2.5 space-y-2">
          <Item yes={false}>Sound or location. The band does not record either.</Item>
          <Item yes={false}>Anything from your phone other than what you enter in this app</Item>
        </ul>
      </Card>

      <Card className="mt-3">
        <h2 className="text-[1.1rem] font-bold">One rough night stays quiet</h2>
        <p className="mt-1.5 text-[1.05rem] leading-snug text-ink-2">
          If a single night looks different, only your care team sees a quiet &ldquo;watch&rdquo; note. You are not alerted, so one bad night does not
          become one more thing to worry about. This app only asks you something when a change lasts.
        </p>
      </Card>

      <Card className="mt-3">
        <p className="text-[0.8rem] font-bold uppercase tracking-[0.07em] text-muted">Planned, not in this version</p>
        <h2 className="mt-1 text-[1.1rem] font-bold">Mood check-ins</h2>
        <p className="mt-1.5 text-[1.05rem] leading-snug text-ink-2">
          You would see your results first, and they would be shared only if you choose. There is one exception, which we would tell you about up
          front: if you say you have had thoughts of harming yourself, you are shown crisis support right away and your care team is told.
        </p>
      </Card>

      <p className="mt-4 text-[0.98rem] leading-snug text-muted">You can stop sharing at any time by telling your care team.</p>
    </div>
  );
}

/** The last week as calm dots. No scores, no numbers beyond hours of sleep. */
export function History({ patient, t, onBack }: { patient: Patient; t: number; onBack: () => void }) {
  const nights = (patient.nights ?? [])
    .filter((n) => n.t <= t)
    .sort((a, b) => b.t - a.t)
    .slice(0, 7);
  return (
    <div className="flex flex-1 flex-col px-5 pb-5" data-testid="history">
      <BackBar onBack={onBack} />
      <h1 className="font-title mt-2 text-[1.85rem] font-medium leading-[1.15]">How I&apos;ve been</h1>
      <p className="mt-2 text-[1.05rem] leading-snug text-ink-2">Your last {nights.length || "few"} nights, compared with what is normal for you.</p>
      {nights.length === 0 ? (
        <Card className="mt-4">
          <p className="text-[1.05rem] text-ink-2">Your band is still learning your usual. Check back after a few nights.</p>
        </Card>
      ) : (
        <ul className="mt-4 overflow-hidden rounded-[20px] border border-hairline bg-surface">
          {nights.map((n, i) => {
            const w = historyWord(n);
            return (
              <li key={n.date} className={`flex min-h-[64px] items-center gap-3.5 px-5 py-2.5 ${i ? "border-t border-hairline" : ""}`}>
                <span
                  aria-hidden
                  className={`h-4 w-4 shrink-0 rounded-full ${w.calm ? "bg-accent" : "border-[3px] border-accent bg-surface"}`}
                />
                <span className="min-w-0">
                  <span className="block text-[1.05rem] font-bold leading-tight text-ink">{fmtDay(n.t)}</span>
                  <span className="block text-[0.98rem] leading-snug text-ink-2">
                    {w.label} · {hoursInWords(n.asleep_hours ?? n.hours)} asleep
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-4 text-[0.98rem] leading-snug text-muted">
        A filled dot means the night looked like your usual. A ring means it looked a little different. Your care team can see these too.
      </p>
    </div>
  );
}
