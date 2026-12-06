// GET her own data (signed in to the app as a mother).
import type { NextRequest } from "next/server";
import { handle, need } from "@/lib/server/api";
import { motherView } from "@/lib/server/read";

export async function GET(req: NextRequest) {
  return handle(() => motherView(need(req, "mother").id));
}
