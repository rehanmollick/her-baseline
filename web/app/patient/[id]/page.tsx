import { Suspense } from "react";
import { PatientRoute } from "@/components/clinician/PatientRoute";
import { PageSkeleton } from "@/components/ui/Skeleton";

export default function Page({ params }: PageProps<"/patient/[id]">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <PatientRoute params={params} />
    </Suspense>
  );
}
