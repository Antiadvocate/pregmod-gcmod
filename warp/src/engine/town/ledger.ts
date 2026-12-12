/**
 * LEDGER — what has happened, who saw it, who has heard, and the few numbers each spot carries
 * because of it. Plain deterministic code; no model is called from here.
 */
import type { SaveState } from "../types";
import { rng } from "../rng";
import { TOWN_V, type EventKind, type SpotState, type TownEvent, type TownState } from "./types";
import { residentById, residentsOf, tiesOf } from "./residents";
import { clockOf, whoIsAt } from "./schedule";
import { spotById } from "./spots";

type Num = "unrest" | "fear" | "cheer" | "grime";
const NUMS: Num[] = ["unrest", "fear", "cheer", "grime"];
const REST: Record<Num, number> = { unrest: 20, fear: 20, cheer: 40, grime: 30 };
const KEEP = 400;
const SEEN_CAP = 12;
const WINDOW_WEEKS = 6;

/** What each kind of event does to the spot it happened at, at weight 5. Scaled by weight / 5. */
export const NUDGES: Partial<Record<EventKind, Partial<Record<Num, number>>>> = {
  fight: { unrest: 8, fear: 4, cheer: -3 },
  theft: { fear: 5, unrest: 3 },
  death: { fear: 8, cheer: -8 },
  wedding: { cheer: 8 },
  birth: { cheer: 6 },
  windfall: { cheer: 7 },
  opening: { cheer: 10 },
  closing: { cheer: -5, grime: 3 },
  arrest: { fear: 6, unrest: -4 },
};

const clamp = (n: number) => Math.max(0, Math.min(100, n));

/** The town's stored state, created on first use with the player at home. */
export function townOf(s: SaveState): TownState {
  if (!s.town) s.town = { at: "room-penthouse", folk: {}, events: [], spots: {}, n: 0, v: TOWN_V };
  return s.town;
}

/** Write down something that happened. `seen` defaults to whoever the schedule puts at that spot
 *  at that time (capped at 12, the nosy first), plus everyone in `who`. Nudges the spot's state by
 *  the kind of thing it was. Keeps the last 400 events. */
export function record(s: SaveState, e: Omit<TownEvent, "id" | "seen" | "heard"> & { seen?: string[] }): TownEvent {
  const t = townOf(s);
  const id = `e-${t.n++}`;
  let seen: string[];
  if (e.seen) seen = [...new Set(e.seen)];
  else {
    const here = whoIsAt(s, e.spot, { week: e.week, day: e.day, block: e.block }).map((p) => p.id).filter((x) => !e.who.includes(x));
    const nosy = (x: string) => residentById(s, x)?.nosy ?? 0.5;
    const picked = [...new Set(here)].map((x, i) => ({ x, i })).sort((a, b) => nosy(b.x) - nosy(a.x) || a.i - b.i).slice(0, SEEN_CAP).map((p) => p.x);
    seen = picked;
  }
  for (const w of e.who) if (!seen.includes(w)) seen.push(w);
  const { seen: _drop, ...rest } = e;
  const ev: TownEvent = { ...rest, id, seen, heard: [] };
  t.events.push(ev);
  if (t.events.length > KEEP) t.events.splice(0, t.events.length - KEEP);
  const table = NUDGES[ev.kind];
  if (table) {
    const k = ev.weight / 5;
    const d: Partial<Record<Num, number>> = {};
    for (const n of NUMS) if (table[n]) d[n] = Math.round(table[n]! * k);
    nudge(s, ev.spot, d);
  }
  return ev;
}

export function eventById(s: SaveState, id: string): TownEvent | undefined {
  return townOf(s).events.find((e) => e.id === id);
}
/** What's happened at a spot, newest first. */
export function eventsAt(s: SaveState, spot: string, n = 5): TownEvent[] {
  return townOf(s).events.filter((e) => e.spot === spot).reverse().slice(0, n);
}
/** What's happened to or been done by someone, newest first. */
export function eventsAbout(s: SaveState, id: string, n = 5): TownEvent[] {
  return townOf(s).events.filter((e) => e.who.includes(id)).reverse().slice(0, n);
}
const has = (e: TownEvent, id: string) => e.who.includes(id) || e.seen.includes(id) || e.heard.includes(id);
/** Does this person know about it: saw it, or has heard. The player ("you") knows what they saw,
 *  did, or were told. */
