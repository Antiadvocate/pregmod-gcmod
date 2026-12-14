/**
 * DREAD — what killing people does to the city, counted.
 *
 * An order to kill used to be recorded as one line of canon and one name on a file. Told to kill
 * everyone on the docks, the game wrote the shooting, filed "the dockers" as a person who had died,
 * and changed nothing: the same number of people lived in the city, nobody was afraid, nobody left,
 * and the next week a man from the docks was sitting on the owner's slave's desk giving her cheek.
 *
 * Now a killing is counted. A group that is killed comes off the population, off the town's named
 * residents where they lived, and off the city's prosperity (they were its labour); the districts
 * they came from are marked; and the whole city carries a number, dread, for how afraid it is of
 * the owner right now. Dread fades over months. While it stands, a weak city draws fewer people and some slip
 * away (a strong one keeps them coming), crime falls because nobody dares, and every scene and weekly event is told what was done
 * and how people behave because of it, which is: carefully, at a distance, and not at all like
 * people who might put a hand on what belongs to the owner.
 *
 * This is not a morality meter. Nobody rises up because of it. It is the owner's violence having
 * the effect violence has, in a world that is worse outside: a city with the wealth, safety and
 * guns to be worth the risk keeps drawing people, and its fear shows as how they behave.
 */
import type { SaveState } from "./types";
import type { DistrictKind } from "../data/districts";
import { cityOf } from "./city";
import { citizensOf } from "./citizens";
import { clamp } from "./psyche";
import { record, nudge, townOf } from "./town/ledger";
import { residentsOf, folkOf, folkPeek } from "./town/residents";
import { spotsIn } from "./town/spots";
import { clockOf } from "./town/schedule";

export interface DreadMark { week: number; text: string; dead: number; where?: string }
export interface Dread { level: number; marks: DreadMark[] }

export function dreadOf(s: SaveState): Dread {
  return (s.dread ??= { level: 0, marks: [] });
}

/** Words in an order that say which part of the city it fell on. */
const WHERE: [RegExp, DistrictKind[], string][] = [
  [/\bdock|\bport\b|stevedore|longshore|harbou?r|wharf|quay/i, ["docks"], "the docks"],
  [/factor|foundr|\bmill|\bworks\b|industr|labou?rer|maintenance|crew/i, ["industrial", "power"], "the works"],
  [/market|shop|trader|merchant|vendor|stall/i, ["commercial", "exchange"], "the markets"],
  [/guard|patrol|soldier|militia|barrack|officer/i, ["barracks", "wall"], "the barracks"],
  [/student|professor|universit|academ/i, ["university", "academy"], "the university"],
  [/priest|temple|congregation|worship/i, ["temple"], "the temple"],
  [/tenant|resident|block|famil|neighbou?r|housing/i, ["residential"], "the housing blocks"],
  [/arrival|newcomer|immigrant|refugee|queue/i, ["residential", "civic"], "the arrivals"],
];
const GROUP = /^(the|all|every|everyone|everybody|anyone|those|his|her|their)\b|\b(crowd|mob|gang|crew|family|families|workers|men|women|people|citizens|dockers|arrivals|guards)\b/i;
const WHOLE = /\b(everyone|everybody|every (man|one|person|last)|all of them|the (whole|entire)|whole (city|arcology)|entire (city|arcology|dock|district))\b/i;
const CITYWIDE = /\b(whole|entire|every\w*)\b[^.]{0,30}\b(city|arcology)\b|\bthe city\b/i;

/** Is this name a group rather than one person? */
export function isGroup(name: string): boolean {
  return GROUP.test(name.trim()) && !/^[A-Z][a-z]+ [A-Z]/.test(name.trim());
}

/**
 * A killing, exile or jailing ordered or done by the owner has happened. Counts it. `name` is who
 * (one person's name, or a group as the scene called it), `how` is the sentence that says what was
 * done. Returns lines for the screen.
 */
