import type { Metadata } from "next";
import { Suspense } from "react";
import { NightReplay } from "@/components/replay/NightReplay";

export const metadata: Metadata = { title: "A real night, replayed" };

export default function TonightPage() {
  return (
    <Suspense fallback={<div className="flex min-h-[60dvh] items-center justify-center text-muted">Loading…</div>}>
      <NightReplay />
    </Suspense>
  );
}
