import { fmtDay } from "@/lib/format";
import type { Patient } from "@/lib/types";
import { sleepWords } from "./copy";
import { BackBar, Card } from "./parts";
import { useSharing } from "./store";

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
  const [sharing, setSharing] = useSharing();
  return (
    <div className="flex flex-1 flex-col px-5 pb-5" data-testid="consent">
      <BackBar onBack={onBack} />
      <h1 className="font-title mt-2 text-[1.85rem] font-medium leading-[1.15]">What is shared</h1>
      <p className="mt-2 text-[1.05rem] leading-snug text-ink-2">
        You agreed to share your band&apos;s readings with your care team when you set up the band. Here is exactly what that means.
      </p>

      <Card className="mt-4 !p-0" testId="sharing-card">
        <button
          type="button"
          role="switch"
          aria-checked={sharing}
          onClick={() => setSharing(!sharing)}
          data-testid="sharing-switch"
          className="flex min-h-[72px] w-full cursor-pointer items-center justify-between gap-4 rounded-[20px] px-5 py-3 text-left"
        >
          <span>
            <span className="block text-[1.1rem] font-bold leading-tight text-ink">Share with my care team</span>
            <span className="mt-0.5 block text-[1rem] leading-snug text-ink-2" data-testid="sharing-state">
              {sharing ? "On. Your care team can see what is listed below." : "Off. Nothing new is sent until you turn this back on."}
            </span>
          </span>
          <span
            aria-hidden
            className={`relative h-[34px] w-[60px] shrink-0 rounded-full border-2 transition-colors ${
              sharing ? "border-accent bg-accent" : "border-hairline-strong bg-surface-2"
            }`}
          >
            <span
              className={`absolute top-[3px] h-[24px] w-[24px] rounded-full transition-all ${
                sharing ? "left-[29px] bg-[var(--on-accent,#fff)]" : "left-[3px] bg-muted"
              }`}
            />
          </span>
        </button>
        <p className="border-t border-dashed border-hairline-strong px-5 py-2.5 text-[0.9rem] leading-snug text-muted">
          Demo: this switch does not change what the demo shows.
        </p>
      </Card>

      {!sharing ? (
        <p className="mt-3 px-1 text-[1.02rem] leading-snug text-ink-2" data-testid="sharing-off-note">
          While sharing is off, this app cannot let your care team know about a change. You can still call them any time.
        </p>
      ) : null}

      <Card className="mt-3">
        <h2 className="text-[1.1rem] font-bold">{sharing ? "Sent to your care team automatically" : "Sent to your care team when sharing is on"}</h2>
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

      <p className="mt-4 text-[0.98rem] leading-snug text-muted">You can turn sharing off or on at the top of this screen at any time.</p>
    </div>
  );
}

/**
 * The last week of sleep, and only sleep. This screen deliberately shows nothing about how a night
 * compared with her usual: a watch is for the care team only, so no dot, ring or word here may
 * give one away. Every row looks the same whatever the engine made of the night.
 */
export function History({ patient, t, onBack }: { patient: Patient; t: number; onBack: () => void }) {
  const nights = (patient.nights ?? [])
    .filter((n) => n.t <= t)
    .sort((a, b) => b.t - a.t)
    .slice(0, 7);
  return (
    <div className="flex flex-1 flex-col px-5 pb-5" data-testid="history">
      <BackBar onBack={onBack} />
      <h1 className="font-title mt-2 text-[1.85rem] font-medium leading-[1.15]">How I&apos;ve been</h1>
      <p className="mt-2 text-[1.05rem] leading-snug text-ink-2" data-testid="history-intro">
        Your sleep on recent nights, as your band saw it.
      </p>
      {nights.length === 0 ? (
        <Card className="mt-4">
          <p className="text-[1.05rem] text-ink-2">Your band is still learning your usual. Check back after a few nights.</p>
        </Card>
      ) : (
        <ul className="mt-4 overflow-hidden rounded-[20px] border border-hairline bg-surface" data-testid="history-list">
          {nights.map((n, i) => {
            const w = sleepWords(n);
            return (
              <li key={n.date} data-testid="history-row" className={`min-h-[64px] px-5 py-3 ${i ? "border-t border-hairline" : ""}`}>
                <span className="block text-[1.05rem] font-bold leading-tight text-ink">{fmtDay(n.t)}</span>
                <span className="mt-0.5 block text-[1rem] leading-snug text-ink-2">
                  {w.total.charAt(0).toUpperCase() + w.total.slice(1)}
                  {w.longest ? `. Longest stretch ${w.longest}.` : "."}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-4 text-[0.98rem] leading-snug text-muted">
        This screen shows sleep only, and it is not a score. Your care team looks at the rest of your band&apos;s readings.
      </p>
    </div>
  );
}