export function violenceDone(s: SaveState, o: { name: string; how: string; fate: string; public: boolean; said?: string }): string[] {
  const d = dreadOf(s);
  const week = s.arcology.week;
  const out: string[] = [];
  const text = `${o.name} ${o.how} ${o.said ?? ""}`;
  const lethal = o.fate === "dead";
  if (!isGroup(o.name)) {
    // One person. It frightens people when they saw it or will hear of it, and more when he's dead.
    if (!o.public) return out;
    d.level = clamp(d.level + (lethal ? 8 : 3), 0, 100);
    d.marks.push({ week, text: o.how.replace(/\s+/g, " ").trim().slice(0, 200), dead: lethal ? 1 : 0 });
    d.marks = d.marks.slice(-8);
    townMark(s, o.how, [], lethal ? 8 : 5);
    return out;
  }

  // A group. Work out where it fell and how many it was.
  const city = cityOf(s);
  const built = city.districts.filter((x) => x.kind !== "vacant");
  const hit = WHERE.find(([re]) => re.test(text));
  const everywhere = CITYWIDE.test(text) && !hit;
  const kinds = hit?.[1] ?? [];
  let struck = everywhere ? built : built.filter((x) => (kinds as string[]).includes(x.kind));
  // A scene can name a part of the city the owner never built (the narrator's docks in a city with
  // no docks). The people killed there still worked somewhere: the city's labour, wherever it is.
  if (hit && !struck.length) struck = built.filter((x) => ["industrial", "power", "docks", "commercial"].includes(x.kind)).slice(0, 2);
  const whole = WHOLE.test(text) || everywhere;
  const c = citizensOf(s);
  const pop = c.poor + c.middle + c.rich;
  // The share of the city that worked or lived there. A group the scene made up, in a part of the
  // city that isn't built, was still people: a gang of them, out of the poor.
  const share = struck.length ? struck.length / Math.max(1, built.length) : 0.03;
  // "Everyone in the city" means everyone: a few hide and live, nearly all don't.
  const n = everywhere && whole ? Math.round(pop * 0.97) : Math.round(clamp(pop * share * (whole ? 0.8 : 0.15), whole ? 20 : 4, pop * 0.4));
  let leftToTake = lethal || o.fate === "exiled" ? n : 0;
  const taken = leftToTake;
  for (const k of ["poor", "middle", "rich"] as const) {
    const t = Math.min(c[k], k === "rich" && !everywhere ? 0 : leftToTake);
    c[k] -= t; leftToTake -= t;
  }
  s.arcology.population = c.poor + c.middle + c.rich;
  if (taken) out.push(`${taken.toLocaleString()} people are ${lethal ? "dead" : "gone from the city"}`);

  // The named residents who lived there.
  const struckIds = new Set(struck.map((x) => x.id));
  const fallen: string[] = [];
  if (taken) for (const r of residentsOf(s)) {
    const district = r.id.replace(/^r-/, "").replace(/-\d+$/, "");
    if (!struckIds.has(district) || folkPeek(s, r.id)?.fate) continue;
    // Not quite all of them: somebody was off shift, somebody ran.
    const spared = !whole || (hashOf(`${r.id}:${week}`) % 10 === 0 && !everywhere);
    if (spared) continue;
    const f = folkOf(s, r.id);
    f.fate = lethal ? "dead" : "left";
    f.fate_week = week;
    fallen.push(r.id);
  }

  // The place itself: nobody to work it, and it shows.
  for (const x of struck) x.condition = clamp(x.condition - (whole ? 35 : 12), 5, 100);
  if (taken && pop > 0) s.arcology.prosperity = clamp(s.arcology.prosperity - (taken / pop) * 80, 5, 200);
  if (struck.length && whole) out.push(`${hit?.[2] ?? "the city"} ${struck.length === 1 && hit ? "stands" : "stand"} empty, and what was made or moved there isn't being`.replace("the city stand", "half the city stands"));

  const gain = 22 + (taken / Math.max(1, pop)) * 160 + (o.public ? 8 : 0);
  d.level = clamp(d.level + gain, 0, 100);
  d.marks.push({ week, text: o.how.replace(/\s+/g, " ").trim().slice(0, 200), dead: lethal ? taken : 0, where: hit?.[2] ?? (everywhere ? "the whole city" : undefined) });
  d.marks = d.marks.slice(-8);
  out.push("the whole city is afraid of you");

  // On the town's ledger, known to everyone, and felt in every spot of the districts it fell on.
  const ev = townMark(s, taken ? `${taken.toLocaleString()} people ${lethal ? "were killed" : "were driven out"} on the owner's order${hit ? ` at ${hit[2]}` : ""}: ${o.how.replace(/\s+/g, " ").trim().slice(0, 160)}` : o.how, struck.map((x) => x.id), 10);
  if (ev) for (const r of residentsOf(s)) if (!folkPeek(s, r.id)?.fate && !ev.heard.includes(r.id) && !ev.seen.includes(r.id)) ev.heard.push(r.id);
  for (const x of struck) for (const sp of spotsIn(s, x.id)) nudge(s, sp.id, { fear: 45, cheer: -30, unrest: -10 });
  return out;
}

