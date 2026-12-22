import { rulesFor } from "../houserules";
/**
 * SCHEDULE — where anyone is at any day and time of day, as a pure function.
 *
 * Nobody is moved tick by tick. A resident's routine comes from their class, their job and a few
 * seeded habits (a night shift, a day or two off, the nights they go out), and repeats week to
 * week with a little seeded variation. "Who is here now" is asked, and answered from one index per
 * (save, week, day, block) that is built the first time it is asked.
 */
import type { SaveState } from "../types";
import { BLOCKS, DAYS, type Block, type Clock, type Resident, type SpotUse } from "./types";
import { rng } from "../rng";
import { lockedUp, whereabouts, workplaceOf } from "../whereabouts";
import { districtOfId, folkPeek, residentById, residentsOf, residentsSignature } from "./residents";
import { spotById, spotsOf, spotsIn } from "./spots";

/* ── the clock ────────────────────────────────────────────────────────────────────────────── */

/** The clock, read off s.scene.time ("Week 12, Tuesday 14:30"). */
export function clockOf(s: SaveState): Clock {
  const fallback: Clock = { week: s.arcology?.week ?? 1, day: 0, block: 1 };
  const m = /Week\s+(\d+)\s*,\s*([A-Za-z]+)\s+(\d{1,2}):(\d{2})/.exec(s.scene?.time ?? "");
  if (!m) return fallback;
  const day = DAYS.findIndex((d) => d.toLowerCase() === m[2].toLowerCase());
  const hour = Number(m[3]);
  if (day < 0 || hour > 24) return fallback;
  let block = 0;
  for (let i = 0; i < BLOCKS.length; i++) if (hour >= BLOCKS[i].from) block = i;
  return { week: Number(m[1]), day, block: block as Block };
}
export function clockText(c: Clock): string { return `${DAYS[c.day]}, ${BLOCKS[c.block].name}`; }
/** The next stretch of the day; Sunday night rolls no further (the week ends when the player ends it). */
export function nextBlock(c: Clock): Clock {
  if (c.block < 5) return { week: c.week, day: c.day, block: (c.block + 1) as Block };
  if (c.day < 6) return { week: c.week, day: c.day + 1, block: 0 };
  return { ...c };
}

/* ── what people are doing ────────────────────────────────────────────────────────────────── */

const ASLEEP = ["asleep", "asleep with the shutters closed", "sleeping heavily", "asleep in the back room", "asleep under a thin blanket"];
const CHORES = [
  "hanging washing on the landing", "cooking at the stove", "mending a shirt by the window",
  "sitting on the stairs with a cup of tea", "sweeping the doorstep", "talking over the banister with a neighbour",
  "eating at the table", "washing up at the basin",
];
const SLOW_MORNING = ["still in bed", "pulling on boots by the door", "making tea in the kitchen", "washing at the basin", "eating bread and dripping"];

