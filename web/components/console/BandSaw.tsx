"use client";

// "What the band saw": her last three nights side by side, each with the signals that left her
// usual range and which way. This is the detection, told night by night, before any answer or cuff.

import { movedKeys } from "@/components/care/HeroChart";
import { nightLabel } from "@/components/app/common";
import type { Night } from "@/lib/types";
import { TIER, type Tier } from "./ui";

const NAME: Record<string, string> = { hr: "heart rate", hrv: "HRV", resp: "breathing", temp: "temperature", spo2: "blood oxygen", pulse: "pulse shape" };

function joinAnd(xs: string[]): string {
  return xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}

/** One plain sentence for a night: which signals left her usual, and which way. */
export function nightSentence(n: Night): string {
  if (!n.result || n.result.grade === "unscored") return "Still learning her usual.";
  const keys = movedKeys(n).filter((k) => k !== "pulse");
  const up = keys.filter((k) => (n.result.signals.find((s) => s.key === k)?.delta ?? 0) > 0).map((k) => NAME[k] ?? k);
  const down = keys.filter((k) => (n.result.signals.find((s) => s.key === k)?.delta ?? 0) <= 0).map((k) => NAME[k] ?? k);
  const parts: string[] = [];
  if (up.length) parts.push(`${joinAnd(up)} ${up.length > 2 ? "all " : up.length === 2 ? "both " : ""}above her usual`);
  if (down.length) parts.push(`${joinAnd(down)} below${up.length ? "" : " her usual"}`);
  if (n.pulse_screen_positive) parts.push("her pulse shape changed");
  if (!parts.length) return "Every signal inside her usual range.";
  const s = joinAnd(parts);
  return `${s[0].toUpperCase()}${s.slice(1)}.`;
}

function tierOfNight(n: Night): { tier: Tier; sub: string | null } {
  const l = n.result?.level ?? 0;
  return l >= 2 ? { tier: "watch", sub: "check-in sent" } : l === 1 ? { tier: "watch", sub: null } : { tier: "baseline", sub: null };
}

export function BandSaw({ nights }: { nights: Night[] }) {
  const last = nights.filter((n) => n.result).slice(-3);
  if (!last.length) return null;
  return (
    <section className="rounded-[18px] bg-white p-5 ring-1 ring-[#5d2d4c]/[0.06]" data-testid="band-saw">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-[1.05rem] font-semibold text-[#5d2d4c]">What the band saw</h2>
        <span className="text-[0.8rem] text-muted">Her last {last.length} nights, each against her own baseline</span>
      </div>
      <ol className="mt-3 grid gap-3 md:grid-cols-3">
        {last.map((n, i) => {
          const { tier, sub } = tierOfNight(n);
          const t = TIER[tier];
          const moved = movedKeys(n);
          return (
            <li key={n.date} className="hb-rise rounded-[14px] p-4 ring-1" style={{ background: t.soft, ["--tw-ring-color" as string]: `${t.solid}66`, animationDelay: `${i * 120}ms` }} data-testid={`band-saw-${i + 1}`} data-tier={tier}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[0.78rem] font-semibold uppercase tracking-[0.06em]" style={{ color: t.fg }}>
                  {i === last.length - 1 ? "Last night" : nightLabel(n.date)}
                </span>
                <span className="inline-flex items-center gap-1.5 text-[0.8rem] font-bold" style={{ color: t.fg }}>
                  <span className="h-2 w-2 rounded-full" style={{ background: t.solid }} />
                  {t.word}
                  {sub ? <span className="font-medium">· {sub}</span> : null}
                </span>
              </div>
              <p className="mt-2 text-[1rem] font-semibold leading-snug text-ink" data-testid="band-saw-line">
                {nightSentence(n)}
              </p>
              {moved.length ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {moved.map((k, j) => (
                    <span key={k} className="hb-rise rounded-full bg-white/80 px-2 py-0.5 text-[0.75rem] font-semibold" style={{ color: t.fg, animationDelay: `${300 + j * 250}ms` }}>
                      {NAME[k] ?? k}
                    </span>
                  ))}
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
