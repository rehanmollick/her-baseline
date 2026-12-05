import type { ReactNode } from "react";

/** A phone-sized frame (about 390 x 780) for showing the mother's app inside desktop pages. */
export function PhoneFrame({
  children,
  width = 390,
  height = 780,
  label,
  className = "",
}: {
  children: ReactNode;
  width?: number;
  height?: number;
  label?: string;
  className?: string;
}) {
  return (
    <div className={`inline-flex flex-col items-center gap-2 ${className}`}>
      <div
        className="relative rounded-[52px] bg-[#1b2623] p-[11px] shadow-[0_24px_60px_rgba(20,33,30,0.22),0_2px_6px_rgba(20,33,30,0.2)]"
        style={{ width: width + 22, maxWidth: "100%" }}
      >
        <div
          className="relative overflow-hidden rounded-[42px] bg-paper"
          style={{ height, maxHeight: "calc(100dvh / var(--ui-zoom, 1) - var(--frame-chrome, 40px))" }}
        >
          <div
            aria-hidden
            className="pointer-events-none absolute left-1/2 top-[9px] z-20 h-[26px] w-[104px] -translate-x-1/2 rounded-full bg-[#1b2623]"
          />
          <div className="no-scrollbar h-full overflow-y-auto overflow-x-hidden pt-[44px]">{children}</div>
          {/* a soft fade at the bottom edge: content continues below, it is not cut off */}
          <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-7 bg-gradient-to-t from-[var(--paper)] to-transparent" />
        </div>
      </div>
      {label ? <div className="text-[0.8rem] text-muted">{label}</div> : null}
    </div>
  );
}
