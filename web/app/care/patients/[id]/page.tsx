import { PatientChart } from "@/components/console/pages/PatientChart";

// The console is signed-in and rendered on the client; there is no static shell to validate.
export const instant = false;

export default function Page() {
  return <PatientChart />;
}