export function knows(s: SaveState, id: string, eventId: string): boolean {
  const e = eventById(s, eventId);
  return !!e && has(e, id);
}
/** What this person could tell you: the events they know of, heaviest and newest first. */
export function knownBy(s: SaveState, id: string, n = 5): TownEvent[] {
  return townOf(s).events
    .map((e, i) => ({ e, i }))
    .filter((p) => has(p.e, id))
    .sort((a, b) => b.e.weight - a.e.weight || b.i - a.i)
    .slice(0, n)
    .map((p) => p.e);
}
/** Mark that somebody was told. */
export function tell(s: SaveState, id: string, eventId: string): void {
  const e = eventById(s, eventId);
  if (e && !has(e, id)) e.heard.push(id);
}

/** The district a spot is in: from the spot table when it knows, else read off the id. */
function districtOfSpot(s: SaveState, spot: string): string {
  const sp = spotById(s, spot);
  if (sp) return sp.district;
  if (spot.startsWith("v-")) return spot.slice(2).replace(/-[^-]+$/, "");
  if (spot.startsWith("room-")) return "d-core";
  return spot;
}
function districtOfResident(id: string): string {
  return id.replace(/^r-/, "").replace(/-\d+$/, "");
}

/** Weekly: each event of the last six weeks travels one hop, from everyone who knows it to the
 *  people they're tied to and a few they share a district with, more for heavier events and
 *  nosier tellers; then every spot's numbers drift a fifth of the way back to rest and a shut
 *  spot past its week reopens. */
export function spreadAndSettle(s: SaveState): void {
  const t = townOf(s);
  const clock = clockOf(s);
  const week = clock.week;
  let everyone: string[] | undefined;
  for (const e of t.events) {
    if (e.week < week - WINDOW_WEEKS) continue;
    const r = rng(`${e.id}:${week}`);
    const knowers = [...new Set([...e.who, ...e.seen, ...e.heard])];
    const known = new Set(knowers);
    const cap = 2 + e.weight;
    const fresh: string[] = [];
    const add = (id: string) => {
      if (id === "you" || known.has(id) || fresh.length >= cap) return false;
      known.add(id); fresh.push(id); return true;
    };
    for (const k of knowers) {
      if (k === "you") continue;
      const nosy = residentById(s, k)?.nosy ?? 0.5;
      const p = Math.min(0.95, 0.05 + e.weight * 0.05 + nosy * 0.25);
      for (const tie of tiesOf(s, k)) {
        if (fresh.length >= cap) break;
        if (r.chance(p)) add(tie.to);
      }
    }
    if (e.weight >= 8) {
      everyone ??= residentsOf(s).map((x) => x.id);
      const d = districtOfSpot(s, e.spot);
      const pool = everyone.filter((x) => !known.has(x) && districtOfResident(x) === d);
      r.shuffle(pool);
      let n = 0;
      for (const x of pool) { if (n >= 5) break; known.add(x); fresh.push(x); n++; }
    }
    e.heard.push(...fresh);
  }
  for (const spot of Object.keys(t.spots)) {
    const st = t.spots[spot];
    for (const n of NUMS) {
      const gap = REST[n] - st[n];
      if (gap) st[n] = clamp(st[n] + Math.sign(gap) * Math.max(1, Math.round(Math.abs(gap) / 5)));
    }
    if (st.shut && st.shut.until <= week) delete st.shut;
    if (!st.shut && NUMS.every((n) => Math.abs(st[n] - REST[n]) <= 1)) delete t.spots[spot];
  }
}

export function stateOf(s: SaveState, spot: string): SpotState {
  const st = townOf(s).spots[spot];
  return st ? { ...st } : { ...REST };
}
export function nudge(s: SaveState, spot: string, d: Partial<Pick<SpotState, Num>>): void {
  const t = townOf(s);
  const st = (t.spots[spot] ??= { ...REST });
  for (const n of NUMS) if (d[n]) st[n] = clamp(st[n] + d[n]!);
}

/** Close a spot until a week (exclusive). */
export function shut(s: SaveState, spot: string, untilWeek: number, why: string): void {
  const t = townOf(s);
  const st = (t.spots[spot] ??= { ...REST });
  st.shut = { until: untilWeek, why };
}
export function isShut(s: SaveState, spot: string): boolean {
  const sh = townOf(s).spots[spot]?.shut;
  return !!sh && sh.until > clockOf(s).week;
}

/** A few words for how a spot feels now, from its numbers, or "" when it's unremarkable. */
export function moodOf(s: SaveState, spot: string): string {
  const st = stateOf(s, spot);
  const off = (n: Num) => (st[n] - REST[n]);
  if (off("unrest") >= 20 && off("fear") >= 20) return "tense and half empty since the trouble";
  if (off("unrest") >= 20) return "on edge since the fight";
  if (off("fear") >= 20) return "people keep looking over their shoulders";
  if (-off("cheer") >= 20) return "gloomy, nobody lingers long";
  if (off("grime") >= 20) return "grubby and badly kept lately";
  if (off("cheer") >= 20) return "lively, with a good mood about it";
  return "";
}
