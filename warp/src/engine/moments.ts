import { currentPace, historyWindow, nextPace, paceCue, perceived, recentDialogue } from "./conversation";
import { isAlone } from "./alone";
import { dialogueIssue, floorFor, instruction, readExchange, SPEAKER } from "./speaking";
import { answerProposal, eventPreferences, actionPreferences, personalFloor, motiveKey, interactionBeat, directBoundary, signalPursuit } from "./pursuits";
import { forcesBrief } from "./arms";
import { DIALOGUE } from "./dialogue";
import { conversationCard } from "./prompts";
import { directionLine, requestedDirection, reversed, type Direction } from "./partnerRoles";
import { recordContact } from "./acquaintance";
/**
 * MOMENTS — a reaction that doesn't end on one line.
 *
 * Anything a slave does in answer to you — after an event, a household situation, a request, a
 * follow-up in bed, a question — can open a moment. With a model configured, the narrator writes
 * the response and may offer choices; your reply (picked or typed) continues it,
 * and the bookkeeper records what changed. A moment you walk away from stays open on her page and
 * on the Penthouse, and picks up where it left off, however many weeks later. Only you end one; the
 * game says when it thinks a scene has wound down, and leaves the call to you. An ended one can be
 * picked back up. With no model, the written game answers in her voice and still offers you the next
 * thing to say.
 */
import { freshDelivery, staleDelivery, slopSlips } from "./slop";
import { continuitySlips } from "./continuity";
import { freeAddress, unclearSlips } from "./unclear";
import { inventedSlips, visibleWorld } from "./visible";
import { conversationCheck, practiseFrom } from "./player";
import { coarsen, REGISTER_TAIL } from "./register";
import { cultureBrief } from "./culture";
import { lawsLine } from "./lawlife";
import type { Person, SaveState } from "./types";
import { call, parseJson } from "../llm";
import { modelsAvailable } from "../config";
import { castBrief, facesIn, keyOf, meet, parseCast } from "./faces";
import { settledBrief, weightBrief } from "./fates";
import { ownedBrief } from "./share";
import { CONVERSATION, HOUSE_STYLE, dialogueContext, sceneFrame, currentCast, personCard, BOOKKEEPER_SYSTEM, bookkeeperContext, fearLine } from "./prompts";
import { didntFollow, finishLast } from "./style";
import { worldBrief } from "./world";
import { aroundBrief, citySnap, cityDelta, cityPicture, type CitySnap } from "./snapshot";
import { advanceClock, applySceneDiff, salvage, noteStock, stockLine, type Diff } from "./turn";
import { say } from "./voice";
import { orderMissed } from "./orders";
import { rng } from "./rng";
import { applyTreatment, refresh } from "./obedience";
import { shove } from "./psyche";
import { concludeMoment } from "./deeds";
import { captureInstructions } from "./agreements";
import { captureAllowance } from "./allowance";
import { WALK_OPTIONS, WALK_SYSTEM, walkContext, walkOffline } from "./walk";
import { townBrief } from "./town/brief";
import { liveWhere, whereLine, type Whereabouts } from "./whereabouts";
import { rulesLine } from "./houserules";
import { pairFitLine } from "./fit";
import { planFilter, takePlan } from "./agenda";
import { directionBrief } from "./direction";
import type { TackKind } from "./tack";

export interface MomentLine { direction?: Direction; role: "you" | "scene"; text: string; /** Facts the prose still broke after a rewrite (engine/continuity). */ slips?: string[]; disputed?: boolean; week?: number; /** Its picture, from a local sampler (engine/paint). */ image?: string }

export interface Moment {
  preferenceStep?: number;
  preferenceTurn?: number;
  id: string;
  person?: string;
  /** Other slaves in the scene with her. */
  others?: string[];
  title: string;
  source: string;
  week: number;
  updated: number;
  /** How long the chronicle was when this scene last moved, so what happened elsewhere since, even
   *  in the same week, is told to it when it's picked up again. */
  chron?: number;
  /** The city when this scene last moved, so picking it up again is told exactly what changed. */
  city?: CitySnap;
  /** The city picture has been given once; the scene doesn't need it every turn. */
  pictured?: boolean;
  /** Turns in a row that changed nothing. */
  flat?: number;
  /** Why it ended, when it did. */
  ended?: string;
  /** Why the game thinks it has wound down (it's settled, it stopped going anywhere). Only a hint:
   *  the scene stays open until you end it. */
  winding?: string;
  /** How far her last reply came out from her speech numbers, for the next one. See engine/speech. */
  drift?: string;
  /** What each woman in it was last after, by id, from the plan the narrator writes first. See engine/agenda. */
  agenda?: Record<string, string>;
  agendaKey?: string;
  pace?: import("./conversation").Pace;
  privateAim?: {key:string; text:string};
  arrivalLocation?: string;
  /** How each woman in it played her last reply, by id, so she doesn't play two the same way running. See engine/tack. */
  tack?: Record<string, TackKind>;
  /** Picked back up after it ended: where the next ending starts reading from, so what the first
   *  ending already counted isn't counted twice. */
  from?: number;
  /** What it left behind each earlier time it ended. */
  past?: string[];
  log: MomentLine[];
  options: string[];
  /** Still open: it can be picked up later. */
  open: boolean;
  /** The deed it left behind, once it ended. */
  concluded?: string;
  /** The first beat is a one-liner that hasn't been written out yet. */
  unexpanded?: boolean;
  /** A walk through the city: which place. See engine/walk. */
  walk?: string;
  /** The town spot a walk is standing in, and the resident it's with (engine/town/brief). */
  spot?: string;
  with?: string;
  /** The log length when she last made a move on him by herself (engine/houserules urge), so it isn't every line. */
  urged?: number;
  /** How many lines at the top came from the game rather than the model: the situation, what you
   *  chose, what came of it. They are already on screen when it's played in place under an event. */
  seeded?: number;
  queuedReply?: string;
  /** Somebody already walked in on this one (engine/alive): once a scene is enough. */
  walked?: boolean;
  /** The log length when she last misheard you, so it's never twice running. */
  misread_at?: number;
  /** Where it happens: where you found her and what she was doing, or that you sent for her. See engine/whereabouts. */
  where?: Whereabouts & { summoned?: boolean };
}

export const MOMENT_SYSTEM = DIALOGUE + `
A request happens only as far as HOW SHE TAKES ORDERS allows. THE PLAYER HAS TO BE ABLE TO FOLLOW IT. Give the context for news before reacting to it. Nobody has to speak just because they're present.
When there's nothing to add after an exchange, return only OPTIONS: QUIET. Otherwise write only the response after any requested private plan. Only for a genuine decision, optionally append OPTIONS: on its own line followed by possible player replies starting with "- ".`;

