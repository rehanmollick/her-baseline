"use client";

import { useState } from "react";
import { api, useApi } from "@/lib/client/api";

export default function SignIn() {
  const { data } = useApi<{ accounts: { clinicians: { id: string; name: string; title: string }[] } }>("/api/session", { live: false });
  const [busy, setBusy] = useState<string | null>(null);
  return (
    <main className="flex min-h-[100dvh] items-center justify-center bg-[#fcedf6] px-6" data-testid="care-signin">
      <div className="w-full max-w-[420px]">
        <div className="font-title text-[2.2rem] leading-none">Her Baseline</div>
        <div className="mt-1 text-[0.95rem] text-muted">Care console · sign in</div>
        <div className="mt-8 space-y-2">
          {(data?.accounts.clinicians ?? []).map((c) => (
            <button
              key={c.id}
              type="button"
              disabled={busy !== null}
              data-testid={`clinician-${c.id}`}
              onClick={async () => {
                setBusy(c.id);
                await api("/api/session", { body: { role: "clinician", id: c.id } });
                // a full load, so the app shell re-reads the session cookie
                // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                window.location.assign("/care");
              }}
              className="flex w-full cursor-pointer items-center gap-3 rounded-[16px] bg-white px-4 py-3.5 text-left ring-1 ring-[#5d2d4c]/[0.06] hover:ring-[#5d2d4c]/15 disabled:opacity-60"
            >
              <span className="grid h-10 w-10 place-items-center rounded-full bg-[#f6e1ee] text-[0.9rem] font-semibold text-[#6e1f4d]">{c.name.split(" ").map((w) => w[0]).join("")}</span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{c.name}</span>
                <span className="block text-[0.85rem] text-muted">{c.title}</span>
              </span>
            </button>
          ))}
          {!data ? [0, 1, 2].map((i) => <div key={i} className="h-[66px] animate-pulse rounded-[16px] bg-[#5d2d4c]/[0.04]" />) : null}
        </div>
      </div>
    </main>
  );
}
