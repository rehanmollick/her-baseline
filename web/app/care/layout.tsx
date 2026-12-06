import type { Metadata } from "next";
import { Suspense } from "react";
import { ConsoleShell } from "@/components/console/ConsoleShell";

export const instant = false;

export const metadata: Metadata = { title: { default: "Care console", template: "%s · Care console" } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <ConsoleShell>{children}</ConsoleShell>
    </Suspense>
  );
}
