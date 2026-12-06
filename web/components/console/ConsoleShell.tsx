"use client";

// The console around every screen: sidebar navigation, who is signed in, the live connection and toasts.

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { api, useApi } from "@/lib/client/api";
import { connectLive, disconnectLive, onChange, useConnected } from "@/lib/client/live";
import { toast, Toaster } from "@/lib/client/toast";
import type { FlagView, Session } from "@/lib/client/types";

const ANNOUNCE = new Set(["checkin_answered", "reading", "message", "sync_finished", "checkin_overdue"]);

export function ConsoleShell({ children }: { children: ReactNode }) {
  const path = usePathname() ?? "/care";
  const router = useRouter();
  const signin = path.startsWith("/care/signin");
  const { data: sess, loading } = useApi<{ clinician: Session | null; accounts: { clinicians: { id: string; name: string; title: string }[] } }>("/api/session", { live: false });
  const me = sess?.clinician ? sess.accounts.clinicians.find((c) => c.id === sess.clinician!.id) : null;
  const connected = useConnected();
  const { data: open } = useApi<{ flags: FlagView[]; messages?: unknown[] }>(me && !signin ? "/api/flags" : null);
  const fresh = open?.flags.filter((f) => f.status === "new").length ?? 0;
  // what needs someone: new flags, and messages from her that nobody has answered
  const needs = fresh + (open?.messages?.length ?? 0);

  useEffect(() => {
    if (!loading && !me && !signin) router.replace("/care/signin");
  }, [loading, me, signin, router]);
  useEffect(() => {
    if (!me) return;
    connectLive("clinician");
    return onChange((c) => {
      if (c.text && ANNOUNCE.has(c.type)) toast(c.text, { href: c.patient ? `/care/patients/${c.patient}` : undefined, tone: c.type === "checkin_answered" || c.type === "reading" ? "alert" : "info" });
    });
  }, [me]);

  if (signin) return <>{children}</>;
  const nav = [
    { href: "/care", label: "Worklist", count: needs, on: path === "/care" },
    { href: "/care/patients", label: "Patients", count: 0, on: path.startsWith("/care/patients") },
    { href: "/care/system", label: "System", count: 0, on: path.startsWith("/care/system") },
  ];
  return (
    <div className="flex min-h-[100dvh] bg-[#fcedf6]" data-testid="console">
      <aside className="sticky top-0 hidden h-[100dvh] w-[232px] shrink-0 flex-col border-r border-[#5d2d4c]/[0.06] bg-[#fdf2f8] px-3 py-4 lg:flex">
        <Link href="/care" className="flex items-center gap-2 px-2 no-underline">
          <span className="grid h-7 w-7 place-items-center rounded-lg" style={{ background: "radial-gradient(circle at 30% 25%, #dfeae3, #6e9b84)" }}>
            <svg width="16" height="16" viewBox="0 0 28 28" aria-hidden>
              <path d="M5 17c4 0 4.5-7 9-7s5 7 9 7" fill="none" stroke="#fff" strokeWidth="2.8" strokeLinecap="round" />
            </svg>
          </span>
          <span className="font-title text-[1.3rem] leading-none text-ink">Her Baseline</span>
        </Link>
        <nav className="mt-6 space-y-0.5" aria-label="Console">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} aria-current={n.on ? "page" : undefined} className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-[0.92rem] font-medium no-underline ${n.on ? "bg-[#5d2d4c]/[0.06] text-ink" : "text-ink-2 hover:bg-[#5d2d4c]/[0.04]"}`}>
              {n.label}
              {n.count ? <span className="tnum rounded-full bg-[#8c2c64] px-1.5 text-[0.72rem] font-semibold text-white" data-testid="new-count">{n.count}</span> : null}
            </Link>
          ))}
        </nav>
        <div className="mt-auto space-y-3 px-2">
          <div className="flex items-center gap-2 text-[0.78rem] text-muted" data-testid="live-indicator">
            <span className={`h-2 w-2 rounded-full ${connected ? "bg-[#6e9b84]" : "bg-[#afa5bd]"}`} />
            {connected ? "Live" : "Connecting"}
          </div>
          {me ? (
            <div className="flex items-center gap-2.5">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-[#f6e1ee] text-[0.8rem] font-semibold text-[#6e1f4d]">
                {me.name.split(" ").map((w) => w[0]).join("")}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[0.85rem] font-semibold">{me.name}</span>
                <button
                  type="button"
                  className="cursor-pointer text-[0.75rem] text-muted hover:text-ink"
                  onClick={async () => {
                    disconnectLive();
                    await api("/api/session?as=clinician", { method: "DELETE" });
                    // a full load, so the app shell re-reads the session cookie
                    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                    window.location.assign("/care/signin");
                  }}
                  data-testid="sign-out"
                >
                  Sign out
                </button>
              </span>
            </div>
          ) : null}
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        {/* narrow screens: a top bar instead of the sidebar */}
        <div className="sticky top-0 z-30 flex items-center gap-4 border-b border-[#5d2d4c]/[0.06] bg-[#fdf2f8]/90 px-4 py-3 backdrop-blur lg:hidden">
          <span className="font-title text-[1.2rem]">Her Baseline</span>
          {nav.map((n) => (
            <Link key={n.href} href={n.href} aria-current={n.on ? "page" : undefined} className={`text-[0.9rem] font-medium no-underline ${n.on ? "text-ink" : "text-muted"}`}>
              {n.label}
              {n.count ? ` (${n.count})` : ""}
            </Link>
          ))}
        </div>
        {me ? children : <div className="p-10" />}
      </div>
      <Toaster />
    </div>
  );
}
