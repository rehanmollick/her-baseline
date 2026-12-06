// The engine's built files under /artifacts hold the real bands' nights (pseudonymized) and the
// Signal tab's raw-PPG summaries. Static files skip the API's session checks, so this gate does it:
// only a signed-in clinician gets them. The path is checked here, case-insensitively, rather than by
// the matcher alone: on a case-insensitive disk (a Mac in dev) /Artifacts/... reads the same file.
import { NextResponse, type NextRequest } from "next/server";
import { readSession } from "@/lib/server/session";

export function proxy(req: NextRequest) {
  let path = req.nextUrl.pathname;
  try {
    path = decodeURIComponent(path);
  } catch {
    /* a malformed escape: judge the raw path */
  }
  if (!path.toLowerCase().startsWith("/artifacts/") && !(path !== req.nextUrl.pathname && req.nextUrl.pathname.toLowerCase().includes("artifacts"))) return NextResponse.next();
  if (!readSession(req, "clinician")) return new NextResponse("sign in", { status: 401 });
  return NextResponse.next();
}

export const config = {
  // everything except the build's own assets and the API (which checks sessions itself)
  matcher: ["/((?!_next/|api/).*)"],
};
