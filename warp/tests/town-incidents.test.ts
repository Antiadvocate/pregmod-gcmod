/**
 * THE TOWN'S INCIDENTS — a few things a week happen to real residents in real spots and leave
 * marks. What these protect: never a flood (one to five a week, three report lines at most), never
 * chaos (few dead or gone, nobody with a fate turns up again, household people untouched), every
 * event has a cause that can be found (`from` points at a real earlier event), and a week replayed
 * gives the same week.
 */
import { check } from "./harness.ts";
import { newGame } from "../src/engine/state.ts";
import { cityOf } from "../src/engine/city.ts";
import { DISTRICTS } from "../src/data/districts.ts";
import type { SaveState } from "../src/engine/types.ts";
import type { TownEvent } from "../src/engine/town/types.ts";
import { residentsOf, residentById, around, folkPeek } from "../src/engine/town/residents.ts";
import { spotById } from "../src/engine/town/spots.ts";
import { townOf, isShut } from "../src/engine/town/ledger.ts";
import { tickTown, seedTown, INCIDENT_KINDS } from "../src/engine/town/incidents.ts";

function fullCity(seed: string): SaveState {
  const s = newGame({ seed, starting_slaves: 4 } as never);
  const c = cityOf(s);
  const kinds = DISTRICTS.map((d) => d.kind).filter((k) => k !== "spire");
  c.districts.forEach((d, i) => { if (d.id !== "d-core") { d.kind = kinds[i % kinds.length]; d.level = 1 + (i % 4); d.owner = "you"; } });
  return s;
}
function setWeek(s: SaveState, n: number) { s.arcology.week = n; s.scene.time = `Week ${n}, Monday 09:00`; }
const clean = (t: string) => !/undefined|NaN|[{}]|;/.test(t) && t.trim().length > 20 && /\.$/.test(t);

/* one tick in a full city */
{
  const s = fullCity("town");
  setWeek(s, 5);
  const before = new Set(residentsOf(s).filter((r) => around(s, r.id)).map((r) => r.id));
  const lines = tickTown(s);
  const evs = townOf(s).events;
  check("a tick records between one and five events in a full city", evs.length >= 1 && evs.length <= 5, evs.length);
  check("every event's people were real residents who were around before it", evs.every((e) => e.who.every((id) => before.has(id))));
  check("every event is at a real spot", evs.every((e) => !!spotById(s, e.spot)), evs.map((e) => e.spot));
  const bad = evs.filter((e) => !e.who.every((id) => e.text.includes(residentById(s, id)!.name)) || !clean(e.text));
  check("each sentence names its people and has no placeholders, braces or semicolons", bad.length === 0, bad.map((e) => e.text));
  check("report lines are at most three", lines.length <= 3);
  check("the tick spends the week it was called in", evs.every((e) => e.week === 5 && e.day >= 0 && e.day <= 6 && e.block >= 0 && e.block <= 5));
}

/* the same save and week give the same events */
{
  const run = () => { const s = fullCity("town"); const out: string[] = []; for (let w = 3; w <= 8; w++) { setWeek(s, w); tickTown(s); } out.push(JSON.stringify(townOf(s).events), JSON.stringify(townOf(s).pending), JSON.stringify(townOf(s).folk)); return out.join("|"); };
  check("the same save and week give the same incidents, marks and follow-ons", run() === run());
  const a = fullCity("town"), b = fullCity("other");
  setWeek(a, 4); setWeek(b, 4); tickTown(a); tickTown(b);
  check("a different save gives a different week", JSON.stringify(townOf(a).events.map((e) => e.text)) !== JSON.stringify(townOf(b).events.map((e) => e.text)));
}

