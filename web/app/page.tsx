import type { Metadata } from "next";
import { Ward } from "@/components/clinician/Ward";

export const metadata: Metadata = { title: "Clinician ward" };

export default function Page() {
  return <Ward />;
}
