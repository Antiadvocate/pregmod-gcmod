/**
 * PRESENCE — where the player is standing, and what standing there shows.
 *
 * The player has one position, a spot id in `town.at`. Moving costs minutes on the same clock the
 * scenes use, so walking across four districts to find somebody can mean they have gone home by
 * the time you get there, which is the whole point of giving people somewhere to be.
 *
 * The old room picker (places.goTo) still works and still owns the tower's rooms: when the scene's
 * location names a room, that room is where you are, and `town.at` is brought into line with it.
 */
import type { SaveState } from "../types";
import type { Clock, Spot, SpotState, TownEvent } from "./types";
import { BLOCKS, DAYS } from "./types";
import { PLACE_BY_ID, PLACE_BY_NAME } from "../../data/places";
import { goTo } from "../places";
import { advanceClock } from "../turn";
import { HOME_SPOT, minutesBetween, neighbours, routeBetween, spotById, spotsOf } from "./spots";
import { eventsAt, isShut, moodOf, stateOf, tell, townOf } from "./ledger";
import { clockOf, clockText, dayOf, whereIs, whoIsAt } from "./schedule";
import { folkPeek, nameOf, residentById } from "./residents";

export interface Person_Here { id: string; name: string; doing: string; known: boolean; /** A few words to know a stranger by. */ look?: string; household?: boolean }
export interface Around {
  spot: Spot;
  here: Person_Here[];
  state: SpotState;
  mood: string;
  recent: TownEvent[];
  ways: { spot: Spot; minutes: number; shut?: string }[];
  /** "Tuesday, the afternoon". */
  when: string;
}

const household = (s: SaveState, id: string) => {
  const p = s.people[id];
  return !!p && (p.status === "owned" || p.status === "indentured");
};

/** The spot the player is at. Follows the scene when the scene is in one of the tower's rooms. */
export function hereSpot(s: SaveState): Spot | null {
  const t = townOf(s);
  const place = PLACE_BY_NAME[s.scene.location] ?? PLACE_BY_ID[s.scene.location];
  if (place) {
    const room = spotById(s, `room-${place.id}`);
    if (room) { t.at = room.id; return room; }
  }
  const at = spotById(s, t.at);
  if (at && at.name === s.scene.location) return at;
  // The scene has wandered somewhere the map doesn't know (the narrator moved it): keep the last
  // known spot, or home.
  return at ?? spotById(s, HOME_SPOT) ?? spotsOf(s)[0] ?? null;
}

/** Minutes left before Sunday midnight, past which the scene clock does not run. */
function minutesLeft(s: SaveState): number {
  const m = /Week \d+, (\w+) (\d{2}):(\d{2})/.exec(s.scene.time);
  if (!m) return 24 * 60 * 6;
  const day = Math.max(0, (DAYS as readonly string[]).indexOf(m[1]));
  return (6 - day) * 1440 + (24 * 60 - 1) - (Number(m[2]) * 60 + Number(m[3]));
}
function advance(s: SaveState, minutes: number): number {
  let left = Math.max(0, Math.min(minutes, minutesLeft(s)));
  const spent = left;
  while (left > 0) { const step = Math.min(left, 720); advanceClock(s, step); left -= step; }
  return spent;
}

function people(s: SaveState, spot: string, clock: Clock): Person_Here[] {
  const out: Person_Here[] = [];
  for (const w of whoIsAt(s, spot, clock)) {
    const r = residentById(s, w.id);
    const hh = household(s, w.id);
    out.push({
      id: w.id, name: nameOf(s, w.id), doing: w.doing,
      known: hh || folkPeek(s, w.id)?.met != null,
      look: r?.look, household: hh || undefined,
    });
  }
  // Your own people first, then the ones you've met, then strangers.
  const rank = (p: Person_Here) => (p.household ? 0 : p.known ? 1 : 2);
  return out.sort((a, b) => rank(a) - rank(b));
}

export function lookAround(s: SaveState): Around | null {
  const spot = hereSpot(s);
  if (!spot) return null;
  const clock = clockOf(s);
  const ways = neighbours(s, spot.id).map((n) => {
    const sh = isShut(s, n.id) ? townOf(s).spots[n.id]?.shut?.why : undefined;
    return { spot: n, minutes: minutesBetween(s, spot.id, n.id), ...(sh ? { shut: sh } : {}) };
  });
  return {
    spot,
    here: people(s, spot.id, clock),
    state: stateOf(s, spot.id),
    mood: moodOf(s, spot.id),
    recent: eventsAt(s, spot.id, 4).filter((e) => clock.week - e.week <= 6),
    ways,
    when: clockText(clock),
  };
}

