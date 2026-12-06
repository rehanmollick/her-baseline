"use client";

import { Orb } from "./Orb";

/** What her phone shows while her data loads: the shape of the home screen, breathing. */
export function PhoneSkeleton() {
  return (
    <div className="flex h-full flex-col px-6 pt-[64px]" data-testid="phone-skeleton" aria-busy="true">
      <div className="h-3 w-28 rounded-full bg-black/[0.06]" />
      <div className="mt-3 h-8 w-48 rounded-full bg-black/[0.06]" />
      <div className="mt-6 flex justify-center opacity-60">
        <Orb tone="baseline" size={172} />
      </div>
      <div className="mx-auto mt-5 h-6 w-40 rounded-full bg-black/[0.06]" />
      <div className="mt-6 h-20 rounded-[22px] bg-black/[0.04]" />
      <div className="mt-3 h-20 rounded-[22px] bg-black/[0.04]" />
    </div>
  );
}
