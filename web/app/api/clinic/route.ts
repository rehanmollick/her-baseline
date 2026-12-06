// The clinic's own settings, set by its care team: today, the care line her Call buttons dial.
// GET (clinician) returns them; POST { care_line } changes them ("" clears back to HB_CARE_LINE).
import type { NextRequest } from "next/server";
import { body, handle, HttpError, need } from "@/lib/server/api";
import { publish } from "@/lib/server/bus";
import { careLine, setCareLine } from "@/lib/server/clinic";

export async function GET(req: NextRequest) {
  return handle(() => {
    need(req, "clinician");
    return { care_line: careLine(), from_env: Boolean(process.env.HB_CARE_LINE) };
  });
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    need(req, "clinician");
    const b = await body<{ care_line?: unknown }>(req);
    if (typeof b.care_line !== "string") throw new HttpError(400, "care_line must be a phone number or empty");
    setCareLine(b.care_line);
    publish({ patient: null, type: "clinic" });
    return { care_line: careLine() };
  });
}
