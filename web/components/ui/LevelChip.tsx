import { levelName, urgencyLabel } from "@/lib/format";
import type { Urgency } from "@/lib/types";

const SIZE = {
  sm: "text-[0.78rem] px-2.5 py-0.5 gap-1.5",
  md: "text-[0.9rem] px-3 py-1 gap-2",
  lg: "text-[1.05rem] px-4 py-1.5 gap-2.5",
} as const;

const TONE = [
  "bg-l0-bg text-l0 border-[#c9d3cf]",
  "bg-l1-bg text-l1 border-[#ebcf8c]",
  "bg-l2-bg text-l2 border-[#f2b994]",
  "bg-l3-bg text-l3 border-[#efa3ae]",
] as const;

const DOT = ["bg-[var(--l0-solid)]", "bg-[var(--l1-solid)]", "bg-[var(--l2-solid)]", "bg-[var(--l3-solid)]"] as const;

/** Level chip: color plus a text label, always. Level 3 states its urgency. */
export function LevelChip({
  level,
  urgency = null,
  size = "md",
  showNumber = false,
  className = "",
}: {
  level: number;
  urgency?: Urgency;
  size?: keyof typeof SIZE;
  showNumber?: boolean;
  className?: string;
}) {
  const lv = Math.max(0, Math.min(3, Math.round(level)));
  const urgent = lv === 3 && urgency === "now";
  const u = lv === 3 ? urgencyLabel(urgency) : null;
  const tone = urgent ? "bg-[var(--l3-solid)] text-white border-[var(--l3-solid)]" : TONE[lv];
  return (
    <span
      data-level={lv}
      data-urgency={urgency ?? ""}
      className={`inline-flex items-center rounded-full border font-bold leading-tight whitespace-nowrap ${SIZE[size]} ${tone} ${className}`}
    >
      <span aria-hidden className={`inline-block h-2 w-2 shrink-0 rounded-full ${urgent ? "bg-white" : DOT[lv]}`} />
      <span>
        {showNumber ? `Level ${lv}: ` : ""}
        {levelName(lv)}
      </span>
      {u ? (
        <span className={`border-l pl-2 ${urgent ? "border-white/60" : "border-[#d88a96]"}`}>{u}</span>
      ) : null}
    </span>
  );
}
