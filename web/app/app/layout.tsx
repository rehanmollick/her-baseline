import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { MotherShell } from "@/components/app/MotherShell";

export const metadata: Metadata = {
  title: { default: "Her Baseline", template: "%s · Her Baseline" },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Her Baseline", statusBarStyle: "default" },
  icons: { apple: "/icons/180" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#fbfaf7" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <MotherShell>{children}</MotherShell>
    </Suspense>
  );
}