/** What somebody is doing at work, by the use of the place, with extra phrases by district kind. */
const WORKING: Record<string, string[]> = {
  work: ["serving behind the counter", "checking figures in a ledger", "carrying crates to the back room", "sweeping out the front", "talking a customer through a purchase", "sorting stock onto the shelves"],
  market: ["minding a stall", "calling prices to passers-by", "weighing out goods for a customer", "counting change into a tin", "haggling over a price"],
  civic: ["standing by the door", "stamping papers at a desk", "taking a statement from a visitor", "calling the next name in the queue", "copying a record into a ledger"],
  care: ["changing a dressing", "writing up notes at the desk", "talking quietly with a patient", "carrying clean linen along the ward", "mixing a dose at the bench"],
  worship: ["trimming the candles", "sweeping the floor of the sanctuary", "leading a quiet prayer", "ringing the bell for the hour"],
  street: ["pushing a barrow along the street", "calling for work on the corner", "carrying a parcel for a shopkeeper", "sweeping the gutter"],
};
const WORKING_KIND: Record<string, Partial<Record<string, string[]>>> = {
  docks: { work: ["hauling crates off a barge", "checking a manifest against the cargo", "coiling rope on the quay", "shouting orders to a loading gang"] },
  industrial: { work: ["feeding metal into a press", "stoking the furnace", "oiling the machinery", "sorting scrap by weight"] },
  pleasure: { work: ["wiping down the bar", "arranging chairs for the evening", "counting the till", "pouring for early customers"] },
  arena: { work: ["raking the sand", "checking the seating", "carrying water to the fighters", "chalking the odds on a board"], market: ["taking bets at the window", "chalking the odds on a slate", "paying out a winner"] },
  dairy: { work: ["washing down the milking stalls", "carrying full pails to the cooler", "feeding the herd", "stacking bottles in crates"] },
  academy: { work: ["marking papers", "drilling a class", "copying notes onto the board", "handing out books"] },
  university: { work: ["lecturing to a hall of students", "marking essays at a desk", "setting up the lab", "carrying books for a tutor"] },
  barracks: { work: ["standing at the gate", "cleaning kit on a bench", "drilling on the parade ground", "checking a pass"] },
  exchange: { work: ["shouting a price across the floor", "writing orders on slips", "watching the board", "counting out notes at the window"], market: ["shouting a price across the floor", "writing orders on slips", "watching the board"] },
  garden: { work: ["pruning along the terraces", "watering the beds", "raking the paths", "carrying baskets of fruit"] },
  park: { work: ["raking the paths", "watering the beds", "mending a bench", "emptying the bins"] },
  power: { work: ["reading dials in the control room", "greasing a turbine housing", "logging the pressure readings", "walking the pipe gallery"] },
  restaurant: { work: ["plating food in the kitchen", "carrying plates to a table", "chopping onions", "wiping down tables"] },
  clinic: { work: ["scrubbing the theatre", "laying out instruments", "writing up a chart", "wheeling a patient along the corridor"] },
  temple: { work: ["copying prayers by lamplight", "trimming the lamps", "sweeping the vestry"] },
  wall: { work: ["checking a cart at the gate", "walking the top of the wall", "logging who comes and goes"], civic: ["watching the road from the tower", "tending the beacon", "checking a pass at the barrier"] },
  spire: { work: ["checking a rent roll", "carrying a message between floors", "writing at a high window", "sorting the post"] },
};
const WORKING_SLAVE = [
  "carrying and cleaning without a word", "scrubbing the floor on hands and knees", "fetching for the foreman",
  "hauling a load across the yard", "waiting with eyes down for the next order",
];

/** What somebody is doing on their own time at a place of this use. */
const FREE: Record<string, string[]> = {
  leisure: ["nursing a drink at a corner table", "playing cards with friends", "eating a plain meal", "talking over the day", "listening to someone's long story", "laughing at the bar"],
  market: ["browsing the stalls", "buying bread", "shopping with a basket", "haggling over a price", "looking at secondhand boots"],
  worship: ["sitting quietly at the back", "lighting a candle", "listening to the sermon", "kneeling in a side aisle"],
  civic: ["waiting in line with papers", "sitting in the gallery", "reading a notice on the wall", "waiting on a bench to be called"],
  care: ["waiting on a bench to be seen", "sitting with a sick relative", "collecting a bottle of medicine", "reading an old pamphlet in the waiting room"],
  street: ["walking through the district", "standing in a doorway", "leaning on a wall in the sun", "crossing the street with a basket", "stopping to talk with a neighbour"],
  home: CHORES,
  work: ["stopping by to talk to a friend", "waiting for someone to finish", "sitting on a crate with a cup of tea", "looking in on the work"],
  lockup: ["waiting around", "standing at the bars", "waiting to see someone"],
};
const FREE_KIND: Record<string, Partial<Record<string, string[]>>> = {
  docks: { leisure: ["drinking with the dock crew", "arguing over a card game with the stevedores", "listening to a sailor's story", "mending a net by the fire"] },
  industrial: { leisure: ["eating stew with the shift", "grumbling about the foreman over a mug", "resting sore hands on the bench", "swapping tales with the furnace crew"] },
  barracks: { leisure: ["eating from a steel tray with the squad", "playing dice in the corner", "polishing boots at the long table", "swapping stories of old postings"] },
  academy: { leisure: ["reading over a lamp", "copying notes from a friend's book", "whispering with other students", "dozing over a page"] },
  pleasure: { leisure: ["watching the floor from a quiet table", "sharing a bottle with the regulars", "listening to the band", "chatting with the house staff"] },
  arena: { leisure: ["arguing about the next fight", "studying the odds on the board", "cheering at the sand", "sharing a flask with fellow fans"] },
  residential: { leisure: ["arguing about the rent over beer", "playing cards with neighbours", "nursing a cheap beer", "listening to a neighbour sing"] },
};

