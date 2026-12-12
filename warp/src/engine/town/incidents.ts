/**
 * INCIDENTS — a few things a week happen to real residents in real spots and leave marks the
 * schedule and the ledger then show. Few events, each with a cause and a consequence the player
 * can later find; never a flood.
 *
 * The week runs in this order: follow-ons that have come due, then new incidents chosen by weight
 * from the state of the town (ties, temper, class, where the unrest is), each placed where the
 * schedule says its people really were, written as one plain sentence, recorded, and marked on
 * the people and places. Then the ledger spreads and settles. Everything is seeded on the save
 * seed and the week, so a week replayed gives the same incidents.
 *
 * Household people (s.people) are never touched: they can be among those who saw, nothing more.
 */
import type { ReportLine, SaveState } from "../types";
import { rng, type Rng } from "../rng";
import { DAYS, type Block, type EventKind, type Resident, type Spot, type SpotUse, type TownEvent } from "./types";
import {
  addTie, around, cutTie, districtOfId, folkOf, folkPeek, livingAt, nameOf, note,
  residentById, residentsOf, tiesOf,
} from "./residents";
import { clockOf, whereIs, whoIsAt } from "./schedule";
import { eventById, eventsAbout, nudge, record, shut, spreadAndSettle, townOf } from "./ledger";
import { spotById, spotsIn } from "./spots";

/* ── shapes ───────────────────────────────────────────────────────────────────────────────── */

export interface Slot { spot: string; day: number; block: Block }

/** One incident, worked out but not yet written down. */
export interface Plan {
  kind: EventKind;
  who: string[];
  spot: string;
  day: number;
  block: Block;
  text: string;
  weight: number;
  from?: string;
  seen?: string[];
  /** What this does to the cap on deaths and removals for the week. */
  counts?: "death" | "harm";
  /** Marks and follow-ons, once the event exists. */
  after?: (ev: TownEvent) => void;
}

export interface IncidentCtx {
  s: SaveState;
  week: number;
  r: Rng;
  /** Seeding: weights capped at 6, no deaths. */
  quiet: boolean;
  sched: Map<string, (string | null)[]>;
  memo: Map<string, unknown>;
  deaths: number;
  harm: number;
  harmCap: number;
  fired: TownEvent[];
  perKind: Map<string, number>;
}

export interface IncidentKind {
  kind: EventKind;
  /** Only ever comes out of an earlier event. */
  follow_only: boolean;
  /** What has to be true of the town for this to happen at all. */
  needs: string;
  weight(c: IncidentCtx): number;
  make(c: IncidentCtx): Plan | null;
}

type Tone = ReportLine["tone"];

/* ── small helpers ────────────────────────────────────────────────────────────────────────── */

const RANK = { poor: 0, middle: 1, rich: 2 } as const;
const NIGHT = new Set<number>([4, 5, 0]);
const DAYTIME = new Set<number>([1, 2, 3]);
const MAX_PENDING = 12;
const MAX_FOLLOW_PER_WEEK = 4;
const HAZARD = new Set(["industrial", "docks", "power"]);
const VENUE_USES = new Set<SpotUse>(["work", "leisure", "market"]);

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const num = (n: number) => ["no", "one", "two", "three", "four", "five", "six"][n] ?? String(n);
const surname = (name: string) => name.split(" ").slice(-1)[0] ?? name;

function seedOf(s: SaveState): string { return String(s.story?.seed ?? s.id); }

function whenText(day: number, block: number): string {
  const D = DAYS[day] ?? "Monday";
  return [`in the small hours of ${D}`, `on ${D} morning`, `on ${D} at midday`, `on ${D} afternoon`, `on ${D} evening`, `on ${D} night`][block] ?? `on ${D}`;
}
function agoWord(weeks: number): string {
  if (weeks <= 0) return "earlier that week";
  if (weeks === 1) return "the week before";
  return `${num(weeks)} weeks earlier`;
}

const nm = (c: IncidentCtx, id: string) => nameOf(c.s, id);
const spotName = (c: IncidentCtx, id: string) => spotById(c.s, id)?.name ?? id;
const at = (c: IncidentCtx, id: string) => `at ${spotName(c, id)}`;
function pr(c: IncidentCtx, id: string) {
  const man = residentById(c.s, id)?.sex === "man";
  return man
    ? { he: "he", him: "him", his: "his", spouse: "wife" }
    : { he: "she", him: "her", his: "her", spouse: "husband" };
}
/** What somebody's spouse is called, from the spouse's own sex. */
const spouseWord = (c: IncidentCtx, spouseId: string) => (residentById(c.s, spouseId)?.sex === "man" ? "husband" : "wife");

function memo<T>(c: IncidentCtx, key: string, fn: () => T): T {
  if (c.memo.has(key)) return c.memo.get(key) as T;
  const v = fn();
  c.memo.set(key, v);
  return v;
}

/** In the city, alive, and not taken out of their routine this week. */
function free(c: IncidentCtx, id: string): boolean {
  if (!residentById(c.s, id) || !around(c.s, id)) return false;
  const off = folkPeek(c.s, id)?.off;
  return !(off && off.until > c.week);
}
const living = (c: IncidentCtx): Resident[] => memo(c, "living", () => residentsOf(c.s).filter((r) => free(c, r.id)));
const citizens = (c: IncidentCtx): Resident[] => memo(c, "citizens", () => living(c).filter((r) => r.status === "citizen"));
const res = (c: IncidentCtx, id: string): Resident => residentById(c.s, id)!;

function tieBetween(c: IncidentCtx, a: string, b: string) { return tiesOf(c.s, a).find((t) => t.to === b); }
function hasSpouse(c: IncidentCtx, id: string): string | undefined {
  return tiesOf(c.s, id).find((t) => t.kind === "spouse" && around(c.s, t.to))?.to;
}
const isMarried = (c: IncidentCtx, id: string) => hasSpouse(c, id) !== undefined;

interface Pair { a: Resident; b: Resident; kind: string }
/** Every tie between two free residents, once each. */
function pairs(c: IncidentCtx): Pair[] {
  return memo(c, "pairs", () => {
    const out: Pair[] = [];
    for (const a of living(c)) {
      for (const t of tiesOf(c.s, a.id)) {
        if (a.id >= t.to || !free(c, t.to)) continue;
        out.push({ a, b: res(c, t.to), kind: t.kind });
      }
    }
    return out;
  });
}

/** Everybody's week at a glance: the spot at each of 42 stretches, or null. */
function weekOf(c: IncidentCtx, id: string): (string | null)[] {
  let a = c.sched.get(id);
  if (!a) {
    a = [];
    for (let d = 0; d < 7; d++) for (let b = 0; b < 6; b++) a.push(whereIs(c.s, id, { week: c.week, day: d, block: b as Block })?.spot ?? null);
    c.sched.set(id, a);
  }
  return a;
}
const shutAt = (c: IncidentCtx, spot: string) => (townOf(c.s).spots[spot]?.shut?.until ?? 0) > c.week;
const unrestOf = (c: IncidentCtx, spot: string) => townOf(c.s).spots[spot]?.unrest ?? 20;

type Score = (sp: Spot, day: number, block: number) => number;
function scoreBy(c: IncidentCtx, uses: Partial<Record<SpotUse, number>>, o: { night?: number; day?: number; unrest?: boolean; own?: string; ownW?: number; weekend?: number } = {}): Score {
  return (sp, day, block) => {
    let w = uses[sp.use] ?? 0.05;
    if (o.night && NIGHT.has(block)) w *= o.night;
    if (o.day && DAYTIME.has(block)) w *= o.day;
    if (o.unrest) w *= 1 + Math.max(0, unrestOf(c, sp.id) - 20) / 10;
    if (o.own && sp.id === o.own) w *= o.ownW ?? 2;
    if (o.weekend && day >= 5) w *= o.weekend;
    return w;
  };
}

interface SlotOpt { slot: Slot; w: number }
/** The times and places the schedule has all of these people at one spot, scored. When they never
 *  share one, the places one of them is at instead, scored lower. */
function slotOpts(c: IncidentCtx, ids: string[], score: Score): { opts: SlotOpt[]; shared: boolean } {
  const weeks = ids.map((id) => weekOf(c, id));
  const mk = (spot: string, i: number): Slot => ({ spot, day: Math.floor(i / 6), block: (i % 6) as Block });
  let list: Slot[] = [];
  for (let i = 0; i < 42; i++) {
    const first = weeks[0]?.[i];
    if (first && weeks.every((w) => w[i] === first) && spotById(c.s, first)) list.push(mk(first, i));
  }
  const shared = list.length > 0;
  if (!shared) {
    const w = weeks[c.r.int(0, weeks.length - 1)] ?? [];
    list = [];
    for (let i = 0; i < 42; i++) { const sp = w[i]; if (sp && spotById(c.s, sp)) list.push(mk(sp, i)); }
  }
  const opts = list.map((slot) => {
    const sp = spotById(c.s, slot.spot)!;
    let w = Math.max(0.02, score(sp, slot.day, slot.block));
    if (shutAt(c, slot.spot)) w *= 0.02;
    if (!shared) w *= 0.3;
    return { slot, w };
  });
  return { opts, shared };
}
function pickOpt(c: IncidentCtx, opts: SlotOpt[], ids: string[]): Slot {
  if (!opts.length) return { spot: res(c, ids[0]).home, day: c.r.int(0, 6), block: 5 };
  return c.r.weighted(opts, (o) => o.w).slot;
}
function place(c: IncidentCtx, ids: string[], score: Score): Slot {
  return pickOpt(c, slotOpts(c, ids, score).opts, ids);
}

