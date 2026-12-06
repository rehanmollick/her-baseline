// In-process change feed. Every write that someone else should see publishes here; the
// /api/stream endpoint forwards it to every open app and console as server-sent events.

export interface Change {
  rev: number;
  t: number;
  patient: string | null;
  type: string;
  /** short human text for a toast, when the change is worth one */
  text?: string;
  /** only her own app hears it (e.g. a mood she keeps private) */
  audience?: "mother";
}

type Listener = (c: Change) => void;
const g = globalThis as unknown as { __hbBus?: { rev: number; listeners: Set<Listener> } };

function bus() {
  if (!g.__hbBus) g.__hbBus = { rev: 1, listeners: new Set() };
  return g.__hbBus;
}

export function publish(c: Omit<Change, "rev" | "t">): void {
  const b = bus();
  b.rev += 1;
  const full: Change = { ...c, rev: b.rev, t: Date.now() };
  b.listeners.forEach((l) => {
    try {
      l(full);
    } catch {
      /* closed stream */
    }
  });
}

export function subscribe(l: Listener): () => void {
  bus().listeners.add(l);
  return () => bus().listeners.delete(l);
}

/** Open live connections (apps and consoles listening right now). */
export function listenerCount(): number {
  return bus().listeners.size;
}

export function currentRev(): number {
  return bus().rev;
}
