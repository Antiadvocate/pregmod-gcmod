/** LEDGER — STUB. An agent replaces the bodies. */
import type { SaveState } from "../types";
import type { SpotState, TownEvent, TownState } from "./types";

/** The town's stored state, created on first use with the player at home. */
export function townOf(_s: SaveState): TownState { return { at: "room-penthouse", folk: {}, events: [], spots: {}, n: 0, v: 1 }; }
/** Write down something that happened. `seen` defaults to whoever the schedule puts at that spot
 *  at that time (capped at 12, the nosy first), plus everyone in `who`. Nudges the spot's state by
 *  the kind of thing it was. Keeps the last 400 events. */
export function record(_s: SaveState, e: Omit<TownEvent, "id" | "seen" | "heard"> & { seen?: string[] }): TownEvent { return { ...e, id: "e-0", seen: [], heard: [] }; }
export function eventById(_s: SaveState, _id: string): TownEvent | undefined { return undefined; }
/** What's happened at a spot, newest first. */
export function eventsAt(_s: SaveState, _spot: string, _n = 5): TownEvent[] { return []; }
/** What's happened to or been done by someone, newest first. */
export function eventsAbout(_s: SaveState, _id: string, _n = 5): TownEvent[] { return []; }
/** Does this person know about it: saw it, or has heard. The player ("you") knows what they saw,
 *  did, or were told. */
export function knows(_s: SaveState, _id: string, _eventId: string): boolean { return false; }
/** What this person could tell you: the events they know of, heaviest and newest first. */
export function knownBy(_s: SaveState, _id: string, _n = 5): TownEvent[] { return []; }
/** Mark that somebody was told. */
export function tell(_s: SaveState, _id: string, _eventId: string): void {}
/** Weekly: each event of the last six weeks travels one hop, from everyone who knows it to the
 *  people they're tied to and a few they share a spot with, more hops for heavier events and
 *  nosier tellers; then every spot's numbers drift a fifth of the way back to rest and a shut
 *  spot past its week reopens. */
export function spreadAndSettle(_s: SaveState): void {}
export function stateOf(_s: SaveState, _spot: string): SpotState { return { unrest: 20, fear: 20, cheer: 40, grime: 30 }; }
export function nudge(_s: SaveState, _spot: string, _d: Partial<Pick<SpotState, "unrest" | "fear" | "cheer" | "grime">>): void {}
/** A few words for how a spot feels now, from its numbers, or "" when it's unremarkable. */
export function moodOf(_s: SaveState, _spot: string): string { return ""; }
