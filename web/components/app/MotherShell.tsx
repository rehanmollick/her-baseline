"use client";

// The installed app around every screen: who is signed in, the live connection, the service worker,
// and the four tabs. Full-screen on a phone, a centred column on a desktop. No drawn phone frame.

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { api, useApi } from "@/lib/client/api";
import { connectLive } from "@/lib/client/live";
import type { MotherView, Session } from "@/lib/client/types";

const Ctx = createContext<{ me: MotherView | null; loading: boolean; reload: () => void }>({ me: null, loading: true, reload: () => undefined });
export const useMe = () => useContext(Ctx);

const TABS = [
  { href: "/app", label: "Today", icon: "M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" },
  { href: "/app/trends", label: "Trends", icon: "M3 17l5-5 4 4 8-8M15 8h5v5" },
  { href: "/app/checkins", label: "Check-ins", icon: "M9 11l3 3 8-8M4 12a8 8 0 1 0 8-8" },
  { href: "/app/care", label: "Care team", icon: "M16 11a4 4 0 1 0-8 0M3 21a9 9 0 0 1 18 0M12 7a4 4 0 1 1 0 0" },
];

function TabIcon({ d }: { d: string }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

export function MotherShell({ children }: { children: ReactNode }) {
  const path = usePathname() ?? "/app";
  const router = useRouter();
  const signin = path.startsWith("/app/signin");
  const { data: sess, loading: sessLoading } = useApi<{ mother: Session | null }>("/api/session", { live: false });
  const mother = Boolean(sess?.mother);
  const motherId = sess?.mother?.id ?? null;
  const me = useApi<MotherView>(mother && !signin ? "/api/me" : null);

  useEffect(() => {
    if (!sessLoading && !mother && !signin) router.replace("/app/signin");
  }, [sessLoading, mother, signin, router]);
  useEffect(() => {
    if (mother) connectLive("mother");
  }, [mother]);
  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }, []);
  useEffect(() => {
    if (!motherId || !("serviceWorker" in navigator)) return;
    // this phone's push subscription belongs to whoever is signed in now, not to the last account
    (async () => {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager?.getSubscription();
      if (sub) await api("/api/me/push", { body: sub.toJSON() });
    })().catch(() => undefined);
  }, [motherId]);

  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const on = () => setOffline(!navigator.onLine);
    on();
    window.addEventListener("online", on);
    window.addEventListener("offline", on);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", on);
    };
  }, []);
  const flow = /^\/app\/(checkin\/|log)/.test(path);
  const tabs = !signin && !flow && !path.startsWith("/app/settings");
  return (
    <Ctx.Provider value={{ me: me.data, loading: me.loading, reload: me.reload }}>
      <div className="mx-auto flex min-h-[100dvh] w-full max-w-[520px] flex-col bg-[#fdf2f8] sm:shadow-[0_0_0_1px_rgba(0,0,0,0.04)]" data-testid="mother-app">
        {offline ? (
          <div className="sticky top-0 z-50 bg-[#2d1d2c] px-4 pb-2 pt-[calc(env(safe-area-inset-top)+8px)] text-center text-[13px] font-medium text-white" data-testid="offline">
            Offline. Showing your last data. Check-ins need a connection.
          </div>
        ) : null}
        <div className={`flex-1 ${tabs ? "pb-[calc(env(safe-area-inset-bottom)+76px)]" : ""}`}>{children}</div>
        {tabs ? (
          <nav className="fixed inset-x-0 bottom-0 z-40 mx-auto flex max-w-[520px] border-t border-[#5d2d4c]/[0.07] bg-[#fdf2f8] pb-[env(safe-area-inset-bottom)]" aria-label="Tabs" data-testid="tabs">
            {TABS.map((t) => {
              const on = t.href === "/app" ? path === "/app" : path.startsWith(t.href);
              return (
                <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined} className={`flex flex-1 flex-col items-center gap-0.5 pb-2 pt-2.5 text-[11px] font-semibold no-underline ${on ? "text-ink" : "text-muted"}`}>
                  <TabIcon d={t.icon} />
                  {t.label}
                </Link>
              );
            })}
          </nav>
        ) : null}
      </div>
    </Ctx.Provider>
  );
}