/** Pick a few candidates by a cheap weight, then let where they would really be decide among them. */
function bestOf<T extends { ids: string[] }>(c: IncidentCtx, cands: T[], cheap: (x: T) => number, score: (x: T) => Score, k = 10): { x: T; slot: Slot } | null {
  const pool = cands.filter((x) => cheap(x) > 0);
  if (!pool.length) return null;
  const chosen: T[] = [];
  const left = [...pool];
  while (chosen.length < k && left.length) {
    const x = c.r.weighted(left, cheap);
    chosen.push(x);
    left.splice(left.indexOf(x), 1);
  }
  const scored = chosen.map((x) => {
    const o = slotOpts(c, x.ids, score(x));
    const top = o.opts.reduce((m, p) => Math.max(m, p.w), 0.05);
    return { x, o, w: cheap(x) * top };
  });
  const pick = c.r.weighted(scored, (p) => p.w);
  return { x: pick.x, slot: pickOpt(c, pick.o.opts, pick.x.ids) };
}

/* ── marks ────────────────────────────────────────────────────────────────────────────────── */

function laidUp(c: IncidentCtx, id: string, why: string, weeks: number) {
  folkOf(c.s, id).off = { spot: res(c, id).home, why, until: c.week + 1 + weeks };
}
function setFate(c: IncidentCtx, id: string, fate: "dead" | "left" | "enslaved") {
  const f = folkOf(c.s, id);
  f.fate = fate;
  f.fate_week = c.week;
  delete f.off;
  for (const t of tiesOf(c.s, id)) {
    if (t.kind === "spouse") {
      const n = nm(c, id);
      if (around(c.s, t.to)) note(c.s, t.to, fate === "dead" ? `was widowed when ${n} died in week ${c.week}` : `was left alone when ${n} was lost to the city in week ${c.week}`);
      cutTie(c.s, id, t.to);
    }
  }
}
function queue(c: IncidentCtx, kind: EventKind, from: string, who: string[], spot: string, delay: number) {
  const t = townOf(c.s);
  t.pending ??= [];
  t.pending.push({ week: c.week + delay, kind, from, who, spot });
  while (t.pending.length > MAX_PENDING) t.pending.shift();
}
const canHarm = (c: IncidentCtx) => c.harm < c.harmCap;
const canKill = (c: IncidentCtx) => !c.quiet && c.deaths < 1 && canHarm(c);
const W = (c: IncidentCtx, n: number) => clamp(Math.round(n), 1, c.quiet ? 6 : 10);

function holdingSpot(c: IncidentCtx, r: Resident): string {
  const district = spotById(c.s, r.home)?.district ?? districtOfId(r.id);
  const find = (xs: Spot[]) => xs.find((x) => x.use === "lockup") ?? xs.find((x) => x.use === "civic");
  const own = spotsIn(c.s, district).filter((x) => x.kind !== "room");
  const spire = spotsIn(c.s, "d-core").filter((x) => x.kind !== "room");
  return (find(own) ?? find(spire) ?? spire[0])?.id ?? r.home;
}

function recent(c: IncidentCtx, kinds: EventKind[], weeks: number): TownEvent[] {
  return townOf(c.s).events.filter((e) => kinds.includes(e.kind) && e.week >= c.week - weeks && e.week <= c.week);
}
function followed(c: IncidentCtx, id: string, kind: EventKind): boolean {
  const t = townOf(c.s);
  return t.events.some((e) => e.from === id && e.kind === kind) || (t.pending ?? []).some((p) => p.from === id && p.kind === kind);
}

/* ── fight ────────────────────────────────────────────────────────────────────────────────── */

function fightCause(c: IncidentCtx, a: Resident, b: Resident, from?: TownEvent): string {
  const r = c.r;
  if (from) {
    const what = from.kind === "debt" ? "quarrel over the debt" : from.kind === "theft" ? "theft" : from.kind;
    return `after the ${what} at ${spotName(c, from.spot)} ${agoWord(c.week - from.week)}`;
  }
  const t = tieBetween(c, a.id, b.id)?.kind;
  if (t === "owes") {
    const aCreds = debtorOf(c, a, b).id === b.id;
    return aCreds ? `over money ${pr(c, a.id).he} says ${pr(c, b.id).he} owes ${pr(c, a.id).him}` : `over a debt ${pr(c, a.id).he} says was settled long ago`;
  }
  const by: Record<string, string[]> = {
    rival: ["over an old grudge", "over a quarrel the two had been carrying for months", "after months of bad blood between them"],
    workmate: ["over a shift swap gone wrong", "over a slight at work", "over whose turn it was to close up"],
    neighbour: ["over a wall between their yards", "over noise through the floor", "over a washing line that crossed a boundary"],
    friend: ["over a bet neither would pay", "over something said about a sister", "over a card game that ran too late"],
    lover: ["over a jealous word", "over a name said in the wrong place"],
    kin: ["over a family matter older than either of them"],
  };
  return r.pick(by[t ?? ""] ?? ["over a spilled drink", "over a push in a crowded doorway", "over a seat nobody would give up"]);
}
function fightScore(c: IncidentCtx): Score {
  return scoreBy(c, { leisure: 3, market: 1, street: 1.2, work: 0.8, home: 0.3 }, { night: 2, unrest: true });
}
function fightPlan(c: IncidentCtx, a: Resident, b: Resident, o: { from?: TownEvent; fatal?: boolean; slot?: Slot } = {}): Plan {
  const slot = o.slot ?? place(c, [a.id, b.id], fightScore(c));
  const S = at(c, slot.spot), wh = whenText(slot.day, slot.block);
  const A = a.name, B = b.name, himB = pr(c, b.id).him;
  const cause = fightCause(c, a, b, o.from);
  const rival = tieBetween(c, a.id, b.id)?.kind === "rival";
  const hot = unrestOf(c, slot.spot) >= 28;
  if (o.fatal) {
    const text = c.r.pick([
      `${B} died ${S} ${wh} after ${A} hit ${himB}, ${cause}.`,
      `${A} hit ${B} once ${S} ${wh}, ${cause}, and ${B} never got up.`,
      `${B} was killed ${S} ${wh} in a fight with ${A}, ${cause}.`,
    ]);
    return {
      kind: "death", who: [b.id, a.id], spot: slot.spot, day: slot.day, block: slot.block, text, weight: 8, from: o.from?.id, counts: "death",
      after: (ev) => {
        setFate(c, b.id, "dead");
        note(c.s, b.id, `was killed in a fight with ${A} ${S} in week ${c.week}`);
        note(c.s, a.id, `killed ${B} in a fight ${S} in week ${c.week}`);
        if (a.status === "citizen") queue(c, "arrest", ev.id, [a.id], ev.spot, 1);
        if (spotById(c.s, ev.spot)?.kind === "venue" && c.r.chance(0.6)) queue(c, "closing", ev.id, [], ev.spot, c.r.int(1, 2));
      },
    };
  }
  const weight = 3 + (rival ? 1 : 0) + (hot ? 1 : 0) + (c.r.chance(0.3) ? 1 : 0);
  const text = c.r.pick([
    `${A} broke a bottle over ${B}'s head ${S} ${wh}, ${cause}.`,
    `${A} and ${B} came to blows ${S} ${wh}, ${cause}, and ${B} was carried out with a split lip.`,
    `${A} knocked ${B} to the floor ${S} ${wh}, ${cause}.`,
    `${B} was beaten by ${A} ${S} ${wh}, ${cause}, and ${pr(c, b.id).he} did not fight back.`,
    `${A} threw ${B} through a door ${S} ${wh}, ${cause}.`,
  ]);
  return {
    kind: "fight", who: [a.id, b.id], spot: slot.spot, day: slot.day, block: slot.block, text, weight: W(c, weight), from: o.from?.id,
    after: (ev) => {
      const hurt = c.r.chance(0.7);
      if (hurt) laidUp(c, b.id, `laid up after a fight ${S}`, c.r.int(1, 3));
      note(c.s, a.id, `started a fight with ${B} ${S} in week ${c.week}`);
      note(c.s, b.id, `was beaten by ${A} ${S} in week ${c.week}`);
      const roll = c.r.int(0, 99) / 100;
      if (a.status === "citizen" && roll < 0.5) queue(c, "arrest", ev.id, [a.id], ev.spot, c.r.int(1, 2));
      else {
        if (!rival && c.r.chance(0.6)) queue(c, "feud", ev.id, [a.id, b.id], ev.spot, c.r.int(1, 3));
        if (c.r.chance(0.3)) folkOf(c.s, a.id).off = { spot: a.home, why: "keeping out of sight after the fight", until: c.week + 2 };
      }
    },
  };
}
function fightPairs(c: IncidentCtx) {
  return memo(c, "fightPairs", () => pairs(c).filter((p) => p.kind !== "spouse").map((p) => ({ ...p, ids: [p.a.id, p.b.id] })));
}
function makeFight(c: IncidentCtx, fatal = false): Plan | null {
  const cands = fightPairs(c);
  const kindW: Record<string, number> = { rival: 5, owes: 2.5, workmate: 1, neighbour: 1, friend: 0.6, lover: 0.5, kin: 0.4 };
  const pick = bestOf(c, cands,
    (p) => (kindW[p.kind] ?? 0.3) * (0.3 + 2 * Math.max(p.a.temper, p.b.temper)) * (p.a.status === "slave" || p.b.status === "slave" ? 0.4 : 1),
    () => fightScore(c));
  if (!pick) return null;
  const { a, b } = pick.x;
  const [att, vic] = a.temper >= b.temper ? [a, b] : [b, a];
  return fightPlan(c, att, vic, { slot: pick.slot, fatal });
}

