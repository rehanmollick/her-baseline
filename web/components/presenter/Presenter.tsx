"use client";

// The presenter's screen: the simulator's controls (simulated patients only) and her phone next to
// the care console. Both panes are the real apps in frames, signed in as two different people.

import { useEffect, useState } from "react";
import { api } from "@/lib/client/api";

// Priya's mastitis is the lead story, so she comes first and her phone is the one showing
const PATIENTS = [
  { id: "S-01", name: "Priya", suggest: "mastitis" },
  { id: "S-02", name: "Maya", suggest: "preeclampsia" },
  { id: "S-03", name: "Ana", suggest: "hemorrhage" },
  { id: "S-04", name: "Grace", suggest: "heart_failure" },
];
const SCENARIOS = ["preeclampsia", "mastitis", "hemorrhage", "heart_failure"];

interface SimStatus {
  patients?: Record<string, { posted_through: string; scenarios: { name: string }[] }>;
}

export function Presenter() {
  const [mother, setMother] = useState("S-01");
  const [frame, setFrame] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState<SimStatus | null>(null);
  const [scen, setScen] = useState<Record<string, string>>(Object.fromEntries(PATIENTS.map((p) => [p.id, p.suggest])));
  const [ready, setReady] = useState(false);
  const run = async (label: string, body: Record<string, unknown>) => {
    setBusy(label);
    await api("/api/presenter", { body }).catch(() => undefined);
    setStatus(await api<SimStatus>("/api/presenter", { body: { op: "status" } }).catch(() => null));
    setBusy(null);
  };
  useEffect(() => {
    (async () => {
      await api("/api/session", { body: { role: "clinician", id: "jlee" } });
      await api("/api/session", { body: { role: "mother", id: mother } });
      setStatus(await api<SimStatus>("/api/presenter", { body: { op: "status" } }).catch(() => null));
      setReady(true);
      setFrame((f) => f + 1);
    })();
  }, [mother]);
  return (
    <main className="flex h-[100dvh] flex-col bg-[#f3dfeb]" data-testid="presenter">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-[#5d2d4c]/[0.08] bg-white px-5 py-2.5 text-[0.85rem]">
        <span className="font-semibold">Simulator</span>
        {PATIENTS.map((p) => {
          const st = status?.patients?.[p.id];
          return (
            <span key={p.id} className="flex max-w-full flex-wrap items-center gap-1.5 rounded-[18px] bg-[#fcedf6] py-1 pl-3 pr-1" data-testid={`sim-${p.id}`}>
              <span className="font-medium">{p.name}</span>
              <span className="tnum text-[0.75rem] text-muted">{st ? st.posted_through.slice(5) : ""}</span>
              {st?.scenarios?.length ? <span className="rounded bg-[#f5e6d2] px-1.5 text-[0.7rem] font-semibold text-[#74490f]">{st.scenarios.map((s) => s.name).join(", ")}</span> : null}
              <select value={scen[p.id]} onChange={(e) => setScen({ ...scen, [p.id]: e.target.value })} className="h-7 cursor-pointer rounded-full bg-white px-2 text-[0.8rem] ring-1 ring-[#5d2d4c]/10">
                {SCENARIOS.map((s) => (
                  <option key={s} value={s}>
                    {s.replace("_", " ")}
                  </option>
                ))}
              </select>
              <button type="button" disabled={!!busy} onClick={() => run(`inject ${p.id}`, { op: "inject", patient: p.id, scenario: scen[p.id] })} className="h-7 cursor-pointer rounded-full bg-white px-2.5 font-medium ring-1 ring-[#5d2d4c]/10 disabled:opacity-50" data-testid={`inject-${p.id}`}>
                Inject
              </button>
              <button type="button" disabled={!!busy} onClick={() => run(`advance ${p.id}`, { op: "advance", patient: p.id })} className="h-7 cursor-pointer rounded-full bg-ink px-2.5 font-medium text-white disabled:opacity-50" data-testid={`advance-${p.id}`}>
                +1 night
              </button>
            </span>
          );
        })}
        <button type="button" disabled={!!busy} onClick={() => run("reset", { op: "reset" })} className="ml-auto h-8 cursor-pointer rounded-full px-3 font-medium text-[#a53b43] ring-1 ring-[#5d2d4c]/10 disabled:opacity-50" data-testid="sim-reset">
          Reset demo
        </button>
        {busy ? <span className="text-muted">{busy}…</span> : null}
      </div>
      <div className="flex min-h-0 flex-1 justify-center gap-6 p-5 lg:justify-start">
        <div className="flex min-w-0 shrink-0 flex-col items-center gap-3">
          <div className="flex rounded-full bg-[#5d2d4c]/[0.06] p-1 text-[0.82rem]">
            {[{ id: "S-01", n: "Priya" }, { id: "S-02", n: "Maya" }, { id: "R-01", n: "R-01" }].map((m) => (
              <button key={m.id} type="button" onClick={() => setMother(m.id)} className={`cursor-pointer rounded-full px-3 py-1 font-medium ${mother === m.id ? "bg-white shadow-sm" : "text-muted"}`} data-testid={`phone-as-${m.id}`}>
                {m.n}
              </button>
            ))}
          </div>
          <div className="relative rounded-[54px] bg-[#0e0f12] p-[11px] shadow-[0_40px_80px_-30px_rgba(0,0,0,0.5)]" style={{ width: "min(412px, calc(100vw - 40px))", height: "min(866px, calc(100dvh - 130px))" }}>
            <div className="h-full w-full overflow-hidden rounded-[44px] bg-[#fdf2f8]">{ready ? <iframe key={`p${frame}`} src="/app" title="Her app" className="h-full w-full" /> : null}</div>
          </div>
        </div>
        {/* the split needs a wide screen; narrower, the phone alone */}
        <div className="hidden min-w-0 flex-1 overflow-hidden rounded-[18px] bg-white shadow-[0_20px_50px_-30px_rgba(0,0,0,0.35)] ring-1 ring-[#5d2d4c]/[0.06] lg:block">
          {ready ? <iframe key={`c${frame}`} src="/care" title="Care console" className="h-full w-full" /> : null}
        </div>
      </div>
    </main>
  );
}
