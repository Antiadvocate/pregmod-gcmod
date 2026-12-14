/**
 * WHAT EXISTS — everything in this game the player can see, and so the whole of what a scene or an
 * event may be built out of.
 *
 * The narrator, given a world, kept filling it to make a story go: a records office on Level Nine,
 * the pumps under a new ring, a laundry on Six with a supervisor gone off shift, a crying slave in a
 * grey smock who belonged to nobody, in an arcology with one slave in it. The more rules the world
 * had, the more it invented to get round them. So there is one rule, kept in code: what the player
 * can see in the game is what exists, his household, the people on file, the residents and places
 * on the streets, the districts and rooms he has built, the forces he has hired, his laws, the
 * reports, the chronicle and the scenes he has read, and anything else a piece of writing brings in
 * doesn't exist, and the writing goes back or doesn't come up.
 */
import type { SaveState } from "./types";
import { historyBrief } from "./history";
import { cityPicture } from "./snapshot";
import { forcesBrief } from "./arms";
import { worldBrief } from "./world";
import { spotsOf } from "./town/spots";
import { residentsOf } from "./town/residents";

export interface Visible {
  /** All of it as one lower-cased text, to look things up in. */
  text: string;
  /** First names of everybody the player has a name for. */
  names: Set<string>;
}

const CACHE = new WeakMap<SaveState, { key: string; v: Visible }>();

/** What the player can see, as of now. */
export function visibleWorld(s: SaveState): Visible {
  const key = `${s.arcology.week}:${s.turn}:${(s.moments ?? []).reduce((n, m) => n + m.log.length, 0)}:${s.events.length}:${Object.keys(s.faces ?? {}).length}:${Object.keys(s.people).length}`;
  const hit = CACHE.get(s);
  if (hit && hit.key === key) return hit.v;
  const people = Object.values(s.people);
  const faces = Object.values(s.faces ?? {});
  const residents = residentsOf(s);
  const parts: string[] = [
    historyBrief(s),
    cityPicture(s),
    forcesBrief(s),
    s.world ? worldBrief(s) : "",
    ...s.canon,
    ...people.map((p) => `${p.name}, ${p.assignment ?? ""} ${p.facility ?? ""} ${p.clothes ?? ""} ${p.origin?.nationality ?? ""} ${p.origin?.career ?? ""} ${p.origin?.background ?? ""} ${(p.persona?.interests ?? []).join(" ")}`),
    ...faces.map((f) => `${f.name} ${(f.aliases ?? []).join(" ")} ${JSON.stringify(f.ties ?? [])} ${JSON.stringify((f as { notes?: unknown }).notes ?? "")}`),
    ...residents.map((r) => `${r.name}, ${r.job}`),
    ...spotsOf(s).map((x) => `${x.name} ${x.look}`),
    ...(s.reports ?? []).flatMap((r) => r.lines.map((l) => l.text)),
    ...(s.chronicle ?? []).map((e) => `${e.title ?? ""} ${e.text} ${e.hook ?? ""}`),
    ...(s.deeds ?? []).map((d) => `${d.summary} ${(d as { fact?: string }).fact ?? ""}`),
    ...(s.moments ?? []).flatMap((m) => [m.title, ...m.log.map((l) => l.text)]),
    ...s.events.filter((e) => e.week < s.arcology.week).map((e) => e.seed),
    ...(s.history ?? []).map((h) => JSON.stringify(h)),
    JSON.stringify(s.laws ?? []),
    JSON.stringify(s.custom_laws ?? []),
  ];
  const names = new Set<string>();
  for (const n of [...people.map((p) => p.name), ...faces.flatMap((f) => [f.name, ...(f.aliases ?? [])]), ...residents.map((r) => r.name)]) {
    const first = n.split(" ")[0];
    if (first) names.add(first);
  }
  const v = { text: parts.filter(Boolean).join("\n").toLowerCase(), names };
  CACHE.set(s, { key, v });
  return v;
}

/** Whether a word or phrase is anywhere the player can see. */
export function seen(s: SaveState, what: string): boolean {
  return visibleWorld(s).text.includes(what.toLowerCase());
}

const PERSON = "slave|girl|woman|man|boy|guard|clerk|worker|kid|stranger|citizen|lady|soldier|officer|merchant|trader|drunk|cleaner|maid|servant|courier|porter|vendor|shopkeeper|supervisor|foreman|doctor|nurse|priest|beggar|whore|customer|tenant|neighbour|neighbor";
const NUMBER = "\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty";

/**
 * A person, place or thing a piece of writing brought in that the game doesn't have. `before` is
 * what the scene already had; `cast` the first names that may speak in it.
 */