/* ── theft and arrest ─────────────────────────────────────────────────────────────────────── */

function theftPlan(c: IncidentCtx, thief: Resident, o: { from?: TownEvent; creditor?: string } = {}): Plan {
  const slot = place(c, [thief.id], scoreBy(c, { market: 4, work: 1.8, leisure: 0.8 }, { day: 1.5, own: thief.work, ownW: 0.8 }));
  const S = at(c, slot.spot), wh = whenText(slot.day, slot.block);
  const T = thief.name, he = pr(c, thief.id).he;
  let victim: string | undefined;
  if (!o.creditor && c.r.chance(0.55)) {
    const here = whoIsAt(c.s, slot.spot, { week: c.week, day: slot.day, block: slot.block }).map((p) => p.id).filter((id) => id !== thief.id && free(c, id));
    if (here.length) victim = c.r.pick(here);
  }
  let text: string;
  if (o.creditor) {
    const C = nm(c, o.creditor);
    text = c.r.pick([
      `${T} took money from the till ${S} ${wh} to cover what ${he} owes ${C}.`,
      `${T} stole from ${S} ${wh}, after the quarrel with ${C} over the debt ${agoWord(c.week - (o.from?.week ?? c.week))}.`,
      `${T} lifted a cash tin ${S} ${wh} and said afterwards that ${C} would have been paid with it.`,
    ]);
  } else if (victim) {
    const V = nm(c, victim);
    text = c.r.pick([
      `${T} lifted ${V}'s purse ${S} ${wh} and was gone before ${V} noticed.`,
      `${V} lost a purse to ${T} ${S} ${wh}.`,
      `${T} was seen taking money from ${V}'s bag ${S} ${wh}.`,
    ]);
  } else {
    text = c.r.pick([
      `${T} took the day's takings from the till ${S} ${wh} and walked out with them.`,
      `${T} carried a crate of goods out of the back door ${S} ${wh}.`,
      `${T} was seen leaving ${spotName(c, slot.spot)} ${wh} with a handful of stolen goods.`,
    ]);
  }
  const who = [thief.id, ...(o.creditor ? [o.creditor] : victim ? [victim] : [])];
  return {
    kind: "theft", who, spot: slot.spot, day: slot.day, block: slot.block, text, weight: W(c, 3 + (victim ? 1 : 0)), from: o.from?.id,
    after: (ev) => {
      const witnesses = ev.seen.filter((x) => !who.includes(x));
      if (witnesses.length) note(c.s, thief.id, `was seen stealing ${S} in week ${c.week}`);
      if (victim) note(c.s, victim, `had a purse stolen ${S} in week ${c.week}`);
      const honest = witnesses.some((x) => (residentById(c.s, x)?.honest ?? 0) >= 0.6);
      const p = honest ? 0.65 : witnesses.length ? 0.35 : 0.12;
      if (thief.status === "citizen" && c.r.chance(p)) queue(c, "arrest", ev.id, [thief.id], ev.spot, c.r.int(1, 2));
    },
  };
}
function makeTheft(c: IncidentCtx): Plan | null {
  const cands = citizens(c);
  if (!cands.length) return null;
  const thief = c.r.weighted(cands, (r) => (r.cls === "poor" ? 3 : r.cls === "middle" ? 1 : 0.2) * (0.15 + (1 - r.honest) ** 2 * 2));
  return theftPlan(c, thief);
}

function arrestPlan(c: IncidentCtx, perp: Resident, from: TownEvent): Plan | null {
  if (!canHarm(c)) return null;
  const hold = holdingSpot(c, perp);
  const slot = place(c, [perp.id], scoreBy(c, { street: 1.5, work: 1.5, market: 1.5, leisure: 1, home: 0.4 }, { day: 1.2 }));
  const S = at(c, slot.spot), wh = whenText(slot.day, slot.block);
  const P = perp.name, H = spotName(c, hold);
  const theft = from.kind === "theft";
  const reason = theft ? `stealing from ${spotName(c, from.spot)}` : `the fight ${at(c, from.spot)} ${agoWord(c.week - from.week)}`;
  const priorTheft = theft && eventsAbout(c.s, perp.id, 100).some((e) => e.kind === "arrest" && e.who[0] === perp.id && eventById(c.s, e.from ?? "")?.kind === "theft");
  const enslave = priorTheft && !c.quiet;
  const common = { who: [perp.id], spot: slot.spot, day: slot.day, block: slot.block as Block, from: from.id, counts: "harm" as const };
  if (enslave) {
    const text = c.r.pick([
      `${P} was sentenced to slavery ${wh} for stealing from ${spotName(c, from.spot)} a second time.`,
      `${P} was taken ${S} ${wh} and sentenced the same day to slavery for a second theft.`,
      `The magistrate gave ${P} slavery ${wh}, because ${pr(c, perp.id).he} had already been caught stealing once.`,
    ]);
    return {
      ...common, kind: "arrest", text, weight: W(c, 7),
      after: () => {
        setFate(c, perp.id, "enslaved");
        note(c.s, perp.id, `was sentenced to slavery for stealing in week ${c.week}`);
      },
    };
  }
  const text = c.r.pick([
    `${P} was arrested ${S} ${wh} for ${reason}, and taken to ${H}.`,
    `Guards came for ${P} ${S} ${wh} over ${reason}, and ${pr(c, perp.id).he} spent the night in ${H}.`,
    `${P} was led away ${S} ${wh} in front of the whole street for ${reason}, and held at ${H}.`,
    `${P} was picked up ${S} ${wh} and put in ${H} for ${reason}.`,
  ]);
  return {
    ...common, kind: "arrest", text, weight: W(c, 4 + (theft ? 1 : 0)),
    after: (ev) => {
      const dur = theft ? 2 : c.r.int(1, 2);
      folkOf(c.s, perp.id).off = { spot: hold, why: "held in the cells", until: c.week + 1 + dur };
      note(c.s, perp.id, theft ? `was arrested for stealing from ${spotName(c, from.spot)} in week ${c.week}` : `was arrested after a fight ${at(c, from.spot)} in week ${c.week}`);
      queue(c, "arrival", ev.id, [perp.id], hold, dur);
    },
  };
}
function arrestTargets(c: IncidentCtx): TownEvent[] {
  return memo(c, "arrestTargets", () =>
    recent(c, ["theft", "fight"], 3).filter((e) => {
      const p = residentById(c.s, e.who[0] ?? "");
      return !!p && p.status === "citizen" && free(c, p.id) && !followed(c, e.id, "arrest");
    }));
}
function makeArrest(c: IncidentCtx): Plan | null {
  const from = arrestTargets(c);
  if (!from.length || !canHarm(c)) return null;
  const e = c.r.weighted(from, (x) => x.weight + (x.kind === "theft" ? 1 : 0));
  return arrestPlan(c, res(c, e.who[0]), e);
}
function releasePlan(c: IncidentCtx, who: Resident, from: TownEvent, hold: string): Plan {
  const n = Math.max(1, c.week - from.week);
  const H = spotName(c, hold), P = who.name;
  const text = c.r.pick([
    `${P} was let out of ${H} on Sunday morning after ${num(n)} ${n === 1 ? "week" : "weeks"} inside, and went straight home.`,
    `${P} walked out of ${H} on Sunday morning, back after ${num(n)} ${n === 1 ? "week" : "weeks"} in the cells.`,
    `After ${num(n)} ${n === 1 ? "week" : "weeks"} in the cells, ${P} came out of ${H} on Sunday morning with nothing but the clothes ${pr(c, who.id).he} went in with.`,
  ]);
  return {
    kind: "arrival", who: [who.id], spot: hold, day: 6, block: 1, text, weight: 2, from: from.id,
    after: () => {
      const f = folkOf(c.s, who.id);
      if (f.off?.why === "held in the cells") delete f.off;
      nudge(c.s, hold, { fear: -2 });
    },
  };
}

/* ── affair and quarrel ───────────────────────────────────────────────────────────────────── */

