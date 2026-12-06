// Who is monitored. Simulated mothers carry a first name and a short line (ages and births from
// their written vignettes); real bands stay pseudonymous.

import { db } from "./db";

export const SIM = [
  { id: "S-02", name: "Maya", age: 34, line: "First baby, C-section" },
  { id: "S-01", name: "Priya", age: 29, line: "First baby, breastfeeding" },
  { id: "S-03", name: "Ana", age: 31, line: "Second baby" },
  { id: "S-04", name: "Grace", age: 37, line: "Twins, C-section" },
];

export const REAL = ["R-01", "R-05", "R-07", "R-17", "R-19", "R-21", "R-32", "R-34"];

export function ensurePatients(): void {
  const d = db();
  const ins = d.prepare("INSERT OR IGNORE INTO patients (id, kind, name, age, line, delivered, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)");
  const now = Date.now();
  for (const p of SIM) ins.run(p.id, "sim", p.name, p.age, p.line, null, now);
  const line = (id: string) => (id === "R-01" ? "Real Sensor Bio band, with the raw signal export" : "Real Sensor Bio band");
  for (const id of REAL) ins.run(id, "real", id, null, line(id), null, now);
  // databases made by an earlier build: the same plain line
  const up = d.prepare("UPDATE patients SET line = ? WHERE id = ? AND line != ?");
  for (const id of REAL) up.run(line(id), id, line(id));
}
