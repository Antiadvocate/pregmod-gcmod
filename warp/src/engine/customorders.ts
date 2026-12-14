/**
 * CUSTOM ORDERS — a woman found to your own preferences, paid for up front and delivered later.
 *
 * The brokers behind the market will look for a particular kind of woman if you pay for the looking:
 * an age, where she came from and how, her height and build and chest, her colouring, a fetish, the
 * work she did before, and roughly how she carries herself. You pay half again over what a woman
 * like that fetches in the pens, plus a surcharge for every thing you insist on, and she turns up a
 * week or two later.
 *
 * Behind the scenes she is still drawn from an old nation (her name, her face, her first language),
 * but the order never offers or names one: countries are gone. Where she's from is an Old World
 * region or a neighbouring Free City, set on her as `origin.from` like everyone else's.
 *
 * The generator is asked first: up to a few hundred seeds are tried and the closest natural match is
 * kept, so most of the time she simply is what was ordered. Whatever still doesn't fit is then set
 * directly on her body, because the order was paid for.
 */
import type { Person, SaveState } from "./types";
import { generatePerson, describeBody } from "./generate";
import { valuePerson } from "./economy";
import { rng, type Rng } from "./rng";
import { newMemory } from "./memory";
import { refresh } from "./obedience";
import { clamp } from "./psyche";
import { practise, skill } from "./player";
import { marketDiscount } from "./policies";
import { priceFactor } from "./run";
import { kgFor } from "./build";
import { featureFacts } from "./features";
import { temperamentOf } from "./speech";
import { oldWorldPlaces, type HowCame } from "./origins";
import { NATIONS, CAREERS, type Nation } from "../data/people";
import { FETISHES } from "../data/intimacy";

/** What the player can ask for. Every field is optional; absent means "any". Stored as-is in
 *  `s.market.orders[].spec`, which is why every value is a plain string or number. */
export interface OrderSpec {
  age_min?: number;
  age_max?: number;
  /** "region:<id>" for an Old World region, "city:<neighbour id>" for a Free City. */
  from?: string;
  how?: HowCame;
  height?: "petite" | "average" | "tall";
  build?: "slim" | "average" | "curvy" | "heavy";
  breasts?: "small" | "medium" | "large" | "huge";
  hair?: string;
  skin?: string;
  /** A FETISHES id. */
  fetish?: string;
  /** A CAREERS name. */
  career?: string;
  temperament?: "obedient" | "defiant" | "shy" | "bold";
}

export const AGE_FLOOR = 18;
export const AGE_CEILING = 45;
const ATTEMPTS = 400;

export const HEIGHTS = ["petite", "average", "tall"] as const;
export const BUILDS = ["slim", "average", "curvy", "heavy"] as const;
export const BREASTS = ["small", "medium", "large", "huge"] as const;
export const TEMPERAMENTS = ["obedient", "defiant", "shy", "bold"] as const;
export const HOWS: HowCame[] = ["war", "escapee", "refugee"];

/** Every hair colour and skin tone the generator can draw, without saying where from. */
export const HAIR_COLOURS: string[] = [...new Set(NATIONS.flatMap((n) => n.hair))];
export const SKIN_TONES: string[] = [...new Set(NATIONS.flatMap((n) => n.skin))];

/** The fetishes worth ordering (not "no particular thing"). */
export const ORDERABLE_FETISHES = FETISHES.filter((f) => f.id !== "none");
export const ORDERABLE_CAREERS = CAREERS.map((c) => c.name);

/** Where she can be ordered from: the Old World regions and the arcology's neighbours. */
export function orderPlaces(s: SaveState): { value: string; label: string }[] {
  return [
    ...oldWorldPlaces().map((r) => ({ value: `region:${r.id}`, label: `${r.name}, in the Old World` })),
    ...(s.arcology.neighbours ?? []).map((n) => ({ value: `city:${n.id}`, label: `${n.name}, a Free City` })),
  ];
}

/** Drop the "any"s and empties so the stored spec is only what was actually asked for. */
export function cleanSpec(spec: OrderSpec | Record<string, string | number>): OrderSpec {
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(spec)) {
    if (v === undefined || v === null || v === "" || v === "any") continue;
    out[k] = v;
  }
  const o = out as OrderSpec;
  if (o.age_min !== undefined || o.age_max !== undefined) {
    const lo = clamp(Math.round(Number(o.age_min ?? AGE_FLOOR)), AGE_FLOOR, AGE_CEILING);
    const hi = clamp(Math.round(Number(o.age_max ?? AGE_CEILING)), lo, AGE_CEILING);
    if (lo === AGE_FLOOR && hi === AGE_CEILING) { delete o.age_min; delete o.age_max; }
    else { o.age_min = lo; o.age_max = hi; }
  }
  return o;
}