interface AffairPair { a: Resident; b: Resident; sp: string; ids: string[]; w: number }
function affairPairs(c: IncidentCtx): AffairPair[] {
  return memo(c, "affairPairs", () => {
    const byWork = new Map<string, Resident[]>(), byHaunt = new Map<string, Resident[]>();
    for (const r of citizens(c)) {
      (byWork.get(r.work) ?? byWork.set(r.work, []).get(r.work)!).push(r);
      (byHaunt.get(r.haunt) ?? byHaunt.set(r.haunt, []).get(r.haunt)!).push(r);
    }
    const out: AffairPair[] = [];
    const seen = new Set<string>();
    for (const a of citizens(c)) {
      const sp = hasSpouse(c, a.id);
      if (!sp) continue;
      const near = [...(byWork.get(a.work) ?? []), ...(byHaunt.get(a.haunt) ?? [])];
      for (const b of new Set(near)) {
        if (b.id === a.id || b.id === sp || Math.abs(a.age - b.age) > 20) continue;
        const t = tieBetween(c, a.id, b.id)?.kind;
        if (t === "spouse" || t === "kin" || t === "lover") continue;
        const key = [a.id, b.id].sort().join("|");
        if (seen.has(key)) continue;
        seen.add(key);
        const both = a.work === b.work && a.haunt === b.haunt ? 2 : 1;
        out.push({ a, b, sp, ids: [a.id, b.id], w: both * (1.4 - a.honest) * (isMarried(c, b.id) ? 1.3 : 1) });
      }
    }
    return out;
  });
}
function makeAffair(c: IncidentCtx): Plan | null {
  const pick = bestOf(c, affairPairs(c), (p) => p.w, () => scoreBy(c, { leisure: 3, street: 1.5, work: 1, market: 0.8 }, { night: 2 }));
  if (!pick) return null;
  const { a, b, sp } = pick.x;
  const slot = pick.slot;
  const S = at(c, slot.spot), wh = whenText(slot.day, slot.block);
  const A = a.name, B = b.name, Sp = nm(c, sp), sw = spouseWord(c, sp);
  const text = c.r.pick([
    `${A} and ${B} were seen together ${S} ${wh}, holding hands under the table, though ${A} is married to ${Sp}.`,
    `${A} met ${B} ${S} ${wh} and the two left together, while ${A}'s ${sw} ${Sp} was at home.`,
    `${A}, who is married to ${Sp}, was seen kissing ${B} ${S} ${wh}.`,
    `${B} and ${A} slipped away from ${spotName(c, slot.spot)} together ${wh}, and ${Sp} was not told.`,
  ]);
  return {
    kind: "affair", who: [a.id, b.id], spot: slot.spot, day: slot.day, block: slot.block, text, weight: 3, counts: undefined,
    after: (ev) => {
      addTie(c.s, a.id, b.id, "lover");
      note(c.s, a.id, `was seeing ${B} behind ${Sp}'s back in week ${c.week}`);
      note(c.s, b.id, `was seeing ${A}, who is married, in week ${c.week}`);
      const told = ev.seen.some((x) => x !== a.id && x !== b.id && (x === sp || tiesOf(c.s, x).some((t) => t.to === sp)));
      if (told) {
        ev.weight = W(c, ev.weight + 2);
        queue(c, "quarrel", ev.id, [sp, a.id], residentById(c.s, a.home) ? a.home : ev.spot, c.r.int(1, 2));
      }
    },
  };
}
function quarrelPlan(c: IncidentCtx, spouse: Resident, cheat: Resident, from: TownEvent): Plan {
  const lover = from.who.find((x) => x !== cheat.id && x !== spouse.id);
  const L = lover ? nm(c, lover) : "someone else";
  const slot = place(c, [spouse.id, cheat.id], scoreBy(c, { home: 3, street: 0.6 }, { night: 2 }));
  const S = at(c, slot.spot), wh = whenText(slot.day, slot.block);
  const Sp = spouse.name, Ch = cheat.name;
  const split = c.r.chance(0.45);
  const base = c.r.int(0, 2);
  const ago = agoWord(c.week - from.week);
  const text = split
    ? [
        `${Sp} and ${Ch} quarrelled ${S} ${wh} over ${L}, and by the end of it ${Sp} had told ${Ch} to leave.`,
        `${Sp} threw ${Ch} out ${S} ${wh} over ${L}, after what the neighbours saw ${at(c, from.spot)} ${ago}.`,
        `${Ch} and ${Sp} had a loud quarrel ${S} ${wh} about ${L}, and the marriage ended there.`,
      ][base]
    : [
        `${Sp} confronted ${Ch} ${S} ${wh} about ${L}, and the neighbours heard all of it.`,
        `${Sp} and ${Ch} quarrelled ${S} ${wh} over ${L}, after what was seen ${at(c, from.spot)} ${ago}.`,
        `${Ch} came home ${wh} to ${Sp} waiting with questions about ${L}, and the shouting lasted until morning.`,
      ][base];
  return {
    kind: "quarrel", who: [spouse.id, cheat.id], spot: slot.spot, day: slot.day, block: slot.block, text, weight: 4, from: from.id,
    after: (ev) => {
      nudge(c.s, ev.spot, { unrest: 2 });
      note(c.s, spouse.id, `quarrelled with ${Ch} over ${L} in week ${c.week}`);
      note(c.s, cheat.id, `quarrelled with ${Sp} over ${L} in week ${c.week}`);
      if (split) {
        cutTie(c.s, spouse.id, cheat.id);
        const leaver = cheat.status === "citizen" ? cheat : spouse.status === "citizen" ? spouse : undefined;
        if (leaver && c.r.chance(0.5)) queue(c, "departure", ev.id, [leaver.id], leaver.home, c.r.int(1, 3));
      }
    },
  };
}

/* ── debt ─────────────────────────────────────────────────────────────────────────────────── */

/** The one who owes: the poorer, or the less honest when equal. */
function debtorOf(c: IncidentCtx, a: Resident, b: Resident): Resident {
  if (RANK[a.cls] !== RANK[b.cls]) return RANK[a.cls] < RANK[b.cls] ? a : b;
  return a.honest <= b.honest ? a : b;
}
function makeDebt(c: IncidentCtx): Plan | null {
  const cands = pairs(c).filter((p) => p.kind === "owes").map((p) => ({ ...p, ids: [p.a.id, p.b.id] }));
  const pick = bestOf(c, cands, (p) => { const d = debtorOf(c, p.a, p.b); return (d.cls === "poor" ? 2 : 1) * (1.3 - d.honest); },
    () => scoreBy(c, { market: 2, work: 1.5, street: 1.5, leisure: 2, home: 1 }, { day: 1.2 }));
  if (!pick) return null;
  const { a, b } = pick.x;
  const D = debtorOf(c, a, b), Cr = D.id === a.id ? b : a;
  const slot = pick.slot;
  const S = at(c, slot.spot), wh = whenText(slot.day, slot.block);
  const d = D.name, cr = Cr.name, heD = pr(c, D.id).he, himC = pr(c, Cr.id).him;
  if (c.r.chance(0.2)) {
    const text = c.r.pick([
      `${d} paid back what ${heD} owed ${cr} ${S} ${wh}, to the last coin.`,
      `${d} counted out the whole of the debt to ${cr} ${S} ${wh}, and the two shook hands on it.`,
      `${cr} wrote off the last of what ${d} owed ${pr(c, Cr.id).him} ${S} ${wh}.`,
    ]);
    return {
      kind: "debt", who: [D.id, Cr.id], spot: slot.spot, day: slot.day, block: slot.block, text, weight: 2,
      after: () => {
        cutTie(c.s, D.id, Cr.id);
        note(c.s, D.id, `paid off the debt to ${cr} in week ${c.week}`);
      },
    };
  }
  const text = c.r.pick([
    `${cr} demanded the money ${d} owes ${himC} ${S} ${wh}, loud enough that everyone heard.`,
    `${d} and ${cr} argued over an unpaid debt ${S} ${wh}.`,
    `${cr} stopped ${d} ${S} ${wh} and asked for the money owed, and ${d} said ${heD} would have it next week.`,
    `${d} promised ${cr} again ${S} ${wh} that ${heD} would pay what ${heD} owes, and ${cr} did not believe it.`,
  ]);
  const venue = spotById(c.s, slot.spot);
  return {
    kind: "debt", who: [D.id, Cr.id], spot: slot.spot, day: slot.day, block: slot.block, text, weight: W(c, 2 + (D.cls === "poor" ? 1 : 0)),
    after: (ev) => {
      nudge(c.s, ev.spot, { unrest: 3 });
      note(c.s, D.id, `was pressed for a debt by ${cr} in week ${c.week}`);
      const roll = c.r.int(0, 99) / 100;
      if (roll < 0.28 && D.status === "citizen") queue(c, "theft", ev.id, [D.id, Cr.id], ev.spot, c.r.int(1, 3));
      else if (roll < 0.52) queue(c, "fight", ev.id, [Cr.id, D.id], ev.spot, c.r.int(1, 3));
      else if (roll < 0.6 && venue?.kind === "venue" && VENUE_USES.has(venue.use)) queue(c, "closing", ev.id, [], ev.spot, c.r.int(1, 2));
    },
  };
}

