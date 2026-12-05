"use client";

import { useLayoutEffect, useRef } from "react";

/** FLIP animation for a re-ranking list. Put data-flip-id on each child of the container. */
export function useFlip<T extends HTMLElement>(order: string) {
  const ref = useRef<T | null>(null);
  const tops = useRef<Map<string, number>>(new Map());
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const items = Array.from(el.querySelectorAll<HTMLElement>("[data-flip-id]"));
    const next = new Map<string, number>();
    for (const it of items) next.set(it.dataset.flipId as string, it.offsetTop);
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!reduce) {
      for (const it of items) {
        const id = it.dataset.flipId as string;
        const before = tops.current.get(id);
        const after = next.get(id) as number;
        if (before !== undefined && before !== after) {
          // A row rising passes over the rows it overtakes; a row sinking dims and passes under.
          // Without this, rows of different heights visibly collide for a few frames.
          const rising = before > after;
          it.style.zIndex = rising ? "2" : "0";
          const anim = it.animate(
            rising
              ? [
                  { transform: `translateY(${before - after}px)`, boxShadow: "0 8px 28px rgba(20,33,30,0.16)" },
                  { transform: "translateY(0)", boxShadow: "0 1px 2px rgba(20,33,30,0.05)" },
                ]
              : [
                  { transform: `translateY(${before - after}px)`, opacity: 0.35 },
                  { transform: "translateY(0)", opacity: 1 },
                ],
            { duration: 320, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" },
          );
          anim.onfinish = anim.oncancel = () => {
            it.style.zIndex = "";
          };
        }
      }
    }
    tops.current = next;
  }, [order]);
  return ref;
}
