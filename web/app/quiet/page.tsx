import type { Metadata } from "next";
import { Quiet } from "@/components/clinician/Quiet";

export const metadata: Metadata = { title: "Quiet by design" };

export default function Page() {
  return <Quiet />;
}