/* ── accident, illness, death ─────────────────────────────────────────────────────────────── */

const HAZ_WHAT: Record<string, string[]> = {
  industrial: ["a press jammed and kicked back", "a casting slipped from its tongs", "a belt snapped across the shop floor"],
  docks: ["a crate came loose from its sling", "a mooring rope parted under load", "a stack of barrels gave way on the quay"],
  power: ["a steam line burst in the gallery", "a valve let go under pressure", "a coupling failed on the turbine floor"],
};
function hazardWorkers(c: IncidentCtx): Resident[] {
  return memo(c, "hazard", () => living(c).filter((r) => {
    const sp = spotById(c.s, r.work);
    return !!sp && HAZARD.has(sp.district_kind) && sp.use === "work";
  }));
}
function makeAccident(c: IncidentCtx): Plan | null {
  const cands = hazardWorkers(c);
  if (!cands.length) return null;
  const w = c.r.weighted(cands, (r) => (r.status === "slave" ? 1.5 : 1) * (r.cls === "poor" ? 1.5 : 1) * (0.7 + Math.max(0, (townOf(c.s).spots[r.work]?.grime ?? 30) - 30) / 20));
  const slot = place(c, [w.id], scoreBy(c, { work: 1 }, { own: w.work, ownW: 6, day: 1.5 }));
  const sp = spotById(c.s, slot.spot)!;
  const S = at(c, slot.spot), wh = whenText(slot.day, slot.block);
  const what = c.r.pick(HAZ_WHAT[sp.district_kind] ?? HAZ_WHAT.industrial);
  const X = w.name;
  const grime = townOf(c.s).spots[slot.spot]?.grime ?? 30;
  const fatal = canKill(c) && c.r.chance(0.05 + Math.max(0, grime - 30) / 300);
  if (fatal) {
    const text = c.r.pick([
      `${X} was killed ${S} ${wh} when ${what}.`,
      `${X} died ${wh} ${S} after ${what}.`,
      `${X} did not walk out of ${spotName(c, slot.spot)} ${wh} after ${what}.`,
    ]);
    return {
      kind: "death", who: [w.id], spot: slot.spot, day: slot.day, block: slot.block, text, weight: 7, counts: "death",
      after: (ev) => {
        setFate(c, w.id, "dead");
        note(c.s, w.id, `was killed in an accident ${S} in week ${c.week}`);
        nudge(c.s, ev.spot, { grime: 3 });
        if (c.r.chance(0.7)) queue(c, "closing", ev.id, [], ev.spot, c.r.int(1, 2));
      },
    };
  }
  const text = c.r.pick([
    `${X} was hurt ${S} ${wh} when ${what}.`,
    `When ${what} ${S} ${wh}, ${X} took the worst of it.`,
    `${X} was carried out of ${spotName(c, slot.spot)} ${wh} after ${what}.`,
  ]);
  const weeks = c.r.int(1, 4);
  return {
    kind: "accident", who: [w.id], spot: slot.spot, day: slot.day, block: slot.block, text, weight: W(c, 3 + (weeks >= 3 ? 1 : 0) + (c.r.chance(0.3) ? 1 : 0)),
    after: (ev) => {
      laidUp(c, w.id, `laid up after an accident ${S}`, weeks);
      note(c.s, w.id, `was hurt in an accident ${S} in week ${c.week}`);
      nudge(c.s, ev.spot, { fear: Math.round(3 * ev.weight / 5), grime: Math.round(3 * ev.weight / 5) });
      if (c.r.chance(0.08)) queue(c, "closing", ev.id, [], ev.spot, c.r.int(1, 2));
    },
  };
}

function makeIllness(c: IncidentCtx): Plan | null {
  const cands = living(c);
  if (!cands.length) return null;
  const x = c.r.weighted(cands, (r) => 1 + Math.max(0, r.age - 45) / 12);
  const slot = place(c, [x.id], scoreBy(c, { home: 2, work: 2 }, { own: x.work, ownW: 1.2 }));
  const S = at(c, slot.spot), wh = whenText(slot.day, slot.block);
  const X = x.name;
  const old = x.age >= 60;
  const weeks = c.r.int(1, 3) + (old ? 1 : 0);
  const carer = tiesOf(c.s, x.id).filter((t) => ["friend", "neighbour", "workmate", "kin", "lover"].includes(t.kind) && free(c, t.to));
  const helper = carer.length && c.r.chance(0.6) ? c.r.pick(carer) : undefined;
  const him = pr(c, x.id).him;
  let text = c.r.pick([
    `${X} came down with a fever ${S} ${wh} and has been in bed since`,
    `${X} collapsed ${S} ${wh} and was carried home with a bad chest`,
    `A fever took ${X} ${S} ${wh}, and ${pr(c, x.id).he} was laid up for ${num(weeks)} ${weeks === 1 ? "week" : "weeks"}`,
    `${X} fell ill ${S} ${wh} with something that went through the whole building`,
  ]);
  if (helper) text += c.r.pick([`, and ${nm(c, helper.to)} sat with ${him} through the worst of it.`, `, and ${nm(c, helper.to)} brought food every evening.`]);
  else text += ".";
  const who = [x.id, ...(helper ? [helper.to] : [])];
  return {
    kind: "illness", who, spot: slot.spot, day: slot.day, block: slot.block, text, weight: old ? 3 : 2,
    after: () => {
      laidUp(c, x.id, `ill with a fever`, weeks);
      note(c.s, x.id, `was ill for ${num(weeks)} ${weeks === 1 ? "week" : "weeks"} in week ${c.week}`);
      if (helper) {
        note(c.s, helper.to, `looked after ${X} when ${pr(c, x.id).he} was ill in week ${c.week}`);
        if (!["friend", "lover", "kin", "spouse"].includes(helper.kind) && c.r.chance(0.45)) addTie(c.s, x.id, helper.to, "friend");
      }
    },
  };
}

function oldAge(c: IncidentCtx): Resident[] { return memo(c, "old", () => living(c).filter((r) => r.age >= 60)); }
function makeDeath(c: IncidentCtx): Plan | null {
  if (!canKill(c)) return null;
  const old = oldAge(c);
  const options: { w: number; run: () => Plan | null }[] = [];
  if (old.length) options.push({ w: 2, run: () => deathOfAge(c, old) });
  if (hazardWorkers(c).length) options.push({ w: 0.6, run: () => { const p = makeAccident(c); return p?.kind === "death" ? p : null; } });
  if (fightPairs(c).length) options.push({ w: 0.5, run: () => makeFight(c, true) });
  if (!options.length) return null;
  const o = c.r.weighted(options, (x) => x.w);
  return o.run() ?? (old.length ? deathOfAge(c, old) : null);
}
function deathOfAge(c: IncidentCtx, old: Resident[]): Plan {
  const x = c.r.weighted(old, (r) => ((r.age - 55) / 10) ** 2 * (folkPeek(c.s, r.id)?.off?.why === "ill with a fever" ? 3 : 1));
  const slot = place(c, [x.id], scoreBy(c, { home: 4 }, { night: 2 }));
  const S = at(c, slot.spot), wh = whenText(slot.day, slot.block);
  const X = x.name;
  const ill = eventsAbout(c.s, x.id, 20).find((e) => e.kind === "illness" && e.week >= c.week - 8);
  const text = ill
    ? c.r.pick([
      `${X} died ${S} ${wh}, aged ${x.age}, never having got over the fever ${agoWord(c.week - ill.week)}.`,
      `${X}, ${x.age}, died ${wh} ${S} after the illness that had kept ${pr(c, x.id).him} in bed.`,
      `${X} did not recover from the fever and died ${S} ${wh}, aged ${x.age}.`,
    ])
    : c.r.pick([
      `${X} died ${S} ${wh}, aged ${x.age}, after a long decline.`,
      `${X}, ${x.age}, died in ${pr(c, x.id).his} sleep ${wh} ${S}.`,
      `${X} was found dead ${S} ${wh}, aged ${x.age}, by a neighbour who came to check on ${pr(c, x.id).him}.`,
    ]);
  return {
    kind: "death", who: [x.id], spot: slot.spot, day: slot.day, block: slot.block, text, weight: x.cls === "poor" ? 5 : 6, from: ill?.id, counts: "death",
    after: () => {
      setFate(c, x.id, "dead");
      note(c.s, x.id, `died in week ${c.week}`);
    },
  };
}

/* ── wedding and birth ────────────────────────────────────────────────────────────────────── */

