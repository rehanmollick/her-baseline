import type { Metadata } from "next";
import { Suspense } from "react";
import { HerView } from "@/components/her/HerView";

export const metadata: Metadata = { title: "Her app" };

export default function HerPage() {
  return (
    <Suspense fallback={<div className="flex min-h-[60dvh] items-center justify-center text-muted">Loading…</div>}>
      <HerView />
    </Suspense>
  );
}
