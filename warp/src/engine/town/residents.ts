/**
 * RESIDENTS — the named people of the city, derived from the save's seed and each built district.
 *
 * Nothing about a resident is stored until something happens to them (see Folk). The list is
 * rebuilt from the districts and cached against a cheap signature of them. A district of level L
 * holds 4 + 2L people (the spire six), ids r-<districtId>-<n> counted from zero, so raising a level
 * only appends. A resident numbered n only ever draws on the venues that were open at the level
 * where n first appeared, so what an earlier resident does never changes when a level is raised.
 */
import type { SaveState } from "../types";
import type { Folk, Resident, SpotUse, Tie } from "./types";
import type { DistrictKind } from "../../data/districts";
import { NATIONS } from "../../data/people";
import { cityOf } from "../city";
import { rng } from "../rng";
import { neighbours, routeBetween, spotsIn, spotById } from "./spots";
import { townOf } from "./ledger";

/* ── what the city's people do for a living ───────────────────────────────────────────────── */

type Pools = Partial<Record<SpotUse, string[]>>;

/** What a free citizen says they do, by district kind and the use of the place they work. {v} is the venue's name. */
const JOBS: Record<string, Pools> = {
  "*": {
    work: ["works the counter at {v}", "a shop assistant at {v}", "does odd jobs around {v}", "sweeps and carries at {v}"],
    market: ["sells from a stall in {v}", "minds a barrow outside {v}", "wraps parcels at {v}"],
    care: ["a nurse at {v}", "keeps the desk at {v}", "carries linen at {v}"],
    worship: ["keeps the lamps at {v}", "sweeps and tends {v}", "sings at {v}"],
  },
  spire: {
    work: ["a tailor with a shop in {v}", "cleans the apartments at {v}", "a private cook for the families in {v}", "repairs fittings at {v}"],
    market: ["sells from a kiosk in {v}", "runs a small shop in {v}", "wraps parcels at {v}"],
  },
  residential: {
    work: ["keeps the counter at {v}", "stocks shelves and sweeps up at {v}", "delivers orders for {v}", "does the accounts for {v}"],
    market: ["sells from a barrow near {v}", "minds the bread stall at {v}", "sells secondhand clothes at {v}"],
  },
  commercial: {
    work: ["a shop clerk at {v}", "measures and cuts cloth at {v}", "keeps the books for {v}", "carries stock for {v}"],
    market: ["sells from a stall in {v}", "fries dough cakes at {v}", "writes up sales slips at {v}", "calls prices for a dealer at {v}"],
  },
  industrial: {
    work: ["keeps the furnace at {v}", "runs a press at {v}", "a tally clerk at {v}", "sorts scrap for {v}"],
  },
  civic: {
    work: ["cleans the halls at {v}", "runs the coffee counter at {v}", "a terminal technician at {v}", "repairs the screens at {v}"],
  },
  docks: {
    work: ["a stevedore at {v}", "works the crane at {v}", "loads the haulers at {v}", "repairs the cargo lifts at {v}"],
    market: ["sells rope and lamp oil at {v}", "keeps the shop at {v}", "weighs and prices cargo at {v}"],
  },
  academy: {
    work: ["teaches a class at {v}", "an instructor at {v}", "cleans the classrooms at {v}", "a tutor at {v}"],
  },
  barracks: {
    work: ["a mechanic who services the security machines at {v}", "cleans the machine bays at {v}", "hauls spare parts at {v}", "repairs plating at {v}"],
  },
  pleasure: {
    work: ["pours drinks at {v}", "keeps the door at {v}", "a hostess at {v}", "keeps the house books at {v}"],
    market: ["sells flowers and sweets at {v}", "runs the cloakroom at {v}", "sells tickets at {v}"],
  },
  arena: {
    work: ["tends the sand at {v}", "a trainer at {v}", "sells tickets at {v}", "a groundsman at {v}"],
    market: ["takes bets at {v}", "chalks the odds at {v}", "a bookmaker's runner at {v}"],
  },
  clinic: {
    work: ["a surgeon's assistant at {v}", "a nurse at {v}", "scrubs the theatre at {v}", "a clinic orderly at {v}"],
    care: ["a nurse at {v}", "the receptionist at {v}", "a medic at {v}", "a ward orderly at {v}"],
    market: ["a pharmacist at {v}", "mixes tonics at {v}", "keeps the shelves at {v}"],
  },
  garden: {
    work: ["tends the trees at {v}", "picks fruit at {v}", "a terrace gardener at {v}", "carries baskets at {v}"],
    market: ["sells fruit at {v}", "runs a flower stall at {v}", "bundles herbs at {v}"],
  },
  temple: {
    work: ["keeps the vestry at {v}", "a sexton at {v}", "trims the lamps at {v}", "copies prayers at {v}"],
    worship: ["a priest at {v}", "a temple singer at {v}", "keeps the sanctuary at {v}", "a verger at {v}"],
    care: ["tends the sick at {v}", "a hospice nurse at {v}", "sits with the dying at {v}"],
  },
  exchange: {
    work: ["a broker at {v}", "a runner for {v}", "keeps a ledger at {v}", "a bank teller at {v}"],
    market: ["a futures broker at {v}", "a trader at {v}", "a price clerk at {v}"],
  },
  dairy: {
    work: ["works the milking hall at {v}", "carries pails at {v}", "a herd keeper at {v}", "minds the cooling room at {v}"],
    market: ["sells milk and cheese at {v}", "runs the counter at {v}", "loads the milk carts at {v}"],
  },
  power: {
    work: ["a plant operator at {v}", "reads the dials at {v}", "a maintenance hand at {v}", "keeps the log at {v}"],
  },
  therapy: {
    work: ["a counsellor at {v}", "an assistant at {v}", "keeps the appointment book at {v}"],
    care: ["a counsellor at {v}", "runs the group at {v}", "keeps the waiting room at {v}"],
  },
  restaurant: {
    work: ["a cook at {v}", "waits tables at {v}", "washes up at {v}", "keeps the kitchen at {v}"],
    market: ["sells bread at {v}", "runs a food cart by {v}", "carries orders from {v}"],
  },
  university: {
    work: ["a lecturer at {v}", "a lab assistant at {v}", "a porter at {v}", "a librarian at {v}"],
  },
  park: {
    work: ["a gardener at {v}", "a groundskeeper at {v}", "an attendant at {v}"],
    market: ["sells ices at {v}", "runs a kiosk at {v}", "hires out chairs at {v}"],
  },
  wall: {
    work: ["repairs the wall plating at {v}", "a mechanic who services the gate machines at {v}", "hauls scrap away from {v}"],
  },
};

