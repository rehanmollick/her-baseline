import type { Metadata } from "next";
import { Presenter } from "@/components/presenter/Presenter";

// Hidden: not linked from either app. Controls for the simulator only, and both apps on one screen.
export const metadata: Metadata = { title: "Presenter", robots: { index: false } };
export const instant = false;

export default function Page() {
  return <Presenter />;
}
