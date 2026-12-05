"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { PRODUCT_NAME } from "@/lib/config";
import { usePresentation } from "@/lib/presentation";
import { DemoClock } from "./DemoClock";
import { Footer } from "./Footer";
import { GuidedTour } from "./GuidedTour";

export const NAV_PRIMARY = [
  { href: "/", label: "Clinician ward" },
  { href: "/mother", label: "Mother's app" },
  { href: "/together", label: "All three views" },
];

export const NAV_SECONDARY = [
  { href: "/how-it-works", label: "How it works" },
  { href: "/sensor-bio", label: "Sensor Bio" },
  { href: "/tonight", label: "Replay a night" },
  { href: "/quiet", label: "Quiet by design" },
  { href: "/model-card", label: "Model card" },
  { href: "/sources", label: "Sources" },
  { href: "/limitations", label: "Limitations" },
  { href: "/roadmap", label: "Roadmap" },
];

/** The four reading pages grouped under one nav item, "Evidence". */
export const NAV_EVIDENCE = [
  { href: "/model-card", label: "Model card", sub: "The pulse-shape screen and its honest result" },
  { href: "/sources", label: "Sources", sub: "Published criteria and data" },
  { href: "/limitations", label: "Limitations", sub: "What this demonstration does not show" },
  { href: "/roadmap", label: "Roadmap", sub: "What comes next" },
];