/** The same, for a citizen's slave, who works there for whoever owns her (only once the owner lets citizens own slaves). */
const SLAVE_JOBS: Record<string, Pools> = {
  "*": {
    work: ["does the heavy work at {v} for whoever owns her", "hauls and cleans at {v}", "a slave kept on at {v}", "runs errands and scrubs floors at {v}"],
    market: ["minds a barrow at {v} for whoever owns her", "carries goods for a stallholder at {v}", "runs errands out of {v}"],
    civic: ["carries papers and fetches tea at {v}", "cleans the halls of {v}", "stands by the door at {v}"],
    care: ["changes the linen at {v}", "carries and cleans for the staff at {v}", "empties basins at {v}"],
    worship: ["sweeps and carries at {v}", "keeps the floors of {v}", "lights the lamps at {v} for whoever owns her"],
  },
  industrial: {
    work: ["feeds the furnace at {v} for whoever owns her", "hauls scrap at {v}", "a slave on the line at {v}", "carries ingots at {v}"],
  },
  docks: {
    work: ["hauls crates at {v} for whoever owns her", "a slave on the loading gang at {v}", "coils rope and carries at {v}"],
  },
  dairy: {
    work: ["works the milking stalls at {v} for whoever owns her", "carries pails at {v}", "a slave of the herd at {v}"],
    market: ["carries milk to the counter at {v}", "loads carts for whoever owns her at {v}", "washes churns at {v}"],
  },
  pleasure: {
    work: ["serves drinks at {v} for whoever owns her", "works the floor at {v}", "carries trays and cleans up at {v}"],
    market: ["sells sweets at {v} for whoever owns her", "carries bags in the cloakroom at {v}", "runs messages for {v}"],
  },
  arena: {
    work: ["rakes the sand at {v} for whoever owns her", "carries water at {v}", "a slave in the stables at {v}"],
    market: ["runs bets for whoever owns her at {v}", "carries slates at {v}", "fetches and carries at {v}"],
  },
  barracks: {
    work: ["cleans kit and boots at {v}", "carries water at {v} for whoever owns her", "a slave of the officers at {v}"],
  },
};

