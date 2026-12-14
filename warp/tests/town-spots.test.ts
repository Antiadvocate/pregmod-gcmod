/**
 * THE TOWN'S SPOTS — every place you can stand, derived from the districts.
 * What these protect: a district of any kind is somewhere (a street, somewhere to work, somewhere
 * to be seen), the graph of built districts never splits, a vacant plot is never a place, and
 * raising a level only ever adds venues.
 */
import { check } from "./harness.ts";
import { newGame } from "../src/engine/state.ts";
import { cityOf } from "../src/engine/city.ts";
import { DISTRICTS } from "../src/data/districts.ts";
import { spotsOf, spotById, neighbours, routeBetween, minutesBetween, spotsIn, HOME_SPOT } from "../src/engine/town/spots.ts";

const fresh = () => newGame({ seed: "town", starting_slaves: 4 } as never);
const words = (t: string) => t.trim().split(/\s+/).length;

/** Every non-core plot becomes one kind in turn, at the given level. */
function withKind(kind: string, level = 1) {
  const s = fresh();
  const c = cityOf(s);
  const d = c.districts.find((x) => x.ring === 2 && x.slot === 0)!;
  d.kind = kind as never; d.level = level; d.owner = "you";
  return { s, d };
}

/* every kind is somewhere */
{
  const bad: string[] = [];
  for (const def of DISTRICTS) {
    const { s, d } = withKind(def.kind);
    const here = spotsIn(s, d.kind === "spire" ? "d-core" : d.id).filter((x) => x.kind !== "room");
    const venues = here.filter((x) => x.kind === "venue");
    if (here[0]?.kind !== "street" || here[0].id !== (d.kind === "spire" ? "d-core" : d.id)) bad.push(`${def.kind}: no street first`);
    if (venues.length < 2) bad.push(`${def.kind}: ${venues.length} venues at level 1`);
    if (!venues.some((v) => v.use === "work")) bad.push(`${def.kind}: no work venue`);
    if (here[0] && /^(residential|commercial) district$/i.test(here[0].name)) bad.push(`${def.kind}: bland street name`);
  }
  check("every district kind has a street, two venues at level one and somewhere to work", bad.length === 0, bad);
}
{
  const { s } = withKind("residential");
  const all = cityOf(s).districts; all.forEach((d) => { if (d.kind === "residential") d.level = 1; });
  check("residential offers home venues", spotsOf(s).some((x) => x.district_kind === "residential" && x.use === "home"));
}

/* text reads like the house style */
{
  const bad: string[] = [];
  for (const def of DISTRICTS) {
    const { s, d } = withKind(def.kind, 6);
    for (const sp of spotsIn(s, d.id)) {
      const n = words(sp.look);
      if (n < 12 || n > 25) bad.push(`${sp.id} ${n} words`);
      if (sp.look.includes(";") || !/\.$/.test(sp.look)) bad.push(`${sp.id} punctuation`);
      if (!sp.name.trim()) bad.push(`${sp.id} no name`);
    }
  }
  check("every street and venue look is one sentence of 12-25 words", bad.length === 0, bad);
}

/* a fully built city */
const full = fresh();
{
  const c = cityOf(full);
  const kinds = DISTRICTS.map((d) => d.kind).filter((k) => k !== "spire");
  c.districts.forEach((d, i) => { if (d.id !== "d-core") { d.kind = kinds[i % kinds.length]; d.level = 1 + (i % 4); d.owner = "you"; } });
}
{
  const a = spotsOf(full), b = spotsOf(full);
  check("23-plot city yields spots with unique ids", new Set(a.map((x) => x.id)).size === a.length && a.length > 80, a.length);
  check("ids are stable across calls", JSON.stringify(a.map((x) => x.id)) === JSON.stringify(b.map((x) => x.id)));
  const again = fresh(); const c2 = cityOf(again);
  c2.districts.forEach((d, i) => { const o = cityOf(full).districts[i]; d.kind = o.kind; d.level = o.level; });
  check("same city on a fresh save gives the same spots", JSON.stringify(spotsOf(again)) === JSON.stringify(a));
  console.log("       full city spots:", a.length);
  check("room-penthouse exists and is home", spotById(full, HOME_SPOT)?.kind === "room" && spotById(full, HOME_SPOT)?.district === "d-core");
  check("rooms carry their place and privacy", a.filter((x) => x.kind === "room").every((x) => x.place && x.id === `room-${x.place}` && x.privacy));
}
{
  const bad = spotsOf(full).filter((x) => routeBetween(full, x.id, HOME_SPOT).length === 0).map((x) => x.id);
  check("every spot reaches the penthouse", bad.length === 0, bad.slice(0, 5));
  const asym: string[] = [];
  for (const x of spotsOf(full)) for (const n of neighbours(full, x.id)) if (!neighbours(full, n.id).some((m) => m.id === x.id)) asym.push(`${x.id}->${n.id}`);
  check("neighbours is symmetric", asym.length === 0, asym.slice(0, 5));
}

