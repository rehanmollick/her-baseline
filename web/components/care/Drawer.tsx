"use client";

import { useEffect, type ReactNode } from "react";

/** A sheet from the right. Explanations live here, not on the page. */
export function Drawer({ open, onClose, title, children, testid }: { open: boolean; onClose: () => void; title: string; children: ReactNode; testid?: string }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", k);
    return () => document.removeEventListener("keydown", k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex justify-end bg-black/20 backdrop-blur-[2px]" style={{ animation: "hb-fade 200ms both" }} onClick={onClose}>
      <aside
        role="dialog"
        aria-label={title}
        data-testid={testid}
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-[min(440px,100vw)] flex-col overflow-y-auto bg-white px-7 pb-10 pt-6 shadow-[var(--shadow-lift)]"
        style={{ animation: "hb-sheet 320ms var(--ease) both" }}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-title text-[2rem] leading-none">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 cursor-pointer place-items-center rounded-full hover:bg-black/5">
            <svg width="14" height="14" viewBox="0 0 14 14">
              <path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <div className="mt-6">{children}</div>
      </aside>
    </div>
  );
}