/* ── class and standing by district kind ──────────────────────────────────────────────────── */

type Cls = Resident["cls"];
/** Weights of poor, middle, rich. */
const CLASS: Partial<Record<DistrictKind, [number, number, number]>> = {
  spire: [0.1, 0.5, 0.4], residential: [0.55, 0.4, 0.05], commercial: [0.25, 0.6, 0.15], industrial: [0.85, 0.15, 0],
  civic: [0.2, 0.65, 0.15], docks: [0.8, 0.2, 0], academy: [0.2, 0.6, 0.2], barracks: [0.6, 0.4, 0],
  pleasure: [0.45, 0.4, 0.15], arena: [0.5, 0.35, 0.15], clinic: [0.15, 0.6, 0.25], garden: [0.2, 0.4, 0.4],
  temple: [0.4, 0.5, 0.1], exchange: [0.05, 0.3, 0.65], dairy: [0.8, 0.2, 0], power: [0.6, 0.4, 0],
  therapy: [0.15, 0.55, 0.3], restaurant: [0.35, 0.5, 0.15], university: [0.15, 0.55, 0.3], park: [0.3, 0.5, 0.2], wall: [0.7, 0.3, 0],
};
const SLAVISH: Partial<Record<DistrictKind, number>> = {
  industrial: 0.45, dairy: 0.6, pleasure: 0.45, arena: 0.4, docks: 0.35, power: 0.3, clinic: 0.25, barracks: 0.25,
  residential: 0.15, commercial: 0.2, spire: 0.1, exchange: 0.05, temple: 0.1, academy: 0.15, civic: 0.1,
};
const WOMEN: Partial<Record<DistrictKind, number>> = { dairy: 0.8, pleasure: 0.7, clinic: 0.65, barracks: 0.3, docks: 0.4, power: 0.4, arena: 0.4 };

/** Civic places are run by the arcology's AI and its machines, so no citizen works in one. */
const WORK_USES: Partial<Record<SpotUse, number>> = { work: 3, market: 2, care: 2, worship: 2 };
const HAUNT_USES = new Set<SpotUse>(["leisure", "market", "worship"]);

/* ── how somebody looks ───────────────────────────────────────────────────────────────────── */

const BUILD = ["heavy", "thin", "broad-shouldered", "short", "tall", "wiry", "stout", "round-faced", "freckled", "sharp-eyed", "soft-spoken", "weathered"];
const FEATURES_ANY = [
  "a burn-scarred forearm", "ink-stained fingers", "a gold tooth", "a limp on the left side", "a quick nervous laugh",
  "cropped dark hair", "calloused hands", "a crooked nose", "a long scar over one eyebrow", "a patched grey coat",
  "a loud easy laugh", "a squint in one eye",
];
const FEATURES_WOMAN = ["a tidy braid down her back", "a faded red scarf", "a sharp tongue", "bangles on one wrist", "a heavy fringe over her eyes"];
const FEATURES_MAN = ["a thick moustache", "a stubbled jaw", "a bent cap pulled low", "a deep slow voice", "a sailor's tattoo on one hand"];
const FEATURES_SLAVE = ["a plain collar and downcast eyes", "a worn collar under a threadbare shirt", "a brass tag at the throat", "bare feet and a patient look"];

