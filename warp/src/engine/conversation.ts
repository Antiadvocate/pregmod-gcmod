import type { Person, SaveState } from "./types";
import type { Diff } from "./turn";
import { historyForDialogue } from "./slop";

export interface Pace {
  person: string;
  week: number;
  location: string;
  idle: number;
  turns: number;
  pending?: string;
}

export function currentPace(s: SaveState, p: Person, pace?: Pace, location = s.scene.location) {
  return pace && pace.person === p.id && pace.week === s.arcology.week && pace.location === location ? pace : undefined;
}

export function ready(pace?: Pace) {
  return !!pace && (pace.idle >= 3 || pace.turns >= 5);
}

// A question, an emotion, a memory and a small relationship adjustment can all
// accompany a loop. Even a succession of claimed changes gets a turn limit.
export function nextPace(s: SaveState, p: Person, old: Pace | undefined, d: Diff | null, pending?: string, location = s.scene.location): Pace {
  const prev = currentPace(s,p,old,location);
  const change = d && [d.agreements,d.agreements_drop,d.spent,d.body,d.marks,d.washed,d.beat,d.canon_add,d.died]
    .some(rows => Array.isArray(rows) && rows.length);
  return { person:p.id, week:s.arcology.week, location, pending,
    turns:(prev?.turns ?? 0)+1, idle:change ? 0 : (prev?.idle ?? 0)+1 };
}

export function paceCue(pace?: Pace) {
  if (!pace || (pace.idle < 2 && pace.turns < 4)) return "";
  return "The conversation has had room to develop. A pending offer is still open until the player actually answers it. Answer fully, then let her do something within her power that changes the situation now. Follow through on an accepted offer, make a concrete choice of her own or get back to what she was doing. If the next step needs the player, leave one specific decision there. Skip another round of questions or rehearsal. A larger conflict can stay open.";
}

// Keep unspoken asides out of the live prompt, bookkeeping and subsequent recall.
// Ordinary first-person dialogue ("I don't know", "I never told John") is speech.
export function perceived(text: string) {
  return text.replace(/\[(?:private|thought|unspoken)\s*:[^\]]*\]/gi,"")
    .replace(/(^|[.!?]\s+|\()\s*I (?:don['’]t|do not) (?:mention|say aloud|tell (?:her|him|them)) that [^.!?)]+[.!?]?\)?/gi,(_,prefix)=>prefix==="(" ? "" : prefix)
    .trim();
}

export const historyWindow = (s: SaveState) => Math.min(12,Math.max(2,s.models.history_window || 3));

type Line = {role:"you"|"scene";text:string;disputed?:boolean};
// Prefer the latest wording. A disputed reply never becomes evidence, and an
// old repeated flourish shouldn't outvote the current exchange.
export function recentDialogue(lines: Line[]): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (let i=lines.length-1;i>=0;i--) {
    const line=lines[i];
    if (line.disputed) continue;
    const text=line.role==="you" ? "PLAYER: "+perceived(line.text) : historyForDialogue(line.text);
    const kept = text.split(/\n+/).reverse().filter(part=>{
      const key=part.trim().toLowerCase().replace(/\s+/g," ");
      if (!key || key==="player:" || (i<lines.length-2 && seen.has(key))) return false;
      seen.add(key);
      return true;
    }).reverse();
    if (kept.length) out.push(kept.join("\n"));
  }
  return out.reverse().join("\n\n");
}
