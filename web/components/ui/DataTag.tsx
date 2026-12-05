import type { ReactNode } from "react";

/** "Real band data" or "Simulated". Must be visible on every patient card and detail page.
 * Deliberately neutral: level colors are reserved for levels.
 *
 * `variant="caption"` is for chart captions: a simulated chart reads "Simulated · proxy data"
 * (the spec asks for the words "proxy data" on every chart of proxy-derived data). */
export function DataTag({
  tag,
  size = "md",
  variant = "tag",
  className = "",
}: {
  tag: string;
  size?: "sm" | "md";
  variant?: "tag" | "caption";
  className?: string;
}) {
  const real = /real/i.test(tag);
  const sz = size === "sm" ? "text-[0.72rem] px-2 py-[1px]" : "text-[0.76rem] px-2.5 py-0.5";
  return (
    <span
      data-tag={real ? "real" : "simulated"}
      className={`inline-flex items-center gap-1.5 rounded-md font-bold uppercase tracking-[0.06em] whitespace-nowrap ${sz} ${
        real
          ? "border-[1.5px] border-ink bg-ink text-white"
          : "border-[1.5px] border-dashed border-ink-2 bg-surface text-ink-2"
      } ${className}`}
    >
      {dataTagText(tag, variant)}
    </span>
  );
}

/** The words on the tag. Caption variant: "Simulated · proxy data" / "Real band data". */
export function dataTagText(tag: string, variant: "tag" | "caption" = "tag"): string {
  const real = /real/i.test(tag);
  if (real) return "Real band data";
  return variant === "caption" ? "Simulated · proxy data" : "Simulated";
}

/** Caption for a chart: the tag (with "proxy data" on simulated charts) followed by what the chart
 * shows and where the shape came from. Use under or above every chart.
 *
 *   <ChartCaption tag={patient.tag}>Nightly values against her own baseline. Shape from ...</ChartCaption>
 */
export function ChartCaption({
  tag,
  children,
  className = "",
}: {
  tag: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <p data-testid="chart-caption" className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.84rem] leading-snug text-muted ${className}`}>
      <DataTag tag={tag} size="sm" variant="caption" />
      {children ? <span className="min-w-0">{children}</span> : null}
    </p>
  );
}

/** Caption for a simulated chart: "Simulated · proxy data" plus the note. */
export function SimulatedCaption({ children, className = "" }: { children?: ReactNode; className?: string }) {
  return (
    <ChartCaption tag="Simulated" className={className}>
      {children}
    </ChartCaption>
  );
}