/* vacant plots and a sparse city */
{
  const s = fresh();
  const c = cityOf(s);
  c.districts.forEach((d) => { if (d.id !== "d-core") { d.kind = "vacant"; d.level = 0; d.owner = "vacant"; } });
  const set = (id: string, kind: string) => { const d = c.districts.find((x) => x.id === id)!; d.kind = kind as never; d.level = 1; d.owner = "you"; };
  set("d-1-0", "residential"); set("d-3-4", "docks"); set("d-2-5", "temple"); set("d-3-0", "park");
  const sp = spotsOf(s);
  const vacantIds = new Set(c.districts.filter((d) => d.kind === "vacant").map((d) => d.id));
  check("a vacant plot is never a spot", sp.every((x) => !vacantIds.has(x.district) && !vacantIds.has(x.id)));
  check("a sparse city is still connected", sp.every((x) => routeBetween(s, x.id, HOME_SPOT).length > 0));
  check("streets never adjoin a vacant plot", sp.every((x) => neighbours(s, x.id).every((n) => !vacantIds.has(n.district))));
}

/* distance */
{
  const s = fresh();
  const c = cityOf(s);
  c.districts.forEach((d) => { if (d.id !== "d-core") { d.kind = "vacant"; d.level = 0; } });
  const set = (id: string, kind: string) => { const d = c.districts.find((x) => x.id === id)!; d.kind = kind as never; d.level = 2; d.owner = "you"; };
  set("d-1-0", "residential"); set("d-2-0", "commercial"); set("d-3-0", "docks");
  const own = spotsIn(s, "d-1-0");
  check("minutes: zero to itself", minutesBetween(s, own[0].id, own[0].id) === 0);
  check("minutes: three within a district", minutesBetween(s, own[0].id, own[1].id) === 3 && minutesBetween(s, own[1].id, own[2].id) === 3);
  const m1 = minutesBetween(s, "d-1-0", "d-core"), m2 = minutesBetween(s, "d-2-0", "d-core"), m3 = minutesBetween(s, "d-3-0", "d-core");
  check("minutes grow with distance", m1 === 12 && m2 > m1 && m3 > m2, [m1, m2, m3]);
  check("minutes are symmetric", minutesBetween(s, "d-3-0", HOME_SPOT) === minutesBetween(s, HOME_SPOT, "d-3-0"));
  check("unknown ids give nothing", routeBetween(s, "nope", HOME_SPOT).length === 0 && minutesBetween(s, "nope", HOME_SPOT) === 0 && spotById(s, "nope") === undefined);
}

/* levels */
{
  const { s, d } = withKind("pleasure", 1);
  const before = spotsIn(s, d.id).map((x) => x.id);
  const names = new Map(spotsIn(s, d.id).map((x) => [x.id, x.name]));
  d.level = 4;
  const after = spotsIn(s, d.id);
  check("raising a level adds venues", after.length > before.length, [before.length, after.length]);
  check("raising a level keeps every id and name", before.every((id) => after.some((x) => x.id === id && x.name === names.get(id))));
}

/* names differ between districts of one kind, and facilities add rooms */
{
  const s = fresh();
  const c = cityOf(s);
  c.districts.forEach((d) => { if (d.ring === 1) { d.kind = "residential"; d.level = 2; d.owner = "you"; } });
  const bars = spotsOf(s).filter((x) => x.id.endsWith("-bar")).map((x) => x.name);
  check("six residential districts get different bars", bars.length === 6 && new Set(bars).size === 6, bars);
  const rooms0 = spotsOf(s).filter((x) => x.kind === "room").length;
  s.arcology.facilities.dairy = { ...(s.arcology.facilities.dairy ?? {}), level: 1 } as never;
  const has = spotById(s, "room-dairy_floor");
  check("a built facility adds its room", !!has && spotsOf(s).filter((x) => x.kind === "room").length > rooms0);
}