function hashOf(t: string): number { let h = 7; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0; return h; }

function townMark(s: SaveState, text: string, districts: string[], weight: number) {
  const t = townOf(s);
  const clock = clockOf(s);
  const spot = districts[0] ?? t.at;
  if (!spot) return undefined;
  const sentence = text.replace(/\s+/g, " ").trim();
  return record(s, { week: clock.week, day: clock.day, block: clock.block, spot, kind: "player", who: ["you"], text: /[.!?]$/.test(sentence) ? sentence : `${sentence}.`, weight });
}

/** Weekly. Dread fades, and while it stands it thins the city and quiets it. Returns how arrivals
 *  and departures should be bent this week, and a reason to show for it. */
export function tickDread(s: SaveState): { arrive: number; leave: number; reason: string } {
  const d = dreadOf(s);
  const lvl = d.level;
  if (lvl < 1) { d.level = 0; return { arrive: 1, leave: 0, reason: "" }; }
  // Nobody starts anything in a city this frightened.
  s.arcology.crime = clamp(s.arcology.crime - lvl * 0.06, 0, 100);
  d.level = lvl * 0.9;
  const last = d.marks.at(-1);
  // The world outside is worse. A city that is rich, safe and well defended keeps drawing people
  // however many its owner has killed: they come, and they mind themselves. Only a city with less
  // to offer loses people to fear.
  const a = s.arcology;
  const holds = clamp((a.security / 100) * 0.4 + clamp(a.prosperity / 120, 0, 1) * 0.4 + clamp(a.rep / 2500, 0, 0.2), 0, 1);
  const after = last?.where ? ` after ${last.where}` : "";
  const reason = lvl < 20 ? "" : holds >= 0.7
    ? `people are afraid of you${after}, and they keep their heads down, but there's nowhere safer or richer for them to go, so they still come`
    : `people are afraid of you${after}, and some have slipped away while fewer come`;
  return {
    arrive: clamp(1 - (lvl / 70) * (1 - holds), 0.1, 1),
    leave: lvl >= 20 ? (lvl / 100) * 0.08 * (1 - holds) : 0,
    reason,
  };
}

const ago = (now: number, w: number) => (now - w <= 0 ? "this week" : now - w === 1 ? "last week" : `${now - w} weeks ago`);

/** For every prompt: what the owner did and how people are because of it. Empty when the city isn't afraid. */
export function dreadLine(s: SaveState): string {
  const d = s.dread;
  if (!d || d.level < 12) return "";
  const now = s.arcology.week;
  const marks = d.marks.filter((m) => now - m.week <= 12).slice(-3).map((m) => `· ${ago(now, m.week)}: ${m.text}${m.dead > 1 ? ` (${m.dead.toLocaleString()} dead)` : ""}`).join("\n");
  const how = d.level >= 45
    ? "Everyone in the arcology knows this and it is the first thing on their minds whenever the owner, or anything that belongs to the owner, is near them, so nobody touches, crowds, teases, questions or complains to one of the owner's slaves, people get out of the way and keep their eyes down and their voices low, and anyone who has to speak to the owner does it briefly and carefully and agrees with what they're told. The places it happened are short of people and quieter than they were, and the dead stay dead and are not replaced by somebody else doing the same thing. The few who aren't frightened are the ones with nothing left to lose, and they don't come to the owner's face with it: they leave the city, or they work in secret."
    : "People in the arcology know about this and are careful because of it, which shows as people keeping a polite distance from the owner's slaves and the owner's business, thinking before they speak to the owner, and letting a grievance go rather than be the one who raised it.";
  return `WHAT THE OWNER HAS DONE TO PEOPLE LATELY, AND HOW THE CITY IS BECAUSE OF IT:\n${marks}\n${how}`;
}

/** For the weekly events: what kind of thing can still happen around one of the owner's women. */
export function dreadFact(s: SaveState, name: string): string {
  const d = s.dread;
  if (!d || d.level < 25) return "";
  return `Because of what the owner did, nobody lays a hand on ${name} or speaks out of turn to her, and whatever happens around her happens at arm's length: a room going quiet when she comes in, people doing what she asks too quickly, things left for her that she didn't ask for, someone begging her to put in a word with the owner, someone who used to talk to her now crossing the concourse to avoid her.`;
}
