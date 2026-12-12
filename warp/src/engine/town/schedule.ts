/** SCHEDULE — STUB. An agent replaces the bodies. */
import type { SaveState } from "../types";
import type { Clock } from "./types";

/** The clock, read off s.scene.time ("Week 12, Tuesday 14:30"). */
export function clockOf(_s: SaveState): Clock { return { week: 1, day: 0, block: 1 }; }
export function clockText(_c: Clock): string { return ""; }
/** The next stretch of the day; Sunday night rolls no further (the week ends when the player ends it). */
export function nextBlock(c: Clock): Clock { return c; }

/** Where somebody is and what they're doing, at a day and time. Works for a resident id and for a
 *  household person id. A pure function of the save and the clock: the same question always has
 *  the same answer within a week, and the routine repeats week to week with small seeded
 *  variation (a different haunt night, a day off). null when they're dead or gone. */
export function whereIs(_s: SaveState, _id: string, _c: Clock): { spot: string; doing: string; off?: string } | null { return null; }
/** Everyone at a spot at that time, residents and household both. */
export function whoIsAt(_s: SaveState, _spot: string, _c: Clock): { id: string; doing: string }[] { return []; }
/** The rest of their day from this clock on, one entry per change of place. */
export function dayOf(_s: SaveState, _id: string, _c: Clock): { clock: Clock; spot: string; doing: string }[] { return []; }