/** A scene with nobody of yours in it: a citizen, a trader, an official, a stranger. */
export const CITY_SCENE_SYSTEM = `You continue a scene in Free Cities, an adult text game about owning an arcology where slavery is legal. The player owns the arcology. This scene isn't with one of the player's slaves. It's with whoever the situation is about, such as citizens, traders, officials, rivals, visitors or strangers.

${HOUSE_STYLE}

What you're writing is whatever happens next in answer to the player's last line, and if the last thing in the scene is only a short summary of something that just happened, write that moment out properly first. The people in it get names if they haven't got any, and voices of their own, and they know perfectly well who the player is and act on it, going by what the ARCOLOGY section says about the city, its laws and what people know the player has done; GUIDELINES FOR SCENES AND DIALOGUE, below, says how long to write and how they talk. The player's reply happens exactly as they put it, so if they do something, write it happening and then how people take it. The owner is written the way WHO THE OWNER IS describes them, in their own manner and their own words rather than as some stock cold slave-owner, and from the outside, so whatever they feel inside stays theirs. Everyone treats the owner the way their place really allows, which is under THE POWER BETWEEN YOU on each card, and that means an owned slave keeps her opinions to herself and only talks back or tells the owner off if her card says she's openly defiant.

The scene is still going at the end of your reply, so stop at a point where the player can answer, which is once an order they gave has been carried out rather than somewhere partway through it. Each turn of the game is a week, so whatever the cards list as past (between you, what she remembers, what you have done) happened in earlier weeks and is over and done with; it shapes how people behave now, but this scene is its own, set wherever the scene so far puts it, rather than a carrying-on of some earlier scene or a drift back to wherever that one happened.

${CONVERSATION}

Then, on its own line, write OPTIONS: and under it exactly four lines, each starting with "- ". They give four clearly different things the player could say or do next, in the player's voice, under twelve words each, and of the four, one is generous, one is hard, one turns the moment to the player's own gain or pleasure, and one ends it or moves on to something else.`;

/* ── what she's been saying too much ─────────────────────────────────────────────────────────
 * A model given a character with habits uses every habit in every reply, and the next reply copies
 * the last. Telling it "not so often" does little; telling it what she has actually said, how many
 * times, in the last few scenes, does a lot. Counted over this scene and her last few, and named in
 * the prompt for this one reply. */

/** Gestures and turns models repeat until they're a tic of their own. */
const STOCK_BEATS = ["hand over her mouth", "hands over her mouth", "presses her lips", "checks your face", "checking your face", "catches herself", "clears her throat", "on her fingers", "her thumb", "ears go pink", "red to the ears", "dimple", "may i say", "may i ask", "if it pleases you", "okay, okay", "honestly", "i mean", "you know"];

const STOP = new Set(("a an the and or but to of in on at for with is it it's i i'm you you're your me my she her he his we us they them this that so as be was are am were " +
  "not no yes do did don't just like have has had want wants going go get got can will would could should tell told say said know think see look " +
  "one all what when how there here now then if up out about too very more some any again still back down over off into from by been thought whole make made thank thanks please").split(" "));

