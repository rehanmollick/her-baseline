/** "Real band data" or "Simulated". Must be visible on every patient card and detail page.
 * Deliberately neutral: level colors are reserved for levels. */
export function DataTag({
  tag,
  size = "md",
  className = "",
}: {
  tag: string;
  size?: "sm" | "md";
  className?: string;
}) {
  const real = /real/i.test(tag);
  const sz = size === "sm" ? "text-[0.7rem] px-2 py-[1px]" : "text-[0.76rem] px-2.5 py-0.5";
  return (
    <span
      data-tag={real ? "real" : "simulated"}
      className={`inline-flex items-center gap-1.5 rounded-md font-bold uppercase tracking-[0.06em] whitespace-nowrap ${sz} ${
        real
          ? "border-[1.5px] border-ink bg-ink text-white"
          : "border-[1.5px] border-dashed border-ink-2 bg-surface text-ink-2"
      } ${className}`}
    >
      {real ? "Real band data" : "Simulated"}
    </span>
  );
}
