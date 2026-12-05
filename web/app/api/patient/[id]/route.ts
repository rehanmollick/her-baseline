import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { NextRequest } from "next/server";

const ROOT = join(process.cwd(), "..");
const ID = /^[RS]-\d{2}$/;

/** One patient: the band's latest synced and re-scored data when there is some, else the shipped artifact. */
export async function GET(_req: NextRequest, ctx: RouteContext<"/api/patient/[id]">) {
  const { id } = await ctx.params;
  if (!ID.test(id)) return Response.json({ error: "bad id" }, { status: 400 });
  const synced = join(ROOT, "data", "live", "patients", `${id}.json`);
  const shipped = join(process.cwd(), "public", "artifacts", "patients", `${id}.json`);
  const path = id.startsWith("R-") && existsSync(synced) ? synced : shipped;
  try {
    const body = await readFile(path, "utf8");
    return new Response(body, { headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Source": path === synced ? "synced" : "shipped" } });
  } catch {
    return Response.json({ error: "not found" }, { status: 404 });
  }
}
