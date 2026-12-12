/**
 * THE TOWN — the city as somewhere, with people in it at particular times.
 *
 * Until now the city was five unrelated vocabularies (district plots, household rooms, walk places,
 * the weekly-scene labels, the old sectors), nobody in it had a position, and the clock on the
 * header was read by nothing. This layer gives it one model:
 *
 *   SPOTS      every place you can stand: a district's streets, the venues inside it, the rooms
 *              of your own tower. One id space, with which spot adjoins which. (spots.ts)
 *   RESIDENTS  named people who live in a district, work somewhere and have a place they go.
 *              Derived from the city's seed, so two hundred of them cost the save nothing; only
 *              what has happened to one is stored. (residents.ts)
 *   SCHEDULE   where anyone is, household or resident, at any day and time of day, as a pure
 *              function. Nobody is moved tick by tick; "who is here now" is asked, not kept.
 *              (schedule.ts)
 *   LEDGER     what has happened, written once, with where and who saw it; who has since heard;
 *              and the few numbers each spot carries because of it. (ledger.ts)
 *   INCIDENTS  a few things a week that happen to real residents in real spots and leave marks
 *              the schedule and the ledger then show. (incidents.ts)
 *   PRESENCE   where the player is, moving, looking round, finding someone. (presence.ts)
 *
 * Everything here is plain deterministic code. No model is called from this directory.
 */
import type { DistrictKind } from "../../data/districts";

/* ── time ─────────────────────────────────────────────────────────────────────────────────── */

/** Six stretches of a day. The hour each starts at is in BLOCKS. */
export type Block = 0 | 1 | 2 | 3 | 4 | 5;
export const BLOCKS: { name: string; from: number }[] = [
  { name: "the small hours", from: 0 },
  { name: "the morning", from: 6 },
  { name: "midday", from: 11 },
  { name: "the afternoon", from: 14 },
  { name: "the evening", from: 18 },
  { name: "the night", from: 22 },
];
export const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export interface Clock { week: number; /** 0 Monday … 6 Sunday */ day: number; block: Block }

/* ── spots ────────────────────────────────────────────────────────────────────────────────── */

/** What a spot is for, which is what decides who is there and when. */
export type SpotUse = "street" | "home" | "work" | "leisure" | "market" | "civic" | "care" | "lockup" | "worship";

export interface Spot {
  /** A district's streets carry the district's own id ("d-1-3"). A venue is "v-<districtId>-<key>".
   *  A room of the player's tower is "room-<PLACES or ELSEWHERE id>". */
  id: string;
  name: string;
  kind: "street" | "venue" | "room";
  /** The district plot it stands in. Every room of the tower is in "d-core". */
  district: string;
  /** The district's kind, for convenience. */
  district_kind: DistrictKind;
  use: SpotUse;
  /** One line of what it looks like, for the player and for the narrator. */
  look: string;
  privacy: "private" | "household" | "public";
  /** The data/places id this spot is, when it's a room of the tower. */
  place?: string;
}

/* ── residents ────────────────────────────────────────────────────────────────────────────── */

export interface Resident {
  /** "r-<districtId>-<n>". Stable for as long as the district stands. */
  id: string;
  name: string;
  age: number;
  sex: "woman" | "man";
  cls: "poor" | "middle" | "rich";
  /** What they do, as you'd say it: "runs a noodle counter", "a customs clerk". */
  job: string;
  /** Free, or somebody else's slave (the city is full of other people's slaves). */
  status: "citizen" | "slave";
  home: string;
  work: string;
  /** Where they go when they're doing neither. */
  haunt: string;
  /** 0–1 each. Rolled once from the id. */
  temper: number;
  nosy: number;
  honest: number;
  /** A few words you'd know them by. */
  look: string;
}

export type TieKind = "kin" | "spouse" | "lover" | "friend" | "rival" | "owes" | "workmate" | "neighbour";
export interface Tie { to: string; kind: TieKind; since?: number }

/** What has happened to a resident. Only residents something has happened to have one. */
export interface Folk {
  /** How they feel about the player, −100…100. */
  toward?: number;
  /** Week the player first spoke to them. */
  met?: number;
  /** Out of their routine: where they are instead, why, and until which week (exclusive). */
  off?: { spot?: string; why: string; until: number };
  /** Gone for good. */
  fate?: "dead" | "left" | "enslaved";
  fate_week?: number;
  /** Ties made or broken by events, on top of the ones they were born with. */
  ties?: Tie[];
  cut?: string[];
  /** Short plain facts the game has learned about them, newest last. At most six. */
  notes?: string[];
}

/* ── the ledger ───────────────────────────────────────────────────────────────────────────── */

export type EventKind =
  | "theft" | "fight" | "affair" | "debt" | "accident" | "death" | "arrest" | "birth" | "feud"
  | "closing" | "opening" | "windfall" | "illness" | "quarrel" | "wedding" | "departure" | "arrival"
  | "player" | "household" | "rumour";

export interface TownEvent {
  id: string;
  week: number;
  day: number;
  block: Block;
  spot: string;
  kind: EventKind;
  /** Everyone it happened to or was done by: resident ids, household person ids, or "you". */
  who: string[];
  /** One plain past-tense sentence with names in it, as someone who was there would tell it. */
  text: string;
  /** 1 a shrug … 10 the whole city talks. Decides how far and how long it travels. */
  weight: number;
  /** Ids of those who saw it. */
  seen: string[];
  /** Ids of those who have since been told. */
  heard: string[];
  /** The event this one came out of, if any. */
  from?: string;
}

/** What a spot carries because of what has happened there. All 0–100, resting at 20/20/40/30. */
export interface SpotState {
  unrest: number;
  fear: number;
  cheer: number;
  grime: number;
  /** Shut until this week (exclusive), and why. */
  shut?: { until: number; why: string };
}

/* ── what the save holds ──────────────────────────────────────────────────────────────────── */

export interface TownState {
  /** Where the player is standing. */
  at: string;
  folk: Record<string, Folk>;
  events: TownEvent[];
  spots: Record<string, SpotState>;
  /** Next event number. */
  n: number;
  /** Incidents waiting to follow on from earlier ones: fire on or after `week`. */
  pending?: { week: number; kind: EventKind; from: string; who: string[]; spot: string }[];
  v: number;
}
export const TOWN_V = 1;
