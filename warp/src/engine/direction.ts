import { eventPreferences } from "./pursuits";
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
import { lockedUp } from "./whereabouts";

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
    out.lines.push({ text: `It's over, and you can feel the difference walking the concourse. Whatever was moving under the arcology (${short(d.text)}) has been stamped flat, and the people who were part of it have either gone very quiet or gone altogether, and nobody's in any hurry to be the one who brings it up again.`, tone: "good", weight: 12 });
    return out;
  }

  // Came true.
  if (!d.came_true && d.reach >= 100) {
    d.came_true = s.arcology.week;
    d.stage = 5;
    s.canon.push(trueLine(s, d));
    out.lines.push({
      text: hidden
        ? `It comes up all at once, and it turns out it was everywhere the whole time: ${short(d.text)}. You fought it, so it did its growing in all the places you weren't looking, and now that it's out in the light there's honestly nowhere left that it isn't.`
        : `It's just how things are here now, ${short(d.text)}, and if you asked around, you'd have a hard time finding anyone who remembers it being any other way, or who'd admit to it if they did.`,
      tone: "warning", weight: 14,
    });
    return out;
  }
  // Fought back from true.
  if (d.came_true && d.reach < 85) {
    d.came_true = undefined;
    s.canon = s.canon.filter((c) => c !== trueLine(s, d));
    out.lines.push({ text: `It isn't the whole truth of the place any more, because you've shoved it back hard enough that people noticed, and the ones who went along with it are watching you now, a bit nervously, to see what you're going to do about them.`, tone: "good", weight: 11 });
  }

  const st = stageOf(d);
  if (st > d.stage && st < 5) {
    out.lines.push({ text: stageLine(st, hidden), tone: "warning", weight: 9 });
  } else if (st < d.stage && before > d.reach) {
    out.lines.push({ text: `Whatever was spreading through the arcology has lost some ground this week, though you'd be kidding yourself if you thought it was gone.`, tone: "good", weight: 7 });
  }
  d.stage = st;
  return out;
}

