"use client";

// A blood pressure reading she takes on her own. The same rule as a check-in decides it: one reading
// asks for a second; a severe one, or two above range, goes to her care team.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useMe } from "@/components/app/MotherShell";
import { SendError } from "@/components/app/common";
import { Outcome, type OutcomeView } from "@/components/app/Outcome";
import { BigButton, Calling, Cuff } from "@/components/app/screens";
import { Orb } from "@/components/her/Orb";
import { api } from "@/lib/client/api";

type R = OutcomeView & { level: number | null; readings?: { systolic: number; diastolic: number }[] };

export default function LogReading() {
  const router = useRouter();
  const { me, reload } = useMe();
  const [n, setN] = useState(1);
  const [res, setRes] = useState<R | null>(null);
  const [calling, setCalling] = useState<null | "care" | "911">(null);
  const [failed, setFailed] = useState(false);
  const save = async (s: number, d: number, pulse: number | null) => {
    try {
      const r = await api<R>("/api/me/readings", { body: { systolic: s, diastolic: d, heart_rate: pulse } });
      setRes(r);
      reload();
    } catch {
      setFailed(true);
    }
  };
  if (calling) return <div className="h-[100dvh]"><Calling who={calling} urgent={(res as { urgency?: string } | null)?.urgency === "now"} number={me?.careLine} onEnd={() => router.push("/app")} /></div>;
  if (!res)
    return (
      <div className="h-[100dvh]" data-testid="log-flow">
        <Cuff n={n} title={n === 1 ? "Log a reading" : "Second reading"} onSave={save} onBack={() => router.push("/app")} />
        {failed ? <SendError onClose={() => setFailed(false)} /> : null}
      </div>
    );
  const chips = (res.readings ?? []).map((r) => `${r.systolic}/${r.diastolic}`);
  if ((res.level ?? 0) >= 3) return <Outcome o={{ ...res, status: "routed" }} chips={chips} onDone={() => router.push("/app")} onCall={setCalling} />;
  const again = res.level === 2;
  return (
    <div className="flex min-h-[100dvh] flex-col px-6 pb-[calc(env(safe-area-inset-bottom)+24px)] pt-[calc(env(safe-area-inset-top)+40px)]" data-testid="logged" data-level={res.level ?? 1}>
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <Orb tone={again ? "checkin" : "baseline"} size={120} />
        <h2 className="font-title mt-8 text-[36px] leading-[1.05] text-ink" data-testid="logged-title">
          {again ? "Saved. One more, please." : "Saved. In range."}
        </h2>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          {chips.map((c) => (
            <span key={c} className="tnum rounded-full bg-white px-4 py-1.5 text-[18px] font-semibold text-ink ring-1 ring-[#5d2d4c]/5">
              {c}
            </span>
          ))}
        </div>
        <p className="mt-4 text-[16px] text-muted">{again ? "It's a little above range, so let's confirm it: rest for 5 minutes, then take it again. Your care team will see both." : "Your care team can see it."}</p>
      </div>
      <div className="space-y-2">
        {again ? (
          <BigButton
            onClick={() => {
              setN(n + 1);
              setRes(null);
            }}
            testid="log-again"
          >
            Take a second reading
          </BigButton>
        ) : null}
        <BigButton tone={again ? "soft" : "ink"} onClick={() => router.push("/app")} testid="logged-done">
          Done
        </BigButton>
      </div>
    </div>
  );
}
