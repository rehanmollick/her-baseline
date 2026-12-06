// The engine's built files under /artifacts hold the real bands' nights (pseudonymized) and the
// Signal tab's raw-PPG summaries. Static files skip the API's session checks, so this gate does it:
// only a signed-in clinician gets them.
import { NextResponse, type NextRequest } from "next/server";
import { readSession } from "@/lib/server/session";

export function proxy(req: NextRequest) {
  if (!readSession(req, "clinician")) return new NextResponse("sign in", { status: 401 });
  return NextResponse.next();
}

export const config = {
  matcher: "/artifacts/:path*",
};
