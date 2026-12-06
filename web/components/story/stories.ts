// Two stories, each one mother's week. The beats are moments in her own data: the clock moves to
// them, nothing else is scripted. She answers and types her readings; the rules decide the rest.

import type { PatientState } from "@/lib/types";

/** Central time (no daylight saving in late Nov / early Dec). */
const ct = (s: string) => Date.parse(s + ":00Z") + 6 * 3600_000;

export type StepKey = "baseline" | "notices" | "asked" | "answers" | "acts";

export const STEPS: { key: StepKey; label: string }[] = [
  { key: "baseline", label: "Baseline" },
  { key: "notices", label: "Band notices" },
  { key: "asked", label: "She's asked" },
  { key: "answers", label: "She answers" },
  { key: "acts", label: "Care team acts" },
];

export interface StoryDef {
  slug: "maya" | "priya";
  patient: string;
  name: string;
  title: string;
  condition: string;
  /** clock times of the first three beats: baseline, band notices, she's asked */
  beats: [number, number, number];
  caption: { baseline: string; notices: string; asked: string };
  /** what to do on her phone when it is the viewer's turn */
  tryHint: string;
  cuffHint?: string;
}

export const STORIES: Record<StoryDef["slug"], StoryDef> = {
  maya: {
    slug: "maya",
    patient: "S-02",
    name: "Maya",
    title: "Maya's week",
    condition: "Preeclampsia after birth",
    beats: [ct("2026-11-29T09:00"), ct("2026-11-30T07:30"), ct("2026-12-01T07:20")],
    caption: {
      baseline: "Maya is home. Her band learns her normal.",
      notices: "Her pulse shape drifted overnight. Only her care team sees.",
      asked: "A second night. Her phone asks for a cuff reading.",
    },
    tryHint: "Tap the notification on her phone",
    cuffHint: "Type any reading. Try 118/76, 150/95 or 165/110.",
  },
  priya: {
    slug: "priya",
    patient: "S-01",
    name: "Priya",
    title: "Priya's week",
    condition: "Mastitis while breastfeeding",
    beats: [ct("2026-11-28T09:00"), ct("2026-11-29T07:30"), ct("2026-11-30T07:20")],
    caption: {
      baseline: "Priya is breastfeeding at home. Her band learns her normal.",
      notices: "Heart rate and breathing rose overnight. Only her team sees.",
      asked: "Night two, temperature up too. Her phone checks in.",
    },
    tryHint: "Tap the notification and answer as her",
  },
};

export interface Beat {
  /** index into STEPS of the step in progress */
  step: number;
  /** the whole story has played out */
  complete: boolean;
  caption: string;
  hint: string | null;
  /** whose turn it is: the clock (Next), her phone, or the care team */
  turn: "next" | "her" | "care" | "done";
}

/** Where the story stands, read from the live state (never from a script). */
export function beatOf(def: StoryDef, s: PatientState, t: number): Beat {
  const n = def.name;
  if (s.status === "under_care") return { step: 4, complete: true, caption: `Resolved. ${n} is back to quiet monitoring.`, hint: null, turn: "done" };
  if (s.status === "reassured") {
    const c = s.cuff.length ? "Readings in range. Stood down. Nobody was bothered." : s.quick === "rough_night" ? "Just a rough night. Stood down, quietly." : "She feels fine. Stood down. Nobody was bothered.";
    return { step: 4, complete: true, caption: c, hint: null, turn: "done" };
  }
  if (s.status === "routed") {
    if (s.acknowledged_t === null) {
      const c = s.emergency_first ? "Emergency signs. Her phone says call 911." : s.urgency === "now" ? "Severe. Her care team is told to call now." : "Her care team is asked to call today.";
      return { step: 4, complete: false, caption: c, hint: "Acknowledge on the care team side", turn: "care" };
    }
    if (s.outreach) return { step: 4, complete: false, caption: `Her care team called ${n}. Resolve when she's safe.`, hint: "Resolve when you're done", turn: "care" };
    return { step: 4, complete: false, caption: `Acknowledged. ${n}'s phone shows her team is on it.`, hint: "Call her, then resolve", turn: "care" };
  }
  if (s.status === "checkin") {
    if (s.answers) return { step: 3, complete: false, caption: "She answered. Now her cuff reading.", hint: def.cuffHint ?? def.tryHint, turn: "her" };
    return { step: 2, complete: false, caption: def.caption.asked, hint: def.tryHint, turn: "her" };
  }
  if (t >= def.beats[1] || s.status === "watch") return { step: 1, complete: false, caption: def.caption.notices, hint: null, turn: "next" };
  return { step: 0, complete: false, caption: def.caption.baseline, hint: null, turn: "next" };
}
