import { FETISH_BY_ID } from "../data/intimacy";
import { isBanned } from "./bans";
import type { Person, SaveState } from "./types";

/** One source for character decisions. Discovery controls what the player can
 * see, not what the character feels. Return live entries for discovery updates. */
export function preferenceList(s: SaveState | undefined, p: Person) {
  const byId = new Map<string, Person["persona"]["fetishes"][number]>();
  if (!(p.age >= 18)) return [];
  for (const f of p.persona.fetishes ?? []) {
    if (f.name === "none" || !Object.hasOwn(FETISH_BY_ID, f.name) ||
        !Number.isFinite(f.strength) || f.strength <= 0) continue;
    if (s && isBanned(s, f.name + " " + FETISH_BY_ID[f.name].name)) continue;
    if ((byId.get(f.name)?.strength ?? 0) < f.strength) byId.set(f.name, f);
  }
  return Array.from(byId.values()).sort((a,b) => b.strength - a.strength || a.name.localeCompare(b.name));
}

/** Match actual actions only. A tag such as "feet" or "servicing" is not
 * evidence that every related preference was expressed or satisfied. */
export function matchesTaste(name: string, act: import("../data/intimacy").ActDef): boolean {
  return Object.hasOwn(FETISH_BY_ID,name) && FETISH_BY_ID[name].acts.includes(act.id);
}
