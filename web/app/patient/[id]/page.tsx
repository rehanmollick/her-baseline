import { Suspense } from "react";
import { PatientRoute } from "@/components/clinician/PatientRoute";

export default function Page({ params }: PageProps<"/patient/[id]">) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-[1500px] px-6 py-8 text-muted">Loading…</div>}>
      <PatientRoute params={params} />
    </Suspense>
  );
}
