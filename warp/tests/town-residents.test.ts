/**
 * THE TOWN'S RESIDENTS — named people derived from the seed and the districts.
 * What these protect: the same city always has the same people, raising a level only adds people,
 * nobody is under eighteen, everyone has a real home, job place and haunt, ties are mutual, and
 * what has happened to a resident is only stored once something has.
 */
import { check } from "./harness.ts";
import { newGame } from "../src/engine/state.ts";
import { cityOf } from "../src/engine/city.ts";
import { DISTRICTS } from "../src/data/districts.ts";
import { spotById } from "../src/engine/town/spots.ts";
import {
  residentsOf, residentById, residentsIn, livingAt, folkOf, folkPeek, around, tiesOf, addTie, cutTie, nameOf, note,
} from "../src/engine/town/residents.ts";

const fresh = () => newGame({ seed: "town", starting_slaves: 4 } as never);
const words = (t: string) => t.trim().split(/\s+/).length;

function build(level: (i: number) => number) {
  const s = fresh();
  const c = cityOf(s);
  const kinds = DISTRICTS.map((d) => d.kind).filter((k) => k !== "spire");
  c.districts.forEach((d, i) => { if (d.id !== "d-core") { d.kind = kinds[i % kinds.length]; d.level = level(i); d.owner = "you"; } });
  return s;
}

/* a new game */
{
  const s = fresh();
  const list = residentsOf(s);
  const expect = cityOf(s).districts.filter((d) => d.kind !== "vacant").reduce((n, d) => n + (d.kind === "spire" ? 6 : 4 + 2 * Math.max(1, d.level)), 0);
  check("a new game has 4 + 2 x level people per built district", list.length === Math.min(260, expect) && list.length > 0, [list.length, expect]);
  console.log("       new game residents:", list.length);
}

/* a built city */
const full = build((i) => 1 + (i % 4));
{
  const list = residentsOf(full);
  const c = cityOf(full);
  const bad: string[] = [];
  for (const d of c.districts) {
    if (d.kind === "vacant") continue;
    const want = d.kind === "spire" ? 6 : 4 + 2 * Math.max(1, d.level);
    const got = residentsIn(full, d.id).length;
    if (got !== want) bad.push(`${d.id} ${got}/${want}`);
  }
  check("count matches 4 + 2 x level per district (spire 6)", bad.length === 0 && list.length <= 260, bad.slice(0, 4));
  console.log("       full city residents:", list.length);
  check("ids are unique", new Set(list.map((r) => r.id)).size === list.length);
  const again = residentsOf(full);
  check("ids and people are stable across calls", again === list || JSON.stringify(again) === JSON.stringify(list));
  const twin = build((i) => 1 + (i % 4));
  check("the same city on a fresh save gives the same people", JSON.stringify(residentsOf(twin)) === JSON.stringify(list));
  check("everyone is 18 or older", list.every((r) => r.age >= 18 && r.age <= 70), list.filter((r) => r.age < 18).length);
  const spots: string[] = [];
  for (const r of list) for (const k of ["home", "work", "haunt"] as const) if (!spotById(full, r[k])) spots.push(`${r.id}.${k}=${r[k]}`);
  check("every home, work and haunt is a real spot", spots.length === 0, spots.slice(0, 4));
  check("work is a venue in their own district, or their street", list.every((r) => {
    const sp = spotById(full, r.work)!;
    return sp.district === r.id.slice(2, r.id.lastIndexOf("-")) && sp.kind !== "room";
  }));
  check("the spire's people never live in a tower room", list.every((r) => spotById(full, r.home)!.kind !== "room"));
  check("nobody in the town is a slave, and a good share are women", (() => {
    const w = list.filter((r) => r.sex === "woman").length / list.length;
    return list.every((r) => r.status === "citizen") && w > 0.4 && w < 0.7;
  })());
  check("nobody works as a guard, clerk or official", !list.some((r) => /\b(?:guard|sentry|sergeant|corporal|constable|records clerk|customs|turnkey|usher|watchman|checks papers|stamps)\b/.test(r.job)), list.filter((r) => /guard|sentry|sergeant|constable|customs/.test(r.job)).map((r) => r.job));
  check("names, jobs and looks are filled in plain words", list.every((r) => r.name.includes(" ") && r.job.length > 5 && !/[;{}]/.test(r.job + r.look) && words(r.look) >= 6 && words(r.look) <= 12), list.filter((r) => words(r.look) < 6 || words(r.look) > 12).slice(0, 3).map((r) => r.look));
  check("temper, nosy and honest are 0-1", list.every((r) => [r.temper, r.nosy, r.honest].every((x) => x >= 0 && x <= 1)));
  check("home venues house people", livingAt(full, list[0].home).some((r) => r.id === list[0].id));
  check("residentById finds them", residentById(full, list[3].id) === list[3] && residentById(full, "nope") === undefined);
}

