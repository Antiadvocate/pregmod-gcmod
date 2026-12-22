/**
 * WHAT THE PLAYER SET STAYS SET.
 *
 * Her core traits, values, voice and the rest were rewritten by a model every few weeks, all of them
 * at once, whatever the player had typed in, and a pass on load struck out any trait it thought too
 * soft for her. So a woman the player wrote one way was somebody else a month later. Any part of her
 * personality the player edits is marked here, and nothing the game or a model does changes a marked
 * part until the player lets it go again. What the player didn't set still grows, slowly.
 */
import type { Person } from "./types";

/** The parts of her persona that can be locked, with what the player sees them called. */
export const LOCKABLE: Record<string, string> = {
  // During bulk edits the portrait must be protected before other fields invalidate it.
  portrait: "written portrait", own_lines: "offline lines",
  core_traits: "core traits", values: "values", texture: "likes and dislikes", background: "background",
  speech_pattern: "speech", voice: "voice", exchanges: "sample talk", signature: "signature",
  life_history: "who she has become", interests: "what she does with her time", goals: "what she wants",
  taste: "her type", attachment: "attachment", behavior: "flaw or quirk", talents: "talents",
  quirk: "sexual quirk", flaw: "sexual flaw", paraphilia: "paraphilia", fetishes: "fetishes",
  gregariousness: "sociability", conscience: "conscience", speech: "speech habits", dealing: "social tactics",
  preferred_hole: "preference", anecdotes: "anecdotes", temperament: "temperament", intelligence: "intelligence", education: "education", attracted_to: "who she wants",
};

/** Whether the player set this part of her, so nothing else may change it. */
export function setByYou(p: Person, key: string): boolean {
  return !!p.persona.set_by_you?.includes(key) || (key === "speech_pattern" && !!p.persona.speech_own);
}

/** Mark a part of her as the player's. Her written portrait is redone from it at the next chance. */
export function markSet(p: Person, key: string): void {
  if (!Object.hasOwn(LOCKABLE, key)) return;
  const set = (p.persona.set_by_you ??= []);
  if (!set.includes(key)) set.push(key);
  // Only generated portraits are caches. Offline lines do not affect the portrait.
  if (key === "own_lines") return;
  if (!setByYou(p, "own_lines") && ["speech_pattern","speech","voice","exchanges","core_traits","temperament","dealing"].includes(key)) {
    delete p.persona.own_lines;
  }
  if (setByYou(p, "portrait")) return;
  delete p.persona.portrait;
  p.persona.portrait_week = undefined;
}

/** Let the game grow that part of her again. */
export function releaseSet(p: Person, key: string): void {
  p.persona.set_by_you = (p.persona.set_by_you ?? []).filter((k) => k !== key);
  if (key === "speech_pattern") p.persona.speech_own = false;
}

/**
 * Her traits as a reading wants them, grown rather than replaced: the old ones stay, and at most one
 * of them gives way to one new one, so she changes the way people do, a bit at a time.
 */
export function growTraits(old: string[], next: string[]): string[] {
  if (!old.length) return next.slice(0, 5);
  const norm = (t: string) => t.toLowerCase().replace(/[^a-z ]/g, "").trim();
  const have = new Set(old.map(norm));
  const fresh = next.find((t) => !have.has(norm(t)));
  if (!fresh) return old;
  // The trait the new reading dropped is the one that gives way; failing that, the last.
  const kept = new Set(next.map(norm));
  const out = [...old];
  const gone = out.findIndex((t) => !kept.has(norm(t)));
  if (old.length < 4) out.push(fresh);
  else out[gone >= 0 ? gone : out.length - 1] = fresh;
  return out;
}
