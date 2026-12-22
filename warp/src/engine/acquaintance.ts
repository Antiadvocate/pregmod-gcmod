import type { Person, SaveState } from "./types";

// An unanswered player line, being in a room, or a memory about a city event
// cannot establish a conversation. Older saves may only have the surviving log.
export function contactWeeks(s: SaveState, p: Person): number[] {
  const weeks = new Set<number>();
  const add = (w: number) => {
    if (w >= (p.origin.acquired_week ?? 0) && w <= s.arcology.week) weeks.add(w);
  };
  add(p.counters?.firstContactWeek);
  add(p.counters?.lastContactWeek);
  if (weeks.size) return [...weeks].sort((a, b) => a - b);
  for (const m of s.moments ?? []) {
    if (m.person !== p.id) continue;
    for (const [i, line] of m.log.entries()) {
      if (line.role === "scene" && line.text.trim() && m.log[i - 1]?.role === "you") add(line.week ?? m.week);
    }
  }
  // Ended scenes outlive their rolling transcripts. A witness is not the subject.
  for (const deed of s.deeds ?? []) if (deed.person === p.id) add(deed.week);
  for (const h of s.history ?? []) {
    if (h.mode === "say" && h.present?.length === 1 && h.present[0] === p.id && h.prose?.trim()) add(h.week);
  }
  if ((p.counters?.talks ?? 0) > 0 && !weeks.size) add(s.arcology.week);
  return [...weeks].sort((a, b) => a - b);
}

export function recordContact(s: SaveState, p: Person): void {
  p.counters.firstContactWeek ??= contactWeeks(s, p)[0] ?? s.arcology.week;
  p.counters.lastContactWeek = s.arcology.week;
}

export function hasSharedScene(s: SaveState, p: Person): boolean {
  return (!!p.romance && ["courted", "betrothed", "wife", "keeper"].includes(p.romance.standing))
      || !!s.deeds?.some((d) => d.witnesses?.includes(p.id))
      || (s.moments ?? []).some((m) => m.others?.includes(p.id) && m.log.some((l, i) => l.role === "scene" && m.log[i - 1]?.role === "you"))
      || !!s.history?.some((h) => h.mode !== "think" && h.present?.includes(p.id));
}

export function acquaintance(s: SaveState, p: Person): string {
  const weeks = contactWeeks(s, p);
  if (!weeks.length) {
    if (p.romance && ["courted", "betrothed", "wife", "keeper"].includes(p.romance.standing)) return `Established relationship: ${p.romance.standing}. Keep its history to recorded events.`;
    if (hasSharedScene(s, p)) return "Only shared scenes on record. She can recognize the player without knowing their private habits.";
    return "FIRST CONTACT on record. No shared past to draw on. She can be eager, wary or blunt, but must discover the player's tastes and habits from what happens. No assumed routines, pet names or callbacks.";
  }
  if (weeks.length === 1) return "Contact recorded in week " + weeks[0] + " only. Continue from actual exchanges, with no assumed routine or long-standing intimacy.";
  return `Contact recorded from week ${weeks[0]} to week ${weeks.at(-1)}. Base familiarity on specific shared experiences. Never fill the gaps with a routine.`;
}