const LUNCH = ["eating a quick lunch", "eating bread and cheese", "having a bowl of soup", "chewing through a pie", "sharing a plate with a workmate"];

const pick = <T,>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];

function freeDoing(r: () => number, kind: string, use: SpotUse): string {
  const pool = FREE_KIND[kind]?.[use] ?? FREE[use] ?? FREE.street;
  return pick(r, pool);
}
function workDoing(r: () => number, kind: string, use: SpotUse, slave: boolean): string {
  if (slave && r() < 0.45) return pick(r, WORKING_SLAVE);
  const pool = WORKING_KIND[kind]?.[use] ?? WORKING[use] ?? WORKING.work;
  return pick(r, pool);
}

/* ── residents ────────────────────────────────────────────────────────────────────────────── */

interface Habits { night: boolean; off: Set<number>; haunt: Set<number>; lunchSpot?: string }
const DAY_WEIGHT = [1, 0.6, 0.8, 0.8, 1, 2.5, 2.5];

const HABITS = new WeakMap<SaveState, { sig: string; byId: Map<string, Habits> }>();
function habitsOf(s: SaveState, res: Resident): Habits {
  const sig = residentsSignature(s);
  let c = HABITS.get(s);
  if (!c || c.sig !== sig) { c = { sig, byId: new Map() }; HABITS.set(s, c); }
  const hit = c.byId.get(res.id);
  if (hit) return hit;
  const r = rng(`sched:${res.id}`);
  const night = r.chance(1 / 7);
  const offCount = res.status === "slave" ? (r.chance(0.5) ? 1 : 0) : r.chance(0.65) ? 2 : 1;
  const off = new Set<number>();
  const days = [0, 1, 2, 3, 4, 5, 6];
  while (off.size < offCount) { const d = r.weighted(days.filter((x) => !off.has(x)), (x) => DAY_WEIGHT[x]); off.add(d); }
  const nights = r.int(2, 4);
  const haunt = new Set(r.shuffle([0, 1, 2, 3, 4, 5, 6]).slice(0, nights));
  const here = spotsIn(s, districtOfId(res.id)).filter((x) => x.kind === "venue" && (x.use === "leisure" || x.use === "market") && x.id !== res.work);
  const lunchSpot = here.length ? r.pick(here).id : undefined;
  const h = { night, off, haunt, lunchSpot };
  c.byId.set(res.id, h);
  return h;
}

type Plan = { spot: string; act: "sleep" | "work" | "lunch" | "free" | "chores" };

function residentPlan(s: SaveState, res: Resident, c: Clock): Plan {
  const h = habitsOf(s, res);
  const r = rng(`where:${res.id}:${c.week}:${c.day}`);
  // Daily rolls, in a fixed order, so a day always comes out the same.
  const lunchOut = r() < (res.status === "slave" ? 0.2 : 0.4);
  const flip = r() < 0.07;
  const offToday = h.off.has(c.day);
  const goesOut = h.haunt.has(c.day) !== flip;
  const streetId = districtOfId(res.id);
  const free = r();
  const free2 = r();
  const home: Plan = { spot: res.home, act: "chores" };
  const haunt: Plan = { spot: res.haunt, act: "free" };
  const street: Plan = { spot: streetId, act: "free" };
  const pickFree = (v: number, opts: [Plan, number][]): Plan => {
    const total = opts.reduce((n, o) => n + o[1], 0);
    let t = v * total;
    for (const [p, w] of opts) { t -= w; if (t <= 0) return p; }
    return opts[opts.length - 1][0];
  };
  const b = c.block;
  const asleep: Plan = { spot: res.home, act: "sleep" };
  const atWork: Plan = { spot: res.work, act: "work" };

  if (h.night) {
    // Works the evening and the night, sleeps the morning.
    if (b === 0 || b === 4 || b === 5) return offToday ? (b === 4 && goesOut ? haunt : b === 4 ? home : asleep) : atWork;
    if (b === 1) return asleep;
    if (b === 2) return offToday ? pickFree(free, [[home, 2], [street, 1]]) : (free < 0.6 ? asleep : home);
    return offToday ? pickFree(free2, [[haunt, 2], [street, 1], [home, 1]]) : home;
  }
  if (b === 0 || b === 5) return asleep;
  if (b === 4) return goesOut ? haunt : home;
  if (!offToday) {
    if (b === 2 && lunchOut && h.lunchSpot) return { spot: h.lunchSpot, act: "lunch" };
    return atWork;
  }
  if (b === 1) return pickFree(free, [[home, 7], [street, 3]]);
  if (b === 2) return h.lunchSpot && lunchOut ? { spot: h.lunchSpot, act: "lunch" } : pickFree(free2, [[haunt, 3], [street, 2], [home, 3]]);
  return pickFree(free2, [[haunt, 4], [street, 2], [home, 3]]);
}

