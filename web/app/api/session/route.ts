// GET who is signed in to each app; POST { role, id } to sign in; DELETE ?as=mother|clinician to sign out.

import type { NextRequest } from "next/server";
import { body, handle, HttpError } from "@/lib/server/api";
import { db } from "@/lib/server/db";
import { ensurePatients } from "@/lib/server/registry";
import { CLINICIANS, cookieName, encodeSession, MOTHERS, readSession, type Session } from "@/lib/server/session";

function accounts() {
  const rows = db().prepare(`SELECT id, name, kind, age, line FROM patients WHERE id IN (${MOTHERS.map(() => "?").join(",")})`).all(...MOTHERS) as Record<string, unknown>[];
  return { mothers: MOTHERS.map((id) => rows.find((r) => r.id === id)).filter(Boolean), clinicians: CLINICIANS };
}

// signing in needs only the accounts, never the first-start seed
/** Secure on https (the deploy sits behind a TLS proxy); left off on plain-http localhost so it still works there. */
function secure(req: NextRequest): string {
  return req.nextUrl.protocol === "https:" || req.headers.get("x-forwarded-proto") === "https" ? "; Secure" : "";
}

export async function GET(req: NextRequest) {
  return handle(() => {
    ensurePatients();
    return { mother: readSession(req, "mother"), clinician: readSession(req, "clinician"), accounts: accounts() };
  }, { seed: false });
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    const b = await body<Session>(req);
    const ok = (b.role === "mother" && (MOTHERS as readonly string[]).includes(b.id)) || (b.role === "clinician" && CLINICIANS.some((c) => c.id === b.id));
    if (!ok) throw new HttpError(400, "unknown account");
    const res = Response.json({ session: { role: b.role, id: b.id } });
    res.headers.append("Set-Cookie", `${cookieName(b.role)}=${encodeSession({ role: b.role, id: b.id })}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}${secure(req)}`);
    return res;
  }, { seed: false });
}

export async function DELETE(req: NextRequest) {
  const as = req.nextUrl.searchParams.get("as") === "clinician" ? "clinician" : "mother";
  const res = Response.json({ ok: true });
  res.headers.append("Set-Cookie", `${cookieName(as)}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure(req)}`);
  return res;
}