export function inventedSlips(s: SaveState, prose: string, before = "", cast: string[] = []): string[] {
  const out: string[] = [];
  const v = visibleWorld(s);
  const had = `${v.text}\n${before.toLowerCase()}`;
  // Numbered decks and levels the arcology has never had: "Level Four", "the laundry on Six".
  const places = [...prose.matchAll(new RegExp(`\\b(?:level|deck|floor|sublevel|ring|sector|block|corridor)\\s+(?:${NUMBER})\\b|\\bon (?:${NUMBER.split("|").slice(1).join("|")})\\b`, "gi"))].map((m) => m[0].replace(/^on /i, "")).filter((x) => !had.includes(x.toLowerCase()));
  if (places.length) out.push(`The arcology has no ${[...new Set(places)].join(" or ")}. Its places are the districts the owner has built, their streets and venues, and the rooms of the tower, by the names the game gives them, and the scene stays in one of those.`);
  // Somebody with no name who talks: "a slave in a grey work smock", crying on a step, belonging to nobody.
  const known = new Set([...v.names, ...cast].map((x) => x.toLowerCase()));
  const forces = /guard|soldier|drone|officer/;
  const paras = prose.split(/\n\s*\n/);
  const introRe = new RegExp(`(?<!\\b(?:like|as if|as though|the way|than)\\s+)\\b(?:a|an|one|some)\\s+((?:[a-z-]+\\s+){0,3}?(${PERSON}))\\b((?:\\s+in\\s+[^,.]{1,30})?)`, "i");
  for (let i = 0; i < paras.length; i++) {
    if (!/["“]/.test(paras[i])) continue;
    if ([...paras[i].matchAll(/\b([A-ZÀ-Ý][a-zß-ÿ]+)\b/g)].some((m) => known.has(m[1].toLowerCase()))) continue;
    const intro = (paras[i].match(introRe) ?? (i > 0 ? paras[i - 1].match(introRe) : null));
    if (intro && forces.test(intro[2].toLowerCase())) {
      out.push(`The ${`${intro[1]}${intro[3]}`.trim()} would be one of the security machines, and those never speak to anyone, so nothing is said by one and the scene goes on without it.`);
      break;
    }
    if (intro) {
      out.push(`The ${`${intro[1]}${intro[3]}`.trim()} isn't anyone in this arcology, so they aren't in it and say nothing. The people in a scene are the owner's own, the people on file, and the residents the game puts there, by name.`);
      break;
    }
  }
  const human = humanForces(prose, known);
  if (human) out.push(human);
  return out;
}

const FORCE = /\b(?:the|a|an|one|two|three|four|some|several|few|other|their|of)\s+(?:[a-z-]+\s+)?(?:guards?|guardsm[ae]n|soldiers?|sergeants?|officers?|constables?|mercenar(?:y|ies)|militia(?:men)?|sentr(?:y|ies)|watchm[ae]n|lieutenants?|captain of the guard|bodyguards?|policem[ae]n|police)\b/i;
const LIVING = /\b(?:he|his|him|man|men|says|said|nods?|nodded|grins?|grinned|smiles?|smiled|laughs?|laughed|mutters?|muttered|shrugs?|shrugged|winks?|winked|jokes?|joked|sighs?|sighed|frowns?|frowned|yawns?|yawned|leers?|leered|whistles?|whistled|chats?|chatting|gossip\w*|bored|tired|grumbles?|face|eyes|beard|smoking|cigarette|lunch|off duty|wife|family)\b/i;

/**
 * Guards, soldiers, officers or police written as people, with faces, moods and words. Every arcology
 * keeps order with machines run by its AI, so the only living guard is one of the owner's own slaves
 * set to it, who is named. Returns the note, or "" when the writing keeps them as machines.
 */
export function humanForces(prose: string, known: Set<string> = new Set()): string {
  for (const sentence of prose.split(/(?<=[.!?…"”])\s+|\n+/)) {
    const f = sentence.match(FORCE);
    if (!f || !LIVING.test(sentence.replace(FORCE, ""))) continue;
    if ([...sentence.matchAll(/\b([A-ZÀ-Ý][a-zß-ÿ]+)\b/g)].some((m) => known.has(m[1].toLowerCase()))) continue;
    return `There are no guards, soldiers, officers or police made of people in any arcology, since order is kept by the security machines the AI runs, which have no faces, moods or opinions and say nothing, so where the writing had "${f[0].trim()}" it has the machines, doing their work without a word, or nobody at all.`;
  }
  return "";
}

/**
 * The gate every event the model wrote goes through before the player sees it, whichever writer
 * made it: clothes on a naked woman, people and places the game hasn't got, talk nobody could
 * follow. One that fails doesn't come up. Returns how many went.
 */
export function purgeInvented(s: SaveState, check: (e: import("./types").PendingEvent) => string[]): number {
  const before = s.events.length;
  s.events = s.events.filter((e) => {
    if (e.kind !== "dynamic" || !e.written || (e as { vetted?: boolean }).vetted) return true;
    const bad = check(e);
    if (bad.length) { console.warn("event dropped:", e.id, bad); return false; }
    (e as { vetted?: boolean }).vetted = true;
    return true;
  });
  return before - s.events.length;
}