/** How many things the order insists on. The age range counts once. */
export function constraintCount(spec: OrderSpec): number {
  const c = cleanSpec(spec);
  return Object.keys(c).filter((k) => k !== "age_max").length;
}

// ── Matching ─────────────────────────────────────────────────────────────────────────────────────

function heightOf(cm: number): OrderSpec["height"] { return cm < 155 ? "petite" : cm <= 170 ? "average" : "tall"; }
function breastsOf(ml: number): OrderSpec["breasts"] { return ml < 300 ? "small" : ml <= 650 ? "medium" : ml <= 1000 ? "large" : "huge"; }
function buildMatches(p: Person, b: NonNullable<OrderSpec["build"]>): boolean {
  const w = p.body.weight;
  if (b === "slim") return w >= -45 && w <= -12;
  if (b === "average") return w > -12 && w <= 10;
  if (b === "curvy") return w > 10 && w <= 32 && p.body.hips >= 1;
  return w > 35 && w <= 70;
}

/** How many of the body's asks she already meets, out of how many there are. */
function score(p: Person, spec: OrderSpec): { got: number; of: number } {
  let got = 0, of = 0;
  const t = (ok: boolean) => { of++; if (ok) got++; };
  if (spec.height) t(heightOf(p.body.height_cm) === spec.height);
  if (spec.build) t(buildMatches(p, spec.build));
  if (spec.breasts) t(breastsOf(p.body.boobs) === spec.breasts);
  if (spec.hair) t(p.body.hair_color === spec.hair);
  if (spec.skin) t(p.body.skin === spec.skin);
  return { got, of };
}

/** Nations whose look fits the skin and hair asked for: both if any nation has both, else skin. */
function nationsFor(spec: OrderSpec): Nation[] {
  const both = NATIONS.filter((n) => (!spec.skin || n.skin.includes(spec.skin)) && (!spec.hair || n.hair.includes(spec.hair)));
  if (both.length) return both;
  const skin = NATIONS.filter((n) => !spec.skin || n.skin.includes(spec.skin));
  return skin.length ? skin : NATIONS;
}

/** The old-game "how she came" the generator understands, so her background line agrees. */
const ORIGIN_FOR: Record<HowCame, string> = { war: "war", escapee: "runaway", refugee: "refugee camp" };

/** Set whatever the generator didn't already get right. */
function shape(p: Person, spec: OrderSpec, r: Rng): void {
  const b = p.body;
  if (spec.height && heightOf(b.height_cm) !== spec.height) {
    b.height_cm = spec.height === "petite" ? r.int(146, 154) : spec.height === "average" ? r.int(158, 168) : r.int(172, 182);
  }
  if (spec.build && !buildMatches(p, spec.build)) {
    b.weight = spec.build === "slim" ? r.int(-30, -14) : spec.build === "average" ? r.int(-8, 8) : spec.build === "curvy" ? r.int(14, 28) : r.int(42, 60);
    if (spec.build === "curvy") { b.hips = Math.max(b.hips, 1) as Person["body"]["hips"]; b.butt = Math.max(b.butt, 4); b.waist = Math.min(b.waist, -30); }
  }
  b.weight_kg = kgFor(b.weight, b.height_cm);
  if (spec.breasts && breastsOf(b.boobs) !== spec.breasts) {
    b.boobs = spec.breasts === "small" ? r.int(150, 280) : spec.breasts === "medium" ? r.int(350, 600) : spec.breasts === "large" ? r.int(700, 950) : r.int(1100, 1600);
  }
  if (spec.hair) b.hair_color = spec.hair;
  if (spec.skin) b.skin = spec.skin;
  if (spec.fetish) {
    const f = p.persona.fetishes.filter((x) => x.name !== "none" && x.name !== spec.fetish);
    const had = p.persona.fetishes.find((x) => x.name === spec.fetish);
    p.persona.fetishes = [{ name: spec.fetish, strength: Math.max(70, had?.strength ?? 0), known: true }, ...f];
  }
  if (spec.temperament) {
    const t = temperamentOf(p);
    if (spec.temperament === "obedient") { t.agreeableness = 0.85; t.conscientiousness = Math.max(t.conscientiousness, 0.75); }
    else if (spec.temperament === "defiant") { t.agreeableness = 0.15; t.conscientiousness = Math.min(t.conscientiousness, 0.4); }
    else if (spec.temperament === "shy") { t.extraversion = 0.15; t.neuroticism = Math.max(t.neuroticism, 0.65); }
    else { t.extraversion = 0.85; t.neuroticism = Math.min(t.neuroticism, 0.25); }
  }
  // Her bedrock look line, rewritten to what she now is, with whatever marks her out kept on the end.
  const nation = NATIONS.find((n) => n.name === p.origin.nationality);
  if (nation) {
    const marks = featureFacts(p);
    b.appearance_facts = describeBody(b, nation, p.age) + (marks ? ` ${marks}` : "");
  }
}

