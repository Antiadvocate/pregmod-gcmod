/**
 * WHERE THE WORLD IS GOING — one direction, given to the narrator, that the world drifts toward.
 *
 * You write a sentence ("every woman in the arcology belongs to a cult sworn to kill the men") and
 * the game does not make it so. It makes it start. Early on the narrator only lays a block where a
 * chance comes up on its own: a look between two women, a symbol scratched on a stairwell rail,
 * something a slave says that makes sense only later. Week by week it gathers, the way a thing in a
 * city would: an undercurrent, then something people can see if they look, then something in the
 * open, then simply how the place is. Every model-written thing reads it: the scenes, the moments,
 * the household's wants and goings-on, the events rewritten each week, the long stories, the feed,
 * the city's week, and an event of its own every few weeks that is a step down that road.
 *
 * ── THE NUMBERS ─────────────────────────────────────────────────────────────────────────────
 *
 *   reach   0 … 100   how true it is. 100 is "it came true", written into canon.
 *   cover   0 … 100   how hidden it is from the owner. High cover: it grows out of sight.
 *   lean   −1 … +1    how the owner has been treating it, a running average of their reactions.
 *
 * ── HOW THE OWNER MOVES IT ──────────────────────────────────────────────────────────────────
 *
 * Every scene's bookkeeper scores what the owner did to it (−2 fought it hard … +2 embraced it), and
 * every generated choice is tagged with which way it leans, so answering an event moves it too.
 *
 *   Going along with it: it grows faster, it comes into the open, and it spreads into every
 *   storyline, until the narrative is fully true.
 *   Pushing back: it goes under. It still grows, slower, but out of sight: people deny it to the
 *   owner's face, it happens in rooms they aren't in, they find the traces afterwards. If it reaches
 *   100 like that, it surfaces all at once.
 *   Overturning it takes will (pushback week after week builds resolve) and power (reputation,
 *   security, standing, money), or spending money and name on it directly from the Story screen.
 *   Drive reach back to nothing after it had taken hold and it is put down for good.
 */
import type { PendingEvent, Person, SaveState } from "./types";
import { call, parseJson } from "../llm";
import { modelsAvailable } from "../config";
import { clamp } from "./psyche";
import { hash } from "./rng";
import { DYNAMIC_EFFECTS, effectList, dossier } from "./dynamic";
import { cityPicture, aroundBrief } from "./snapshot";
import { HOUSE_STYLE } from "./prompts";
import { PLAIN_RULES } from "./style";
import { coarsen, REGISTER_TAIL } from "./register";
import { isBanned } from "./bans";
import { hasPending } from "./pending";

export interface WorldDirection {
  /** What the player asked for, in their words. */
  text: string;
  /** The week it was set. */
  set: number;
  reach: number;
  cover: number;
  lean: number;
  /** Reactions gathered since the last week ended; the week turns them into lean. */
  pending: number;
  /** Consecutive weeks of real pushback. Will, as a number. */
  resolve: number;
  /** The highest reach it ever had, so "put down" means it had taken hold first. */
  peak: number;
  /** The last stage the week report announced. */
  stage: number;
  /** What the owner did about it, newest last. */
  log: { week: number; n: number; why: string }[];
  /** What has already shown of it in the story, so the next thing builds on the last. */
  signs: { week: number; text: string }[];
  /** When its next event of its own is due. */
  next_beat?: number;
  /** The week of the last direct action from the Story screen. */
  acted?: number;
  came_true?: number;
  put_down?: number;
}

export const STAGES = [
  { at: 0, name: "Seeds", note: "Nothing anyone could point to. A coincidence here, a look there." },
  { at: 15, name: "Undercurrent", note: "Small things recur and start to rhyme. Nothing is confirmed." },
  { at: 35, name: "Spreading", note: "It's there for anyone who looks. Some of what happens happens because of it." },
  { at: 60, name: "In the open", note: "Most of what happens is touched by it, and people act on it openly." },
  { at: 85, name: "Nearly everything", note: "It is most of the truth of the place. What resists it is the exception." },
] as const;

