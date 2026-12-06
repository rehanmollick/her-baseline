// Her settings and consent, stored per account. GET to read, POST a partial object to change.
import type { NextRequest } from "next/server";
import { body, handle, need } from "@/lib/server/api";
import { getMeta, setMeta } from "@/lib/server/db";
import { addEvent } from "@/lib/server/care";

export interface Settings {
  share_nights: boolean;
  share_mood: boolean;
  checkins: boolean;
  notifications: boolean;
  units: "F" | "C";
  consented_at: number | null;
  /** fallback when Web Push is not available: her private ntfy topic */
  ntfy_topic: string | null;
}

const DEFAULTS: Settings = { share_nights: true, share_mood: true, checkins: true, notifications: true, units: "F", consented_at: null, ntfy_topic: null };

function read(id: string): Settings {
  const raw = getMeta(`settings:${id}`);
  return { ...DEFAULTS, ...(raw ? JSON.parse(raw) : {}) };
}

export async function GET(req: NextRequest) {
  return handle(() => ({ settings: read(need(req, "mother").id) }));
}

export async function POST(req: NextRequest) {
  return handle(async () => {
    const id = need(req, "mother").id;
    const patch = await body<Partial<Settings>>(req);
    const cur = read(id);
    const next: Settings = { ...cur };
    for (const k of ["share_nights", "share_mood", "checkins", "notifications"] as const) if (typeof patch[k] === "boolean") next[k] = patch[k];
    if (patch.units === "F" || patch.units === "C") next.units = patch.units;
    if (patch.consented_at) next.consented_at = Date.now();
    if (patch.ntfy_topic === null || (typeof patch.ntfy_topic === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(patch.ntfy_topic))) next.ntfy_topic = patch.ntfy_topic;
    setMeta(`settings:${id}`, JSON.stringify(next));
    addEvent(id, Date.now(), "settings", "her", { changed: Object.keys(patch) });
    return { settings: next };
  });
}
