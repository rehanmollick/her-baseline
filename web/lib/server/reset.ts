// The presenter's reset: simulated patients start over (history up to last night, no scenario).
// Real bands are untouched.
import { publish } from "./bus";
import { db, tx } from "./db";
import { SIM } from "./registry";
import { runSimulator } from "./simulator";

export async function resetSimulated(origin: string) {
  const ids = SIM.map((p) => p.id);
  tx(() => {
    const d = db();
    for (const t of ["notes", "readings", "flags", "checkins", "events", "nights", "samples", "push_subs"]) {
      d.prepare(`DELETE FROM ${t} WHERE patient_id IN (${ids.map(() => "?").join(",")})`).run(...ids);
    }
  });
  const out = await runSimulator(origin, ["reset"]);
  publish({ patient: null, type: "reset" });
  return out;
}
