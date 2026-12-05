"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { PRODUCT_NAME } from "@/lib/config";
import { DemoClock } from "./DemoClock";
import { Footer } from "./Footer";

export const NAV_PRIMARY = [
  { href: "/", label: "Clinician ward" },
  { href: "/mother", label: "Mother's app" },
];

export const NAV_SECONDARY = [
  { href: "/how-it-works", label: "How it works" },
  { href: "/sensor-bio", label: "Sensor Bio" },
  { href: "/quiet", label: "Quiet by design" },
  { href: "/model-card", label: "Model card" },
  { href: "/sources", label: "Sources" },
  { href: "/limitations", label: "Limitations" },
  { href: "/roadmap", label: "Roadmap" },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/" || pathname.startsWith("/ward") || pathname.startsWith("/patient");
  return pathname === href || pathname.startsWith(href + "/");
}

/** Pages where the demo clock is shown: the clinician pages and the mother's app. */
export function showsClock(pathname: string): boolean {
  return (
    pathname === "/" ||
    pathname.startsWith("/ward") ||
    pathname.startsWith("/patient") ||
    pathname.startsWith("/mother")
  );
}

export function Mark({ size = 26 }: { size?: number }) {
  // A baseline with one gentle rise: her own line, and a drift from it.
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden>
      <rect width="28" height="28" rx="8" fill="var(--accent)" />
      <path d="M5 17.5h18" stroke="#fff" strokeOpacity="0.45" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="1 3.2" />
      <path d="M5 17.5c4 0 4.5-7 8.5-7s4 7 9.5 7" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function TopNav() {
  const pathname = usePathname() ?? "/";
  const navRef = useRef<HTMLElement | null>(null);
  // Which edges have more links hidden behind them (the nav scrolls sideways on narrow screens).
  const [more, setMore] = useState<{ left: boolean; right: boolean }>({ left: false, right: false });

  useEffect(() => {
    const el = navRef.current;
    if (!el) return;
    const update = () => {
      const left = el.scrollLeft > 4;
      const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
      setMore((m) => (m.left === left && m.right === right ? m : { left, right }));
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    ro?.observe(el);
    return () => {
      el.removeEventListener("scroll", update);
      ro?.disconnect();
    };
  }, []);

  // Keep the current page's link in view when the nav overflows.
  useEffect(() => {
    const el = navRef.current;
    const cur = el?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!el || !cur) return;
    const l = cur.offsetLeft - el.offsetLeft;
    if (l < el.scrollLeft || l + cur.offsetWidth > el.scrollLeft + el.clientWidth) {
      el.scrollLeft = Math.max(0, l - 40);
    }
  }, [pathname]);

  const scrollBy = (dir: 1 | -1) => navRef.current?.scrollBy({ left: dir * 180, behavior: "smooth" });

  return (
    <header className="sticky top-0 z-40 border-b border-hairline bg-surface/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1500px] items-center gap-3 px-3 sm:gap-4 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2.5 py-2.5 no-underline" aria-label={`${PRODUCT_NAME} home`}>
          <Mark />
          <span className="font-title text-[1.3rem] font-semibold leading-none">{PRODUCT_NAME}</span>
        </Link>
        <div className="relative -mr-3 min-w-0 flex-1 sm:mr-0">
          <nav
            ref={navRef}
            aria-label="Main"
            data-testid="top-nav"
            className="no-scrollbar flex min-w-0 items-center gap-1 overflow-x-auto py-2 pr-3 sm:pr-0"
          >
            {NAV_PRIMARY.map((n) => {
              const active = isActive(pathname, n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-10 shrink-0 items-center rounded-full px-3.5 py-1.5 text-[0.92rem] font-bold no-underline transition-colors sm:min-h-0 ${
                    active ? "bg-accent text-white" : "text-ink hover:bg-accent-soft"
                  }`}
                >
                  {n.label}
                </Link>
              );
            })}
            <span aria-hidden className="mx-1.5 h-5 w-px shrink-0 bg-hairline-strong" />
            {NAV_SECONDARY.map((n) => {
              const active = isActive(pathname, n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-10 shrink-0 items-center rounded-full px-2.5 py-1.5 text-[0.86rem] no-underline transition-colors sm:min-h-0 ${
                    active ? "bg-accent-soft font-bold text-accent-strong" : "text-muted hover:bg-accent-soft hover:text-ink"
                  }`}
                >
                  {n.label}
                </Link>
              );
            })}
          </nav>
          {/* Edge fades with a chevron: the hint that the nav scrolls sideways. */}
          {more.left ? (
            <button
              type="button"
              tabIndex={-1}
              aria-hidden
              onClick={() => scrollBy(-1)}
              className="nav-fade nav-fade-left absolute inset-y-0 left-0 flex w-11 items-center justify-start text-ink-2"
            >
              <svg width="14" height="14" viewBox="0 0 14 14">
                <path d="M9 2L4 7l5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          ) : null}
          {more.right ? (
            <button
              type="button"
              tabIndex={-1}
              aria-hidden
              onClick={() => scrollBy(1)}
              data-testid="nav-more"
              className="nav-fade nav-fade-right absolute inset-y-0 right-0 flex w-12 items-center justify-end pr-1.5 text-ink-2"
            >
              <svg width="14" height="14" viewBox="0 0 14 14">
                <path d="M5 2l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          ) : null}
        </div>
      </div>
    </header>
  );
}

/** Fixed to the bottom of every page: the demo clock (on demo pages) and the disclaimer line. */
export function BottomBar() {
  const pathname = usePathname() ?? "/";
  return (
    <div className="sticky bottom-0 z-40 mt-auto">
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