/** Where she's from and how she came, resolved from the spec (or rolled where it says any). */
function placeFor(s: SaveState, spec: OrderSpec, r: Rng): { from: string; how: HowCame } {
  const near = s.arcology.neighbours ?? [];
  const regions = oldWorldPlaces();
  let city = spec.from?.startsWith("city:") ? near.find((n) => `city:${n.id}` === spec.from) : undefined;
  let region = spec.from?.startsWith("region:") ? regions.find((x) => `region:${x.id}` === spec.from) : undefined;
  if (!city && !region) {
    if (near.length && r() < 0.2 && spec.how !== "refugee") city = r.pick(near);
    else region = r.pick(regions);
  }
  if (city) {
    // Nobody comes off a refugee boat from the city next door; a Free City's women were taken in its
    // wars or caught running, as engine/origins rolls them.
    const how: HowCame = spec.how && spec.how !== "refugee" ? spec.how : spec.how === "refugee" ? "escapee" : r.pick(["war", "escapee"] as HowCame[]);
    return { from: `${city.name}, a Free City`, how };
  }
  return { from: `${region!.name}, in the Old World`, how: spec.how ?? r.pick(HOWS) };
}

/** Find her: try seeds until one fits, keep the closest, then make the rest true. */
export function fulfil(s: SaveState, specIn: OrderSpec | Record<string, string | number>, seed: string): Person {
  const spec = cleanSpec(specIn);
  const r = rng(`order:${seed}`);
  const place = placeFor(s, spec, r);
  const nations = nationsFor(spec);
  const lo = spec.age_min ?? AGE_FLOOR, hi = spec.age_max ?? AGE_CEILING;
  const pinned = spec.age_min !== undefined || spec.age_max !== undefined;
  const career = spec.career && CAREERS.some((c) => c.name === spec.career) ? spec.career : undefined;
  let best: Person | null = null;
  let bestGot = -1;
  for (let i = 0; i < ATTEMPTS; i++) {
    const nation = r.weighted(nations, (n) => n.weight);
    const age = pinned ? r.int(lo, hi) : Math.round(clamp(r.normal(23, 5), AGE_FLOOR, AGE_CEILING));
    const p = generatePerson({
      seed: `order:${seed}:${i}`, week: s.arcology.week, quality: 0.2, sex: "female",
      nation: nation.name, age, career, origin: ORIGIN_FOR[place.how],
    });
    if (s.people[p.id]) continue;
    // An albino's colouring is hers from birth; if a colouring was ordered she isn't the one.
    if ((spec.skin || spec.hair) && p.body.features?.some((f) => f.id === "albino")) continue;
    const sc = score(p, spec);
    if (sc.got > bestGot) { best = p; bestGot = sc.got; }
    if (sc.got === sc.of) break;
  }
  const p = best ?? generatePerson({ seed: `order:${seed}:fallback`, week: s.arcology.week, quality: 0.2, sex: "female", age: Math.max(lo, 18) });
  shape(p, spec, rng(`order-shape:${seed}`));
  p.origin.from = place.from;
  p.origin.how = place.how;
  return p;
}

// ── Price, placing, cancelling, delivery ─────────────────────────────────────────────────────────

/** What a woman like that fetches in the pens, half again for the looking, and a surcharge for every
 *  thing you insist on; less your own trading and licence, like any other market price. */