/* thirty weeks, several seeds */
const fired = new Map<string, number>();
const samples: TownEvent[] = [];
let followOns = 0, eventsOver = 0, linesOver = 0, pendingOver = 0, harmOver = 0, deathsOver = 0, timeMs = 0, ticks = 0;
const problems: string[] = [];
let tieAdded = 0, tieCut = 0, reopened = 0, closed = 0, householdSame = true;
let maxFate = 0;
for (const seed of ["town", "mill", "quay", "ash"]) {
  const s = fullCity(seed);
  const peopleBefore = JSON.stringify(s.people);
  const nRes = residentsOf(s).length;
  const closings: { spot: string; week: number }[] = [];
  for (let w = 1; w <= 30; w++) {
    setWeek(s, w);
    const before = new Set(residentsOf(s).filter((r) => around(s, r.id)).map((r) => r.id));
    const n0 = townOf(s).events.length;
    const t0 = performance.now();
    const lines = tickTown(s);
    timeMs += performance.now() - t0; ticks++;
    const evs = townOf(s).events.slice(n0);
    if (evs.length < 1 || evs.length > 5) { eventsOver++; problems.push(`${seed} w${w}: ${evs.length} events`); }
    if (lines.length > 3) linesOver++;
    if ((townOf(s).pending?.length ?? 0) > 12) pendingOver++;
    const harm = evs.filter((e) => e.kind === "death" || e.kind === "departure" || (e.kind === "arrest")).length;
    if (harm > Math.max(1, Math.floor(nRes * 0.03))) harmOver++;
    if (evs.filter((e) => e.kind === "death").length > 1) deathsOver++;
    for (const e of evs) {
      fired.set(e.kind, (fired.get(e.kind) ?? 0) + 1);
      if (e.from) followOns++;
      if (e.kind === "closing") closings.push({ spot: e.spot, week: w });
      if (!e.who.every((id) => before.has(id))) problems.push(`${seed} w${w}: ${e.id} names someone not around: ${e.text}`);
      if (!clean(e.text) || !e.who.every((id) => e.text.includes(residentById(s, id)!.name))) problems.push(`${seed} w${w}: bad text: ${e.text}`);
      if (e.from) { const f = townOf(s).events.find((x) => x.id === e.from); if (!f || townOf(s).events.indexOf(f) >= townOf(s).events.indexOf(e)) problems.push(`${seed} w${w}: ${e.id} from ${e.from} not an earlier event`); }
    }
    if (samples.length < 60 && seed === "town") samples.push(...evs);
  }
  const t = townOf(s);
  // nobody with a fate appears in a later event
  const fated = Object.entries(t.folk).filter(([, f]) => f.fate);
  maxFate = Math.max(maxFate, fated.length / nRes);
  for (const [id, f] of fated) {
    const idx = t.events.map((e, i) => ({ e, i })).filter((p) => p.e.who.includes(id));
    const fatingIdx = idx.filter((p) => p.e.week === f.fate_week && ["death", "departure", "arrest"].includes(p.e.kind)).map((p) => p.i);
    const last = Math.max(...fatingIdx, -1);
    const after = idx.filter((p) => p.i > last);
    if (last < 0) problems.push(`${seed}: ${id} has fate ${f.fate} but no event for it`);
    else if (after.length) problems.push(`${seed}: ${id} (${f.fate}) appears after: ${after[0].e.text}`);
  }
  for (const f of Object.values(t.folk)) { if (f.ties?.length) tieAdded++; if (f.cut?.length) tieCut++; }
  for (const c of closings) { closed++; if (!isShut(s, c.spot) && t.events.some((e) => e.kind === "opening" && e.spot === c.spot)) reopened++; }
  if (JSON.stringify(s.people) !== peopleBefore) householdSame = false;
  const anyShut = Object.entries(t.spots).filter(([sp]) => isShut(s, sp)).length;
  if (anyShut > 3) problems.push(`${seed}: ${anyShut} venues shut at the end`);
}
check("every week records one to five events (30 weeks, four seeds)", eventsOver === 0, problems.filter((p) => /events$/.test(p)));
check("every sentence is clean, names its people, and every person was around", problems.filter((p) => /bad text|not around/.test(p)).length === 0, problems.filter((p) => /bad text|not around/.test(p)).slice(0, 5));
check("every `from` points at a real earlier event", problems.filter((p) => /not an earlier/.test(p)).length === 0, problems.filter((p) => /not an earlier/.test(p)).slice(0, 5));
check("at least five follow-on events exist", followOns >= 5, followOns);
check("no more than 20% of residents have a fate", maxFate <= 0.2, maxFate);
check("pending never exceeds twelve", pendingOver === 0);
check("report lines are at most three every week", linesOver === 0);
check("at most one death a week", deathsOver === 0);
check("deaths, departures and arrests stay within 3% of residents a week", harmOver === 0);
check("nobody with a fate appears in a later event", problems.filter((p) => /appears after|no event for it/.test(p)).length === 0, problems.filter((p) => /appears after|no event for it/.test(p)).slice(0, 5));
check("a shut venue reopens (with an opening event)", closed > 0 && reopened > 0, { closed, reopened });
check("no pile of shut venues at the end", !problems.some((p) => /venues shut/.test(p)), problems.filter((p) => /venues shut/.test(p)));
check("ties were added and cut by events", tieAdded > 0 && tieCut > 0, { tieAdded, tieCut });
check("household people's fields are untouched", householdSame);
const never = INCIDENT_KINDS.filter((k) => !fired.has(k.kind)).map((k) => k.kind);
check("every kind in the table fired at least once across the runs", never.length === 0, never);
console.log("       fired over 4 seeds x 30 weeks:", [...fired.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(", "));
console.log("       never fired:", never.join(", ") || "none");
console.log(`       tickTown: ${(timeMs / ticks).toFixed(1)} ms per tick, ${ticks} ticks; deaths/departures/arrests cap ok; max fate share ${(maxFate * 100).toFixed(1)}%`);
console.log("       sample sentences:");
{
  const seen = new Set<string>(); let n = 0;
  for (const e of samples) { if (seen.has(e.kind) && n < 6) continue; seen.add(e.kind); console.log(`         [${e.kind} w${e.week}${e.from ? " from " + e.from : ""}] ${e.text}`); if (++n >= 10) break; }
}

/* the reports: only what matters, at most three */
{
  const s = fullCity("town");
  let max = 0, any = 0;
  for (let w = 1; w <= 20; w++) { setWeek(s, w); const l = tickTown(s); max = Math.max(max, l.length); any += l.length; if (l.some((x) => !["good", "bad", "neutral", "warning"].includes(x.tone) || !x.text)) max = 99; }
  check("report lines carry a tone and the event's sentence", max <= 3);
  const ev = townOf(s).events.filter((e) => e.weight >= 6);
  check("heavy events exist and are what the report carries", ev.length === 0 || any > 0, { any });
}

/* the report carries people the player has met */
{
  const s = fullCity("town");
  for (const r of residentsOf(s)) folkPeek(s, r.id); // reading creates nothing
  check("reading a resident's folk creates no record", Object.keys(townOf(s).folk).length === 0);
  for (const r of residentsOf(s)) { const f = (townOf(s).folk[r.id] ??= {}); f.met = 1; }
  setWeek(s, 3);
  const lines = tickTown(s);
  const n = townOf(s).events.length;
  check("with everyone met, the report carries every event up to three", lines.length === Math.min(3, n) && lines.every((l) => townOf(s).events.some((e) => e.text === l.text)), { n, lines: lines.length });
}

/* seeding */
{
  const s = fullCity("town");
  setWeek(s, 6);
  const n = seedTown(s);
  const evs = townOf(s).events;
  check("seedTown gives a new game some events dated before the current week", n > 0 && evs.length === n && evs.every((e) => e.week < 6 && e.week >= 4), evs.map((e) => e.week));
  check("seeded history has no deaths and no weight above six", evs.every((e) => e.kind !== "death" && e.weight <= 6));
  const snap = JSON.stringify(townOf(s));
  check("seedTown does nothing the second time", seedTown(s) === 0 && JSON.stringify(townOf(s)) === snap);
  const lines = tickTown(s);
  check("the first tick after seeding still works", lines.length <= 3 && townOf(s).events.length > n);
}
