import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import "@fontsource-variable/inter/opsz.css";
import "@fontsource/instrument-serif/400.css";
import "@fontsource/instrument-serif/400-italic.css";
import "./globals.css";
import { BottomBar, TopNav } from "@/components/ui/AppShell";
import { DISCLAIMER, PRODUCT_NAME, PRODUCT_TAGLINE } from "@/lib/config";

export const metadata: Metadata = {
  title: { default: PRODUCT_NAME, template: `%s · ${PRODUCT_NAME}` },
  description: `${PRODUCT_TAGLINE}. ${DISCLAIMER}`,
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f6f5f1",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full">
      <body className="flex flex-col">
        <Suspense fallback={<div className="h-[52px] border-b border-hairline bg-surface" />}>
          <TopNav />
        </Suspense>
        <div className="flex-1">{children}</div>
        <Suspense fallback={null}>
          <BottomBar />
        </Suspense>
      </body>
    </html>
  );
}
