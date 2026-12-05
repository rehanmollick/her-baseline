import type { Metadata } from "next";
import { ModelCard } from "@/components/pages/ModelCard";

export const metadata: Metadata = { title: "Model card" };

export default function Page() {
  return <ModelCard />;
}