/* the cap */
{
  const s = build(() => 6);
  const list = residentsOf(s);
  check("the city is capped at 260", list.length === 260, list.length);
  check("the cap trims the highest numbers first", (() => { const top = Math.max(...list.map((r) => Number(r.id.slice(r.id.lastIndexOf("-") + 1)))); return top < 15 && list.some((r) => r.id.endsWith("-10")) && !list.some((r) => r.id.endsWith("-15")); })());
  const lower = build(() => 4);
  check("under the cap nobody is trimmed", residentsOf(lower).length === cityOf(lower).districts.filter((d) => d.kind !== "vacant").reduce((n, d) => n + (d.kind === "spire" ? 6 : 4 + 2 * Math.max(1, d.level)), 0) || residentsOf(lower).length === 260);
}

/* raising a level only appends */
{
  const s = fresh();
  const c = cityOf(s);
  const d = c.districts.find((x) => x.ring === 2 && x.slot === 0)!;
  d.kind = "residential"; d.level = 1; d.owner = "you";
  const before = residentsIn(s, d.id).map((r) => JSON.stringify(r));
  d.level = 4;
  const after = residentsIn(s, d.id);
  check("raising a level appends residents", after.length === before.length + 6, [before.length, after.length]);
  check("raising a level keeps earlier residents identical", before.every((j, i) => JSON.stringify(after[i]) === j));
  const k = fresh(); const kd = cityOf(k).districts.find((x) => x.ring === 2 && x.slot === 1)!;
  kd.kind = "pleasure"; kd.level = 1; kd.owner = "you";
  const b2 = residentsIn(k, kd.id).map((r) => JSON.stringify(r));
  kd.level = 3;
  const a2 = residentsIn(k, kd.id);
  check("same for a district with no homes of its own", b2.every((j, i) => JSON.stringify(a2[i]) === j));
}

/* ties */
{
  const list = residentsOf(full);
  const bad: string[] = [];
  let n = 0;
  for (const r of list) for (const t of tiesOf(full, r.id)) {
    n++;
    const back = tiesOf(full, t.to).find((x) => x.to === r.id);
    if (!back || back.kind !== t.kind) bad.push(`${r.id}->${t.to} ${t.kind}`);
  }
  check("ties are symmetric with matching kinds", bad.length === 0 && n > 100, [bad.slice(0, 3), n]);
  const kinds = new Set(list.flatMap((r) => tiesOf(full, r.id).map((t) => t.kind)));
  check("born ties cover kin or spouse, workmate, neighbour, rival and owes", ["workmate", "neighbour", "rival", "owes"].every((k) => kinds.has(k as never)) && (kinds.has("spouse") || kinds.has("kin")), [...kinds]);
  const some = list.map((r) => tiesOf(full, r.id).filter((t) => t.kind === "rival").length).reduce((a, b) => a + b, 0);
  check("rivals are about one resident in six", some > list.length / 14 && some < list.length / 2, some);
}

/* folk */
{
  const s = fresh();
  const r = residentsOf(s)[0];
  check("folkPeek does not create", folkPeek(s, r.id) === undefined && !s.town?.folk[r.id]);
  const f = folkOf(s, r.id);
  check("folkOf creates", folkPeek(s, r.id) === f && s.town!.folk[r.id] === f);
  check("around is true for a resident", around(s, r.id));
  f.fate = "left";
  check("around is false once fate is set", !around(s, r.id));
  check("around is false for a stranger", !around(s, "nobody"));
}

/* ties from events */
{
  const s = fresh();
  const [a, b, c] = residentsOf(s);
  const born = tiesOf(s, a.id).length;
  addTie(s, a.id, c.id, "lover");
  check("addTie shows up on both sides", tiesOf(s, a.id).some((t) => t.to === c.id && t.kind === "lover") && tiesOf(s, c.id).some((t) => t.to === a.id && t.kind === "lover"));
  cutTie(s, a.id, c.id);
  check("cutTie removes it from both sides", !tiesOf(s, a.id).some((t) => t.to === c.id) && !tiesOf(s, c.id).some((t) => t.to === a.id));
  const other = tiesOf(s, a.id)[0];
  if (other) {
    cutTie(s, a.id, other.to);
    check("cutTie removes a born tie from both sides", !tiesOf(s, a.id).some((t) => t.to === other.to) && !tiesOf(s, other.to).some((t) => t.to === a.id));
    addTie(s, a.id, other.to, "friend");
    check("addTie after cutTie brings it back", tiesOf(s, a.id).filter((t) => t.to === other.to).length === 1 && tiesOf(s, a.id).find((t) => t.to === other.to)!.kind === "friend");
  }
  check("ties of an unknown id are empty", tiesOf(s, "nobody").length === 0 && born >= 0 && b.id !== a.id);
}

/* names and notes */
{
  const s = fresh();
  const r = residentsOf(s)[0];
  const pid = Object.keys(s.people)[0];
  check("nameOf: resident", nameOf(s, r.id) === r.name);
  check("nameOf: household person", nameOf(s, pid) === s.people[pid].name);
  check("nameOf: you", nameOf(s, "you") === "you");
  for (let i = 0; i < 9; i++) note(s, r.id, `fact ${i}`);
  const n = folkPeek(s, r.id)!.notes!;
  check("note keeps the newest six", n.length === 6 && n[0] === "fact 3" && n[5] === "fact 8", n);
}