/** Two- and three-word phrases said over and over in the quoted speech: a pet name, a stock line. */
function repeatedPhrases(text: string): string[] {
  const said = [...text.matchAll(/["“]([^"”]{3,400})["”]/g)].map((x) => x[1].toLowerCase());
  const count = new Map<string, number>();
  for (const line of said) {
    const w = line.replace(/[^a-zà-ÿ' -]+/g, " ").split(/\s+/).filter(Boolean);
    const seen = new Set<string>();
    for (const n of [3, 2]) for (let i = 0; i + n <= w.length; i++) {
      const g = w.slice(i, i + n);
      if (!g.some((x) => !STOP.has(x) && x.length >= 4) || g.includes("master")) continue;
      const k = g.join(" ");
      if (!seen.has(k)) { seen.add(k); count.set(k, (count.get(k) ?? 0) + 1); }
    }
  }
  // "the little thing" and "little thing" are one habit: the fuller phrase is the one to name.
  // A word thrown in on its own over and over: "Bon." "Blyat!" "Okay, okay."
  for (const line of said) for (const x of line.matchAll(/(?:^|[.!?,;—-]\s*)([a-zà-ÿ']{2,14})(?=[.!?,;—-]|$)/g)) {
    const w = x[1];
    if (STOP.has(w) || w === "master" || w === "mistress") continue;
    count.set(w, (count.get(w) ?? 0) + 1);
  }
  const hot = [...count].filter(([, n]) => n >= 4).sort((a, b) => b[0].split(" ").length - a[0].split(" ").length || b[1] - a[1]);
  // Overlaps ("little thing" in "the little thing") are settled by the caller, on the full counts.
  return hot.slice(0, 8).map(([k]) => k);
}

/** Props, gestures and descriptions the writer keeps coming back to from one reply to the next,
 *  "the gold band", "dimples and all", "the bell down". Only the narration counts: what people say
 *  is the plot, and naming it would stop the story. A phrase counts once per reply, and two of the
 *  last three replies is enough to name it. Names are left alone. */
export function propsAgain(replies: string[], names: string[] = [], last = 3): string[] {
  const skip = new Set(names.flatMap((n) => n.toLowerCase().split(/\s+/)));
  const count = new Map<string, number>();
  for (const text of replies.slice(-last)) {
    const told = text.replace(/["“][^"”]*["”]/g, " | ");
    const w = told.toLowerCase().replace(/[^a-zà-ÿ'| ]+/g, " ").split(/\s+/).filter(Boolean);
    const seen = new Set<string>();
    for (const n of [3, 2]) for (let i = 0; i + n <= w.length; i++) {
      const g = w.slice(i, i + n);
      if (g.includes("|")) continue;
      const end = (x: string) => !STOP.has(x) && x.length >= 3 && !skip.has(x.replace(/'s$/, "")) && x !== "master" && x !== "mistress";
      if (!end(g[0]) || !end(g[n - 1])) continue;
      seen.add(g.join(" "));
    }
    for (const k of seen) count.set(k, (count.get(k) ?? 0) + 1);
  }
  const hot = [...count].filter(([, n]) => n >= 2).map(([k]) => k).sort((a, b) => b.split(" ").length - a.split(" ").length);
  // "the small gold band" and "gold band" are one prop: keep the fuller one.
  return hot.filter((k, i) => !hot.some((o, j) => j < i && o.includes(k))).slice(0, 8);
}

/** For any scene, hers or not: what the last few replies have already leaned on. */
export function againLine(s: SaveState, m: Moment, skip: string[] = []): string {
  const names = [s.player.name ?? "", ...(m.person ? [s.people[m.person]?.name ?? ""] : []), ...(m.others ?? []).map((id) => s.people[id]?.name ?? "")];
  const props = propsAgain(m.log.filter((l) => l.role === "scene").map((l) => l.text), names).filter((k) => !skip.some((x) => x.includes(k)));
  return props.length ? `## ALREADY USED IN THIS SCENE\nThese have come up in more than one of the last few replies already, so even where a card mentions them, leave them out of this one and let the scene move on to something new.\n${props.map((k) => `"${k}"`).join(", ")}` : "";
}

/**
 * What the other women of the house have been doing with their hands and feet and eyes in their own
 * scenes lately. A model stages every woman the same way (the same crossed arms, the same shifting
 * of weight, the same glance at the same corner of the desk), and that's most of why they read as
 * extras. Whatever two or more of the others have already done is named, as theirs.
 */
export function theirBusiness(s: SaveState, p: Person, m: Moment): string {
  const week = s.arcology.week;
  const by = new Map<string, string[]>();
  for (const x of momentsOf(s)) {
    if (x === m || !x.person || x.person === p.id || week - x.updated > 3) continue;
    by.set(x.person, [...(by.get(x.person) ?? []), ...x.log.filter((l) => l.role === "scene").slice(-3).map((l) => l.text)].slice(-6));
  }
  if (by.size < 2) return "";
  const names = Object.values(s.people).map((x) => x.name).concat(s.player.name ?? "");
  const shared = propsAgain([...by.values()].map((v) => v.join("\n")), names, by.size);
  return shared.length ? `## WHAT THE OTHER WOMEN DO\nThese all turned up in other women's scenes lately, more than one woman's, so by now they belong to the house in general and to nobody in particular, and what she does with her own hands and her feet and her eyes in this reply is something else, out of her own card and whatever she happens to be in the middle of.\n${shared.map((k) => `"${k}"`).join(", ")}` : "";
}

export function overused(s: SaveState, p: Person, m: Moment): string {
  // Her own scenes: in one she only walked into, most of the talk is someone else's.
  const recent = momentsOf(s).filter((x) => x.person === p.id && x !== m).slice(-3);
  const text = [...recent.flatMap((x) => x.log.filter((l) => l.role === "scene").slice(-4).map((l) => l.text)), ...(m.log.filter((l) => l.role === "scene").map((l) => l.text))].join("\n").toLowerCase();
  if (text.length < 400) return "";
  // Her own habits, by the words quoted in them ("'Bon.', said under her breath" counts "bon").
  const own = (p.persona.voice?.tics ?? []).flatMap((t) => [...t.matchAll(/['‘"“]([^'’"”]{2,24})['’"”]/g)].map((x) => x[1].toLowerCase().replace(/[.!?,]+$/, "")));
  // Counted on the words alone, so "Bon. Fine" and "bon fine" are the same thing.
  const flat = ` ${text.replace(/[^a-zà-ÿ' ]+/g, " ").replace(/\s+/g, " ")} `;
  const count = (w: string) => {
    const k = w.replace(/[^a-zà-ÿ' ]+/g, " ").replace(/\s+/g, " ").trim();
    return k ? flat.split(` ${k}`).length - 1 : 0;
  };
  const norm = (w: string) => w.replace(/[^a-zà-ÿ' ]+/g, " ").replace(/\s+/g, " ").trim();
  const hits = [...new Map([...own, ...STOCK_BEATS, ...repeatedPhrases(text)].map((w) => [norm(w), w])).values()]
    .map((w) => ({ w, n: count(w) }))
    .filter((x) => x.n >= 3)
    .sort((a, b) => b.n - a.n || b.w.length - a.w.length);
  // One habit, named once: "if it pleases" goes when "if it pleases you" is there.
  // (Unless the shorter is said at least twice as often on its own: then it's a habit of its own.)
  const named = hits.filter((x, i) => !hits.some((o, j) => j !== i && o.w.length > x.w.length && norm(o.w).includes(norm(x.w)) && o.n * 2 > x.n)).slice(0, 7);
  return named.length ? `## SHE'S BEEN DOING THESE TOO MUCH LATELY\nLeave every one of them out of this reply.\n${named.map((x) => `"${x.w}" (${x.n} times in her last few scenes)`).join(", ")}` : "";
}

const DEFAULT_OPTIONS = [
  "Ask her what she's thinking",
  "Hold her",
  "Tell her to get on her knees",
  "Send her back to work",
];

export function momentsOf(s: SaveState): Moment[] {
  return (s.moments ??= []);
}

export function openMoments(s: SaveState, personId?: string): Moment[] {
  return momentsOf(s).filter((m) => m.open && (!personId || m.person === personId));
}

/** Start a moment from something that just happened. Returns its id. */
export function openMoment(s: SaveState, o: { person?: string; others?: string[]; title: string; source: string; setup?: string; you?: string; happened: string; where?: Moment["where"]; ready?: boolean }): string {
  const list = momentsOf(s);
  const id = `mo-${s.arcology.week}-${s.turn}-${list.length}`;
  const log: MomentLine[] = [];
  // The situation you were answering, so the scene is played from the event and not just its last line.
  if (o.setup?.trim()) log.push({ role: "scene", text: o.setup.trim() });
  if (o.you) log.push({ role: "you", text: o.you });
  if (o.happened) log.push({ role: "scene", text: o.happened });
  list.push({ id, person: o.person, others: o.others?.filter((x) => x && x !== o.person), title: o.title, source: o.source, week: s.arcology.week, updated: s.arcology.week, chron: (s.chronicle ?? []).length, city: citySnap(s), log, options: DEFAULT_OPTIONS, open: true, unexpanded: !o.ready && modelsAvailable(), seeded: log.length, ...(o.where ? { where: o.where } : {}) });
  // Keep the list from growing without end: drop the oldest finished ones, never one still open.
  if (list.length > 60) {
    const drop = new Set(list.filter((m) => !m.open).slice(0, list.length - 60));
    s.moments = list.filter((m) => !drop.has(m));
  }
  return id;
}

/** Hand off the invitation to a real conversation. Only an unambiguous
 * decision can advance, pause or stop the recurring proposal. */
export function replyToProposal(s:SaveState,eventId:string,typed:string) {
  const e=s.events.find(x=>x.id===eventId);
  const p=e?.person && s.people[e.person];
  const reply=typed.trim();
  if(!e?.proposal || !p || !reply || p.status==="dead" || p.status==="sold")return;
  const line=reply.toLowerCase().replace(/’/g,"'").replace(/[.!]+$/,"").trim();
  const decision=directBoundary(reply) ? "plan:stop" :
    /^(?:not now|maybe later|later|another time|not today)$/.test(line) ? "plan:later" :
    /^(?:yes|yes please|yes, please|i agree|i accept|go ahead|let's do it)$/.test(line) ? "plan:yes" : "";
  if(decision) {
    if(!answerProposal(s,e,decision))return;
  } else {
    // A question or a counteroffer is neither agreement nor a deferral.
    s.events=s.events.filter(x=>x.id!==eventId);
  }
  const id=openMoment(s,{person:p.id,title:e.written?.title || "Your reply",source:"proposal",setup:e.seed,happened:"",ready:true});
  const m=momentsOf(s).find(x=>x.id===id)!;
  m.queuedReply=reply;
  m.options=[];
  return id;
}

/** Add what already happened to a moment without asking the model for anything. */
export function noteMoment(s: SaveState, id: string, lines: MomentLine[]): void {
  const m = momentsOf(s).find((x) => x.id === id);
  if (!m) return;
  m.log.push(...lines.filter((l) => l.text.trim()).map((l) => ({ ...l, week: l.week ?? s.arcology.week })));
  trimLog(m);
  m.updated = s.arcology.week;
  m.unexpanded = false;
}

/** A long scene keeps its last forty lines; where a picked-up scene reads from moves with them. */
function trimLog(m: Moment): void {
  const cut = m.log.length - 40;
  if (cut <= 0) return;
  const head=Math.min(4,m.seeded ?? 0);
  m.log.splice(head,cut);
  if (m.from !== undefined) m.from = Math.max(head, m.from - cut);
}

/** Weekly. A scene still open stays open: the week ending is not you deciding you're done with her.
 *  Only ended ones are let go, three months after they last moved. */
export function ageMoments(s: SaveState): void {
  s.moments = momentsOf(s).filter((m) => m.open || s.arcology.week - m.updated < 12);
}

/** End every open scene where it stands, offline. Returns how many ended. */
export function closeAllMoments(s: SaveState): number {
  let n = 0;
  for (const m of momentsOf(s)) if (m.open) { m.open = false; m.ended ??= "you cleared it"; n++; void concludeMoment(s, m, { offline: true }); }
  return n;
}

/** Scenes that ended, newest first, that can still be picked back up. */
export function endedMoments(s: SaveState, personId?: string): Moment[] {
  return momentsOf(s).filter((m) => !m.open && m.log.length > 1 && (!personId || m.person === personId)).sort((a, b) => b.updated - a.updated);
}

/** Pick an ended scene back up where it stopped. What it already left behind stands; the next time
 *  it ends, only what happened after this is read back. */
export function resumeMoment(s: SaveState, id: string): boolean {
  const m = momentsOf(s).find((x) => x.id === id);
  if (!m) return false;
  if (m.open) return true;
  if (m.concluded) { (m.past ??= []).push(m.concluded); m.concluded = undefined; }
  m.from = m.log.length;
  m.open = true;
  m.ended = undefined;
  m.winding = undefined;
  m.flat = 0;
  m.pace = undefined;
  // Keep the week of the last actual exchange until playMoment computes the gap.
  return true;
}

export function closeMoment(s: SaveState, id: string): void {
  const m = momentsOf(s).find((x) => x.id === id);
  if (m) m.open = false;
}

/** The scene so far, trimmed for the model: how it started and the last few exchanges. A long
 *  scene doesn't resend every line every turn; what happened in the middle is already in her
 *  memory and the deeds. */
function transcript(m: Moment, keep: number): string {
  const head = Math.min(4,m.seeded ?? 0);
  if (m.log.length <= keep+head) return recentDialogue(m.log);
  // The opening is provenance, not an instruction to repeat the opening pose.
  return recentDialogue([...m.log.slice(0,head),{role:"scene",text:"(Earlier exchange omitted. Current facts take priority.)"},...m.log.slice(-keep)]);
}

export function splitOptions(text: string): { prose: string; options: string[] } {
  const at = text.search(/\n\s*OPTIONS\s*:?\s*\n/i);
  if (at < 0) return { prose: text.trim(), options: [] };
  const prose = text.slice(0, at).trim();
  const options = text.slice(at).split("\n").map((l) => l.trim()).filter((l) => /^[-*•\d]/.test(l))
    .map((l) => l.replace(/^[-*•]\s*|^\d+[.)]\s*/, "").replace(/^"|"$/g, "").trim()).filter(Boolean).slice(0, 4);
  return { prose, options };
}

/** One step: your reply (or none, to write out the opening), and what comes back. */
export async function playMoment(
  s: SaveState, id: string, reply: string | null,
  opts?: { onDelta?: (c: string) => void; onReset?: () => void; signal?: AbortSignal },
): Promise<{ ok: boolean; prose: string; error?: string }> {
  const m = momentsOf(s).find((x) => x.id === id);
  if (!m) return { ok: false, prose: "", error: "no such moment" };
  if (m.person && (!s.people[m.person] || ["sold", "dead"].includes(s.people[m.person].status))) {
    return { ok: false, prose: "", error: "This character is no longer available. The earlier conversation is still in the log." };
  }
  // Answering an ended scene is picking it back up.
  if (!m.open) resumeMoment(s, id);
  const p = m.person ? s.people[m.person] : undefined;
  const others = [...new Set(m.others ?? [])].map((id) => s.people[id]).filter((x): x is Person => !!x && x !== p && x.status !== "dead" && x.status !== "sold");
  const inScene = p ? [p, ...others] : others;
  // Capture history before appending the current line. The player gets one turn.
  const prior = transcript(m,historyWindow(s)*2);
  if (reply) reply=perceived(reply) || "(You say nothing.)";
  const last = m.log.findLast((l) => l.role === "you");
  const direction = p && p.age >= 18 && !others.length && m.source !== "walk" && reply
    ? requestedDirection(reply, last && last.week === s.arcology.week ? last.direction : undefined) : undefined;
  const roles = p ? directionLine(s, p, direction) : "";
  if (reply) m.log.push({ role: "you", text: reply, week: s.arcology.week, direction });
  // What you tell her about how to treat you outlasts the scene.
  if (reply && p?.pursuit?.focus && !others.length && directBoundary(reply)) signalPursuit(s,p,"stop");
  if (reply) captureInstructions(s, reply, inScene);
  if (reply && p) captureAllowance(s, reply, inScene);
  const attempt = p && !others.length && reply && m.source!=="walk" && !directBoundary(reply) && !LEAVING.test(reply)
    ? conversationCheck(s,p,reply) : undefined;
  if (reply) practiseFrom(s, reply);
  // A scene left open and picked up weeks later starts from the world as it is now.
  const lastMoved = m.updated ?? m.week;
  m.updated = s.arcology.week;
  m.open = true;

  const walking = m.source === "walk";
  const fallback = () => (walking ? walkOffline(s, m.walk, reply ?? "") : offlineAnswer(s, p, reply ?? ""));
  const fallbackOptions = () => (walking ? WALK_OPTIONS : offlineOptions(p, reply ?? ""));
  if (!modelsAvailable()) {
    const prose = fallback();
    m.log.push({ role: "scene", text: prose, week: s.arcology.week });
    if (p && reply && prose.trim()) recordContact(s, p);
    trimLog(m);
    if (p && reply && !walking) advanceClock(s,5);
    m.pace=p && reply && !walking && !others.length && !LEAVING.test(reply) && !directBoundary(reply)
      ? nextPace(s,p,m.pace,null,undefined,m.arrivalLocation) : undefined;
    m.options = fallbackOptions();
    m.unexpanded = false;
    m.winding = reply && LEAVING.test(reply) ? "you sounded like you were leaving" : undefined;
    return { ok: true, prose };
  }

  // A private scene stays private: nobody walks in and she doesn't mishear on a dice roll. Both used
  // to be thrown in from here to make the house feel alive, and read as the writer losing the plot.
  // Free-form replies do not increment s.turn. Keep one focus for a few exchanges.
  // Once the rolling history fills up its length stops changing.
  if (m.preferenceStep == null) {
    m.preferenceStep = p?.counters.preferenceVisits ?? momentsOf(s).filter(x=>x.person===m.person).length-1;
    if (p && !walking) p.counters.preferenceVisits=m.preferenceStep+1;
  }
  const step = m.preferenceStep + Math.floor(((m.preferenceTurn ?? 0)+1) / 4);
  const lost = didntFollow(reply);
  const personal = !!p && !walking;
  // The opening activity belongs to the old week. Do not replay it as a fresh arrival.
  if (lastMoved < s.arcology.week) {
    m.arrivalLocation=undefined;
    m.where = undefined;
    m.agenda = undefined;
  }
  if (m.where && p) m.where = liveWhere(p, m.where);
  const city = !p && !walking;
  const speakers = personal ? inScene.filter(x => x.body.voice !== 0) : [];
  const card = p && walking ? personCard(s, p, reply ?? m.title, step) : "";
  const bond = (a: Person, b: Person) => { const e = s.edges.find((x) => x.from === a.id && x.to === b.id); return e ? `${a.name} toward ${b.name}: ${e.roles.length ? `${e.roles.join(", ")}; ` : ""}warmth ${Math.round(e.warmth)}` : ""; };
  const solo = personal && p && reply && !direction && !others.length;
  const blocked = !reply || lost || LEAVING.test(reply) || directBoundary(reply);
  const key = solo && p && !blocked && speakers.length===1 ? motiveKey(p) : undefined;
  const previous = key && p && key===m.agendaKey ? m.agenda?.[p.id] : undefined;
  const baseFloor = solo && p && reply ? floorFor(p,reply,blocked ? undefined :
    {persuasion:attempt?.id==="charisma" ? attempt.tier : undefined,alone:isAlone(s),recent:prior,step,pending:!!previous}) : undefined;
  const turnIndex=m.preferenceTurn ?? m.log.filter(l=>l.role==="you").length-1;
  const recentAction=m.log.slice(0,-1).reverse().find(l=>l.role==="you" && l.week===s.arcology.week &&
    !/^(?:continue|go on|keep going)[.! ]*$/i.test(l.text.trim()))?.text ?? "";
  const floor = baseFloor && p && reply && !blocked
    ? personalFloor(s,p,reply,baseFloor,step,!!previous,recentAction) : baseFloor;
  const motives = personal && !floor?.activePreferences && !floor?.correction && (!reply || !blocked) && !direction
    ? inScene.map(x => interactionBeat(s,x,reply ?? "",step)).filter(Boolean) : [];
  const aimKey=floor && !floor.correction && key ? JSON.stringify([key,floor.profile,s.arcology.week]) : undefined;
  const aim=aimKey && m.privateAim?.key===aimKey ? m.privateAim.text : undefined;
  if(personal && !m.arrivalLocation)m.arrivalLocation=m.where && !m.where.summoned ? m.where.name : s.scene.location;
  const user = personal ? [
    sceneFrame(s,m.where && !m.where.summoned ? m.where.name+" ("+m.where.privacy+")" : m.arrivalLocation),
    rulesLine(s),
    !m.pictured && cityPicture(s, { forces: false }),
    lastMoved < s.arcology.week && aroundBrief(s, { since: lastMoved, scene: m.title, publicOnly:true }),
    ...inScene.map(x => conversationCard(s,x,reply ?? m.title,step,prior,inScene.length>1)),
    m.where && whereLine(m.where, m.where.summoned, !!prior.trim()),
    ...others.flatMap(o => [bond(p,o), bond(o,p), pairFitLine(s,p,o)]),
    "## THE SCENE SO FAR (" + m.title + ")\n" + prior,
    lastMoved < s.arcology.week && "The prior exchange was in week " + lastMoved + ". Its activities and circumstances may have changed.",
    changedLine(s,m), fearLine(s,inScene),
    currentCast(s,inScene),
    reply ? "## THE PLAYER'S REPLY\n" + reply : "Open the scene from these circumstances.",
    ...motives,
    m.source==="checkin" && p && turnIndex===0 && !blocked && !floor?.correction &&
      eventPreferences(s,p,[prior,reply ?? ""]),
    !floor?.correction && previous && "Her last private wish (never a fact or promise): "+previous+". Drop it if answered, declined or overtaken by events.",
    floor && instruction(floor,p.name,aim),
    solo && !blocked && !floor?.correction && paceCue(currentPace(s,p,m.pace,m.arrivalLocation)),
    !floor && reply && !direction && "When the player acts, move with them. Skip the rehearsal, closing summary and waiting for a reaction.",
    direction && p && reply && !blocked && !others.length && actionPreferences(s,p,reply,recentAction),
    lost, roles,
    !blocked && !floor?.correction && attempt?.cue,
  ].filter(Boolean).join("\n\n") : [
    // What stays the same from turn to turn goes first, so a provider that caches the front of a
    // prompt keeps it; the people, the scene so far and your reply come after.
    s.world ? `## THE WORLD\n${worldBrief(s)}` : "",
    walking ? "" : lawsLine(s),
    settledBrief(s, 8),
    weightBrief(s),
    ownedBrief(s),
    walking ? walkContext(s, m.walk) : "",
    walking && m.spot ? townBrief(s, m.spot, m.with) : "",
    city ? cityContext(s) : "",
    card ? `## ${walking ? "WITH THE PLAYER" : "THE SLAVE"}\n${card}` : "",
    m.where ? whereLine(m.where, m.where.summoned, !!prior.trim()) : "",
    ...others.map((o) => `## ALSO IN THE SCENE\n${personCard(s, o, reply ?? m.title, step)}`),
    p && others.length ? `## BETWEEN THEM\n${others.flatMap((o) => [bond(p, o), bond(o, p), pairFitLine(s, p, o), pairFitLine(s, o, p)]).filter(Boolean).join("\n")}\nRespect each person's ability to speak and act.` : "",
    castBrief(s, `${m.title}\n${prior}\n${reply ?? ""}`),
    `## THE SCENE SO FAR (${m.title})\n${coarsen(prior)}`,
    lastMoved < s.arcology.week ? aroundBrief(s, { since: lastMoved, scene: m.title }) : elsewhere(s, m),
    changedLine(s, m),
    m.pictured ? "" : cityPicture(s, { forces: false }),
    directionBrief(s, "scene", `moment:${m.id}:${m.log.length}`),
    fearLine(s, inScene),

    lastMoved < s.arcology.week ? `The prior exchange was in week ${lastMoved}. Its activities and circumstances may have ended.` : "",
    currentCast(s, inScene),
    reply ? `## THE PLAYER'S REPLY\n${reply}` : `## WRITE THIS MOMENT OUT IN FULL, then offer the options.`,
    lost,
    stockLine(s),
    REGISTER_TAIL,
    roles,
  ].filter(Boolean).join("\n\n");

  let shown = "";
  // Stream the prose only: the plan at the top and the options list are not for reading as they arrive.
  const plan = planFilter((c) => {
    shown += c;
    if (personal && ("OPTIONS: QUIET".startsWith(shown.trim()) || shown.trim().startsWith("OPTIONS:"))) return;
    if (!/\n\s*(OPTIONS|\**CAST\**\s*:)/i.test(shown)) opts?.onDelta?.(c);
  });
  const ask = async (extra = "") => {
    const result = await call({ narration: true, tag: "moment", sceneContext:personal ? dialogueContext(s,inScene) : undefined, json: !!floor, shortDialogue: !!floor,
    system: floor ? SPEAKER : walking ? WALK_SYSTEM : city ? CITY_SCENE_SYSTEM : MOMENT_SYSTEM, user: extra ? `${user}\n\n${extra}` : user,
    model: s.models.narrator_model, fallback: s.models.fallback_model,
    maxTokens: floor?.tokens ?? (personal ? 900 : 1800), temperature: 0.8, presence: personal ? 0 : 0.3, signal: opts?.signal,
    onDelta: !floor && !direction && opts?.onDelta ? (c) => plan.push(c) : undefined,
    onReset: () => { shown = ""; plan.reset(); opts?.onReset?.(); },
    });
    if (!floor || !result.ok) return { ...result, aim: undefined as string|undefined, pending: undefined as string|undefined };
    const line = readExchange(result.text,floor);
    return { ...result, text: line.quiet ? "OPTIONS: QUIET" : line.prose, aim: line.aim, pending: line.pending };
  };
  // Every fresh generation starts with its own hidden plan, including engine retries.
  const retry = (extra = "") => {
    shown = "";
    plan.reset();
    opts?.onReset?.();
    return ask(extra);
  };
  let res = await ask();
  if (!res.ok) {
    const prose = fallback();
    m.log.push({ role: "scene", text: prose, week: s.arcology.week });
    if (p && reply && prose.trim()) recordContact(s, p);
    trimLog(m);
    m.options = fallbackOptions();
    return { ok: false, prose, error: res.error };
  }
  // Silence is a completed response. No fabricated action, suggestion or stat change.
  if (personal && reply && (floor || prior.trim()) && !direction && !lost && res.text.trim() === "OPTIONS: QUIET") {
    m.city = citySnap(s);
    m.pictured = true;
    m.chron = (s.chronicle ?? []).length;
    m.options = [];
    m.preferenceTurn=turnIndex+1;
    trimLog(m);
    m.pace=undefined;
    m.privateAim=undefined;
    m.winding = "nothing more to add";
    m.unexpanded = false;
    m.agenda = undefined;
    recordContact(s,p);
    return { ok: true, prose: "" };
  }
  let wants: Record<string, string> = {};
  const parse = (text: string) => {
    const planned = takePlan(personal ? text.trim() : salvage(text), speakers);
    const { prose: uncast, cast } = parseCast(planned.prose);
    const { prose: raw, options } = splitOptions(uncast);
    return { prose: personal ? (raw === "OPTIONS: QUIET" ? "" : raw) : coarsen(finishLast(raw || uncast.trim())), cast, options, wants: planned.wants, lies: planned.lies };
  };
  let { prose, cast, options, wants: firstWants, lies } = parse(res.text);
  wants = firstWants;
  // Only the hidden plan came back, or nothing: ask once more instead of showing an empty reply.
  if (!prose.trim()) {
    const again = await retry(floor?.continuation ? "Show the next visible development in before or act. Return complete JSON." : floor ? "Return a complete JSON object. Use before and act for narration and say for spoken dialogue." : "");
    if (again.ok && again.text!=="OPTIONS: QUIET" && parse(again.text).prose.trim()) { res = again; ({ prose, cast, options, wants, lies } = parse(again.text)); }
  }
  if (personal && !prose.trim()) return { ok: false, prose: "", error: "The narrator returned no usable response. Try again." };
  // Checked in code against what the game knows (engine/continuity). One rewrite with the fact
  // named; if that still breaks it, the scene keeps the better draft and says what slipped.
  // And whether the owner can follow it: one or two people answering him, and nothing talked about
  // as though he'd already been told what it was (engine/unclear).
  const before = `${prior}\n${reply ?? ""}`;
  const conflicts = (text: string) => [...continuitySlips(s, text, inScene), ...(reversed(text, direction) ? [roles] : [])];
  const slipsIn = (text: string) => [...conflicts(text), ...unclearSlips(text, before, inScene.length, `${visibleWorld(s).text}\n${before}`), ...inventedSlips(s, text, before, inScene.map((x) => x.name.split(" ")[0])), ...(staleDelivery(text) ? [freshDelivery] : personal ? [] : slopSlips(text))];
  const priorScenes = floor ? m.log.filter(l=>l.role==="scene" && !l.disputed).slice(-3).map(l=>l.text) : [];
  const style = (draft:string)=>floor && reply ? dialogueIssue(reply,draft,priorScenes) : "";
  const issue = style(prose);
  let slips = slipsIn(prose);
  if (slips.length || issue) {
    const again = await retry(`## CONTINUITY\nYour last draft broke facts the game keeps, couldn't be followed, or read like something a machine wrote. Write your reply again, keeping to these:\n${[...slips,issue].filter(Boolean).map((x) => `· ${x}`).join("\n")}`);
    if (again.ok && again.text!=="OPTIONS: QUIET") {
      const next = parse(again.text);
      const left = slipsIn(next.prose);
      const was = conflicts(prose).length, now = conflicts(next.prose).length;
      if (next.prose.trim() && !staleDelivery(next.prose) && (now < was || (now === was && (left.length < slips.length || left.length === slips.length && (!issue || !style(next.prose)))))) { res = again; ({ prose, cast, options, lies } = next); slips = left; wants = next.wants; }
    }
  }
  // An order to kill that came back as an arrest, a question or people waiting is written again.
  const missed = !staleDelivery(prose) && orderMissed(reply, prose);
  if (missed) {
    const again = await retry(`## THE ORDER WASN'T CARRIED OUT\n${missed} The owner said: "${reply}". His people do exactly that, now.`);
    if (again.ok && again.text!=="OPTIONS: QUIET") {
      const next = parse(again.text);
      if (next.prose.trim() && !orderMissed(reply, next.prose) && conflicts(next.prose).length <= conflicts(prose).length) { slips = slipsIn(next.prose); res = again; ({ prose, cast, options, lies } = next); wants = next.wants; }
    }
  }
  if (staleDelivery(prose)) {
    opts?.onReset?.();
    m.options = [];
    return { ok:false, prose:"", error:"The narrator repeated a stock line. The draft was discarded. You can retry." };
  }
  // Citizens on the street call him sir, not Master (engine/unclear).
  if (walking || city) prose = freeAddress(prose, s.player.address ?? "Master", s.player.pronouns, Object.values(s.people).filter((x) => x.status === "owned" || x.status === "indentured").map((x) => x.name.split(" ")[0]));
  if (reversed(prose, direction)) {
    trimLog(m);
    m.options = fallbackOptions();
    return { ok: false, prose: "", error: "The narrator kept reversing the roles. The scene was discarded. You can retry." };
  }
  if (floor && !opts?.signal?.aborted) opts?.onDelta?.(prose);
  noteStock(s, prose);
  m.drift = undefined;
  // Run the final check before this exchange itself becomes evidence of contact.
  const remaining = conflicts(prose);
  const disputed = remaining.length > 0;
  if(personal){
    const wish=res.aim ?? aim;
    m.privateAim=!disputed && aimKey && wish ? {key:aimKey,text:wish} : undefined;
  }
  if (personal && disputed) m.agenda = undefined;
  if (!disputed) {
    if (personal) {
      m.agenda = floor?.correction ? undefined : res.pending && p && key ? { [p.id]:res.pending } : Object.keys(wants).length ? wants : undefined;
      const planText = res.text.trim().split("</plan>",1)[0];
      m.agendaKey = floor?.correction ? undefined : res.pending || planText.startsWith("<plan>") && planText.toLowerCase().includes("| open: yes") ? key : undefined;
    } else if (Object.keys(wants).length) m.agenda = { ...(m.agenda ?? {}), ...wants };
    // Anyone new the model put in the scene goes on file with their face; anyone on file who turned up is seen again.
    const ours = new Set(Object.values(s.people).filter((x) => x.status === "owned" || x.status === "indentured").map((x) => keyOf(x.name)));
    for (const c of cast) if (!ours.has(keyOf(c.name))) meet(s, c);
    for (const f of facesIn(s, prose, 6)) meet(s, f);
  } else {
    slips = [...new Set([...slips, ...remaining])];
  }
  if (solo) m.preferenceTurn=turnIndex+1;
  m.log.push({ role: "scene", text: prose, week: s.arcology.week, ...(disputed ? { disputed: true } : {}), ...(slips.length ? { slips } : {}) });
  trimLog(m);
  m.options = personal ? (disputed ? [] : options) : options.length >= 2 ? options : fallbackOptions();
  m.unexpanded = false;

  // The bookkeeper turns the prose into what changed, with the room set to just her.
  let diff: Diff | null = null;
  if (p && !disputed) {
    const location = m.where?.summoned ? s.scene.location : m.where?.name ?? (walking ? m.spot ?? "on a walk" : "private conversation");
    const scene = { people: inScene, location };
    const book = await call({
      sceneContext:{owner:""}, system: BOOKKEEPER_SYSTEM,
      user: `${bookkeeperContext(s, scene)}\n${roles}\n\n## THE TURN\nWHAT THE OWNER DID OR SAID. Here "I" is the owner: ${reply ?? m.title}\n\nTHE PROSE. Here "you" is the owner:\n${prose}`,
      model: s.models.bookkeeper_model, fallback: s.models.fallback_model, json: true, signal: opts?.signal,
    });
    diff = book.ok ? parseJson<Diff>(book.text) : null;
    if (direction && diff) diff.strain = [];
    if (diff) applySceneDiff(s, scene, walking ? { ...diff, canon_add: [] } : diff, prose, reply ?? "");
  }
  if (p && reply && prose.trim()) recordContact(s, p);
  m.chron = (s.chronicle ?? []).length;
  m.city = citySnap(s);
  m.pictured = true;

  // Has it wound down? The game used to end a scene here on its own (settled, two flat turns, "that's
  // all" in your reply) and the player lost scenes they weren't done with. Now it only says so; the
  // scene stays open until you end it.
  const turns = m.log.slice(m.from ?? 0).filter((l) => l.role === "you").length;
  const active = floor && !blocked && !floor.correction &&
    (res.pending || reply?.trim().endsWith("?") || /\?["”]?$/.test(prose.trim()) || floor.contributing && (m.flat ?? 0)<2);
  const minutes=diff?.minutes;
  if(personal && reply && !disputed) advanceClock(s,typeof minutes==="number" && Number.isFinite(minutes) ? Math.max(1,Math.round(minutes)) : 5);
  m.pace=solo && !blocked && !disputed && !floor?.correction
    ? nextPace(s,p,m.pace,diff,res.pending,m.arrivalLocation) : undefined;
  m.flat = (p ? impactOf(diff) < 2 : true) ? (m.flat ?? 0) + 1 : 0;
  m.winding = reply && LEAVING.test(reply) ? "you sounded like you were leaving"
    : active ? undefined
    : diff?.settled && turns >= 2 ? "what it was about is settled"
    : p && m.flat >= 2 && turns >= 3 ? "the last few turns didn't change anything"
    : !p && turns >= 8 ? "it's run a long while"
    : undefined;
  return { ok: true, prose };
}

/** Walking away, in the player's words. */
const LEAVING = /\b(i (leave|go|walk (away|out|off)|head (out|off)|turn (and|to) (leave|go))|i'?m (leaving|going|done here)|goodbye|good night|that'?s all|we'?re done|dismissed|get out|leave it there|enough for now)\b/i;

/** How much one exchange changed, by what the bookkeeper wrote down. Under 2 is talk. */
export function impactOf(d: Diff | null): number {
  if (!d) return 0;
  let n = 0;
  for (const t of d.treatment ?? []) n += Math.min(6, Math.abs(Number(t.size) || 0)) / 2;
  for (const x of d.memories ?? []) n += (Number(x.importance) || 0) >= 6 ? 1.5 : 0.3;
  for (const e of d.edges ?? []) n += (Math.abs(Number(e.warmth_delta) || 0) + Math.abs(Number(e.trust_delta) || 0)) >= 8 ? 1 : 0.2;
  n += (d.agreements?.length ?? 0) * 2 + (d.agreements_drop?.length ?? 0) * 2;
  n += (d.facts_learned?.length ?? 0) * 0.7 + (d.strain?.length ?? 0) * 1.5 + (d.spent?.length ?? 0) * 1 + (d.manner?.length ?? 0) * 1;
  n += (d.body?.length ?? 0) * 0.7 + (d.marks?.length ?? 0) * 0.5 + (d.rumors?.length ?? 0) * 0.5 + (d.canon_add?.length ?? 0) * 2;
  return n;
}

/** What changed in the city since this scene last moved, in the game's own terms. */
function changedLine(s: SaveState, m: Moment): string {
  if (!m.city) return "";
  const d = cityDelta(m.city, citySnap(s));
  return d.length ? `## HOW THE CITY HAS CHANGED SINCE THIS SCENE LAST MOVED\nThese have all really happened, and wherever they touch the people in this scene or the place it's set, it shows in how things are now.\n${d.map((x) => `· ${x}`).join("\n")}` : "";
}

/** The same week, but things happened elsewhere after this scene last moved. */
function elsewhere(s: SaveState, m: Moment): string {
  if (m.chron === undefined) return "";
  const fresh = (s.chronicle ?? []).slice(m.chron).slice(-6);
  if (!fresh.length) return "";
  return `## WHAT'S HAPPENED ELSEWHERE SINCE THIS SCENE LAST MOVED\nThe player left this scene and went off and did other things before coming back to it, and the people here may well have heard about some of them, and if it changes anything for them they act on it, so pick up from where things actually stand now.\n${fresh.map((e) => `· ${e.text.slice(0, 220)}`).join("\n")}`;
}

/** What a scene with citizens needs to know: the city, its laws, what you've done, what's said. */
function cityContext(s: SaveState): string {
  const deeds = (s.deeds ?? []).filter((d) => d.public).slice(-4).map((d) => `· ${d.summary}`).join("\n");
  const rumors = [...s.rumors].filter((r) => !r.where).sort((a, b) => b.salience - a.salience).slice(0, 3).map((r) => `· "${r.content}"`).join("\n");
  return [
    `## THE ARCOLOGY\n${s.arcology.name}, week ${s.arcology.week}. The player's reputation is ${Math.round(s.arcology.rep)}, and the city's opinion of the player is ${s.arcology.public_standing >= 3 ? "good" : s.arcology.public_standing <= -3 ? "poor" : "mixed"}.${s.player.owned_by ? ` The player wears the collar of ${s.people[s.player.owned_by]?.name ?? "a slave"}, and people know it.` : ""}`,
    cultureBrief(s) ? `HOW CITIZENS BEHAVE:\n${cultureBrief(s)}` : "",
    lawsLine(s),
    forcesBrief(s),
    deeds ? `WHAT PEOPLE KNOW THE PLAYER DID:\n${deeds}` : "",
    rumors ? `WHAT PEOPLE ARE SAYING:\n${rumors}` : "",
  ].filter(Boolean).join("\n");
}

/* ── with no model: her own voice, and the next things to say ─────────────────────────────── */

function offlineAnswer(s: SaveState, p: Person | undefined, reply: string): string {
  if (!p) return reply ? "They hear you out, and whatever they were going to say, they think better of it and wait instead to see what you're going to do next, because with you that's usually the safer way round." : "";
  const r = rng(`moment:${p.id}:${s.turn}:${reply.length}:${s.arcology.week}`);
  const t = reply.toLowerCase();
  const week = s.arcology.week;
  let what: Parameters<typeof say>[2] = "talk_open";
  let body = "";
  if (!reply) { body = `${p.name} waits to see what you'll do.`; what = "open"; }
  else if (/enslave myself|be your slave|take my collar|collar me|belong to you|own me|i'm yours|i kneel|kneel (?:before|in front of|at)/.test(t)) {
    applyTreatment(p, { kind: "recognition", size: 4, why: reply.slice(0, 60) }, week); shove(p.psyche, 0.6);
    return `${p.name} stares down at you on your knees in front of her, and for a long moment she doesn't move at all, as if moving might break whatever this is; then she reaches out, slowly, and puts her hand on your head, the way you'd check that something is really there. ${r.pick([`"Say it again," she says, very quietly, as though she's afraid she misheard you the first time.`, `"You mean that," she says, and it isn't a question, though her voice wobbles a little on the end of it all the same.`, `"Then look at me," she says, "and don't get up until I tell you," and she sounds as surprised as you are to hear herself say it.`])}`;
  }
  else if (/hold|hug|kiss|sorry|thank|gentle|comfort|well done|good girl|stay/.test(t)) {
    applyTreatment(p, { kind: "kindness", size: 2, why: reply.slice(0, 60) }, week); shove(p.psyche, 0.3);
    body = r.pick([`${p.name} relaxes a little.`, `${p.name} looks surprised, then pleased.`, `${p.name} leans into you.`]); what = "tender";
  } else if (/slap|hit|punish|whip|mock|laugh|shut up|worthless|slut|beg/.test(t)) {
    applyTreatment(p, { kind: "cruelty", size: 2, why: reply.slice(0, 60) }, week); shove(p.psyche, -0.4);
    body = r.pick([`${p.name} flinches.`, `${p.name}'s face goes red.`, `${p.name} looks at the floor.`]); what = "mock";
  } else if (/fuck|suck|strip|knees|bed|naked|spread|bend/.test(t)) {
    body = r.pick([`${p.name} does as she's told.`, `${p.name} starts undressing.`, `${p.name} gets down on her knees.`]); what = "open";
  } else if (/leave|go|back to work|dismiss|later/.test(t)) {
    body = `${p.name} goes.`; what = "dismiss";
  } else if (/\?$/.test(reply.trim())) {
    body = `${p.name} thinks about it.`; what = "talk_open";
  }
  refresh(p, s.memory[p.id]);
  return `${body} "${say(s, p, what, r).replace(/^"|"$/g, "")}"`;
}

function offlineOptions(p: Person | undefined, reply: string): string[] {
  const n = p?.name ?? "her";
  if (/leave|go|back to work|dismiss/.test(reply.toLowerCase())) return [`Call ${n} back`, "Let her go"];
  return [`Ask ${n} how she feels about it`, "Hold her", "Tell her to strip", "Send her back to work"];
}
