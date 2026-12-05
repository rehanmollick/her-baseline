import type { Metadata } from "next";
import { Suspense } from "react";
import { MotherView } from "@/components/mother/MotherView";

export const metadata: Metadata = { title: "Mother's app" };

export default function MotherPage() {
  return (
    <Suspense fallback={<div className="flex min-h-[60dvh] items-center justify-center text-muted">Loading…</div>}>
      <MotherView />
    </Suspense>
  );
}
