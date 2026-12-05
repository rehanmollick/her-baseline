"use client";

import { use } from "react";
import { PatientDetail } from "./PatientDetail";

export function PatientRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <PatientDetail id={decodeURIComponent(id)} />;
}