export function directionOf(s: SaveState): WorldDirection | null {
  const d = s.direction;
  if (!d || !d.text) return null;
  d.log ??= []; d.signs ??= []; d.pending ??= 0; d.resolve ??= 0; d.peak ??= d.reach ?? 0; d.stage ??= 0;
  return d;
}

/** Whether it is still in play: set, and not put down. */
export const directionLive = (s: SaveState) => { const d = directionOf(s); return !!d && !d.put_down; };

export function stageOf(d: WorldDirection): number {
  if (d.came_true) return 5;
  let i = 0;
  for (let k = 0; k < STAGES.length; k++) if (d.reach >= STAGES[k].at) i = k;
  return i;
}

export function stageName(d: WorldDirection): string {
  if (d.put_down) return "Put down";
  const i = stageOf(d);
  return i === 5 ? "Come true" : STAGES[i].name;
}

/** Set (or replace) the direction. Starts from nothing, and starts a little hidden. */
export function setDirection(s: SaveState, text: string): WorldDirection | null {
  const t = text.replace(/\s+/g, " ").trim().slice(0, 600);
  if (!t) return null;
  clearDirection(s);
  s.direction = { text: t, set: s.arcology.week, reach: 0, cover: 35, lean: 0, pending: 0, resolve: 0, peak: 0, stage: 0, log: [], signs: [], next_beat: s.arcology.week + 2 };
  return s.direction;
}

/** Take it away, and with it the canon line it wrote if it came true. */
export function clearDirection(s: SaveState): void {
  const d = directionOf(s);
  if (d) s.canon = s.canon.filter((c) => c !== trueLine(s, d));
  s.direction = undefined;
}

const trueLine = (s: SaveState, d: WorldDirection) => `In ${s.arcology.name} it is simply true now: ${d.text.replace(/[.!]+$/, "")}.`;

/** The owner did something about it. n is −2 (fought it hard) … +2 (embraced it). */
export function reactToDirection(s: SaveState, n: number, why = ""): void {
  const d = directionOf(s);
  if (!d || d.put_down || !Number.isFinite(n) || !n) return;
  const v = clamp(Math.round(n * 2) / 2, -2, 2);
  d.pending = clamp(d.pending + v, -8, 8);
  d.log.push({ week: s.arcology.week, n: v, why: why.replace(/\s+/g, " ").trim().slice(0, 160) });
  if (d.log.length > 30) d.log.splice(0, d.log.length - 30);
}

/** Something the story showed of it, kept so the next thing builds on it. */
export function noteSign(s: SaveState, text: string | undefined): void {
  const d = directionOf(s);
  const t = String(text ?? "").replace(/\s+/g, " ").trim().slice(0, 220);
  if (!d || d.put_down || t.length < 12) return;
  if (d.signs.some((x) => x.text === t)) return;
  d.signs.push({ week: s.arcology.week, text: t });
  if (d.signs.length > 14) d.signs.splice(0, d.signs.length - 14);
}

/** How much the owner can actually do about it: name, force, standing and money. 0.3 … 1.6. */
export function powerOf(s: SaveState): number {
  const a = s.arcology;
  return clamp(0.35 + (a.rep / 20000) * 0.6 + (a.security / 100) * 0.35 + ((a.public_standing ?? 0) / 10) * 0.15 + (Math.max(0, Math.min(a.cash, 500000)) / 500000) * 0.25, 0.3, 1.6);
}

/* ── the week ─────────────────────────────────────────────────────────────────────────────── */

export interface DirectionWeek { lines: { text: string; tone: "good" | "bad" | "neutral" | "warning"; weight: number }[] }