function whereResident(s: SaveState, res: Resident, c: Clock): { spot: string; doing: string; off?: string } | null {
  const f = folkPeek(s, res.id);
  if (f?.fate) return null;
  const real = (id: string | undefined): string | undefined => (id && spotById(s, id) ? id : undefined);
  if (f?.off && f.off.until > c.week) {
    const spot = real(f.off.spot) ?? real(res.home) ?? real(res.work) ?? spotsOf(s)[0]?.id;
    return spot ? { spot, doing: f.off.why, off: f.off.why } : null;
  }
  const plan = residentPlan(s, res, c);
  const spot = real(plan.spot) ?? real(res.home) ?? real(res.work) ?? spotsOf(s)[0]?.id;
  if (!spot) return null;
  const sp = spotById(s, spot)!;
  const r = rng(`doing:${res.id}:${c.week}:${c.day}:${c.block}`);
  const kind = sp.district_kind;
  let doing: string;
  switch (plan.act) {
    case "sleep": doing = pick(r, ASLEEP); break;
    case "lunch": doing = pick(r, LUNCH); break;
    case "chores": doing = c.block === 1 && sp.use === "home" ? pick(r, SLOW_MORNING) : sp.use === "home" ? pick(r, CHORES) : freeDoing(r, kind, sp.use); break;
    case "work": {
      const night = habitsOf(s, res).night && (c.block === 0 || c.block >= 4);
      doing = workDoing(r, kind, sp.use === "street" ? "street" : sp.use, res.status === "slave");
      if (night) doing = `on the night shift, ${doing}`;
      break;
    }
    default: doing = freeDoing(r, kind, sp.use);
  }
  return { spot, doing };
}

/* ── the household ────────────────────────────────────────────────────────────────────────── */

const SLEEP_HOUSE = ["fast asleep", "asleep under a thin blanket", "asleep with the light off", "dozing in bed"];
const OWN_TIME = [
  "on her own time, mending her clothes", "on her own time, talking quietly with the others",
  "on her own time, sitting with her feet up", "on her own time, writing a letter nobody will read",
  "on her own time, eating a late supper", "on her own time, brushing out her hair",
];

function whereHousehold(s: SaveState, id: string, c: Clock): { spot: string; doing: string } | null {
  const p = s.people?.[id];
  if (!p || (p.status !== "owned" && p.status !== "indentured")) return null;
  const has = (x: string) => (spotById(s, x) ? x : undefined);
  const wp = workplaceOf(s, p);
  const workSpot = has(`room-${wp.place}`) ?? has("room-servants_hall") ?? has("room-penthouse");
  const bed = has("room-her_room") ?? has("room-servants_hall") ?? workSpot;
  if (!workSpot || !bed) return null;
  const r = rng(`doing:${id}:${c.week}:${c.day}:${c.block}`);
  if (lockedUp(p)) {
    return { spot: workSpot, doing: c.block === 0 || c.block === 5 ? pick(r, SLEEP_HOUSE) : whereabouts(s, p, `${c.week}:${c.day}:${c.block}`).doing };
  }
  if (p.health.recovery_weeks > 0) {
    const rest = whereabouts(s, p);
    return { spot: has("room-" + rest.place) ?? bed, doing: rest.doing };
  }
  if (c.block === 0 || c.block === 5) return { spot: bed, doing: pick(r, SLEEP_HOUSE) };
  if (c.block === 4) {
    const hall = has("room-servants_hall");
    return { spot: hall && rulesFor(s,p).mobility !== "kept" && r() < 0.5 ? hall : bed, doing: pick(r, OWN_TIME) };
  }
  const w = whereabouts(s, p, `${c.week}:${c.day}:${c.block}`);
  return { spot: workSpot, doing: w.place === wp.place && !w.own ? w.doing : "going about her work" };
}