/** Walk to a spot, any spot, by the shortest way. Takes the minutes it takes; a shut venue turns
 *  you away at the door (you still walked there: you end up in its street). */
export function moveTo(s: SaveState, spotId: string): { ok: boolean; minutes: number; why?: string } {
  const from = hereSpot(s);
  let to = spotById(s, spotId);
  if (!from || !to) return { ok: false, minutes: 0, why: "There's no such place." };
  if (from.id === to.id) return { ok: true, minutes: 0 };
  let why: string | undefined;
  if (isShut(s, to.id)) {
    why = `${to.name} is shut: ${townOf(s).spots[to.id]?.shut?.why ?? "nobody says why"}.`;
    const street = spotById(s, to.district);
    if (!street || street.id === from.id) return { ok: false, minutes: 0, why };
    to = street;
  }
  const minutes = advance(s, minutesBetween(s, from.id, to.id));
  const t = townOf(s);
  t.at = to.id;

  const before = new Set(s.scene.present);
  if (to.place && PLACE_BY_ID[to.place]) {
    goTo(s, to.place);
  } else {
    s.scene.present_prev = [...before];
    s.scene.location = to.name;
    s.scene.present = whoIsAt(s, to.id, clockOf(s)).map((w) => w.id).filter((id) => household(s, id));
    s.scene.arrivals_pending = [];
  }
  // What a place is still talking about, you hear by walking into it.
  const week = clockOf(s).week;
  for (const e of eventsAt(s, to.id, 6)) if (week - e.week <= 1 && e.weight >= 5) tell(s, "you", e.id);
  return { ok: !why, minutes, ...(why ? { why } : {}) };
}

/** Stay where you are until the next stretch of the day begins. */
export function waitHere(s: SaveState): number {
  const m = /Week \d+, \w+ (\d{2}):(\d{2})/.exec(s.scene.time);
  const now = m ? Number(m[1]) * 60 + Number(m[2]) : 9 * 60;
  const next = BLOCKS.map((b) => b.from * 60).find((from) => from > now) ?? 24 * 60;
  const spent = advance(s, next - now);
  const spot = hereSpot(s);
  if (spot && !(spot.place && PLACE_BY_ID[spot.place])) {
    s.scene.present = whoIsAt(s, spot.id, clockOf(s)).map((w) => w.id).filter((id) => household(s, id));
  }
  return spent;
}

/** Where somebody is now, where they'll be for the rest of the day, and how to get to them. */
export function findWho(s: SaveState, id: string): { now: { spot: Spot; doing: string } | null; later: { when: string; spot: Spot; doing: string }[]; route: string[]; minutes: number } | null {
  if (!residentById(s, id) && !household(s, id)) return null;
  const clock = clockOf(s);
  const w = whereIs(s, id, clock);
  const spot = w ? spotById(s, w.spot) : undefined;
  const here = hereSpot(s);
  const later: { when: string; spot: Spot; doing: string }[] = [];
  for (const d of dayOf(s, id, clock).slice(1)) {
    const sp = spotById(s, d.spot);
    if (sp) later.push({ when: BLOCKS[d.clock.block].name, spot: sp, doing: d.doing });
  }
  if (!w || !spot) return { now: null, later, route: [], minutes: 0 };
  const route = here ? routeBetween(s, here.id, spot.id).map((sid) => spotById(s, sid)?.name ?? sid) : [];
  return { now: { spot, doing: w.doing }, later, route, minutes: here ? minutesBetween(s, here.id, spot.id) : 0 };
}

/** Everyone you could look for: your household, and the residents you've met, by name. */
export function findable(s: SaveState): { id: string; name: string; household: boolean }[] {
  const out: { id: string; name: string; household: boolean }[] = [];
  for (const p of Object.values(s.people)) if (household(s, p.id)) out.push({ id: p.id, name: p.name, household: true });
  for (const [id, f] of Object.entries(townOf(s).folk)) {
    if (f.met != null && !f.fate && residentById(s, id)) out.push({ id, name: nameOf(s, id), household: false });
  }
  return out;
}
