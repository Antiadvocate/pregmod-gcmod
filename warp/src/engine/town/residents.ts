/** RESIDENTS — STUB. An agent replaces the bodies. */
import type { SaveState } from "../types";
import type { Folk, Resident, Tie } from "./types";

/** Every named resident of the city as it stands: 4 + 2 × level per built district, at most 260.
 *  Derived from the city's seed and the district id, so the same district always has the same
 *  people; never stored. Home is a spot of use "home" (their own district's, or the nearest
 *  residential one); work and haunt are real spot ids. Includes the dead and gone: ask folkOf. */
export function residentsOf(_s: SaveState): Resident[] { return []; }
export function residentById(_s: SaveState, _id: string): Resident | undefined { return undefined; }
/** What's happened to them, created on first write. */
export function folkOf(_s: SaveState, _id: string): Folk { return {}; }
/** Read without creating. */
export function folkPeek(_s: SaveState, _id: string): Folk | undefined { return undefined; }
/** Still in the city and alive. */
export function around(_s: SaveState, _id: string): boolean { return false; }
/** Their ties: the ones they were born with (a spouse or kin at the same home, two workmates, a
 *  neighbour, sometimes a rival or a debt), plus what events added, minus what events cut. */
export function tiesOf(_s: SaveState, _id: string): Tie[] { return []; }
export function addTie(_s: SaveState, _a: string, _b: string, _kind: Tie["kind"]): void {}
export function cutTie(_s: SaveState, _a: string, _b: string): void {}
/** A name for any id the town layer uses: a resident, a household person, or "you". */
export function nameOf(_s: SaveState, _id: string): string { return _id; }
export function note(_s: SaveState, _id: string, _fact: string): void {}