/* ── the questions ────────────────────────────────────────────────────────────────────────── */

/** Where somebody is and what they're doing, at a day and time. Works for a resident id and for a
 *  household person id. A pure function of the save and the clock: the same question always has
 *  the same answer within a week, and the routine repeats week to week with small seeded
 *  variation (a different haunt night, a day off). null when they're dead or gone. */
export function whereIs(s: SaveState, id: string, c: Clock): { spot: string; doing: string; off?: string } | null {
  const res = residentById(s, id);
  if (res) return whereResident(s, res, c);
  return whereHousehold(s, id, c);
}

interface Index { sig: string; at: Map<string, Map<string, { id: string; doing: string }[]>> }
const INDEX = new WeakMap<SaveState, Index>();

function stateSignature(s: SaveState): string {
  const folk: string[] = [];
  for (const [id, f] of Object.entries(s.town?.folk ?? {})) if (f.fate || f.off) folk.push(`${id}:${f.fate ?? ""}:${f.off?.until ?? ""}:${f.off?.spot ?? ""}:${f.off?.why ?? ""}`);
  const house: string[] = [];
  for (const p of Object.values(s.people ?? {})) if (p.status === "owned" || p.status === "indentured") house.push(JSON.stringify([p.id, p.assignment, p.facility, p.health.recovery_weeks, rulesFor(s,p).mobility, p.persona.interests]));
  const fac = Object.entries(s.arcology?.facilities ?? {}).filter(([, f]) => (f?.level ?? 0) > 0).map(([k]) => k).join(",");
  return `${residentsSignature(s)}|${folk.join(";")}|${house.join(";")}|${fac}`;
}

/** Everyone at a spot at that time, residents and household both. */
export function whoIsAt(s: SaveState, spot: string, c: Clock): { id: string; doing: string }[] {
  const sig = stateSignature(s);
  let idx = INDEX.get(s);
  if (!idx || idx.sig !== sig) { idx = { sig, at: new Map() }; INDEX.set(s, idx); }
  const key = `${c.week}:${c.day}:${c.block}`;
  let map = idx.at.get(key);
  if (!map) {
    if (idx.at.size >= 90) idx.at.clear();
    map = new Map();
    const add = (id: string, w: { spot: string; doing: string } | null) => {
      if (!w) return;
      const list = map!.get(w.spot);
      if (list) list.push({ id, doing: w.doing }); else map!.set(w.spot, [{ id, doing: w.doing }]);
    };
    for (const res of residentsOf(s)) add(res.id, whereResident(s, res, c));
    for (const id of Object.keys(s.people ?? {})) if (!residentById(s, id)) add(id, whereHousehold(s, id, c));
    idx.at.set(key, map);
  }
  return (map.get(spot) ?? []).map((x) => ({ ...x }));
}

/** The rest of their day from this clock on, one entry per change of place. */
export function dayOf(s: SaveState, id: string, c: Clock): { clock: Clock; spot: string; doing: string }[] {
  const out: { clock: Clock; spot: string; doing: string }[] = [];
  for (let b = c.block; b <= 5; b++) {
    const at: Clock = { week: c.week, day: c.day, block: b as Block };
    const w = whereIs(s, id, at);
    if (!w) { if (!out.length) return []; continue; }
    if (!out.length || out[out.length - 1].spot !== w.spot) out.push({ clock: at, spot: w.spot, doing: w.doing });
  }
  return out;
}
