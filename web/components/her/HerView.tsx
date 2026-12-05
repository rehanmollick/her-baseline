"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { DataTag } from "@/components/ui/DataTag";
import { usePatient } from "@/lib/hooks";
import { HerApp } from "./HerApp";

export const LEAD = [
  { id: "S-02", label: "Blood pressure" },
  { id: "S-01", label: "Infection" },
  { id: "R-01", label: "Real band" },
];

/** A modern phone: 390 x 844 points, scaled down to fit the window. */
export function Phone({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="relative shrink-0 rounded-[58px] bg-[#0e0f12] p-[12px] shadow-[0_50px_100px_-30px_rgba(22,23,26,0.45),0_0_0_1.5px_#2a2c33_inset]"
      style={{ width: 414, height: "min(868px, calc(100dvh - 250px))", minHeight: 620 }}
    >
      <div className="relative h-full w-full overflow-hidden rounded-[46px] bg-[#fbfaf7]">
        <div aria-hidden className="pointer-events-none absolute left-1/2 top-[11px] z-50 h-[32px] w-[118px] -translate-x-1/2 rounded-full bg-[#0e0f12]" />
        {children}
        <div aria-hidden className="pointer-events-none absolute bottom-[8px] left-1/2 z-50 h-[5px] w-[134px] -translate-x-1/2 rounded-full bg-black/80" />
      </div>
    </div>
  );
}

export function HerView() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const id = params.get("patient") ?? "S-02";
  const { data: patient, error } = usePatient(id);
  return (
    <main className="mx-auto flex max-w-[1100px] flex-col items-center px-4 pb-10 pt-6" data-testid="her-view">
      <div className="mb-5 flex items-center gap-3">
        <div className="flex rounded-full bg-black/[0.05] p-1" role="tablist" aria-label="Whose phone">
          {LEAD.map((p) => (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={p.id === id}
              onClick={() => router.replace(`${pathname}?patient=${p.id}`, { scroll: false })}
              className={`cursor-pointer rounded-full px-4 py-1.5 text-[0.86rem] font-medium transition-all ${p.id === id ? "bg-white text-ink shadow-[0_1px_3px_rgba(0,0,0,0.12)]" : "text-muted hover:text-ink"}`}
            >
              {p.label}
            </button>
          ))}
        </div>
        {patient ? <DataTag tag={patient.tag} size="sm" /> : null}
      </div>
      <Phone>{patient ? <HerApp key={patient.id} patient={patient} /> : <div className="grid h-full place-items-center text-muted">{error ?? "Loading…"}</div>}</Phone>
      <Link href={`/patient/${id}`} className="mt-5 text-[0.86rem] font-medium text-muted hover:text-ink" data-testid="open-care-view">
        Care team view →
      </Link>
    </main>
  );
}
