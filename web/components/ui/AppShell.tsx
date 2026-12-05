"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { PRODUCT_NAME } from "@/lib/config";
import { useConnected } from "@/lib/clock";
import { DemoClock } from "./DemoClock";
import { Footer } from "./Footer";

export const NAV_PRIMARY = [
  { href: "/mother", label: "Her app" },
  { href: "/", label: "Care team" },
];

/** Everything that is not the loop lives behind About. */
export const NAV_ABOUT = [
  { href: "/how-it-works", label: "How it works" },
  { href: "/sensor-bio", label: "Sensor Bio" },
  { href: "/quiet", label: "Quiet by design" },
  { href: "/tonight", label: "Replay a night" },
  { href: "/model-card", label: "Model card" },
  { href: "/sources", label: "Sources" },
  { href: "/limitations", label: "Limitations" },
  { href: "/roadmap", label: "Roadmap" },
];
export const NAV_EVIDENCE = NAV_ABOUT;

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/" || pathname.startsWith("/ward") || pathname.startsWith("/patient");
  return pathname === href || pathname.startsWith(href + "/");
}

/** Pages where the demo clock is shown: the care-team pages and her app. */
export function showsClock(pathname: string): boolean {
  return pathname === "/" || pathname.startsWith("/ward") || pathname.startsWith("/patient") || pathname.startsWith("/mother");
}

export function Mark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden>
      <defs>
        <radialGradient id="hb-mark" cx="30%" cy="25%" r="85%">
          <stop offset="0%" stopColor="#d9f3e6" />
          <stop offset="100%" stopColor="#3fa37c" />
        </radialGradient>
      </defs>
      <rect width="28" height="28" rx="8" fill="url(#hb-mark)" />
      <path d="M5 17c4 0 4.5-7 9-7s5 7 9 7" fill="none" stroke="#fff" strokeWidth="2.3" strokeLinecap="round" />
    </svg>
  );
}

export function TopNav() {
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState(pathname);
  const shown = open && openedAt === pathname;
  const btn = useRef<HTMLButtonElement | null>(null);
  const panel = useRef<HTMLDivElement | null>(null);
  const aboutActive = NAV_ABOUT.some((n) => isActive(pathname, n.href));
  const connected = useConnected();

  useEffect(() => {
    if (!shown) return;
    const onDown = (e: PointerEvent) => {
      const tgt = e.target as Node;
      if (panel.current?.contains(tgt) || btn.current?.contains(tgt)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [shown]);

  return (
    <header className="sticky top-0 z-40 border-b border-black/[0.06] bg-[#f6f5f1]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-6 px-4 sm:px-8">
        <Link href="/" className="flex shrink-0 items-center gap-2 no-underline" aria-label={`${PRODUCT_NAME} home`}>
          <Mark size={24} />
          <span className="font-title hidden text-[1.35rem] leading-none sm:inline">{PRODUCT_NAME}</span>
        </Link>
        <nav aria-label="Main" data-testid="top-nav" className="relative flex items-center gap-1">
          {NAV_PRIMARY.map((n) => {
            const active = isActive(pathname, n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={`rounded-full px-3.5 py-1.5 text-[0.9rem] font-medium no-underline transition-colors ${active ? "bg-ink !text-white" : "text-ink-2 hover:bg-black/[0.05]"}`}
              >
                {n.label}
              </Link>
            );
          })}
          <button
            ref={btn}
            type="button"
            aria-expanded={shown}
            aria-haspopup="true"
            data-testid="nav-about"
            onClick={() => {
              setOpenedAt(pathname);
              setOpen(!shown);
            }}
            className={`flex cursor-pointer items-center gap-1 rounded-full px-3 py-1.5 text-[0.9rem] font-medium transition-colors ${aboutActive || shown ? "bg-black/[0.05] text-ink" : "text-muted hover:text-ink"}`}
          >
            About
            <svg width="10" height="10" viewBox="0 0 12 12" aria-hidden className={`transition-transform ${shown ? "rotate-180" : ""}`}>
              <path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          {shown ? (
            <div ref={panel} className="absolute left-0 top-full z-50 mt-2 w-56 rounded-2xl border border-black/5 bg-white p-1.5 shadow-[var(--shadow-lift)]" style={{ animation: "hb-rise 220ms var(--ease) both" }} data-testid="nav-about-menu">
              {NAV_ABOUT.map((n) => (
                <Link
                  key={n.href}
                  href={n.href}
                  onClick={() => setOpen(false)}
                  aria-current={isActive(pathname, n.href) ? "page" : undefined}
                  className="block rounded-xl px-3 py-2 text-[0.9rem] text-ink-2 no-underline hover:bg-black/[0.04] aria-[current=page]:font-semibold aria-[current=page]:text-ink"
                >
                  {n.label}
                </Link>
              ))}
            </div>
          ) : null}
        </nav>
        <div className="ml-auto flex items-center gap-2 text-[0.78rem] text-muted" title={connected ? "Both sides in step" : "Reconnecting"} data-testid="live-indicator">
          <span className="relative flex h-2 w-2">
            <span className={`absolute inset-0 rounded-full ${connected ? "bg-[#3fa37c]" : "bg-[#d9d6ce]"}`} />
            {connected ? <span className="hb-pulse absolute inset-0 rounded-full text-[#3fa37c]" /> : null}
          </span>
          <span className="hidden sm:inline">{connected ? "Live" : "Connecting"}</span>
        </div>
      </div>
    </header>
  );
}

/** Fixed to the bottom of every page: the demo clock (on demo pages) and the disclaimer line. */
export function BottomBar() {
  const pathname = usePathname() ?? "/";
  return (
    <div className="sticky bottom-0 z-40 mt-auto" data-testid="bottom-bar">
      {showsClock(pathname) ? <DemoClock /> : null}
      <Footer />
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <TopNav />
      <div className="flex-1">{children}</div>
      <BottomBar />
    </>
  );
}

export function PresentationToggle() {
  return null;
}