export function tickDirection(s: SaveState): DirectionWeek {
  const out: DirectionWeek = { lines: [] };
  const d = directionOf(s);
  if (!d || d.put_down) return out;
  const r = clamp(d.pending, -8, 8);
  d.pending = 0;
  // A running average: about the last month of what you did.
  d.lean = clamp(d.lean * 0.75 + clamp(r / 2.5, -1, 1) * 0.25, -1, 1);
  // Will: pushing back week after week counts for more than one big shove.
  d.resolve = r <= -2 ? d.resolve + 1 : r >= 0 ? Math.max(0, d.resolve - 1) : d.resolve;

  // It spreads faster once it has a hold. Welcomed, it runs; fought, it slows to under half, and
  // never stops on its own.
  const momentum = 0.6 + 0.8 * (d.reach / 100);
  const grow = d.came_true ? 0 : 1.8 * momentum * (d.lean >= 0 ? 1 + 2 * d.lean : 1 + 0.55 * d.lean);
  const pw = powerOf(s);
  const push = r < 0 ? -r * 0.9 * pw * (1 + Math.min(d.resolve, 8) * 0.12) * (d.came_true ? 0.35 : 1) : 0;
  const before = d.reach;
  d.reach = clamp(d.reach + grow - push, 0, 100);
  d.peak = Math.max(d.peak, d.reach);

  // Fought, it goes under; welcomed, it comes out. The bigger it is, the less of it can hide.
  const ceiling = 100 - Math.max(0, d.reach - 60) * 1.5;
  if (d.lean < -0.05) d.cover += -d.lean * 18;
  else if (d.lean > 0.05) d.cover -= d.lean * 14;
  else d.cover += (35 - d.cover) * 0.1;
  d.cover = clamp(d.cover, 0, ceiling);

  const hidden = d.cover >= 55;

  // Put down: driven back to nothing after it had taken hold.
  if (d.reach <= 0 && d.peak >= 12) {
    d.put_down = s.arcology.week;
    s.canon.push(`What was growing in ${s.arcology.name} (${d.text.replace(/[.!]+$/, "")}) was put down by its owner, and it is over.`);
    out.lines.push({ text: `It's over. Whatever was moving under the arcology (${short(d.text)}) has been stamped out, and the people who were part of it have gone quiet or gone.`, tone: "good", weight: 12 });
    return out;
  }

  // Came true.
  if (!d.came_true && d.reach >= 100) {
    d.came_true = s.arcology.week;
    d.stage = 5;
    s.canon.push(trueLine(s, d));
    out.lines.push({
      text: hidden
        ? `It surfaces all at once, and it was everywhere: ${short(d.text)}. You fought it, so it grew where you weren't looking, and now there's nowhere it isn't.`
        : `It's simply how things are now: ${short(d.text)}. Nobody remembers it being otherwise.`,
      tone: "warning", weight: 14,
    });
    return out;
  }
  // Fought back from true.
  if (d.came_true && d.reach < 85) {
    d.came_true = undefined;
    s.canon = s.canon.filter((c) => c !== trueLine(s, d));
    out.lines.push({ text: `It isn't the whole truth of the place any more. You've pushed it back, and people who went along with it are looking at you to see what comes next.`, tone: "good", weight: 11 });
  }

  const st = stageOf(d);
  if (st > d.stage && st < 5) {
    out.lines.push({ text: stageLine(st, hidden), tone: "warning", weight: 9 });
  } else if (st < d.stage && before > d.reach) {
    out.lines.push({ text: `What was spreading through the arcology has lost ground this week. It isn't gone.`, tone: "good", weight: 7 });
  }
  d.stage = st;
  return out;
}

function stageLine(st: number, hidden: boolean): string {
  if (hidden) return [
    "",
    "Something you can't put a name to keeps turning up at the edges of your week. Nobody will talk about it when you're in the room.",
    "People go quiet when you come in. Whatever it is, more of them are in on it than were.",
    "You keep finding the traces after the fact. Whatever you stamped on didn't die. It went where you aren't.",
    "It's almost everywhere now, and nearly everyone is careful to keep it from you.",
  ][st];
  return [
    "",
    "Small things in the arcology have started to rhyme with each other.",
    "It's spreading. Anyone who looks can see it now.",
    "It's out in the open over most of the arcology.",
    "It's nearly the whole truth of the place.",
  ][st];
}

