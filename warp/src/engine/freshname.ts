/**
 * A NAME NOBODY HAS. The watch's cases and a keeper's lovers were drawn from short lists of stock
 * names, and nothing asked whether a name was already somebody: the groper you shot in week 5 was
 * "Idris Okafor" off the watch's list, and in week 13 the same list put Idris Okafor in the cells
 * for mouthing off in a bar, alive, with a split lip. Any name already on file (one of your people,
 * a face, the story's cast, a governor's city, a saga's cast, living or dead) is skipped, and when a
 * list runs out a new name is made up from the world's nations instead.
 */
import type { SaveState } from "./types";
import { NATIONS } from "../data/people";
import type { Rng } from "./rng";

const norm = (x: string) => x.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z' -]/g, " ").replace(/\s+/g, " ").trim();

/** Every full name the save already knows, normalised. */
export function knownNames(s: SaveState): Set<string> {
  const out = new Set<string>();
  const add = (n?: string) => { if (n && n.trim()) out.add(norm(n)); };
  for (const p of Object.values(s.people ?? {})) { add(p.name); add(`${p.name} ${p.surname ?? ""}`); }
  for (const f of Object.values(s.faces ?? {})) add(f.name);
  for (const c of Object.values(s.story?.cast ?? {})) add(c?.name);
  for (const g of s.governors ?? []) for (const f of g.faces ?? []) add(f.name);
  for (const x of s.sagas?.list ?? []) for (const c of x.cast ?? []) add(c.name);
  return out;
}

/** Whether a name (the part before any comma) is somebody already. */
export function nameTaken(s: SaveState, name: string, known = knownNames(s)): boolean {
  return known.has(norm(name.split(",")[0]));
}

/**
 * One entry off the list whose name nobody has yet. When they've all been used, a fresh
 * "First Surname" of the right sex from the nations, with whatever followed the comma kept.
 */
export function freshPick(s: SaveState, r: Rng, list: readonly string[], sex: "man" | "woman"): string {
  const known = knownNames(s);
  const free = list.filter((x) => !nameTaken(s, x, known));
  if (free.length) return r.pick(free);
  const tail = list.length ? r.pick(list).split(",").slice(1).join(",") : "";
  for (let i = 0; i < 40; i++) {
    const n = r.pick(NATIONS);
    const name = `${r.pick(sex === "woman" ? n.female : n.male)} ${r.pick(n.surnames)}`;
    if (!known.has(norm(name))) return tail ? `${name},${tail}` : name;
  }
  return list.length ? r.pick(list) : "Someone New";
}

/**
 * A save from before this may have a dead man already back in a pending watch case: the case and
 * its event are given a new name, so he stays dead. Only someone on file as dead is replaced.
 */
export function reviveNoOne(s: SaveState, r: Rng): void {
  const w = s.fronts?.watch;
  const who = w?.case?.who;
  if (!w?.case || !who) return;
  const k = norm(who);
  const dead = Object.values(s.faces ?? {}).some((f) => norm(f.name) === k && f.fate?.fate === "dead")
    || Object.values(s.people ?? {}).some((p) => norm(p.name) === k && p.status === "dead");
  if (!dead) return;
  const name = freshPick(s, r, [], w.case.sex === "woman" ? "woman" : "man");
  w.case.who = name;
  for (const e of s.events ?? []) if (e.kind === "watch_case") e.seed = e.seed.split(who).join(name);
}