function weddingPairs(c: IncidentCtx) {
  return memo(c, "weddings", () =>
    pairs(c).filter((p) => (p.kind === "lover" || p.kind === "friend") && p.a.status === "citizen" && p.b.status === "citizen" && !isMarried(c, p.a.id) && !isMarried(c, p.b.id) && Math.abs(p.a.age - p.b.age) <= 25)
      .map((p) => ({ ...p, ids: [p.a.id, p.b.id] })));
}
function makeWedding(c: IncidentCtx): Plan | null {
  const pick = bestOf(c, weddingPairs(c), (p) => (p.kind === "lover" ? 4 : 1) * (p.a.cls === p.b.cls ? 1.5 : 1),
    () => scoreBy(c, { worship: 6, civic: 4, leisure: 2, street: 0.5 }, { weekend: 2, day: 1.3 }));
  if (!pick) return null;
  const { a, b, kind } = pick.x;
  const slot = pick.slot;
  const S = at(c, slot.spot), wh = whenText(slot.day, slot.block);
  const A = a.name, B = b.name;
  const cause = kind === "lover" ? c.r.pick(["years of keeping company", "a long courtship"]) : "a friendship that turned serious";
  const text = c.r.pick([
    `${A} and ${B} were married ${S} ${wh}, with friends and neighbours crowded in to see it.`,
    `${A} married ${B} ${S} ${wh}, after ${cause}.`,
    `${B} and ${A} exchanged vows ${S} ${wh}, and the party ran on long after.`,
  ]);
  const guests = [...new Set([...tiesOf(c.s, a.id), ...tiesOf(c.s, b.id)].map((t) => t.to))].filter((id) => free(c, id)).slice(0, 8);
  return {
    kind: "wedding", who: [a.id, b.id], spot: slot.spot, day: slot.day, block: slot.block, text, weight: 4, seen: guests,
    after: () => {
      addTie(c.s, a.id, b.id, "spouse");
      note(c.s, a.id, `married ${B} in week ${c.week}`);
      note(c.s, b.id, `married ${A} in week ${c.week}`);
    },
  };
}
function birthPairs(c: IncidentCtx) {
  return memo(c, "births", () => {
    const out: { a: Resident; b: Resident; w: Resident; m: Resident; kind: string; ids: string[] }[] = [];
    for (const p of pairs(c)) {
      if (p.kind !== "spouse" && p.kind !== "lover") continue;
      if (p.a.status !== "citizen" || p.b.status !== "citizen") continue;
      const w = p.a.sex === "woman" ? p.a : p.b, m = p.a.sex === "woman" ? p.b : p.a;
      if (w.sex !== "woman" || m.sex !== "man") continue;
      if (w.age < 18 || w.age > 42 || m.age > 65) continue;
      if (eventsAbout(c.s, w.id, 50).some((e) => e.kind === "birth" && e.week > c.week - 40)) continue;
      out.push({ ...p, w, m, ids: [w.id, m.id] });
    }
    return out;
  });
}
function makeBirth(c: IncidentCtx): Plan | null {
  const pick = bestOf(c, birthPairs(c), (p) => (p.kind === "spouse" ? 3 : 1) * (p.w.age >= 22 && p.w.age <= 34 ? 2 : 1),
    () => scoreBy(c, { home: 3, care: 4 }, { night: 1.5 }));
  if (!pick) return null;
  const { w, m } = pick.x;
  const slot = pick.slot;
  const S = at(c, slot.spot), wh = whenText(slot.day, slot.block);
  const text = c.r.pick([
    `A child was born to ${w.name} and ${m.name} ${S} ${wh}.`,
    `${w.name} gave birth ${S} ${wh}, with ${m.name} beside ${pr(c, w.id).him}.`,
    `${m.name} and ${w.name} had a child ${wh} ${S}, after a long night.`,
  ]);
  return {
    kind: "birth", who: [w.id, m.id], spot: slot.spot, day: slot.day, block: slot.block, text, weight: 3,
    after: () => {
      laidUp(c, w.id, "recovering at home after a birth", 1);
      note(c.s, w.id, `had a child in week ${c.week}`);
      note(c.s, m.id, `had a child in week ${c.week}`);
    },
  };
}

/* ── departure ────────────────────────────────────────────────────────────────────────────── */

function departurePlan(c: IncidentCtx, x: Resident, from?: TownEvent): Plan | null {
  if (!canHarm(c)) return null;
  const slot = place(c, [x.id], scoreBy(c, { street: 3, home: 1.2 }, { day: 1.5 }));
  const wh = whenText(slot.day, slot.block), S = at(c, slot.spot);
  const he = pr(c, x.id).he, him = pr(c, x.id).him;
  const owes = tiesOf(c.s, x.id).find((t) => t.kind === "owes");
  const lately = eventsAbout(c.s, x.id, 10).find((e) => (e.kind === "arrest" || e.kind === "arrival") && e.week >= c.week - 6);
  let cause: string;
  if (from?.kind === "quarrel") {
    const other = from.who.find((id) => id !== x.id);
    cause = `after the row with ${other ? nm(c, other) : "the household"} ${agoWord(c.week - from.week)}`;
  } else if (owes) cause = `ahead of what ${he} owed ${nm(c, owes.to)}`;
  else if (lately) cause = `after the weeks ${he} spent in the cells`;
  else cause = c.r.pick(["to look for work in another city", `with nothing left to keep ${him} here`, "after the rent went unpaid"]);
  const X = x.name;
  const text = c.r.pick([
    `${X} left the city ${wh} with a bag and the last of the rent, ${cause}.`,
    `${X} was gone ${wh}, ${cause}, and did not say where ${he} was going.`,
    `${X} took the road out of the city ${wh}, ${cause}.`,
  ]);
  return {
    kind: "departure", who: [x.id], spot: slot.spot, day: slot.day, block: slot.block, text, weight: W(c, 3 + (tiesOf(c.s, x.id).length > 4 ? 1 : 0)),
    from: from?.id, counts: "harm",
    after: () => {
      for (const t of tiesOf(c.s, x.id).filter((t) => t.kind === "spouse" || t.kind === "lover").slice(0, 2)) {
        if (around(c.s, t.to)) note(c.s, t.to, `was left behind when ${X} left the city in week ${c.week}`);
      }
      setFate(c, x.id, "left");
      note(c.s, x.id, `left the city in week ${c.week}`);
    },
  };
}
function makeDeparture(c: IncidentCtx): Plan | null {
  const cands = citizens(c).filter((r) => r.cls === "poor" && r.age < 62);
  if (!cands.length || !canHarm(c)) return null;
  const x = c.r.weighted(cands, (r) => 1 + (tiesOf(c.s, r.id).some((t) => t.kind === "owes") ? 2 : 0) + (eventsAbout(c.s, r.id, 5).some((e) => e.kind === "arrest") ? 2 : 0) + (1 - r.honest));
  return departurePlan(c, x);
}

/* ── closing and opening ──────────────────────────────────────────────────────────────────── */

function ownerOf(c: IncidentCtx, spot: string): Resident | undefined {
  const w = residentsOf(c.s).filter((r) => r.work === spot && r.status === "citizen" && around(c.s, r.id));
  return w.sort((x, y) => RANK[y.cls] - RANK[x.cls] || y.age - x.age)[0];
}
interface Stress { spot: Spot; w: number; cause: string; from?: string }
function stressed(c: IncidentCtx): Stress[] {
  return memo(c, "stressed", () => {
    const t = townOf(c.s);
    const out: Stress[] = [];
    const evs = recent(c, ["death", "fight", "debt", "theft", "accident"], 4);
    const closedLately = new Set([...recent(c, ["closing"], 6).map((e) => e.spot), ...(t.pending ?? []).filter((p) => p.kind === "closing").map((p) => p.spot)]);
    const spots = new Set<string>([...evs.map((e) => e.spot), ...Object.keys(t.spots)]);
    for (const id of spots) {
      const sp = spotById(c.s, id);
      if (!sp || sp.kind !== "venue" || !VENUE_USES.has(sp.use) || shutAt(c, id) || closedLately.has(id)) continue;
      const st = t.spots[id];
      let w = st ? Math.max(0, st.unrest - 20) / 10 + Math.max(0, st.fear - 20) / 10 : 0;
      const here = evs.filter((e) => e.spot === id);
      const by: Record<string, number> = { death: 3, fight: 1.5, debt: 1.5, theft: 0.8, accident: 1 };
      let top: TownEvent | undefined, topW = 0;
      for (const e of here) { const v = by[e.kind] ?? 0; w += v; if (v > topW) { topW = v; top = e; } }
      if (w < 2.5) continue;
      const cause = !top ? "after the trouble there" : top.kind === "death" ? "after the death there" : top.kind === "fight" ? "after the fight there"
        : top.kind === "debt" ? "over unpaid debts" : top.kind === "accident" ? "after the accident there" : "after the thefts there";
      out.push({ spot: sp, w, cause, from: top?.id });
    }
    return out;
  });
}
function closingPlan(c: IncidentCtx, spot: string, cause: string, from?: TownEvent): Plan | null {
  if (!spotById(c.s, spot) || shutAt(c, spot)) return null;
  const o = ownerOf(c, spot);
  const n = c.r.int(2, 4);
  const day = c.r.int(0, 6);
  const until = c.week + 1 + n;
  const N = spotName(c, spot), Nc = cap(N);
  const wh = whenText(day, 1);
  const O = o?.name;
  const text = O
    ? c.r.pick([
      `${O} shut ${N} ${wh} for ${num(n)} weeks, ${cause}.`,
      `${Nc} closed its doors ${wh} ${cause}, and ${O} says it will stay shut for ${num(n)} weeks.`,
      `${O} put the shutters up on ${N} ${wh}, ${cause}, and would not say when it would open again.`,
    ])
    : c.r.pick([
      `${Nc} was shut ${wh} for ${num(n)} weeks, ${cause}.`,
      `${Nc} closed its doors ${wh} ${cause}, and stayed shut for ${num(n)} weeks.`,
      `The shutters went up on ${N} ${wh}, ${cause}, with no word of when it would open again.`,
    ]);
  return {
    kind: "closing", who: o ? [o.id] : [], spot, day, block: 1, text, weight: W(c, 4 + (cause.includes("death") ? 1 : 0)), from: from?.id,
    after: (ev) => {
      shut(c.s, spot, until, cause.replace(/^(after|over) /, ""));
      if (o) note(c.s, o.id, `had ${N} shut for ${num(n)} weeks in week ${c.week}`);
      queue(c, "opening", ev.id, [], spot, until - c.week);
    },
  };
}
function makeClosing(c: IncidentCtx): Plan | null {
  const cands = stressed(c);
  if (!cands.length) return null;
  const x = c.r.weighted(cands, (s) => s.w);
  return closingPlan(c, x.spot.id, x.cause, x.from ? eventById(c.s, x.from) : undefined);
}
function openingPlan(c: IncidentCtx, spot: string, from: TownEvent): Plan {
  const o = ownerOf(c, spot);
  const n = Math.max(1, c.week - from.week - 1);
  const N = cap(spotName(c, spot)), O = o?.name;
  const wks = `${num(n)} ${n === 1 ? "week" : "weeks"}`;
  const text = O
    ? c.r.pick([
      `${N} opened its doors again on Monday morning after ${wks} shut, and ${O} poured the first round for nothing.`,
      `${O} took the shutters down at ${spotName(c, spot)} on Monday morning, ${wks} after it closed.`,
      `${N} reopened on Monday morning, and ${O} had it swept and the lamps lit before the first customer came.`,
    ])
    : c.r.pick([
      `${N} opened its doors again on Monday morning after ${wks} shut.`,
      `The shutters came down at ${spotName(c, spot)} on Monday morning, ${wks} after it closed.`,
      `${N} reopened on Monday morning, and the regulars were waiting on the step.`,
    ]);
  return { kind: "opening", who: o ? [o.id] : [], spot, day: 0, block: 1, text, weight: 3, from: from.id, after: () => { if (o) note(c.s, o.id, `reopened ${spotName(c, spot)} in week ${c.week}`); } };
}