const short = (t: string) => (t.length > 120 ? `${t.slice(0, 117)}...` : t).replace(/[.!]+$/, "");

/* ── what the owner can do from the Story screen ──────────────────────────────────────────── */

export const ACT_COOLDOWN = 2;

export function crackdownCost(d: WorldDirection): number { return Math.round(4000 + d.reach * 450); }
export function nameCost(d: WorldDirection): number { return Math.round(150 + d.reach * 12); }

/** Money, spent on stamping it out: the watch, informants, raids. */
export function crackDown(s: SaveState): string {
  const d = directionOf(s);
  if (!d || d.put_down) return "";
  if (d.acted !== undefined && s.arcology.week - d.acted < ACT_COOLDOWN) return "You moved against it too recently. Give it a week.";
  const cost = crackdownCost(d);
  if (s.arcology.cash < cost) return `It would take ¤${cost.toLocaleString()} you don't have.`;
  s.arcology.cash -= cost;
  const pw = powerOf(s);
  d.reach = clamp(d.reach - (6 + 10 * pw), 0, 100);
  d.cover = clamp(d.cover + 25, 0, 100);
  d.lean = clamp(d.lean - 0.3, -1, 1);
  d.resolve += 1;
  d.acted = s.arcology.week;
  d.log.push({ week: s.arcology.week, n: -2, why: `a crackdown, ¤${cost.toLocaleString()}` });
  return `¤${cost.toLocaleString()} on raids, informants and the watch. It loses ground, and what's left of it goes further under.`;
}

/** Your name, spent on it: you say in public that it ends, and people believe you. */
export function speakAgainst(s: SaveState): string {
  const d = directionOf(s);
  if (!d || d.put_down) return "";
  if (d.acted !== undefined && s.arcology.week - d.acted < ACT_COOLDOWN) return "You moved against it too recently. Give it a week.";
  const cost = nameCost(d);
  if (s.arcology.rep < cost) return `Your name doesn't carry that far (it would cost ${cost} reputation).`;
  s.arcology.rep -= cost;
  const pw = powerOf(s);
  d.reach = clamp(d.reach - (4 + 8 * pw), 0, 100);
  d.cover = clamp(d.cover + 15, 0, 100);
  d.lean = clamp(d.lean - 0.25, -1, 1);
  d.resolve += 1;
  d.acted = s.arcology.week;
  d.log.push({ week: s.arcology.week, n: -2, why: `you spoke against it in public (−${cost} reputation)` });
  return `You put your name against it, in public. It costs you ${cost} reputation, and it loses ground.`;
}

/** Money behind it: you fund it, house it, let it be seen that you approve. */
export function backIt(s: SaveState): string {
  const d = directionOf(s);
  if (!d || d.put_down || d.came_true) return "";
  if (d.acted !== undefined && s.arcology.week - d.acted < ACT_COOLDOWN) return "You moved on it too recently. Give it a week.";
  const cost = Math.round(crackdownCost(d) * 0.6);
  if (s.arcology.cash < cost) return `It would take ¤${cost.toLocaleString()} you don't have.`;
  s.arcology.cash -= cost;
  d.reach = clamp(d.reach + 8, 0, 100);
  d.cover = clamp(d.cover - 20, 0, 100);
  d.lean = clamp(d.lean + 0.35, -1, 1);
  d.resolve = 0;
  d.acted = s.arcology.week;
  d.log.push({ week: s.arcology.week, n: 2, why: `you put ¤${cost.toLocaleString()} behind it` });
  return `¤${cost.toLocaleString()} behind it, and people can tell you approve. It spreads, and it stops hiding from you.`;
}

