// Clinic settings, stored in the database so a care team can change them without a redeploy.
import { getMeta, setMeta } from "./db";

/** The number her Call buttons dial: the clinic's own setting, else HB_CARE_LINE, else none. */
export function careLine(): string | null {
  return getMeta("care_line") || process.env.HB_CARE_LINE || null;
}

/** A dialable number (digits, spaces, + - ( ) and dots, 3 to 20 digits; "(512) 555-0142" is fine), or "" to clear. */
export function setCareLine(raw: string): void {
  const v = raw.trim();
  if (v && !(/^[+\d(][\d\s().-]*$/.test(v) && (v.match(/\d/g) ?? []).length >= 3 && (v.match(/\d/g) ?? []).length <= 20)) throw new Error("not a phone number");
  setMeta("care_line", v);
}
