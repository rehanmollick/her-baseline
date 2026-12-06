// Her settings and consent, stored per account in the meta table. Consent is enforced where the
// data flows: check-ins off means the band never asks her (the care team is told instead), and mood
// sharing off means her daily face stays on her phone.
import { getMeta, setMeta } from "./db";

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

export const DEFAULT_SETTINGS: Settings = { share_nights: true, share_mood: true, checkins: true, notifications: true, units: "F", consented_at: null, ntfy_topic: null };

export function readSettings(id: string): Settings {
  const raw = getMeta(`settings:${id}`);
  return { ...DEFAULT_SETTINGS, ...(raw ? JSON.parse(raw) : {}) };
}

export function writeSettings(id: string, s: Settings): void {
  setMeta(`settings:${id}`, JSON.stringify(s));
}
