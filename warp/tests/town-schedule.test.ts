/**
 * THE TOWN'S SCHEDULE — where anyone is, at any day and time.
 * What these protect: the same question has the same answer, everyone is somewhere real, people
 * sleep at home and work in the day, a note on a resident moves them, the dead are nowhere, the
 * household keeps to its rooms, and who-is-here agrees with where-is.
 */
import { check } from "./harness.ts";
import { newGame } from "../src/engine/state.ts";
import { cityOf } from "../src/engine/city.ts";
import { DISTRICTS } from "../src/data/districts.ts";
import { spotById } from "../src/engine/town/spots.ts";
import { residentsOf, folkOf } from "../src/engine/town/residents.ts";
import { clockOf, clockText, nextBlock, whereIs, whoIsAt, dayOf } from "../src/engine/town/schedule.ts";
import type { Clock } from "../src/engine/town/types.ts";

const fresh = () => newGame({ seed: "town", starting_slaves: 4 } as never);

const s = fresh();
{
  const c = cityOf(s);
  const kinds = DISTRICTS.map((d) => d.kind).filter((k) => k !== "spire");
  c.districts.forEach((d, i) => { if (d.id !== "d-core") { d.kind = kinds[i % kinds.length]; d.level = 1 + (i % 4); d.owner = "you"; } });
}
const people = residentsOf(s);

/* the clock */
{
  const t = fresh();
  t.scene.time = "Week 12, Tuesday 14:30";
  const c = clockOf(t);
  check("clockOf parses week, day and block", c.week === 12 && c.day === 1 && c.block === 3, c);
  t.scene.time = "Week 3, Sunday 23:10";
  check("clockOf reads the night", clockOf(t).block === 5 && clockOf(t).day === 6);
  t.scene.time = "Week 3, Friday 03:00";
  check("clockOf reads the small hours", clockOf(t).block === 0);
  t.scene.time = "Week 3, Monday 11:00";
  check("clockOf reads midday at eleven", clockOf(t).block === 2);
  t.scene.time = "gibberish";
  const f = clockOf(t);
  check("clockOf falls back", f.week === t.arcology.week && f.day === 0 && f.block === 1, f);
  check("clockText reads naturally", clockText({ week: 12, day: 1, block: 3 }) === "Tuesday, the afternoon", clockText({ week: 12, day: 1, block: 3 }));
  check("nextBlock advances a block", nextBlock({ week: 1, day: 2, block: 1 }).block === 2);
  const roll = nextBlock({ week: 1, day: 2, block: 5 });
  check("nextBlock rolls the day", roll.day === 3 && roll.block === 0 && roll.week === 1);
  const end = nextBlock({ week: 1, day: 6, block: 5 });
  check("nextBlock stops on Sunday night", end.day === 6 && end.block === 5 && end.week === 1);
}

const at = (day: number, block: number, week = 5): Clock => ({ week, day, block: block as never });

/* whereIs */
{
  let same = true, real = true;
  for (const r of people) for (const c of [at(1, 1), at(4, 4), at(6, 0), at(5, 2)]) {
    const a = whereIs(s, r.id, c), b = whereIs(s, r.id, c);
    if (JSON.stringify(a) !== JSON.stringify(b)) same = false;
    if (!a || !spotById(s, a.spot) || !a.doing || /;/.test(a.doing)) real = false;
  }
  check("whereIs is identical on repeat calls", same);
  check("whereIs always names a real spot and says what they're doing", real);

  const asleepish = people.filter((r) => {
    // night shifters are found by working at the small hours
    const w = whereIs(s, r.id, at(1, 0))!;
    return w.spot !== r.home || /night shift/.test(w.doing) ? false : true;
  });
  const night = people.filter((r) => /night shift/.test(whereIs(s, r.id, at(1, 0))!.doing)).length;
  check("at the small hours most non-night-shift residents are at home", asleepish.length / (people.length - night) >= 0.8, [asleepish.length, people.length, night]);
  check("about one in seven works nights", night > people.length / 14 && night < people.length / 3, night);
  const sleepers = people.filter((r) => whereIs(s, r.id, at(1, 0))!.spot === r.home && /asleep|sleeping/.test(whereIs(s, r.id, at(1, 0))!.doing)).length;
  check("those at home at the small hours are asleep", sleepers >= asleepish.length * 0.95, [sleepers, asleepish.length]);

  const working = people.filter((r) => whereIs(s, r.id, at(1, 1))!.spot === r.work).length;
  check("at mid-morning on a Tuesday at least half are at work", working >= people.length / 2, [working, people.length]);
  const sunday = people.filter((r) => whereIs(s, r.id, at(6, 1))!.spot === r.work).length;
  check("fewer work on a Sunday", sunday < working, [sunday, working]);
  const out = people.filter((r) => whereIs(s, r.id, at(4, 4))!.spot === r.haunt && r.haunt !== r.home).length;
  check("some are at their haunt in the evening, not all", out > 0 && out < people.length * 0.8, out);
  const lunch = new Set(people.map((r) => whereIs(s, r.id, at(2, 2))!.spot));
  check("midday spreads people over more places than their jobs alone", lunch.size > 5);
  const varied = new Set(people.map((r) => whereIs(s, r.id, at(1, 1))!.doing));
  check("doing is varied", varied.size > 8, varied.size);
}

