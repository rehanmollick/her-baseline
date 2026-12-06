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
  const s = readSession(req, role);
  if (!s) throw new HttpError(401, role === "mother" ? "sign in to the app" : "sign in to the care console");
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
    // our own errors say what was wrong; a runtime fault (bad input reaching code that expected better) says nothing more
    const internal = e instanceof TypeError || e instanceof ReferenceError || e instanceof RangeError || e instanceof SyntaxError;
    return Response.json({ error: internal ? "bad request" : e instanceof Error ? e.message : "error" }, { status });
  }
}

/** The largest request body any route accepts. The biggest real one, an ingest with 5,000
 * daytime samples, is about 300 KB. */
export const MAX_BODY_BYTES = 2 * 1024 * 1024;

/** The JSON body, read with a size cap: a request over the cap is refused (413) as soon as it
 * crosses it, whether or not it declared a Content-Length. */
export async function body<T>(req: NextRequest, max = MAX_BODY_BYTES): Promise<T> {
  // cross-site request forgery: a form on another site can post text/plain, never application/json,
  // and a browser always says where a cross-origin request came from
  if (!(req.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) throw new HttpError(415, "send JSON");
  const origin = req.headers.get("origin");
  if (origin && origin !== "null") {
    // behind proxies: the first forwarded host, or the Host header; a default port may have been dropped
    const hosts = [req.headers.get("x-forwarded-host")?.split(",")[0]?.trim(), req.headers.get("host")].filter(Boolean) as string[];
    let from = "";
    let fromName = "";
    try {
      const u = new URL(origin);
      from = u.host;
      fromName = u.hostname;
    } catch {
      /* unparseable */
    }
    if (!from || !hosts.some((h) => h === from || h === fromName)) throw new HttpError(403, "cross-site request");
  } else if (origin === "null") throw new HttpError(403, "cross-site request");
  if (Number(req.headers.get("content-length") ?? 0) > max) throw new HttpError(413, "request too large");
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (req.body) {
    const reader = req.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        await reader.cancel().catch(() => undefined);
        throw new HttpError(413, "request too large");
      }
      chunks.push(value);
    }
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as T;
  } catch {
    throw new HttpError(400, "bad json");
  }
}