/* ── windfall and feud ────────────────────────────────────────────────────────────────────── */

function makeWindfall(c: IncidentCtx): Plan | null {
  const cands = citizens(c).filter((r) => r.cls !== "rich");
  if (!cands.length) return null;
  const x = c.r.weighted(cands, (r) => (r.cls === "poor" ? 3 : 1) * (tiesOf(c.s, r.id).some((t) => t.kind === "owes") ? 2 : 1));
  const slot = place(c, [x.id], scoreBy(c, { leisure: 3, market: 3, street: 0.6 }));
  const S = at(c, slot.spot), wh = whenText(slot.day, slot.block);
  const X = x.name, he = pr(c, x.id).he;
  const debt = tiesOf(c.s, x.id).find((t) => t.kind === "owes" && free(c, t.to));
  if (debt && c.r.chance(0.6)) {
    const C = nm(c, debt.to);
    return {
      kind: "windfall", who: [x.id, debt.to], spot: slot.spot, day: slot.day, block: slot.block, weight: 3,
      text: c.r.pick([
        `${X} won a good sum at cards ${S} ${wh} and paid off what ${he} owed ${C} the same night.`,
        `${X} came into money ${wh} ${S} and settled the whole debt to ${C}.`,
        `${X} sold a family watch ${S} ${wh} for more than ${he} hoped, and ${C} was paid in full.`,
      ]),
      after: () => { cutTie(c.s, x.id, debt.to); note(c.s, x.id, `paid off the debt to ${C} in week ${c.week}`); },
    };
  }
  return {
    kind: "windfall", who: [x.id], spot: slot.spot, day: slot.day, block: slot.block, weight: 2,
    text: c.r.pick([
      `${X} won a month's wages at cards ${S} ${wh}.`,
      `${X} found a purse near ${spotName(c, slot.spot)} ${wh} that nobody came to claim.`,
      `${X} sold an old family watch ${S} ${wh} for a good price.`,
      `An old loan was paid back to ${X} ${S} ${wh}, years after ${he} had given it up.`,
    ]),
    after: () => note(c.s, x.id, `came into some money in week ${c.week}`),
  };
}

interface FeudPair { a: Resident; b: Resident; from: TownEvent }
function feudPairs(c: IncidentCtx): FeudPair[] {
  return memo(c, "feuds", () => {
    const out: FeudPair[] = [];
    for (const e of recent(c, ["fight", "theft"], 4)) {
      const [ai, bi] = e.who;
      if (!ai || !bi || !free(c, ai) || !free(c, bi) || followed(c, e.id, "feud")) continue;
      const k = tieBetween(c, ai, bi)?.kind;
      if (k === "rival" || k === "spouse") continue;
      out.push({ a: res(c, ai), b: res(c, bi), from: e });
    }
    return out;
  });
}
function feudPlan(c: IncidentCtx, a: Resident, b: Resident, from: TownEvent): Plan {
  const day = c.r.int(0, 6);
  const wh = whenText(day, 4);
  const S = spotName(c, from.spot);
  const what = from.kind === "fight" ? "fight" : "theft";
  const A = a.name, B = b.name;
  const text = c.r.pick([
    `${A} and ${B} stopped speaking after the ${what} at ${S}, and their households now keep to opposite sides of the street.`,
    `The ${surname(A)} and ${surname(B)} households fell out for good ${wh}, after the ${what} between ${A} and ${B} at ${S}.`,
    `Since the ${what} at ${S}, ${A} and ${B} had not spoken, and by ${DAYS[day]} their households were crossing the street to avoid each other.`,
  ]);
  return {
    kind: "feud", who: [a.id, b.id], spot: from.spot, day, block: 4, text, weight: 3, from: from.id,
    after: (ev) => {
      addTie(c.s, a.id, b.id, "rival");
      const sideA = livingAt(c.s, a.home).filter((r) => r.id !== a.id && free(c, r.id)).slice(0, 2);
      const sideB = livingAt(c.s, b.home).filter((r) => r.id !== b.id && free(c, r.id)).slice(0, 2);
      for (const x of sideA) if (!tieBetween(c, x.id, b.id)) addTie(c.s, x.id, b.id, "rival");
      for (const y of sideB) if (!tieBetween(c, y.id, a.id)) addTie(c.s, y.id, a.id, "rival");
      nudge(c.s, ev.spot, { unrest: 3 });
      note(c.s, a.id, `fell out with ${B} after the ${what} in week ${from.week}`);
      note(c.s, b.id, `fell out with ${A} after the ${what} in week ${from.week}`);
    },
  };
}
function makeFeud(c: IncidentCtx): Plan | null {
  const cands = feudPairs(c);
  if (!cands.length) return null;
  const x = c.r.weighted(cands, (p) => p.from.weight);
  return feudPlan(c, x.a, x.b, x.from);
}

/* ── the table ────────────────────────────────────────────────────────────────────────────── */

const hotSpots = (c: IncidentCtx) => Object.values(townOf(c.s).spots).filter((st) => st.unrest >= 30).length;