/* ── what every writer is told ────────────────────────────────────────────────────────────── */

export type DirectionWhere = "scene" | "event" | "story" | "city" | "beat";

const STAGE_TELL = [
  "It hasn't happened yet. Lay a first block only where a chance comes up naturally: a coincidence, a look between two people, a remark that makes sense only later, someone somewhere they wouldn't be expected. Nobody names it and nobody explains it. Most of the time, leave it out.",
  "It's an undercurrent. Small things recur and start to rhyme: the same sign, the same absences, people acting a little off in the same way, a few who seem to know something the others don't. Nothing is confirmed, and anything seen can be explained away.",
  "It's spreading. Anyone who looks can see it. Some of what happens happens because of it, and some of the people in the owner's life are part of it or being drawn in, and act strangely because of it. It still moves through ordinary life rather than announcing itself, and it's still deniable.",
  "It's in the open over most of the arcology. Most events and storylines are touched by it. People act on it openly, it has reached the household, and the city has arranged itself around it in ways people take for granted.",
  "It's nearly the whole truth of the place. Every person, every storyline and the city itself are coloured by it. What resists it is the exception, and is noticed.",
  "It has come fully true. It's how the world is now, an established fact, and everything here lives inside it.",
];

/** How likely any one scene or event is to carry it, by stage. Hidden, it touches as often but shows less. */
const TOUCH = [0.12, 0.3, 0.5, 0.75, 0.92, 1];

/** Whether this particular piece of writing should carry it. Stable for the same key in the same turn. */
export function touches(s: SaveState, key: string): boolean {
  const d = directionOf(s);
  if (!d || d.put_down) return false;
  const p = TOUCH[stageOf(d)] * (d.lean > 0.3 ? 1.15 : 1);
  return hash(`dir:${key}:${s.arcology.week}:${s.turn}`) / 4294967296 < p;
}

/**
 * The section every model-written thing gets. Empty when there's no direction. `key` decides,
 * stably, whether this one piece should carry it at all; "beat" always does.
 */
export function directionBrief(s: SaveState, where: DirectionWhere, key: string = where): string {
  const d = directionOf(s);
  if (!d || d.put_down) return "";
  const st = stageOf(d);
  const hidden = !d.came_true && d.cover >= 55;
  const careful = !d.came_true && d.cover >= 30 && !hidden;
  const carry = where === "beat" || touches(s, `${where}:${key}`);
  const lines = [
    `## WHERE THE WORLD IS GOING (the author's direction for this story. Never quote it, never call it a direction, and never have anyone sum it up in a speech.)`,
    `The world of this game is moving, slowly and on its own, toward this: "${d.text}"`,
    `Where it stands now: ${STAGE_TELL[st]}`,
    hidden ? `The owner has fought it, so it has gone under. It keeps growing, but out of the owner's sight: nobody does it in front of them, people deny it to their face or go quiet when they walk in, and the owner hears of it secondhand or finds the traces afterwards. Show only what an attentive person would catch.` : "",
    careful ? `It's careful around the owner. People in it don't show their hand to them unless they're sure of them.` : "",
    d.lean > 0.3 && !hidden ? `The owner has been going along with it, so people are bolder with it around them and it reaches further into everything.` : "",
    d.signs.length ? `What has already shown of it (build on these, and don't repeat them):\n${d.signs.slice(-6).map((x) => `· week ${x.week}: ${x.text}`).join("\n")}` : "",
    where === "beat" ? "" : carry
      ? `This ${where === "scene" ? "scene" : where === "story" ? "chapter" : where === "city" ? "piece" : "event"} should carry a trace of it, sized to where it stands now: ${st <= 1 ? "a small, natural detail, nothing more" : st === 2 ? "something someone does or says because of it" : "it can be part of what this is about"}. It has to come out of the people and the place, as if it would have happened anyway.`
      : `Leave it out of this one unless the owner brings it up. Not everything is about it.`,
  ];
  return lines.filter(Boolean).join("\n");
}

