"use client";

import { useEffect, useState } from "react";

export interface Toast {
  id: number;
  text: string;
  href?: string;
  tone?: "info" | "alert";
}

let next = 1;
let list: Toast[] = [];
const subs = new Set<(t: Toast[]) => void>();

export function toast(text: string, opts: { href?: string; tone?: Toast["tone"] } = {}): void {
  const t = { id: next++, text, ...opts };
  list = [...list, t].slice(-4);
  subs.forEach((s) => s(list));
  setTimeout(() => {
    list = list.filter((x) => x.id !== t.id);
    subs.forEach((s) => s(list));
  }, 6000);
}

export function Toaster() {
  const [items, setItems] = useState<Toast[]>([]);
  useEffect(() => {
    subs.add(setItems);
    return () => {
      subs.delete(setItems);
    };
  }, []);
  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-[100] flex w-[min(380px,calc(100vw-40px))] flex-col gap-2" aria-live="polite" data-testid="toaster">
      {items.map((t) => {
        const body = (
          <div className={`pointer-events-auto flex items-start gap-3 rounded-2xl px-4 py-3 text-[0.9rem] shadow-[var(--shadow-lift)] ring-1 ${t.tone === "alert" ? "bg-[#16171a] text-white ring-black/20" : "bg-white text-ink ring-black/[0.06]"}`} style={{ animation: "hb-rise 280ms var(--ease) both" }} data-testid="toast">
            <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${t.tone === "alert" ? "bg-[#ff6b6b]" : "bg-[#5b54d6]"}`} />
            <span className="min-w-0 flex-1">{t.text}</span>
          </div>
        );
        return t.href ? (
          <a key={t.id} href={t.href} className="no-underline">
            {body}
          </a>
        ) : (
          <div key={t.id}>{body}</div>
        );
      })}
    </div>
  );
}
