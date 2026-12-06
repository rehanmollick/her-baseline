// POST a blood pressure reading: { systolic, diastolic, heart_rate?, checkin? }
import type { NextRequest } from "next/server";
import { body, handle, need } from "@/lib/server/api";
import { addReading } from "@/lib/server/care";

export async function POST(req: NextRequest) {
  return handle(async () => addReading(need(req, "mother").id, await body<{ systolic: number; diastolic: number; heart_rate?: number | null; checkin?: number | null }>(req)));
}
