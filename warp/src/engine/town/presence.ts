/** PRESENCE — STUB. Built after the others. */
import type { SaveState } from "../types";
import type { Spot, SpotState, TownEvent } from "./types";
export interface Around { spot: Spot; here: { id: string; name: string; doing: string; known: boolean }[]; state: SpotState; mood: string; recent: TownEvent[]; ways: { spot: Spot; minutes: number }[] }
export function lookAround(_s: SaveState): Around | null { return null; }
export function moveTo(_s: SaveState, _spot: string): { ok: boolean; minutes: number } { return { ok: false, minutes: 0 }; }
export function waitHere(_s: SaveState): void {}
export function findWho(_s: SaveState, _id: string): { now: { spot: Spot; doing: string } | null; later: { when: string; spot: Spot; doing: string }[]; route: string[]; minutes: number } | null { return null; }
