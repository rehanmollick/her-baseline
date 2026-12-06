// The database: one SQLite file (data/app.db, gitignored) opened once per server process.
// Node's built-in driver (node:sqlite), so there is no native module to build or ship.
//
// Tables
//   patients      who is monitored: simulated mothers and real Sensor Bio bands (pseudonyms only)
//   nights        every night ingested: the engine's input record and its result, one row per date
//   checkins      questions the engine sent her, and what she answered
//   readings      blood pressure, from a check-in or logged on her own
//   flags         the care team's worklist: watch, check-in, routed; new -> acknowledged -> called -> resolved
//   notes         clinician notes on a flag
//   events        append-only timeline of everything that happened (engine, her phone, the care team)
//   sync_runs     Sensor Bio API pulls
//   samples       awake daytime samples (heart rate, pulse amplitude, temperature) for fast patterns
//   push_subs     Web Push subscriptions for her installed app
//   meta          small key/value settings (schema version, seeded-at)

import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS patients (
  id         TEXT PRIMARY KEY,
  kind       TEXT NOT NULL CHECK (kind IN ('sim', 'real')),
  name       TEXT NOT NULL,
  age        INTEGER,
  line       TEXT,
  delivered  TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS nights (
  patient_id  TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  date        TEXT NOT NULL,
  t           INTEGER NOT NULL,
  input       TEXT NOT NULL,
  result      TEXT,
  level       INTEGER,
  grade       TEXT,
  score       INTEGER,
  source      TEXT NOT NULL,
  ingested_at INTEGER NOT NULL,
  PRIMARY KEY (patient_id, date)
);

CREATE TABLE IF NOT EXISTS checkins (
  id            INTEGER PRIMARY KEY,
  patient_id    TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  kind          TEXT NOT NULL,
  night_date    TEXT,
  sent_at       INTEGER NOT NULL,
  answered_at   INTEGER,
  answers       TEXT,
  temperature_c REAL,
  quick         TEXT,
  status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'waiting', 'routed', 'reassured', 'expired')),
  outcome       TEXT
);

CREATE TABLE IF NOT EXISTS readings (
  id         INTEGER PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  checkin_id INTEGER REFERENCES checkins(id) ON DELETE SET NULL,
  t          INTEGER NOT NULL,
  systolic   INTEGER NOT NULL,
  diastolic  INTEGER NOT NULL,
  heart_rate INTEGER,
  source     TEXT NOT NULL CHECK (source IN ('checkin', 'self'))
);

CREATE TABLE IF NOT EXISTS flags (
  id         INTEGER PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL CHECK (kind IN ('watch', 'checkin', 'routed')),
  night_date TEXT,
  checkin_id INTEGER REFERENCES checkins(id) ON DELETE SET NULL,
  level      INTEGER NOT NULL,
  urgency    TEXT,
  reason     TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'acknowledged', 'called', 'resolved')),
  assignee   TEXT,
  resolution TEXT,
  opened_at  INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS flags_open ON flags(status, patient_id);

CREATE TABLE IF NOT EXISTS notes (
  id         INTEGER PRIMARY KEY,
  flag_id    INTEGER REFERENCES flags(id) ON DELETE CASCADE,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  author     TEXT NOT NULL,
  text       TEXT NOT NULL,
  t          INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id         INTEGER PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  t          INTEGER NOT NULL,
  type       TEXT NOT NULL,
  actor      TEXT NOT NULL,
  data       TEXT
);
CREATE INDEX IF NOT EXISTS events_patient ON events(patient_id, t);

CREATE TABLE IF NOT EXISTS sync_runs (
  id          INTEGER PRIMARY KEY,
  patient_id  TEXT NOT NULL,
  started_at  INTEGER NOT NULL,
  finished_at INTEGER,
  ok          INTEGER,
  nights      INTEGER,
  new_nights  INTEGER,
  api_calls   INTEGER,
  error       TEXT,
  trigger     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS push_subs (
  endpoint   TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  keys       TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS samples (
  patient_id TEXT NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  t          INTEGER NOT NULL,
  hr         REAL,
  amp        REAL,
  temp       REAL,
  PRIMARY KEY (patient_id, t)
);

CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

export const DB_PATH = process.env.HB_DB_PATH || join(process.cwd(), "..", "data", "app.db");

const g = globalThis as unknown as { __hbDb?: DatabaseSync };

export function db(): DatabaseSync {
  if (!g.__hbDb) {
    if (DB_PATH !== ":memory:") mkdirSync(dirname(DB_PATH), { recursive: true });
    const d = new DatabaseSync(DB_PATH);
    d.exec(SCHEMA);
    migrate(d);
    g.__hbDb = d;
  }
  return g.__hbDb;
}

/** Additive migrations for databases created by an earlier schema. Each is safe to run twice. */
function migrate(d: DatabaseSync): void {
  const cols = (table: string) => new Set((d.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name));
  // the band's status from /v1/device-info (battery, last upload), as JSON
  if (!cols("patients").has("device")) d.exec("ALTER TABLE patients ADD COLUMN device TEXT");
  // what each Sensor Bio pull cost the API (latency percentiles, protocol, calls per endpoint), as JSON
  if (!cols("sync_runs").has("api")) d.exec("ALTER TABLE sync_runs ADD COLUMN api TEXT");
}

/** Run fn in one transaction: all of an ingest lands, or none of it. */
export function tx<T>(fn: () => T): T {
  const d = db();
  d.exec("BEGIN IMMEDIATE");
  try {
    const out = fn();
    d.exec("COMMIT");
    return out;
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
}

export function getMeta(key: string): string | null {
  const row = db().prepare("SELECT value FROM meta WHERE key = ?").get(key) as { value: string } | undefined;
  return row?.value ?? null;
}

export function setMeta(key: string, value: string): void {
  db().prepare("INSERT INTO meta(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value);
}

/** Close and forget the connection (tests, and the presenter's full reset). */
export function closeDb(): void {
  g.__hbDb?.close();
  g.__hbDb = undefined;
}
