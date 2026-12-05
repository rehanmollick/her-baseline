import type { Metadata } from "next";
import { SensorBio } from "@/components/pages/SensorBio";

export const metadata: Metadata = { title: "How it uses Sensor Bio" };

export default function Page() {
  return <SensorBio />;
}
