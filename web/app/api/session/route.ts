// GET who is signed in; POST { role, id } to sign in; DELETE to sign out.

import type { NextRequest } from "next/server";
import { body, handle, HttpError } from "@/lib/server/api";
import { db } from "@/lib/server/db";
import { CLINICIANS, COOKIE, encodeSession, MOTHERS, readSession, type Session } from "@/lib/server/session";

function accounts() {
  const rows = db().prepare(`SELECT id, name, kind, age, line FROM patients WHERE id IN (${MOTHERS.map(() => "?").join(",")})`).all(...MOTHERS) as Record<string, unknown>[];
  return { mothers: MOTHERS.map((id) => rows.find((r) => r.id === id)).filter(Boolean), clinicians: CLINICIANS };
}

export async function GET(req: NextRequest) {
  return handle(() => ({ session: readSession(req), accounts: accounts() }));
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    const b = await body<Session>(req);
    const ok = (b.role === "mother" && (MOTHERS as readonly string[]).includes(b.id)) || (b.role === "clinician" && CLINICIANS.some((c) => c.id === b.id));
    if (!ok) throw new HttpError(400, "unknown account");
    const res = Response.json({ session: { role: b.role, id: b.id } });
    res.headers.append("Set-Cookie", `${COOKIE}=${encodeSession({ role: b.role, id: b.id })}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}`);
    return res;
  });
}

export async function DELETE() {
  const res = Response.json({ ok: true });
  res.headers.append("Set-Cookie", `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  return res;
}
