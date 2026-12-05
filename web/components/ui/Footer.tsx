import { DISCLAIMER } from "@/lib/config";

/** The persistent line, small and quiet. */
export function Footer({ className = "" }: { className?: string }) {
  return (
    <footer className={`flex h-[var(--bottom-bar)] items-center justify-center bg-[#f6f5f1] px-3 text-center text-[0.72rem] text-muted ${className}`}>
      {DISCLAIMER}
    </footer>
  );
}
