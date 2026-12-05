import type { Metadata } from "next";
import { Suspense } from "react";
import { Together } from "@/components/together/Together";

export const metadata: Metadata = { title: "Three seats, one moment" };

export default function TogetherPage() {
  return (
    <Suspense fallback={<div className="flex min-h-[60dvh] items-center justify-center text-muted">Loading…</div>}>
      <Together />
    </Suspense>
  );
}
