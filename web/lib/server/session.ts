// Sign-in for the two apps. Accounts are fixed (three mothers, three clinicians); a session is a
// signed cookie, HMAC-SHA256 with a secret kept in the database, so it survives restarts.

import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { getMeta, setMeta } from "./db";

/** One cookie per role, so one browser can be signed in to her app and the console at once. */
export function cookieName(role: Session["role"]): string {
  return role === "mother" ? "hb_mother" : "hb_clinician";
}

export const CLINICIANS = [
  { id: "jlee", name: "Jordan Lee", title: "RN, postpartum nurse line" },
  { id: "srivera", name: "Sam Rivera", title: "MD, obstetrics" },
  { id: "apatel", name: "Asha Patel", title: "CNM, midwife" },
] as const;

export const MOTHERS = ["S-02", "S-01", "R-01"] as const;

export interface Session {
  role: "mother" | "clinician";
  id: string;
}

function secret(): string {
  let s = process.env.HB_SECRET || getMeta("session_secret");
  if (!s) {
    s = randomBytes(32).toString("hex");
    setMeta("session_secret", s);
  }
  return s;
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

export function encodeSession(s: Session): string {
  const p = Buffer.from(JSON.stringify(s)).toString("base64url");
  return `${p}.${sign(p)}`;
}

export function readSession(req: NextRequest, role: Session["role"]): Session | null {
  const raw = req.cookies.get(cookieName(role))?.value;
  if (!raw) return null;
  const [p, mac] = raw.split(".");
  if (!p || !mac) return null;
  const want = Buffer.from(sign(p));
  const got = Buffer.from(mac);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const s = JSON.parse(Buffer.from(p, "base64url").toString()) as Session;
    if (s.role !== role) return null;
    if (s.role === "mother" && (MOTHERS as readonly string[]).includes(s.id)) return s;
    if (s.role === "clinician" && CLINICIANS.some((c) => c.id === s.id)) return s;
  } catch {
    /* bad cookie */
  }
  return null;
}

export function clinicianName(id: string | null | undefined): string | null {
  return CLINICIANS.find((c) => c.id === id)?.name ?? null;
}
