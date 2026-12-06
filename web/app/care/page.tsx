import { Worklist } from "@/components/console/pages/Worklist";

// The console is signed-in and rendered on the client; there is no static shell to validate.
export const instant = false;

export default function Page() {
  return <Worklist />;
}