function stageLine(st: number, hidden: boolean): string {
  if (hidden) return [
    "",
    "Something you can't quite put a name to keeps turning up around the edges of your week, and whenever you're in the room, nobody seems to want to talk about it.",
    "Conversations have a way of stopping when you walk in lately, and whatever it is they stop talking about, there are more of them in on it than there were.",
    "You keep finding the traces of it after the fact, which tells you that whatever you stamped on didn't actually die; it just went and did its business wherever you happen not to be.",
    "It's very nearly everywhere now, and very nearly everyone has got quite good at keeping it out of your sight.",
  ][st];
  return [
    "",
    "Little things around the arcology have started to rhyme with each other, in a way that's easy to shrug off if you want to.",
    "It's spreading, and these days anyone who bothers to look can see it plainly enough.",
    "It's out in the open over most of the arcology now, and people have more or less stopped pretending otherwise.",
    "It's very nearly the whole truth of the place, and the bits that hold out against it are starting to look like the odd ones.",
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
  return `You spend ¤${cost.toLocaleString()} on raids and informants and keeping the watch busy, and it loses ground for it, though what's left of it only goes further down where you can't see it.`;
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
  return `You put your own name against it, out loud and in public, and it costs you ${cost} reputation to do it, but people listen, and it loses ground.`;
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
  return `You put ¤${cost.toLocaleString()} behind it, and people can tell perfectly well that you approve, so it spreads faster and stops bothering to hide from you.`;
}

/* ── what every writer is told ────────────────────────────────────────────────────────────── */

export type DirectionWhere = "scene" | "event" | "story" | "city" | "beat";

const STAGE_TELL = [
  "It hasn't really happened yet, so all you're doing is laying a first brick, and only where a chance comes up on its own: a coincidence that passes without remark, a look between two people that goes on a beat too long, something somebody says that won't make sense until much later, a person turning up somewhere they've no business being. It stays unnamed and unexplained, and most of the time it simply isn't in the scene at all, which is exactly how it should be this early.",
  "It's an undercurrent now, the kind of thing you'd only notice if you were already looking for it. Small things keep coming back and starting to rhyme with each other, the same sign in two places, the same gaps, people being a little bit off in the same particular way, a few of them acting like they know something the others don't, and none of it is confirmed and all of it could be explained away by someone who wanted to.",
  "It's spreading, and anyone who cares to look can see it. Some of what happens now happens because of it, and some of the people in the owner's life are part of it already or are being drawn in, and they behave strangely because of it, but it still moves through ordinary life rather than announcing itself, and anybody asked about it could still deny it with a straight face.",
  "It's out in the open across most of the arcology. Most of what happens and most of the stories running have it in them somewhere, people act on it without bothering to hide it, it's got into the owner's own household, and the city has rearranged itself around it in ways people have already started to take for granted.",
  "It's very nearly the whole truth of the place. Every person, every storyline and the city itself have its colour on them, and the things that still hold out against it are the exceptions, and they get noticed, and people talk about them.",
  "It has come completely true, and it's simply how the world is now, as settled and unremarkable as the weather, so everything that happens here happens inside it.",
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
  const piece = where === "scene" ? "scene" : where === "story" ? "chapter" : where === "city" ? "piece" : "event";
  const lines = [
    `## WHERE THE WORLD IS GOING (this is the author's own direction for the story, meant for you and nobody in it, so nobody ever quotes it, calls it a direction, or stands up and explains it in a speech)`,
    `Slowly, and more or less on its own, the world of this game is drifting toward this: "${d.text}"`,
    `As for where it's got to: ${STAGE_TELL[st]}`,
    hidden ? `The owner has fought it, and so it's gone underground, which doesn't mean it's stopped; it carries on growing, only now it does its growing out of the owner's sight. Nobody does it in front of them, people deny it to their face or go a bit quiet when they walk in, and when the owner learns about it at all, it's secondhand, or because they've stumbled on what was left behind afterwards. Show only the sort of thing a sharp-eyed person might catch.` : "",
    careful ? `It's wary around the owner, and the people who are part of it keep their cards close unless they're quite sure of them.` : "",
    d.lean > 0.3 && !hidden ? `The owner has been going along with it, and people have noticed, so they're bolder with it when the owner's around, and it's reaching further into everything than it otherwise would.` : "",
    d.signs.length ? `Here's what's already shown of it, so build on these rather than repeating them:\n${d.signs.slice(-6).map((x) => `· week ${x.week}: ${x.text}`).join("\n")}` : "",
    where === "beat" ? "" : carry
      ? `This ${piece} ought to carry a trace of it, sized to where it's got to: ${st <= 1 ? "a small, natural detail and nothing more than that" : st === 2 ? "something somebody does or says because of it" : "it can be part of what this is actually about"}. Whatever it is has to grow out of the people and the place, as though it would have happened anyway.`
      : `Leave it out of this one, unless the owner brings it up themselves; not everything has to be about it, and it'll feel more real for being absent sometimes.`,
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
  const how = st === 0 ? "Nobody's really talking about it yet; at most, somebody mentions an odd little detail without having any idea what it belongs to."
    : hidden ? "People only talk about it sideways, in jokes and hints and posts that get deleted an hour later, and never anywhere the owner might be reading."
    : st <= 2 ? "Some people have noticed, and they talk about it half-sure of themselves, some of them excited by it and some of them uneasy."
    : "People talk about it openly, the way they talk about anything else that's just part of life here.";
  return `The world here is drifting toward this, "${d.text}", and it's got about as far as ${stageName(d).toLowerCase()}, which means that ${how.charAt(0).toLowerCase()}${how.slice(1)}${d.signs.length ? ` What's shown of it so far: ${d.signs.slice(-3).map((x) => x.text).join(" | ")}` : ""}`;
}

/** For a writer whose choices are tagged: how each choice should say which way it leans. */
export function leanAsk(s: SaveState): string {
  if (!directionLive(s)) return "";
  return `One more thing on each choice or option you write: give it a "toward", which is 1 if taking it goes along with WHERE THE WORLD IS GOING or feeds it, -1 if it fights it or drags it into the light, and 0 if it's got nothing to do with it either way. And if this event lets something of it show, add a "sign" at the top level as well, a sentence saying what it showed, so the next thing written can pick it up; if it doesn't, just leave "sign" out.`;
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
  return `WORLD DIRECTION. The world is drifting toward this: "${d.text}". Add a "direction" to the JSON saying how the OWNER's own words and actions this turn treated it, from -2 to 2: -2 if they fought it hard (punished it, ordered it stopped, dragged it into the open), -1 if they pushed back on it, refused it or plainly didn't like it, 0 if they never touched it, 1 if they went along with it or let it happen, and 2 if they embraced it, joined in or helped it spread. Only score what the owner did, never what anybody else did. If the prose let something of it show, add a "direction_sign" too, a sentence saying what it was; if neither applies, leave both out.`;
}

/* ── its own event, every few weeks ───────────────────────────────────────────────────────── */

const BEAT_SYSTEM = `You write one event for Free Cities, an adult text game about owning an arcology where slavery is legal and nobody thinks twice about it. The author has been quietly steering this world toward something (WHERE THE WORLD IS GOING), and this event is one more step down that road, about as big a step as the stage it's at allows and no bigger. It has to grow out of these particular people and this particular city, as though it would have happened anyway, and it should pick up from whatever has already shown of it, and it ends right at the point where the owner has to decide what they're going to do about it.

Early on, it's small and easy to explain away, something noticed, somebody acting a bit oddly, a thing turning up where it shouldn't. Later on it gets bigger and more brazen. And if the owner has been fighting it and driven it underground, then the owner only ever sees what's left behind, or hears about it from somebody else after the fact.

If SOMEONE OF YOURS is given, she can be in it, as part of it or someone being drawn in, a witness or a target, or she can be left out of it entirely; only use her if she genuinely fits. Don't invent anyone with a name; strangers stay strangers.

Output ONE strict JSON object and nothing else:
{"title":"2-5 words","situation":"one or two paragraphs, present tense, second person","with_her":true,"options":[{"label":"what you do, 2-8 words","note":"a few plain words for the player, never the effect's description","effect":"one id from the list","value":"optional","toward":1}],"sign":"a sentence saying what this event established about it, so the next one can pick it up"}

Give three or four options, and among them at least one that goes along with it ("toward":1), at least one that fights it ("toward":-1), and one that simply leaves it be ("toward":0, effect "nothing").`;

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
  const pool = Object.values(s.people).filter((p) => (p.status === "owned" || p.status === "indentured") && p.age >= 18 && !hasPending(s, p.id) && !(p.health.recovery_weeks > 0) && !lockedUp(p));
  const her: Person | undefined = pool.length ? pool[hash(`beat:${s.arcology.week}:${d.text}`) % pool.length] : undefined;
  const res = await call({ narration: true, tag: "direction",
    system: `${BEAT_SYSTEM}\n\n${HOUSE_STYLE}`,
    user: [
      snap,
      directionBrief(s, "beat"),
      cityPicture(s),
      aroundBrief(s),
      her ? `## SOMEONE OF YOURS (id ${her.id})\n${dossier(s, her)}` : "",
      her && eventPreferences(s,her,[d.text]),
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