/* off, fate */
{
  const r = people.find((x) => whereIs(s, x.id, at(1, 1))!.spot === x.work && x.work !== x.home)!;
  const base = whereIs(s, r.id, at(1, 1, 7))!;
  const f = folkOf(s, r.id);
  f.off = { why: "laid up with a bad back", until: 8 };
  const moved = whereIs(s, r.id, at(1, 1, 7))!;
  check("an off entry moves someone", moved.spot === r.home && moved.off === "laid up with a bad back" && moved.doing === "laid up with a bad back" && moved.spot !== base.spot, moved);
  check("an off entry names its own spot when given", (() => { f.off = { why: "in the cells", until: 8, spot: r.haunt }; return whereIs(s, r.id, at(1, 1, 7))!.spot === r.haunt; })());
  const gone = whereIs(s, r.id, at(1, 1, 8))!;
  check("an off entry expires", gone.off === undefined && JSON.stringify(gone) === JSON.stringify(whereIs(s, r.id, at(1, 1, 8))), gone);
  check("whoIsAt follows an off entry", whoIsAt(s, r.haunt, at(1, 1, 7)).some((x) => x.id === r.id) && !whoIsAt(s, r.work, at(1, 1, 7)).some((x) => x.id === r.id));
  delete f.off;
  check("clearing it puts them back", whereIs(s, r.id, at(1, 1, 7))!.spot === base.spot);
  f.fate = "dead";
  check("a resident with a fate returns null", whereIs(s, r.id, at(1, 1)) === null && !whoIsAt(s, base.spot, at(1, 1, 7)).some((x) => x.id === r.id) && dayOf(s, r.id, at(1, 1)).length === 0);
  delete f.fate;
  check("unknown ids are nowhere", whereIs(s, "nobody", at(1, 1)) === null);
}

/* the household */
{
  const ids = Object.keys(s.people).filter((id) => ["owned", "indentured"].includes(s.people[id].status));
  check("the new game has household people", ids.length > 0);
  const bad: string[] = [];
  for (const id of ids) {
    const mid = whereIs(s, id, at(2, 2)), nt = whereIs(s, id, at(2, 5)), sh = whereIs(s, id, at(2, 0));
    if (!mid || !spotById(s, mid.spot) || !mid.spot.startsWith("room-")) bad.push(`${id} midday ${mid?.spot}`);
    if (!nt || !/room-(her_room|servants_hall)/.test(nt.spot) && !/cell|store/.test(nt.spot) || !/asleep|dozing/.test(nt.doing)) bad.push(`${id} night ${nt?.spot} ${nt?.doing}`);
    if (!sh || !/asleep|dozing/.test(sh.doing)) bad.push(`${id} small hours`);
  }
  check("a household woman is in a room at midday and asleep at night", bad.length === 0, bad);
  const ev = whereIs(s, ids[0], at(2, 4));
  check("evenings are on her own time", !!ev && /own time/.test(ev.doing) && /room-(her_room|servants_hall)/.test(ev.spot), ev);
  check("household people show up in whoIsAt", whoIsAt(s, whereIs(s, ids[0], at(2, 2))!.spot, at(2, 2)).some((x) => x.id === ids[0]));
}

/* whoIsAt agrees with whereIs */
{
  const ids = [...people.map((r) => r.id), ...Object.keys(s.people).filter((id) => ["owned", "indentured"].includes(s.people[id].status))];
  const bad: string[] = [];
  for (const c of [at(1, 1), at(4, 4), at(6, 0)]) {
    const seen = new Set<string>();
    for (const id of ids) {
      const w = whereIs(s, id, c)!;
      const here = whoIsAt(s, w.spot, c).find((x) => x.id === id);
      if (!here || here.doing !== w.doing) bad.push(`${id} ${JSON.stringify(c)}`);
    }
    // and nobody is listed twice
    let total = 0;
    for (const sp of new Set(ids.map((id) => whereIs(s, id, c)!.spot))) for (const x of whoIsAt(s, sp, c)) { total++; if (seen.has(x.id)) bad.push(`dup ${x.id}`); seen.add(x.id); }
    if (total !== ids.length) bad.push(`total ${total}/${ids.length}`);
  }
  check("whoIsAt agrees with whereIs at three clocks", bad.length === 0, bad.slice(0, 4));
  check("whoIsAt on an empty spot is empty", whoIsAt(s, "nowhere", at(1, 1)).length === 0);
  const t0 = performance.now();
  for (let i = 0; i < 1000; i++) whoIsAt(s, people[i % people.length].work, at(i % 7, i % 6));
  const ms = performance.now() - t0;
  console.log(`       1000 whoIsAt calls on ${people.length} residents: ${ms.toFixed(0)} ms`);
  check("whoIsAt is fast on a full city", ms < 3000, ms);
}

/* dayOf */
{
  const bad: string[] = [];
  for (const r of people.slice(0, 80)) for (const b of [0, 1, 3]) {
    const c = at(2, b);
    const d = dayOf(s, r.id, c);
    const w = whereIs(s, r.id, c)!;
    if (!d.length || d[0].spot !== w.spot || d[0].doing !== w.doing || d[0].clock.block !== b) bad.push(`${r.id} start`);
    if (d.some((x) => x.clock.day !== 2 || x.clock.week !== 5)) bad.push(`${r.id} left the day`);
    for (let i = 1; i < d.length; i++) {
      if (d[i].spot === d[i - 1].spot) bad.push(`${r.id} repeat`);
      const last = whereIs(s, r.id, d[i].clock)!;
      if (last.spot !== d[i].spot) bad.push(`${r.id} wrong`);
    }
    const end = d[d.length - 1];
    if (end.spot !== (whereIs(s, r.id, at(2, 5))!.spot)) bad.push(`${r.id} ends elsewhere`);
  }
  check("dayOf starts where whereIs says and ends the same day", bad.length === 0, bad.slice(0, 4));
  const changes = people.slice(0, 80).filter((r) => dayOf(s, r.id, at(2, 1)).length > 2).length;
  check("a working day has several stops for some", changes > 5, changes);
}