/** For the feed: one source a post can draw on, when this batch's turn comes up. The city talks
 *  about it the way a city would at this stage: not at all, then in whispers, then openly. */
export function directionSource(s: SaveState): string {
  const d = directionOf(s);
  if (!d || d.put_down || !touches(s, `feed:${Math.floor(Date.now() / 600000)}`)) return "";
  const st = stageOf(d);
  const hidden = !d.came_true && d.cover >= 55;
  const how = st === 0 ? "Nobody is talking about it yet. At most, an odd detail someone mentions without knowing what it is."
    : hidden ? "People talk about it only sideways, in jokes, hints and deleted posts, and never where the owner might see."
    : st <= 2 ? "Some people have noticed and talk about it, half-sure, some excited and some uneasy."
    : "People talk about it openly, as part of ordinary life.";
  return `The world here is moving toward this: "${d.text}". It's at the stage of ${stageName(d).toLowerCase()}. ${how}${d.signs.length ? ` What has shown of it: ${d.signs.slice(-3).map((x) => x.text).join(" | ")}` : ""}`;
}

/** For a writer whose choices are tagged: how each choice should say which way it leans. */
export function leanAsk(s: SaveState): string {
  if (!directionLive(s)) return "";
  return `On every choice/option you write, add "toward": 1 if taking it goes along with or feeds WHERE THE WORLD IS GOING, -1 if it fights or exposes it, 0 if it has nothing to do with it. If this event shows something of it, also add a top-level "sign": one short sentence of what it showed, for continuity. Otherwise leave "sign" out.`;
}

/** The tags off a writer's options, keyed by the option ids the game gave them. */
export function leansFrom(raw: { toward?: unknown }[], ids: string[]): Record<string, number> | undefined {
  const out: Record<string, number> = {};
  raw.forEach((o, i) => {
    const n = Math.round(Number(o?.toward));
    if (ids[i] && Number.isFinite(n) && n) out[ids[i]] = clamp(n, -1, 1);
  });
  return Object.keys(out).length ? out : undefined;
}

/** An answered event, whichever way it leaned. */
export function answeredLean(s: SaveState, e: PendingEvent, optionId: string): void {
  const n = e.leans?.[optionId];
  if (!n) return;
  const label = [...e.options, ...(e.extra ?? [])].find((o) => o.id === optionId)?.label ?? "";
  reactToDirection(s, n, `${e.written?.title ? `${e.written.title}: ` : ""}${label}`);
}

/** For the bookkeeper: score what the owner did to it this turn. Empty when there's no direction. */
export function directionBookLine(s: SaveState): string {
  const d = directionOf(s);
  if (!d || d.put_down) return "";
  return `WORLD DIRECTION. The world is moving toward this: "${d.text}". Add to the JSON "direction": a number from -2 to 2 for how the OWNER's own words and actions this turn treated it: -2 fought it hard (punished it, ordered it ended, exposed it), -1 resisted, refused or disapproved of it, 0 didn't touch it, 1 went along with it or allowed it, 2 embraced, joined or spread it. Score only what the owner did, never what others did. If the prose showed something of it, add "direction_sign": one short sentence saying what. Otherwise omit both.`;
}

/* ── its own event, every few weeks ───────────────────────────────────────────────────────── */

