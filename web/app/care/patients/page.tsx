import { Patients } from "@/components/console/pages/Patients";

// The console is signed-in and rendered on the client; there is no static shell to validate.
export const instant = false;

export default function Page() {
  return <Patients />;
}