function lookOf(r: ReturnType<typeof rng>, sex: Resident["sex"], age: number, status: Resident["status"]): string {
  const who = sex === "woman" ? "woman" : "man";
  let adj = r.pick(BUILD);
  if (age >= 55) adj = "grey-haired";
  else if (age <= 24 && r.chance(0.6)) adj = "young";
  const feats = [...FEATURES_ANY, ...(sex === "woman" ? FEATURES_WOMAN : FEATURES_MAN)];
  const feat = status === "slave" && r.chance(0.5) ? r.pick(FEATURES_SLAVE) : r.pick(feats);
  return `${/^[aeiou]/.test(adj) ? "an" : "a"} ${adj} ${who} with ${feat}`;
}

/* ── the cache ────────────────────────────────────────────────────────────────────────────── */

interface Cache {
  sig: string;
  list: Resident[];
  byId: Map<string, Resident>;
  byDistrict: Map<string, Resident[]>;
  byHome: Map<string, Resident[]>;
  born: Map<string, Tie[]>;
}
const CACHE = new WeakMap<SaveState, Cache>();

function seedOf(s: SaveState): string { return String(s.story?.seed ?? s.id); }

function signature(s: SaveState): string {
  return `${seedOf(s)}|${s.citizen_slaves ?? "no"}|${cityOf(s).districts.map((d) => `${d.id}:${d.kind}:${d.level}`).join(",")}`;
}

/** The district a resident id belongs to. */
export function districtOfId(id: string): string {
  return id.startsWith("r-") ? id.slice(2, id.lastIndexOf("-")) : "";
}

