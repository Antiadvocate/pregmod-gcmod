/** SPOTS — STUB. See the contract in the doc comments; an agent replaces the bodies. */
import type { SaveState } from "../types";
import type { Spot } from "./types";

/** Every spot in the city as it stands now: one street per built district, the venues inside each
 *  (two to four by the district's kind and level), and the rooms of the tower that exist. Derived
 *  from engine/city's districts and data/places; never stored. Stable ids. Cached per city state. */
export function spotsOf(_s: SaveState): Spot[] { return []; }
export function spotById(_s: SaveState, _id: string): Spot | undefined { return undefined; }
/** The spots you can walk straight to from here. A venue or room adjoins its district's street;
 *  a street adjoins its venues and the streets of the plots beside it on its ring and the nearest
 *  plots on the rings inside and outside it. Vacant plots are skipped over, never stood in. */
export function neighbours(_s: SaveState, _id: string): Spot[] { return []; }
/** Shortest path of spot ids from a to b, both included; [] if there's none. */
export function routeBetween(_s: SaveState, _a: string, _b: string): string[] { return []; }
/** Minutes on foot along that path: 3 inside a district, 12 for each district crossed. */
export function minutesBetween(_s: SaveState, _a: string, _b: string): number { return 0; }
/** The spots in one district plot, its street first. */
export function spotsIn(_s: SaveState, _districtId: string): Spot[] { return []; }
/** Where the player starts and is put back to: the penthouse room. */
export const HOME_SPOT = "room-penthouse";
