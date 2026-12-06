// Notifications to her phone. Web Push to every browser she has subscribed (her installed app),
// with VAPID keys generated once and kept in the database. If she has no working subscription and
// has set an ntfy topic in Settings, the same short text goes to ntfy instead.
// Payloads never carry health data: only the title and body she would see on a lock screen.

import { readSettings } from "./settings";
import webpush from "web-push";
import { db, getMeta, setMeta } from "./db";

export interface PushLog {
  t: number;
  patient: string;
  via: "webpush" | "ntfy" | "none";
  title: string;
  ok: boolean;
}

const g = globalThis as unknown as { __hbPushLog?: PushLog[] };
export function pushLog(): PushLog[] {
  return (g.__hbPushLog ??= []);
}

export function vapidPublicKey(): string {
  return keys().publicKey;
}

function keys(): { publicKey: string; privateKey: string } {
  const raw = getMeta("vapid");
  if (raw) return JSON.parse(raw);
  const k = webpush.generateVAPIDKeys();
  setMeta("vapid", JSON.stringify(k));
  return k;
}

const settings = readSettings;

/** The browsers' own push services. A subscription anywhere else would let the server be pointed at
 * an arbitrary host (an internal one, say), so it is refused. */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/, /^web\.push\.apple\.com$/, /\.push\.apple\.com$/];
const MAX_SUBS = 5;

export function saveSubscription(patient: string, sub: { endpoint: string; keys: { p256dh: string; auth: string } }): void {
  let host = "";
  try {
    const u = new URL(sub?.endpoint ?? "");
    if (u.protocol === "https:") host = u.hostname;
  } catch {
    /* not a URL */
  }
  if (!PUSH_HOSTS.some((h) => h.test(host)) || typeof sub.keys?.p256dh !== "string" || typeof sub.keys?.auth !== "string") throw new Error("bad subscription");
  // a few phones each, the oldest going first
  const mine = db().prepare("SELECT endpoint FROM push_subs WHERE patient_id = ? AND endpoint != ? ORDER BY created_at DESC").all(patient, sub.endpoint) as { endpoint: string }[];
  for (const old of mine.slice(MAX_SUBS - 1)) removeSubscription(old.endpoint, patient);
  db().prepare("INSERT INTO push_subs (endpoint, patient_id, keys, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET patient_id = excluded.patient_id, keys = excluded.keys, created_at = excluded.created_at").run(sub.endpoint, patient, JSON.stringify(sub.keys), Date.now());
}

/** Stop pushes to one of her own phones (never someone else's). */
export function removeSubscription(endpoint: string, patient: string): void {
  db().prepare("DELETE FROM push_subs WHERE endpoint = ? AND patient_id = ?").run(endpoint, patient);
}

async function viaWebPush(patient: string, payload: string): Promise<boolean> {
  const subs = db().prepare("SELECT endpoint, keys FROM push_subs WHERE patient_id = ?").all(patient) as { endpoint: string; keys: string }[];
  if (!subs.length) return false;
  const k = keys();
  webpush.setVapidDetails(process.env.HB_VAPID_SUBJECT || "mailto:care-team@example.invalid", k.publicKey, k.privateKey);
  let any = false;
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: JSON.parse(s.keys) }, payload, { TTL: 3600, timeout: 8000 });
      any = true;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) removeSubscription(s.endpoint, patient); // the browser dropped it
    }
  }
  return any;
}

async function viaNtfy(topic: string, title: string, body: string, url: string): Promise<boolean> {
  const server = process.env.HB_NTFY_URL || "https://ntfy.sh";
  try {
    const r = await fetch(`${server}/${encodeURIComponent(topic)}`, {
      method: "POST",
      body,
      headers: { Title: title, Click: (process.env.HB_PUBLIC_ORIGIN || "") + url, Tags: "baby" },
    });
    return r.ok;
  } catch {
    return false;
  }
}

/** Fire and forget: never blocks or fails the request that caused it. */
export function notifyMother(patient: string, title: string, body: string, url: string): void {
  const s = settings(patient);
  if (s.notifications === false) return;
  const payload = JSON.stringify({ title, body, url, tag: url });
  void (async () => {
    let via: PushLog["via"] = "none";
    let ok = await viaWebPush(patient, payload).catch(() => false);
    if (ok) via = "webpush";
    else if (s.ntfy_topic) {
      ok = await viaNtfy(s.ntfy_topic, title, body, url);
      via = "ntfy";
    }
    const log = pushLog();
    log.push({ t: Date.now(), patient, via, title, ok });
    if (log.length > 200) log.splice(0, log.length - 200);
  })();
}