/** The level a venue opens at, by district kind, found by asking spots.ts about a one-plot city. */
const MINS = new Map<string, Map<string, number>>();
function minsOf(s: SaveState, kind: string): Map<string, number> {
  const hit = MINS.get(kind);
  if (hit) return hit;
  const m = new Map<string, number>();
  try {
    for (let level = 1; level <= 8; level++) {
      const probe = { ...s, city: { ...cityOf(s), districts: [{ id: "d-probe", kind, ring: 2, slot: 0, level, condition: 50, owner: "you" }] } } as unknown as SaveState;
      for (const sp of spotsIn(probe, "d-probe")) {
        if (sp.kind !== "venue") continue;
        const key = sp.id.slice("v-d-probe-".length);
        if (!m.has(key)) m.set(key, level);
      }
    }
  } catch { /* an unprobeable kind opens everything at level one */ }
  MINS.set(kind, m);
  return m;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

function generate(s: SaveState): Cache {
  const seed = seedOf(s);
  const districts = cityOf(s).districts.filter((d) => d.kind !== "vacant");
  const streetOf = new Set(districts.map((d) => d.id));

  // Venues of each district, with the level each opens at.
  const venues = new Map<string, { id: string; use: SpotUse; min: number }[]>();
  for (const d of districts) {
    const mins = minsOf(s, d.kind);
    const prefix = `v-${d.id}-`;
    venues.set(d.id, spotsIn(s, d.id).filter((x) => x.kind === "venue").map((x) => ({ id: x.id, use: x.use, min: mins.get(x.id.slice(prefix.length)) ?? 1 })));
  }
  const homesNear = new Map<string, string[]>();
  const nearestHomes = (d: { id: string }): string[] => {
    const hit = homesNear.get(d.id);
    if (hit) return hit;
    let best: { id: string; len: number } | undefined;
    for (const o of districts) {
      if (o.id === d.id) continue;
      const homes = venues.get(o.id)!.filter((v) => v.use === "home");
      if (!homes.length) continue;
      const len = routeBetween(s, d.id, o.id).length;
      if (len === 0) continue;
      if (!best || len < best.len) best = { id: o.id, len };
    }
    const out = best ? venues.get(best.id)!.filter((v) => v.use === "home" && v.min <= 1).map((v) => v.id) : [];
    const all = best && !out.length ? venues.get(best.id)!.filter((v) => v.use === "home").map((v) => v.id) : out;
    homesNear.set(d.id, all);
    return all;
  };

  const all: { r: Resident; n: number; di: number }[] = [];
  districts.forEach((d, di) => {
    const kind = d.kind as DistrictKind;
    const count = kind === "spire" ? 6 : 4 + 2 * Math.max(1, d.level);
    const own = venues.get(d.id)!;
    const adjoining = neighbours(s, d.id).filter((x) => x.kind === "street" && x.district !== d.id && streetOf.has(x.district)).map((x) => x.district);
    const usedNames = new Set<string>();
    for (let n = 0; n < count; n++) {
      const id = `r-${d.id}-${n}`;
      const r = rng(`${seed}:${id}`);
      const level = Math.max(1, Math.ceil((n - 3) / 2));
      const sex: Resident["sex"] = r.chance(WOMEN[kind] ?? 0.55) ? "woman" : "man";
      const age = Math.round(clamp(r.normal(37, 12), 18, 70));
      // The only slaves in the arcology are the owner's own, unless he lets citizens keep slaves too.
      const owned = r.chance(SLAVISH[kind] ?? 0.2);
      const status: Resident["status"] = owned && s.citizen_slaves === "yes" ? "slave" : "citizen";
      const w = CLASS[kind] ?? [0.4, 0.5, 0.1];
      const roll = r();
      const cls: Cls = status === "slave" ? "poor" : roll < w[0] ? "poor" : roll < w[0] + w[1] ? "middle" : "rich";
      const temper = round2(r()), nosy = round2(r()), honest = round2(r());

      // Name from the game's own pools; nobody in a district shares a full name.
      let name = "";
      for (let k = 0; k < 8; k++) {
        const rn = rng(`${seed}:${id}:name:${k}`);
        const nation = rn.weighted(NATIONS, (x) => x.weight);
        name = `${rn.pick(sex === "woman" ? nation.female : nation.male)} ${rn.pick(nation.surnames)}`;
        if (!usedNames.has(name)) break;
      }
      usedNames.add(name);

      // Where they work.
      const workable = own.filter((v) => v.min <= level && WORK_USES[v.use]);
      const wv = workable.length ? r.weighted(workable, (v) => WORK_USES[v.use]!) : undefined;
      const work = wv?.id ?? d.id;
      const workUse: SpotUse = wv?.use ?? "street";
      const workName = spotById(s, work)?.name ?? "the street";

      // Where they sleep.
      const homes = own.filter((v) => v.use === "home" && v.min <= level);
      let home = homes.length ? r.pick(homes).id : "";
      if (!home) { const near = nearestHomes(d); home = near.length ? r.pick(near) : work; }

      // Where they go.
      const hauntPool: { id: string; w: number }[] = own.filter((v) => v.min <= level && HAUNT_USES.has(v.use)).map((v) => ({ id: v.id, w: 3 }));
      for (const od of adjoining) for (const v of venues.get(od) ?? []) if (v.min <= 1 && HAUNT_USES.has(v.use)) hauntPool.push({ id: v.id, w: 1 });
      const haunt = hauntPool.length ? r.weighted(hauntPool, (x) => x.w).id : d.id;

      const pools = (status === "slave" ? SLAVE_JOBS[kind]?.[workUse] ?? SLAVE_JOBS["*"][workUse] : JOBS[kind]?.[workUse] ?? JOBS["*"][workUse])
        ?? (status === "slave" ? SLAVE_JOBS["*"].work! : JOBS["*"].work!);
      const job = workUse === "street"
        ? (status === "slave" ? "does errands in the streets for whoever owns her" : "does odd jobs along the street")
        : r.pick(pools).replace(/\{v\}/g, workName);

      const look = lookOf(r, sex, age, status);
      all.push({ r: { id, name, age, sex, cls, job, status, home, work, haunt, temper, nosy, honest, look }, n, di });
    }
  });

  // The cap: trim the highest n first, the last district first among equals.
  if (all.length > 260) {
    const drop = new Set(
      [...all].sort((a, b) => b.n - a.n || b.di - a.di).slice(0, all.length - 260).map((x) => x.r.id),
    );
    for (let i = all.length - 1; i >= 0; i--) if (drop.has(all[i].r.id)) all.splice(i, 1);
  }

  const list = all.map((x) => x.r);
  const byId = new Map(list.map((r) => [r.id, r]));
  const byDistrict = new Map<string, Resident[]>();
  const byHome = new Map<string, Resident[]>();
  for (const r of list) {
    const dd = districtOfId(r.id);
    (byDistrict.get(dd) ?? byDistrict.set(dd, []).get(dd)!).push(r);
    (byHome.get(r.home) ?? byHome.set(r.home, []).get(r.home)!).push(r);
  }
  return { sig: "", list, byId, byDistrict, byHome, born: bornTies(seed, list, byHome) };
}

/* ── born ties ────────────────────────────────────────────────────────────────────────────── */

function bornTies(seed: string, list: Resident[], byHome: Map<string, Resident[]>): Map<string, Tie[]> {
  const out = new Map<string, Tie[]>(list.map((r) => [r.id, []]));
  const has = (a: string, b: string) => out.get(a)!.some((t) => t.to === b);
  const link = (a: string, b: string, kind: Tie["kind"]) => {
    if (a === b || has(a, b)) return false;
    out.get(a)!.push({ to: b, kind });
    out.get(b)!.push({ to: a, kind });
    return true;
  };
  const byWork = new Map<string, Resident[]>();
  const byDist = new Map<string, Resident[]>();
  for (const r of list) {
    (byWork.get(r.work) ?? byWork.set(r.work, []).get(r.work)!).push(r);
    const d = districtOfId(r.id);
    (byDist.get(d) ?? byDist.set(d, []).get(d)!).push(r);
  }
  const family = new Map<string, number>();
  const spouse = new Set<string>();
  for (const a of list) {
    const r = rng(`${seed}:${a.id}:ties`);
    // Under one roof: a spouse or kin.
    const roof = (byHome.get(a.home) ?? []).filter((b) => b.id !== a.id && !has(a.id, b.id) && (family.get(b.id) ?? 0) < 2);
    if ((family.get(a.id) ?? 0) < 2 && roof.length && r.chance(0.55)) {
      const b = r.pick(roof);
      const married = !spouse.has(a.id) && !spouse.has(b.id) && Math.abs(a.age - b.age) <= 15 && r.chance(0.6);
      if (link(a.id, b.id, married ? "spouse" : "kin")) {
        if (married) { spouse.add(a.id); spouse.add(b.id); }
        family.set(a.id, (family.get(a.id) ?? 0) + 1);
        family.set(b.id, (family.get(b.id) ?? 0) + 1);
      }
    }
    // Two workmates.
    const mates = (byWork.get(a.work) ?? []).filter((b) => b.id !== a.id && !has(a.id, b.id));
    for (const b of r.shuffle([...mates]).slice(0, 2)) link(a.id, b.id, "workmate");
    // A neighbour from the same home.
    const next = (byHome.get(a.home) ?? []).filter((b) => b.id !== a.id && !has(a.id, b.id));
    if (next.length) link(a.id, r.pick(next).id, "neighbour");
    // A rival in the district, a debt anywhere in the city.
    if (r.chance(1 / 6)) {
      const c = (byDist.get(districtOfId(a.id)) ?? []).filter((b) => b.id !== a.id && !has(a.id, b.id));
      if (c.length) link(a.id, r.pick(c).id, "rival");
    }
    if (r.chance(1 / 8)) {
      const c = list.filter((b) => b.id !== a.id && !has(a.id, b.id));
      if (c.length) link(a.id, r.pick(c).id, "owes");
    }
  }
  return out;
}

function cached(s: SaveState): Cache {
  const sig = signature(s);
  const hit = CACHE.get(s);
  if (hit && hit.sig === sig) return hit;
  const c = generate(s);
  c.sig = sig;
  CACHE.set(s, c);
  return c;
}

/** A cheap key that changes when the set of residents or any of their homes and jobs would. */
export function residentsSignature(s: SaveState): string { return cached(s).sig; }

/* ── the public face ──────────────────────────────────────────────────────────────────────── */

/** Every named resident of the city as it stands: 4 + 2 × level per built district (six in the
 *  spire), at most 260. Derived from the save's seed and the district id, so the same district
 *  always has the same people; never stored. Includes the dead and gone: ask folkOf. */
export function residentsOf(s: SaveState): Resident[] { return cached(s).list; }
export function residentById(s: SaveState, id: string): Resident | undefined { return cached(s).byId.get(id); }
/** The people of one district plot. */
export function residentsIn(s: SaveState, districtId: string): Resident[] { return cached(s).byDistrict.get(districtId) ?? []; }
/** The residents who sleep at a spot. */
export function livingAt(s: SaveState, spotId: string): Resident[] { return cached(s).byHome.get(spotId) ?? []; }

/** What's happened to them, created on first write. */
export function folkOf(s: SaveState, id: string): Folk {
  const folk = townOf(s).folk;
  return folk[id] ?? (folk[id] = {});
}
/** Read without creating. */
export function folkPeek(s: SaveState, id: string): Folk | undefined { return s.town?.folk[id]; }
/** Still in the city and alive. */
export function around(s: SaveState, id: string): boolean {
  if (folkPeek(s, id)?.fate) return false;
  if (residentById(s, id)) return true;
  const p = s.people?.[id];
  return !!p && (p.status === "owned" || p.status === "indentured");
}

/** Their ties: the ones they were born with (a spouse or kin at the same home, two workmates, a
 *  neighbour, sometimes a rival or a debt), plus what events added, minus what events cut. */
export function tiesOf(s: SaveState, id: string): Tie[] {
  const f = folkPeek(s, id);
  const base = cached(s).born.get(id) ?? [];
  if (!f || (!f.ties?.length && !f.cut?.length)) return base.map((t) => ({ ...t }));
  const cut = new Set(f.cut ?? []);
  const added = (f.ties ?? []).filter((t) => !cut.has(t.to));
  const addedTo = new Set(added.map((t) => t.to));
  return [...base.filter((t) => !cut.has(t.to) && !addedTo.has(t.to)).map((t) => ({ ...t })), ...added.map((t) => ({ ...t }))];
}
export function addTie(s: SaveState, a: string, b: string, kind: Tie["kind"]): void {
  if (a === b) return;
  for (const [x, y] of [[a, b], [b, a]]) {
    const f = folkOf(s, x);
    f.ties = (f.ties ?? []).filter((t) => t.to !== y);
    f.ties.push({ to: y, kind, since: s.arcology.week });
    if (f.cut) { f.cut = f.cut.filter((c) => c !== y); if (!f.cut.length) delete f.cut; }
  }
}
export function cutTie(s: SaveState, a: string, b: string): void {
  for (const [x, y] of [[a, b], [b, a]]) {
    const f = folkOf(s, x);
    if (f.ties) { f.ties = f.ties.filter((t) => t.to !== y); if (!f.ties.length) delete f.ties; }
    f.cut = f.cut ?? [];
    if (!f.cut.includes(y)) f.cut.push(y);
  }
}
/** A name for any id the town layer uses: a resident, a household person, or "you". */
export function nameOf(s: SaveState, id: string): string {
  if (id === "you") return "you";
  return residentById(s, id)?.name ?? s.people?.[id]?.name ?? id;
}
export function note(s: SaveState, id: string, fact: string): void {
  const f = folkOf(s, id);
  const notes = f.notes ?? [];
  if (notes[notes.length - 1] !== fact) notes.push(fact);
  f.notes = notes.slice(-6);
}
