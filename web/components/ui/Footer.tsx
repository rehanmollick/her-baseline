import { DISCLAIMER, PRODUCT_NAME } from "@/lib/config";

/** The persistent line. It sits in the fixed bottom bar on every page. */
export function Footer({ className = "" }: { className?: string }) {
  return (
    <footer
      className={`flex h-[var(--bottom-bar)] items-center justify-center gap-2 border-t border-hairline bg-surface px-3 text-center text-[0.78rem] text-muted ${className}`}
    >
      <strong className="font-bold text-ink-2">{DISCLAIMER}</strong>
      <span className="hidden sm:inline">
        {PRODUCT_NAME} flags changes and routes them to a care team. It does not diagnose.
      </span>
    </footer>
  );
}
