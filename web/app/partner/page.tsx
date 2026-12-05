import type { Metadata } from "next";
import { Suspense } from "react";
import { PartnerView } from "@/components/mother/PartnerView";

export const metadata: Metadata = { title: "Hand-off page" };

export default function PartnerPage() {
  return (
    <Suspense fallback={<div className="flex min-h-[60dvh] items-center justify-center text-muted">Loading…</div>}>
      <PartnerView />
    </Suspense>
  );
}
