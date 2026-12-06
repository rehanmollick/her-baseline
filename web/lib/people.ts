// The people behind the simulated patients. Ages, births and feeding come from each patient's
// written vignette; the first names are ours. Real bands stay pseudonymous (R-01) on purpose.

import { daysPostpartum } from "./format";

interface Person {
  name: string;
  age: number;
  /** one short line, without the day count */
  line: string;
}

const PEOPLE: Record<string, Person> = {
  "S-02": { name: "Maya", age: 34, line: "First baby, C-section" },
  "S-01": { name: "Priya", age: 29, line: "First baby, breastfeeding" },
  "S-03": { name: "Ana", age: 31, line: "Second baby" },
  "S-04": { name: "Grace", age: 37, line: "Twins, C-section" },
};

type Who = { id: string; delivered?: string | null };

export function personOf(id: string): Person | null {
  return PEOPLE[id] ?? null;
}

/** "Maya" for a simulated mother, "R-01" for a real band. */
export function nameOf(p: Who): string {
  return PEOPLE[p.id]?.name ?? p.id;
}

/** "Maya, 34 · First baby, C-section · Day 5" */
export function lineOf(p: Who, t: number): string | null {
  const who = PEOPLE[p.id];
  if (!who) return null;
  const day = daysPostpartum(p.delivered, t);
  return `${who.name}, ${who.age} · ${who.line}${day !== null && day >= 0 ? ` · Day ${day}` : ""}`;
}

/** The line without the name, for under a name that is already shown. */
export function subLineOf(p: Who, t: number): string | null {
  const who = PEOPLE[p.id];
  if (!who) return null;
  const day = daysPostpartum(p.delivered, t);
  return `${who.age} · ${who.line}${day !== null && day >= 0 ? ` · Day ${day}` : ""}`;
}
