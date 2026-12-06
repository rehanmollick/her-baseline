"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Orb } from "@/components/her/Orb";
import { api, useApi } from "@/lib/client/api";

interface Accounts {
  accounts: { mothers: { id: string; name: string; kind: string; age: number | null; line: string | null }[] };
}

export default function SignIn() {
  const router = useRouter();
  const { data } = useApi<Accounts>("/api/session", { live: false });
  const [busy, setBusy] = useState<string | null>(null);
  const go = async (id: string) => {
    setBusy(id);
    await api("/api/session", { body: { role: "mother", id } });
    // a full load, so the app shell re-reads the session cookie
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/app");
    void router;
  };
  return (
    <main className="flex min-h-[100dvh] flex-col px-6 pb-[calc(env(safe-area-inset-bottom)+28px)] pt-[calc(env(safe-area-inset-top)+48px)]" data-testid="signin">
      <div className="flex flex-col items-center text-center">
        <Orb tone="baseline" size={120} />
        <h1 className="font-title mt-6 text-[40px] leading-none">Her Baseline</h1>
        <p className="font-title mt-4 text-[24px] leading-tight text-[#8c2c64]" data-testid="tagline">Silent until your body says something.</p>
        <p className="mt-2 text-[15px] text-muted">Your band learns your normal. If it changes, you and your care team will know.</p>
      </div>
      <div className="mt-10 text-[13px] font-semibold uppercase tracking-[0.08em] text-muted">Choose your account</div>
      <div className="mt-3 space-y-2.5">
        {(data?.accounts.mothers ?? []).map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => go(m.id)}
            disabled={busy !== null}
            data-testid={`account-${m.id}`}
            className="flex w-full cursor-pointer items-center gap-4 rounded-[22px] bg-white p-4 text-left ring-1 ring-[#5d2d4c]/[0.06] transition-transform active:scale-[0.99] disabled:opacity-60"
          >
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#e6efe9] text-[18px] font-semibold text-[#3f6b55]">{m.kind === "real" ? "R" : m.name[0]}</span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 text-[17px] font-semibold">
                {m.kind === "real" ? `${m.id} · real band` : m.name}
                <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${m.kind === "real" ? "bg-[#e6efe9] text-[#3f6b55]" : "bg-[#5d2d4c]/[0.06] text-muted"}`}>{m.kind === "real" ? "real band" : "sim"}</span>
              </span>
              <span className="block truncate text-[14px] text-muted">{m.kind === "real" ? `${m.id} · real Sensor Bio data` : `${m.age} · ${m.line}`}</span>
            </span>
            {busy === m.id ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-[#5d2d4c]/10 border-t-ink" /> : null}
          </button>
        ))}
        {!data ? [0, 1, 2].map((i) => <div key={i} className="h-[82px] animate-pulse rounded-[22px] bg-[#5d2d4c]/[0.04]" />) : null}
      </div>
      <p className="mt-auto pt-8 text-center text-[12px] text-muted">Not a medical device. If you feel very unwell, call 911.</p>
    </main>
  );
}