export const INCIDENT_KINDS: IncidentKind[] = [
  { kind: "fight", follow_only: false, needs: "two tied residents; likelier for rivals, a high temper, a leisure spot at night, raised unrest",
    weight: (c) => (fightPairs(c).length ? 3 * (1 + Math.min(1.5, hotSpots(c) * 0.3)) : 0), make: (c) => makeFight(c) },
  { kind: "theft", follow_only: false, needs: "a citizen; likelier poor and dishonest, at a market or work spot",
    weight: (c) => (citizens(c).length ? 3 : 0), make: makeTheft },
  { kind: "affair", follow_only: false, needs: "a married citizen and another who share a work or haunt spot",
    weight: (c) => (affairPairs(c).length ? 1.5 : 0), make: makeAffair },
  { kind: "debt", follow_only: false, needs: "an owes tie between two residents",
    weight: (c) => { const n = pairs(c).filter((p) => p.kind === "owes").length; return n ? 1.5 + 0.5 * Math.min(4, n) : 0; }, make: makeDebt },
  { kind: "accident", follow_only: false, needs: "a worker at a work spot in an industrial, docks or power district",
    weight: (c) => (hazardWorkers(c).length ? 2 : 0), make: (c) => { const p = makeAccident(c); return p; } },
  { kind: "illness", follow_only: false, needs: "anyone; likelier old",
    weight: (c) => (living(c).length ? 3 : 0), make: makeIllness },
  { kind: "death", follow_only: false, needs: "someone of 60 or more, a hazardous workplace or a tied pair; at most one a week, never in seeding",
    weight: (c) => (canKill(c) && (oldAge(c).length || hazardWorkers(c).length || fightPairs(c).length) ? 0.5 : 0), make: makeDeath },
  { kind: "arrest", follow_only: false, needs: "a theft or fight of the last three weeks by a free citizen, not yet answered",
    weight: (c) => (canHarm(c) && arrestTargets(c).length ? 1 + 0.3 * Math.min(5, arrestTargets(c).length) : 0), make: makeArrest },
  { kind: "wedding", follow_only: false, needs: "two unmarried adult citizens tied as lovers or friends",
    weight: (c) => (weddingPairs(c).length ? 0.8 : 0), make: makeWedding },
  { kind: "birth", follow_only: false, needs: "a spouse or lover pair of the right ages, none born in 40 weeks",
    weight: (c) => (birthPairs(c).length ? 0.9 : 0), make: makeBirth },
  { kind: "departure", follow_only: false, needs: "a poor citizen",
    weight: (c) => (canHarm(c) && citizens(c).some((r) => r.cls === "poor") ? 0.8 : 0), make: makeDeparture },
  { kind: "closing", follow_only: false, needs: "a venue with a recent death, fight, debt or raised unrest",
    weight: (c) => (stressed(c).length ? 0.9 : 0), make: makeClosing },
  { kind: "opening", follow_only: true, needs: "a closing whose weeks have run out",
    weight: () => 0, make: () => null },
  { kind: "windfall", follow_only: false, needs: "a citizen who is not rich; a debtor is likelier",
    weight: (c) => (citizens(c).length ? 1.5 : 0), make: makeWindfall },
  { kind: "feud", follow_only: false, needs: "a fight or theft of the last four weeks between two people not yet rivals",
    weight: (c) => (feudPairs(c).length ? 0.9 : 0), make: makeFeud },
  { kind: "quarrel", follow_only: true, needs: "an affair seen by someone tied to the spouse",
    weight: () => 0, make: () => null },
  { kind: "arrival", follow_only: true, needs: "an arrest whose weeks inside have run out",
    weight: () => 0, make: () => null },
];

/* ── follow-ons ───────────────────────────────────────────────────────────────────────────── */

type Pending = NonNullable<ReturnType<typeof townOf>["pending"]>[number];
/** What a follow-on becomes: a plan, null to drop it, or "wait" to try again next week. */
function followPlan(c: IncidentCtx, p: Pending): Plan | null | "wait" {
  const from = eventById(c.s, p.from);
  if (!from) return null;
  const R = (i: number) => residentById(c.s, p.who[i] ?? "");
  const a = R(0), b = R(1);
  switch (p.kind) {
    case "arrest": {
      if (!a || a.status !== "citizen") return null;
      if (!canHarm(c)) return "wait";
      return arrestPlan(c, a, from);
    }
    case "arrival": return a ? releasePlan(c, a, from, p.spot) : null;
    case "feud": return a && b && tieBetween(c, a.id, b.id)?.kind !== "rival" ? feudPlan(c, a, b, from) : null;
    case "quarrel": return a && b && tieBetween(c, a.id, b.id)?.kind === "spouse" ? quarrelPlan(c, a, b, from) : null;
    case "departure": {
      if (!a) return null;
      if (!canHarm(c)) return "wait";
      return departurePlan(c, a, from);
    }
    case "closing": {
      const st = stressed(c).find((x) => x.spot.id === p.spot);
      const cause = from.kind === "death" ? "after the death there" : from.kind === "fight" ? "after the fight there" : from.kind === "accident" ? "for repairs after the accident" : from.kind === "debt" ? "over unpaid debts" : st?.cause ?? "after the trouble there";
      return closingPlan(c, p.spot, cause, from);
    }
    case "opening": {
      const sh = townOf(c.s).spots[p.spot]?.shut;
      if (!sh) return null;
      return sh.until <= c.week ? openingPlan(c, p.spot, from) : "wait";
    }
    case "theft": return a && a.status === "citizen" && b ? theftPlan(c, a, { from, creditor: b.id }) : null;
    case "fight": return a && b ? fightPlan(c, a, b, { from }) : null;
    default: return null;
  }
}

/* ── the week ─────────────────────────────────────────────────────────────────────────────── */

function emit(c: IncidentCtx, p: Plan): TownEvent {
  const weight = clamp(p.weight, 1, c.quiet ? 6 : 10);
  const ev = record(c.s, {
    week: c.week, day: p.day, block: p.block, spot: p.spot, kind: p.kind, who: p.who, text: p.text, weight,
    ...(p.from ? { from: p.from } : {}),
    ...(p.seen ? { seen: p.seen } : {}),
  });
  if (p.counts === "death") { c.deaths++; c.harm++; }
  else if (p.counts === "harm") c.harm++;
  p.after?.(ev);
  c.fired.push(ev);
  c.perKind.set(p.kind, (c.perKind.get(p.kind) ?? 0) + 1);
  c.memo.clear();
  return ev;
}

function newCtx(s: SaveState, week: number, quiet: boolean): IncidentCtx {
  const n = residentsOf(s).filter((r) => around(s, r.id)).length;
  return {
    s, week, quiet, r: rng(`${seedOf(s)}:incidents:${week}`),
    sched: new Map(), memo: new Map(), deaths: 0, harm: 0, harmCap: Math.max(1, Math.floor(n * 0.03)),
    fired: [], perKind: new Map(),
  };
}

/** One week's follow-ons and new incidents. Returns the events written. */
function runWeek(s: SaveState, week: number, o: { quiet?: boolean; followOns?: boolean } = {}): TownEvent[] {
  const c = newCtx(s, week, !!o.quiet);
  const t = townOf(s);
  let followed = 0;
  if (o.followOns !== false && t.pending?.length) {
    const due = t.pending.filter((p) => p.week <= week).sort((a, b) => a.week - b.week);
    for (const p of due) {
      const drop = () => { t.pending = (t.pending ?? []).filter((x) => x !== p); };
      if (!p.who.every((id) => around(s, id))) { drop(); continue; }
      if (followed >= MAX_FOLLOW_PER_WEEK) continue;
      const plan = followPlan(c, p);
      if (plan === "wait") { if (week - p.week > 4) drop(); continue; }
      drop();
      if (plan) { emit(c, plan); followed++; }
    }
  }
  const n = living(c).length;
  let budget = Math.min(5, 1 + Math.floor(n / 60)) - followed;
  if (n >= 8) budget = Math.max(1, budget);
  else budget = Math.max(0, budget);
  let made = 0, tries = 0;
  const dead = new Set<EventKind>();
  while (made < budget && tries < 30) {
    tries++;
    const kinds = INCIDENT_KINDS.filter((k) => !dead.has(k.kind));
    const weights = new Map(kinds.map((k) => [k, k.weight(c) * 0.5 ** (c.perKind.get(k.kind) ?? 0)]));
    if (![...weights.values()].some((w) => w > 0)) break;
    const k = c.r.weighted(kinds, (x) => weights.get(x) ?? 0);
    if ((weights.get(k) ?? 0) <= 0) break;
    const plan = k.make(c);
    if (!plan) { dead.add(k.kind); continue; }
    emit(c, plan);
    made++;
  }
  return c.fired;
}

const TONE: Partial<Record<EventKind, Tone>> = {
  wedding: "good", birth: "good", windfall: "good", opening: "good", arrival: "good",
  death: "bad", accident: "bad", illness: "bad",
  fight: "warning", theft: "warning", arrest: "warning", closing: "warning", debt: "warning", quarrel: "warning", feud: "warning", affair: "warning",
};

function reportLines(s: SaveState, fired: TownEvent[]): ReportLine[] {
  const met = (id: string) => folkPeek(s, id)?.met != null;
  const house = (id: string) => !!s.people?.[id] && !residentById(s, id);
  const worth = fired.filter((e) => e.weight >= 6 || e.who.some(met) || e.who.some(house) || e.seen.some(house));
  return worth
    .map((e, i) => ({ e, i }))
    .sort((a, b) => b.e.weight - a.e.weight || a.i - b.i)
    .slice(0, 3)
    .map(({ e }) => ({ text: e.text, tone: TONE[e.kind] ?? "neutral", weight: e.weight }));
}

/** Weekly: a few things happen to real residents in real spots; each is recorded, moves numbers,
 *  and may take someone out of their routine or queue a follow-on. Then the ledger spreads. */
export function tickTown(s: SaveState): ReportLine[] {
  townOf(s);
  const week = clockOf(s).week;
  const fired = residentsOf(s).length ? runWeek(s, week) : [];
  spreadAndSettle(s);
  return reportLines(s, fired);
}

/** A new city already has a little history: two quiet weeks of incidents dated to the two weeks
 *  before this one, none of them deaths. Does nothing once the ledger has any event. Returns how
 *  many events it wrote. */
export function seedTown(s: SaveState): number {
  const t = townOf(s);
  if (t.events.length || !residentsOf(s).length) return 0;
  const week = clockOf(s).week;
  let n = 0;
  for (const w of [week - 2, week - 1]) n += runWeek(s, w, { quiet: true, followOns: false }).length;
  spreadAndSettle(s);
  return n;
}
