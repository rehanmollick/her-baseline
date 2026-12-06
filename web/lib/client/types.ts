// Shapes the API returns (see lib/server/read.ts).
import type { Night } from "../types";

export type Tone = 0 | 1 | 2 | 3 | "care" | "calm";

export interface StatusView {
  key: "quiet" | "nodata" | "watch" | "checkin" | "waiting" | "routed" | "acknowledged" | "called";
  word: string;
  tone: Tone;
  urgency: string | null;
  flagId: number | null;
  reason: string | null;
}

export interface PatientSummary {
  id: string;
  kind: "sim" | "real";
  name: string;
  age: number | null;
  line: string | null;
  delivered: string | null;
  status: StatusView;
  openFlags: number;
  nights: number;
  last: { date: string; t: number; level: number; grade: string; headline: string } | null;
  week: { date: string; level: number; dev: number }[];
  lastSync: { at: number; ok: boolean; newNights: number | null } | null;
  device: { type: string | null; battery_pct: number | null; last_upload_ms: number | null } | null;
  /** can a check-in reach her phone */
  reachable: boolean;
}

export interface FlagView {
  id: number;
  patient: string;
  patientName: string;
  patientKind: "sim" | "real";
  kind: "watch" | "checkin" | "routed";
  level: number;
  urgency: string | null;
  reason: string;
  status: "new" | "acknowledged" | "called" | "resolved";
  assignee: string | null;
  assigneeName: string | null;
  resolution: string | null;
  nightDate: string | null;
  checkinId: number | null;
  overdue: boolean;
  openedAt: number;
  updatedAt: number;
  /** who touched it last (a clinician id, "engine" or "rules") */
  lastActor: string | null;
  notes: { id: number; author: string; authorName: string | null; text: string; t: number }[];
}

export interface CheckinView {
  id: number;
  kind: string;
  nightDate: string | null;
  sentAt: number;
  answeredAt: number | null;
  answers: Record<string, boolean> | null;
  temperatureC: number | null;
  quick: string | null;
  status: "open" | "waiting" | "routed" | "reassured" | "expired";
  outcome: { level: number | null; urgency: string | null; route: string | null; criterion: string | null; status: string; emergency_first?: boolean } | null;
  readings: { t: number; systolic: number; diastolic: number }[];
  /** what made the band ask */
  reason: string | null;
  /** open past the time the care team is asked to chase it */
  overdue: boolean;
}

export interface EventView {
  id: number;
  t: number;
  type: string;
  actor: string;
  actorName: string | null;
  data: Record<string, unknown> | null;
}

export interface PatientDetail {
  patient: PatientSummary;
  nights: Night[];
  flags: FlagView[];
  checkins: CheckinView[];
  events: EventView[];
}

export interface MotherView {
  /** the clinic's care line, dialled by her Call buttons */
  careLine: string | null;
  /** her temperature unit, from Settings */
  units: "F" | "C";
  /** whether a check-in can reach her phone (push or ntfy set up) */
  reachable: boolean;
  patient: Omit<PatientSummary, "status" | "openFlags">;
  nights: Night[];
  flags: { id: number; kind: "checkin" | "routed"; status: FlagView["status"]; urgency: string | null; updatedAt: number; checkinId: number | null; resolution: string | null }[];
  checkins: CheckinView[];
  events: EventView[];
}

export interface Session {
  role: "mother" | "clinician";
  id: string;
}
