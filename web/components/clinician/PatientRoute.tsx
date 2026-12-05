"use client";

import { use } from "react";
import { PatientPage } from "@/components/care/PatientPage";

export function PatientRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <PatientPage id={decodeURIComponent(id)} />;
}