/** The nav as shown: three reading pages, then Evidence. */
export const NAV_READING = NAV_SECONDARY.filter((n) => !NAV_EVIDENCE.some((e) => e.href === n.href));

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
    pathname.startsWith("/mother") ||
    pathname.startsWith("/partner") ||
    pathname.startsWith("/together")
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

  // Evidence: a disclosure. The panel sits outside the sideways-scrolling nav so it is never clipped.
  const [evOpen, setEvOpen] = useState(false);
  const [evLeft, setEvLeft] = useState(0);
  const [openedAt, setOpenedAt] = useState(pathname);
  const evBtn = useRef<HTMLButtonElement | null>(null);
  const evPanel = useRef<HTMLDivElement | null>(null);
  const evActive = NAV_EVIDENCE.some((n) => isActive(pathname, n.href));
  // a navigation closes the menu
  const evShown = evOpen && openedAt === pathname;

  const openEvidence = (focusFirst = false) => {
    const btn = evBtn.current;
    const nav = navRef.current;
    if (btn && nav) setEvLeft(btn.offsetLeft - nav.scrollLeft);
    setOpenedAt(pathname);
    setEvOpen(true);
    if (focusFirst) requestAnimationFrame(() => evPanel.current?.querySelector<HTMLElement>("a")?.focus());
  };

  useEffect(() => {
    if (!evShown) return;
    const onDown = (e: PointerEvent) => {
      const tgt = e.target as Node;
      if (evPanel.current?.contains(tgt) || evBtn.current?.contains(tgt)) return;
      setEvOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setEvOpen(false);
      evBtn.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [evShown]);

  const onPanelKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Home" && e.key !== "End") return;
    const links = Array.from(evPanel.current?.querySelectorAll<HTMLElement>("a") ?? []);
    if (!links.length) return;
    e.preventDefault();
    const i = links.indexOf(document.activeElement as HTMLElement);
    const next = e.key === "Home" ? 0 : e.key === "End" ? links.length - 1 : (i + (e.key === "ArrowDown" ? 1 : -1) + links.length) % links.length;
    links[next].focus();
  };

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
                    active ? "bg-accent !text-white" : "text-ink hover:bg-accent-soft"
                  }`}
                >
                  {n.label}
                </Link>
              );
            })}
            <span aria-hidden className="mx-1.5 h-5 w-px shrink-0 bg-hairline-strong" />
            {NAV_READING.map((n) => {
              const active = isActive(pathname, n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-10 shrink-0 items-center rounded-full px-2.5 py-1.5 text-[0.86rem] no-underline transition-colors sm:min-h-0 ${
                    active ? "bg-accent-soft font-bold !text-accent-strong" : "text-muted hover:bg-accent-soft hover:text-ink"
                  } ${n.href === "/how-it-works" || n.href === "/tonight" ? "pz-hide" : ""}`}
                >
                  {n.label}
                </Link>
              );
            })}
            <button
              ref={evBtn}
              type="button"
              aria-expanded={evShown}
              aria-controls="nav-evidence"
              aria-haspopup="true"
              data-testid="nav-evidence-button"
              data-current={evActive ? "true" : undefined}
              onClick={() => (evShown ? setEvOpen(false) : openEvidence())}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  openEvidence(true);
                }
              }}
              className={`flex min-h-10 shrink-0 cursor-pointer items-center gap-1 rounded-full px-2.5 py-1.5 text-[0.86rem] transition-colors sm:min-h-0 ${
                evActive ? "bg-accent-soft font-bold text-accent-strong" : evShown ? "bg-accent-soft text-ink" : "text-muted hover:bg-accent-soft hover:text-ink"
              }`}
            >
              Evidence
              <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden className={`transition-transform ${evShown ? "rotate-180" : ""}`}>
                <path d="M2.5 4.5L6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </nav>
          {evShown ? (
            <div
              ref={evPanel}
              id="nav-evidence"
              data-testid="nav-evidence"
              onKeyDown={onPanelKey}
              style={{ ["--ev-left" as string]: `${Math.max(0, evLeft)}px` }}
              className="absolute right-3 top-full z-50 mt-1 w-[min(19rem,calc(100vw-1.5rem))] rounded-2xl border border-hairline-strong bg-surface p-1.5 shadow-[0_14px_40px_rgba(20,33,30,0.2)] sm:left-[var(--ev-left)] sm:right-auto"
            >
              <ul className="flex flex-col">
                {NAV_EVIDENCE.map((n) => {
                  const active = isActive(pathname, n.href);
                  return (
                    <li key={n.href}>
                      <Link
                        href={n.href}
                        aria-current={active ? "page" : undefined}
                        onClick={() => setEvOpen(false)}
                        className={`block rounded-xl px-3 py-2 no-underline transition-colors ${active ? "bg-accent-soft" : "hover:bg-accent-soft"}`}
                      >
                        <span className={`block text-[0.95rem] font-bold leading-tight ${active ? "text-accent-strong" : "text-ink"}`}>{n.label}</span>
                        <span className="block text-[0.8rem] leading-snug text-muted">{n.sub}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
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

/** "Presentation size": scales the whole UI to 125% for a projector. Remembered across reloads. */
export function PresentationToggle({ className = "" }: { className?: string }) {
  const [on, set] = usePresentation();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => set(!on)}
      data-testid="presentation-toggle"
      title="Scale the whole app to 125% for a projector"
      className={`cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-[2px] text-[0.76rem] font-bold leading-tight transition-colors ${
        on ? "border-accent bg-surface text-accent-strong hover:bg-accent-soft" : "border-hairline-strong bg-surface text-ink-2 hover:border-accent hover:text-accent-strong"
      } ${className}`}
    >
      <svg width="13" height="13" viewBox="0 0 14 14" aria-hidden>
        <rect x="1.2" y="2.2" width="11.6" height="7.6" rx="1.4" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M4.5 12.3h5M7 9.8v2.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      Presentation size{on ? ": on" : ""}
    </button>
  );
}

/** Fixed to the bottom of every page: the demo clock (on demo pages) and the disclaimer line. */
export function BottomBar() {
  const pathname = usePathname() ?? "/";
  return (
    <div className="sticky bottom-0 z-40 mt-auto" data-testid="bottom-bar">
      {/* The guided demo docks here, directly above the clock, so it never covers the page. */}
      <GuidedTour />
      {showsClock(pathname) ? <DemoClock /> : null}
      <div className="relative">
        <Footer />
        <PresentationToggle className="absolute right-3 top-1/2 hidden -translate-y-1/2 lg:inline-flex" />
      </div>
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
