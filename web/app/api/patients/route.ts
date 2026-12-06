import type { NextRequest } from "next/server";
import { handle, need } from "@/lib/server/api";
import { patients } from "@/lib/server/read";

export async function GET(req: NextRequest) {
  return handle(() => {
    need(req, "clinician");
    return { patients: patients() };
  });
}
