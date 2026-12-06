import type { Metadata } from "next";
import { Suspense } from "react";
import { HerView } from "@/components/her/HerView";

export const metadata: Metadata = { title: "Her app" };

export default function HerPage() {
  return (
    <Suspense fallback={null}>
      <HerView />
    </Suspense>
  );
}
