import type { Metadata } from "next";
import { BuiltOnSensorBio } from "@/components/about/BuiltOnSensorBio";

export const metadata: Metadata = { title: "Built on Sensor Bio" };

export default function Page() {
  return <BuiltOnSensorBio />;
}