export function orderPrice(s: SaveState, specIn: OrderSpec | Record<string, string | number>): number {
  const spec = cleanSpec(specIn);
  // One fixed sample woman for the week, shaped to the spec, so the quote moves only with the spec.
  const sample = generatePerson({
    seed: `order-quote:${s.arcology.week}`, week: s.arcology.week, quality: 0.2, sex: "female",
    age: spec.age_min !== undefined ? Math.round(((spec.age_min ?? AGE_FLOOR) + (spec.age_max ?? AGE_CEILING)) / 2) : 22,
    career: spec.career,
  });
  shape(sample, spec, rng(`order-quote-shape:${s.arcology.week}`));
  refresh(sample);
  const honest = valuePerson(s, sample);
  const raw = honest * 1.5 + constraintCount(spec) * 400;
  const price = raw * skill.trading(s) * (1 - marketDiscount(s)) * priceFactor(s);
  return Math.max(500, Math.round(price / 50) * 50);
}

export function placeOrder(s: SaveState, specIn: OrderSpec | Record<string, string | number>): { ok: boolean; why?: string; id?: string } {
  const spec = cleanSpec(specIn);
  const price = orderPrice(s, spec);
  if (s.arcology.cash - price < 0) return { ok: false, why: "you can't cover it" };
  s.market.orders ??= [];
  const base = `order-${s.arcology.week}-${Object.keys(s.people).length}`;
  let n = 0;
  while (s.market.orders.some((o) => o.id === `${base}-${n}`)) n++;
  const id = `${base}-${n}`;
  s.arcology.cash -= price;
  s.market.orders.push({ id, spec: { ...spec } as Record<string, string | number>, weeks_left: constraintCount(spec) <= 1 ? 1 : 2, price });
  return { ok: true, id };
}

export function cancelOrder(s: SaveState, id: string): string {
  const list = s.market.orders ?? [];
  const o = list.find((x) => x.id === id);
  if (!o) return "There's no order like that waiting.";
  const back = Math.round(o.price / 2);
  s.arcology.cash += back;
  s.market.orders = list.filter((x) => x.id !== id);
  return `You called the order off. The brokers keep half for their trouble and send back ¤${back.toLocaleString()}.`;
}

/** The weekly tick: every order gets a week closer, and the ones that are due arrive. */
export function tickOrders(s: SaveState): string[] {
  const list = s.market?.orders ?? [];
  if (!list.length) return [];
  const lines: string[] = [];
  const waiting: typeof list = [];
  for (const o of list) {
    o.weeks_left -= 1;
    if (o.weeks_left > 0) { waiting.push(o); continue; }
    const p = fulfil(s, o.spec, o.id);
    // Added the way the market's buy adds a woman, so she's the same shape as a bought one.
    p.economics.price_paid = o.price;
    practise(s, "trading", 2);
    practise(s, "slaving", 1);
    p.origin.acquired_week = s.arcology.week;
    p.origin.acquired_how = "ordered to the owner's preferences";
    p.status = "owned";
    s.people[p.id] = p;
    s.memory[p.id] = s.memory[p.id] ?? newMemory();
    refresh(p, s.memory[p.id]);
    lines.push(`The woman you ordered has arrived: ${p.name}, ${p.age}, from ${p.origin.from}.`);
  }
  s.market.orders = waiting;
  return lines;
}

/** A plain one-line summary of an order, for the market screen. Never names a country. */
export function describeSpec(s: SaveState, specIn: OrderSpec | Record<string, string | number>): string {
  const spec = cleanSpec(specIn);
  const bits: string[] = [];
  if (spec.age_min !== undefined) bits.push(spec.age_min === spec.age_max ? `${spec.age_min}` : `${spec.age_min}–${spec.age_max}`);
  if (spec.temperament) bits.push(spec.temperament);
  if (spec.height) bits.push(spec.height);
  if (spec.build) bits.push(spec.build);
  if (spec.breasts) bits.push(`${spec.breasts} breasts`);
  if (spec.hair) bits.push(`${spec.hair} hair`);
  if (spec.skin) bits.push(`${spec.skin} skin`);
  if (spec.career) bits.push(`once a ${spec.career}`);
  if (spec.fetish) bits.push(`into ${FETISHES.find((f) => f.id === spec.fetish)?.name ?? spec.fetish}`);
  if (spec.from) {
    const place = orderPlaces(s).find((x) => x.value === spec.from);
    if (place) bits.push(`from ${place.label}`);
  }
  if (spec.how) bits.push({ war: "taken in a war", escapee: "caught running", refugee: "off a refugee boat" }[spec.how]);
  return bits.length ? bits.join(", ") : "anyone, as long as she's a woman";
}
