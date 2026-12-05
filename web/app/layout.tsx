import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import "@fontsource/atkinson-hyperlegible-next/400.css";
import "@fontsource/atkinson-hyperlegible-next/400-italic.css";
import "@fontsource/atkinson-hyperlegible-next/600.css";
import "@fontsource/atkinson-hyperlegible-next/700.css";
import "@fontsource-variable/newsreader/opsz.css";
import "./globals.css";
import { BottomBar, TopNav } from "@/components/ui/AppShell";
import { GuidedTour } from "@/components/ui/GuidedTour";
import { DISCLAIMER, PRODUCT_NAME, PRODUCT_TAGLINE } from "@/lib/config";

export const metadata: Metadata = {
  title: { default: PRODUCT_NAME, template: `%s · ${PRODUCT_NAME}` },
  description: `${PRODUCT_TAGLINE}. ${DISCLAIMER}`,
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f3f5f3",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full">
      <body className="flex min-h-dvh flex-col">
        <Suspense fallback={<div className="h-[52px] border-b border-hairline bg-surface" />}>
          <TopNav />
        </Suspense>
        <div className="flex-1">{children}</div>
        <Suspense fallback={null}>
          <BottomBar />
        </Suspense>
        <Suspense fallback={null}>
          <GuidedTour />
        </Suspense>
      </body>
    </html>
  );
}
