"use client";

import { useRouter } from "next/navigation";
import { Header, nightLabel } from "@/components/app/common";
import { useMe } from "@/components/app/MotherShell";
import { Notifications } from "@/components/app/Notifications";
import { api, useApi } from "@/lib/client/api";
import { disconnectLive } from "@/lib/client/live";
import { fmtShortDate } from "@/lib/format";

interface S {
  settings: { share_nights: boolean; share_mood: boolean; checkins: boolean; notifications: boolean; units: "F" | "C"; consented_at: number | null; ntfy_topic: string | null };
}

function Toggle({ on, onChange, label, sub, testid, locked }: { on: boolean; onChange: (v: boolean) => void; label: string; sub: string; testid: string; locked?: boolean }) {
  return (
    <label className="flex cursor-pointer items-start gap-4 px-4 py-3.5">
      <span className="min-w-0 flex-1">
        <span className="block text-[16px] font-medium text-ink">{label}</span>
        <span className="block text-[13px] text-muted">{sub}</span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        disabled={locked}
        onClick={() => onChange(!on)}
        data-testid={testid}
        className={`relative mt-0.5 h-[30px] w-[50px] shrink-0 cursor-pointer rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${on ? "bg-[#6e9b84]" : "bg-[#5d2d4c]/15"}`}
      >
        <span className={`absolute top-[3px] h-6 w-6 rounded-full bg-white shadow transition-all ${on ? "left-[23px]" : "left-[3px]"}`} />
      </button>
    </label>
  );
}

export default function Settings() {
  const router = useRouter();
  const { me } = useMe();
  const { data, reload } = useApi<S>("/api/me/settings");
  const set = async (patch: Record<string, unknown>) => {
    await api("/api/me/settings", { body: patch });
    reload();
  };
  const s = data?.settings;
  return (
    <main className="pb-10" data-testid="settings">
      <div className="px-4 pt-[calc(env(safe-area-inset-top)+10px)]">
        <button type="button" onClick={() => router.push("/app")} className="-ml-1 flex h-10 cursor-pointer items-center gap-1 rounded-full px-2 text-[15px] font-medium text-ink-2 hover:bg-[#5d2d4c]/5" aria-label="Back">
          ‹ Today
        </button>
      </div>
      <Header title="Settings" />
      <div className="mt-5 space-y-5 px-5">
        <section className="rounded-[22px] bg-white ring-1 ring-[#5d2d4c]/[0.05]">
          <div className="flex items-center gap-3 px-4 py-4">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-[#e6efe9] font-semibold text-[#3f6b55]">{me?.patient.kind === "real" ? "R" : me?.patient.name[0]}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{me ? (me.patient.kind === "real" ? me.patient.id : me.patient.name) : " "}</span>
              <span className="block text-[13px] text-muted">{me?.patient.kind === "real" ? "Real Sensor Bio band" : "Simulated account"}</span>
            </span>
          </div>
          <div className="border-t border-[#5d2d4c]/[0.05] px-4 py-3 text-[14px] text-ink-2">
            Band: Sensor Bio · {me?.nights.length ?? 0} nights
            {me?.patient.last ? ` · latest: ${nightLabel(me.patient.last.date).replace("Night", "night")}` : ""}
          </div>
        </section>

        <section>
          <div className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Consent</div>
          <div className="divide-y divide-[#5d2d4c]/[0.05] rounded-[22px] bg-white ring-1 ring-[#5d2d4c]/[0.05]">
            {s ? (
              <>
                <Toggle on={s.share_nights} locked onChange={() => undefined} label="Share my nightly band data" sub="Required while you are monitored. Only your care team sees it." testid="consent-nights" />
                <Toggle on={s.checkins} onChange={(v) => set({ checkins: v })} label="Ask me check-in questions" sub="When your own normal changes. If off, your care team is told instead." testid="consent-checkins" />
                <Toggle on={s.share_mood} onChange={(v) => set({ share_mood: v })} label="Share my daily mood" sub="Your care team sees how you feel each day. Messages you send always reach them." testid="consent-mood" />
                <Toggle on={s.notifications} onChange={(v) => set({ notifications: v })} label="Notifications" sub="Check-ins and messages from your team." testid="consent-notifications" />
              </>
            ) : (
              <div className="h-[240px] animate-pulse" />
            )}
          </div>
          <p className="mt-2 px-1 text-[12px] text-muted">{s?.consented_at ? `Agreed ${fmtShortDate(s.consented_at)}.` : "Your choices save as you change them."} Not a medical device. In an emergency, call 911.</p>
        </section>

        <section>
          <div className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Notifications</div>
          <Notifications ntfyTopic={s?.ntfy_topic ?? null} onTopic={(t) => set({ ntfy_topic: t })} />
        </section>

        <section>
          <div className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Your data</div>
          <a href="/api/me/export" download className="flex items-center justify-between rounded-[18px] bg-white px-4 py-3.5 no-underline ring-1 ring-[#5d2d4c]/[0.05]" data-testid="export-mine">
            <span>
              <span className="block text-[16px] font-medium text-ink">Download my data</span>
              <span className="block text-[13px] text-muted">Every night, check-in, reading and message, as a file.</span>
            </span>
            <span aria-hidden className="text-muted">↓</span>
          </a>
        </section>

        <section>
          <div className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Units</div>
          <div className="flex rounded-[18px] bg-white p-1 ring-1 ring-[#5d2d4c]/[0.05]">
            {(["F", "C"] as const).map((u) => (
              <button key={u} type="button" onClick={() => set({ units: u })} className={`flex-1 cursor-pointer rounded-[14px] py-2.5 text-[15px] font-semibold ${s?.units === u ? "bg-ink text-white" : "text-muted"}`}>
                °{u}
              </button>
            ))}
          </div>
        </section>

        <button
          type="button"
          data-testid="sign-out"
          onClick={async () => {
            disconnectLive();
            // her notifications leave with her: the next person on this phone must not get them
            try {
              const reg = await navigator.serviceWorker?.getRegistration();
              const sub = await reg?.pushManager?.getSubscription();
              if (sub) {
                await api("/api/me/push", { method: "DELETE", body: { endpoint: sub.endpoint } }).catch(() => undefined);
                await sub.unsubscribe();
              }
            } catch {
              /* no push here */
            }
            await api("/api/session?as=mother", { method: "DELETE" }).catch(() => undefined); // offline: the cookie is cleared on next load
            navigator.serviceWorker?.controller?.postMessage("hb-clear"); // her cached data leaves with her
            // a full load, so the app shell re-reads the session cookie
            // eslint-disable-next-line @next/next/no-location-assign-relative-destination
            window.location.assign("/app/signin");
          }}
          className="h-12 w-full cursor-pointer rounded-[18px] bg-white text-[16px] font-semibold text-[#a53b43] ring-1 ring-[#5d2d4c]/[0.05]"
        >
          Sign out
        </button>
      </div>
    </main>
  );
}
