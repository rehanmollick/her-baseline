// Shared plumbing for route handlers: first-start seeding, who is asking, and JSON errors.

import type { NextRequest } from "next/server";
import { ensureSeeded } from "./seed";
import { readSession, type Session } from "./session";

/** Where our own services reach this server (the simulator and the Sensor Bio sync post here). */
export function selfOrigin(): string {
  return process.env.HB_SELF_ORIGIN || `http://127.0.0.1:${process.env.PORT || 3000}`;
}

export class HttpError extends Error {
  status: number;
  constructor(status: number, msg: string) {
    super(msg);
    this.status = status;
  }
}

export function need(req: NextRequest, role: Session["role"]): Session {
  const s = readSession(req);
  if (!s || s.role !== role) throw new HttpError(401, role === "mother" ? "sign in to the app" : "sign in to the care console");
  return s;
}

export async function handle(fn: () => unknown | Promise<unknown>, opts: { seed?: boolean } = {}): Promise<Response> {
  try {
    // the ingest endpoint must not wait for seeding: seeding itself posts to it
    if (opts.seed !== false) await ensureSeeded(selfOrigin());
    const out = await fn();
    return out instanceof Response ? out : Response.json(out, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : (e as { status?: number }).status ?? 400;
    return Response.json({ error: e instanceof Error ? e.message : "error" }, { status });
  }
}

export async function body<T>(req: NextRequest): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    throw new HttpError(400, "bad json");
  }
}