const BEAT_SYSTEM = `You write one event for Free Cities, an adult text game about owning an arcology where slavery is legal and ordinary. The author is steering this world toward something (WHERE THE WORLD IS GOING), and this event is one step down that road, the size the stage says and no bigger. It has to come out of these people and this city, as if it would have happened anyway, and it builds on what has already shown of it. It ends where the owner has to decide what to do.

At an early stage it's small and deniable: something noticed, someone acting oddly, a thing found. Later it's bigger and more open. If the owner has driven it under, the owner sees only the traces, or hears of it from someone else, after the fact.

If SOMEONE OF YOURS is given, she can be in it (part of it, drawn in, a witness, a target) or not; use her only if it fits. Don't invent named people; strangers stay unnamed.

Output ONE strict JSON object and nothing else:
{"title":"2-5 words","situation":"one or two short paragraphs, present tense, second person","with_her":true,"options":[{"label":"what you do, 2-8 words","note":"a few plain words for the player, never the effect's description","effect":"one id from the list","value":"optional","toward":1}],"sign":"one sentence: what this event established about it, for continuity"}

Give three or four options: at least one that goes along with it ("toward":1), at least one that fights it ("toward":-1), and one that leaves it alone ("toward":0, effect "nothing").`;

/** When the next one is due: every five or six weeks at first, every two when it's everywhere. */
function beatGap(d: WorldDirection): number {
  return Math.max(2, Math.round(6 - d.reach / 20 + (d.lean < -0.3 ? 1 : 0)));
}

export function beatDue(s: SaveState): boolean {
  const d = directionOf(s);
  if (!d || d.put_down) return false;
  return s.arcology.week >= (d.next_beat ?? 0) && !s.events.some((e) => e.id.startsWith("dir-") && s.arcology.week - e.week <= 1);
}

export async function writeBeat(s: SaveState, snap = ""): Promise<PendingEvent | null> {
  const d = directionOf(s);
  if (!d || d.put_down || !modelsAvailable()) return null;
  d.next_beat = s.arcology.week + beatGap(d);
  const pool = Object.values(s.people).filter((p) => (p.status === "owned" || p.status === "indentured") && p.age >= 18 && !hasPending(s, p.id) && !(p.health.recovery_weeks > 0));
  const her: Person | undefined = pool.length ? pool[hash(`beat:${s.arcology.week}:${d.text}`) % pool.length] : undefined;
  const res = await call({ narration: true, tag: "direction",
    system: `${BEAT_SYSTEM}\n\n${HOUSE_STYLE}`,
    user: [
      snap,
      directionBrief(s, "beat"),
      cityPicture(s),
      aroundBrief(s),
      her ? `## SOMEONE OF YOURS (id ${her.id})\n${dossier(s, her)}` : "",
      `## EFFECT IDS YOU MAY USE\n${effectList()}`,
      PLAIN_RULES,
      REGISTER_TAIL,
    ].filter(Boolean).join("\n\n"),
    model: s.models.narrator_model,
    fallback: s.models.fallback_model,
    json: true,
    maxTokens: 900,
    temperature: 0.95,
  });
  if (!res.ok) return null;
  const out = parseJson<{ title?: string; situation?: string; with_her?: boolean; options?: { label?: string; note?: string; effect?: string; value?: string | number; toward?: number }[]; sign?: string }>(coarsen(res.text));
  if (!out?.situation || !Array.isArray(out.options)) return null;
  if (isBanned(s, `${out.title ?? ""} ${out.situation}`)) return null;
  const kept = out.options.filter((o) => o?.label && o.effect && DYNAMIC_EFFECTS[String(o.effect)]).slice(0, 4);
  if (kept.length < 2) return null;
  const options = kept.map((o, i) => ({ id: `d${i}:${o.effect}:${o.value ?? ""}`, label: String(o.label).slice(0, 70), note: o.note ? String(o.note).slice(0, 90) : undefined }));
  noteSign(s, out.sign);
  const withHer = her && out.with_her !== false && out.situation.includes(her.name.split(" ")[0]);
  return {
    id: `dir-${s.arcology.week}`,
    kind: "dynamic",
    person: withHer ? her!.id : undefined,
    seed: String(out.situation).slice(0, 1800),
    options,
    week: s.arcology.week,
    severity: stageOf(d) >= 3 ? "major" : "notable",
    written: { model: res.model, title: out.title ? String(out.title).slice(0, 60) : undefined },
    leans: leansFrom(kept, options.map((o) => o.id)),
  };
}
