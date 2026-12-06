import type { Metadata } from "next";
import { Ward } from "@/components/care/Ward";

export const metadata: Metadata = { title: "Care team" };

export default function Page() {
  return <Ward />;
}
