import { setByYou } from "./locks";
/**
 * SAGAS — long stories that grow out of this arcology and nowhere else.
 *
 * The hand-written arcs in data/story are the same in every run: the creditor, the preacher, the
 * plague ship. A saga starts from something only this game has: a law you wrote that the lower
 * levels won't keep, a slave who has hated you for thirty weeks, a stranger the narrator invented
 * who keeps turning up, the war two regions over, the citizens your gene program changed. The
 * narrator writes it a bible (premise, stakes, the people in it and what each wants, fears and
 * hides, three to five acts, and the ways it could end) and then one chapter at a time, each with
 * choices.
 *
 * What a choice does is not left to prose. Every option carries its effects from a closed table
 * (money, reputation, standing, security, how a person in it feels about you, a rumour), its
 * requirements from another (cash, reputation, a fact you've learned, someone's regard), the facts
 * it establishes, the endings it opens or closes, and a line of development for each person it
 * changes. Those are kept, and the next chapter is written from them, so what you did in act one
 * is what act three is about. People change on the page as well as in the numbers: every turn in a
 * character is recorded with its week, and the Story screen shows each of them becoming someone.
 *
 * Nothing is written until you open it. A chapter becoming due costs nothing; the model is called
 * when you ask to read it, once for a saga's bible and once per chapter (and once more if you write
 * your own answer instead of choosing one). Without a model, sagas don't start, and the written
 * arcs carry the story alone.
 */
import { fromOf } from "./origins";
import type { Person, SaveState } from "./types";
import type { Treatment } from "./obedience";
import { rng } from "./rng";
import { clamp } from "./psyche";
import { applyTreatment, read } from "./obedience";
import { startRumor } from "./social";
import { lawsOf } from "./court";
import { compliance, lawsLine } from "./lawlife";
import { LAW_BY_ID } from "../data/laws";
import { DOCTRINE_BY_ID } from "../data/doctrines";
import { REGION_STATE_WORD } from "../data/world";
import { worldOf, worldBrief } from "./world";
import { cultureBrief } from "./culture";
import { genomeOf, genomeBrief } from "./genome";
import { menialsOf } from "./menials";
import { faceKey, facesOf, findFace, keyOf, meet, nationFrom, type Face } from "./faces";
import { note } from "./others";
import { deedsOf } from "./deeds";
import { HOUSE_STYLE, personality, currentCast } from "./prompts";
import { settledBrief, weightBrief } from "./fates";
import { coarsen, FC_VOICE, REGISTER_TAIL } from "./register";
import { cultureOf, NORMS, NORM_IDS, normLine, pushNorm, type Norm } from "./culture";
import { resolveAct } from "./intimacy";
import { isOwnerName } from "./you";
import { ACTS, ACT_BY_ID, FETISHES, FLAW_BY_ID, fetishBand } from "../data/intimacy";
import { household, societies } from "./compare";
import { allSkills, PLAYER_SKILLS } from "./player";
import { directionBrief } from "./direction";

/* ── what a saga is ─────────────────────────────────────────────────────────────────────────── */

export interface SagaSeed {
  /** Stable, so the same thing never seeds two sagas. */
  id: string;
  kind: "law" | "slave" | "face" | "cast" | "neighbour" | "world" | "gene" | "menials" | "doctrine" | "deed" | "city" | "desire" | "custom" | "dress" | "own";
  /** What it grew from, in a sentence, for the narrator. */
  text: string;
  /** Your people it's about. */
  people?: string[];
  /** Faces on file it's about. */
  faces?: string[];
}

export interface SagaChar {
  name: string;
  /** Yours (a person id), or a face on file (its key). */
  person?: string;
  face?: string;
  role: string;
  want: string;
  fear: string;
  secret?: string;
  /** Whether you know the secret yet. */
  known?: boolean;
  /** Toward you, −100 … 100. */
  toward: number;
  /** Where they are now, in a few words: "loyal, but lying about the ledger". */
  now: string;
  /** What they want in bed, and what they won't do (yet). */
  desire?: string;
  limit?: string;
  /** Every turn they've taken, in order. */
  turns: { week: number; text: string }[];
}

export interface SagaPath { id: string; label: string; state: "open" | "closed" | "taken" }

export type Need =
  | { cash: number } | { rep: number } | { standing: number } | { security: number }
  | { toward: { name: string; at: number } } | { fact: string }
  | { fetish: { name: string; fetish: string; at: number } } | { norm: { norm: Norm; at: number } }
  /** One of the owner's skills, built-in or their own, at least this good. */
  | { skill: { id: string; at: number } };

export type Effect =
  | { cash: number } | { rep: number } | { standing: number } | { prosperity: number } | { security: number } | { crime: number }
  | { toward: { name: string; by: number } }
  | { treat: { name: string; kind: Treatment["kind"]; size: number } }
  | { rumor: string }
  /** Sex, for real: an act the intimacy engine runs on one of your slaves in the cast (her memory, fetishes and bond all move). */
  | { act: { name: string; act: string; public?: boolean } }
  | { arousal: { name: string; by: number } }
  | { libido: { name: string; by: number } }
  /** A taste grows, fades, or wakes: one of the game's fetishes, on one of your slaves. */
  | { fetish: { name: string; fetish: string; by: number } }
  /** What the city thinks is normal moves: public sex, cruelty, feet, owners serving… */
  | { norm: { norm: Norm; by: number } };

export interface SagaOption {
  label: string;
  /** Shown under the label: what it costs or risks, in a few words. */
  note?: string;
  needs?: Need[];
  /** What happens, written ahead: two to five sentences. */
  outcome: string;
  effects?: Effect[];
  develops?: { name: string; now?: string; turn?: string; desire?: string; limit?: string; secret_revealed?: boolean }[];
  facts?: string[];
  opens?: { id: string; label: string }[];
  closes?: string[];
  /** Moves the saga on to its next act. */
  advance?: boolean;
  /** Ends the saga, by this path. */
  ends?: string;
}

export interface Chapter { title: string; text: string; options: SagaOption[]; week: number }

export interface Saga {
  id: string;
  seed: SagaSeed;
  status: "unwritten" | "running" | "ended";
  title: string;
  premise: string;
  stakes: string;
  tone?: string;
  acts: string[];
  act: number;
  cast: SagaChar[];
  facts: string[];
  paths: SagaPath[];
  history: { week: number; title: string; text: string; chose: string; outcome: string; act: number }[];
  chapter?: Chapter;
  due: number;
  started: number;
  /** A report line was already given for the chapter now due. */
  told?: number;
  /** How many times it has been started over, for the record. */
  restarts?: number;
  requested?: boolean;
  ended?: { week: number; path?: string; text: string };
}

export interface SagaState { list: Saga[]; used: string[]; next_start: number }

export const sagasOf = (s: SaveState): SagaState => (s.sagas ??= { list: [], used: [], next_start: s.arcology.week + 2 });
// Keep old automatic offers in the save, but never let them block a requested story.
export const running = (s: SaveState) => sagasOf(s).list.filter(x => x.status === "running" ||
  (x.status === "unwritten" && (s.story?.presets || x.requested || x.restarts || x.seed.kind === "own" || /(^|:)with:/.test(x.seed.id))));
/** Chapters (or openings) waiting to be read. */
export const waiting = (s: SaveState) => running(s).filter((x) => x.due <= s.arcology.week);
/** What's written in the background this week: the next chapter of a story you've begun. One that's
 *  only been offered waits on the Story screen until you begin it; it's too big a thing to start for you. */
export const toWrite = (s: SaveState) => waiting(s).find((x) => x.status === "running" && !x.chapter);

/* ── where they come from ───────────────────────────────────────────────────────────────────── */

const owned = (s: SaveState) => Object.values(s.people).filter((p) => (p.status === "owned" || p.status === "indentured") && p.age >= 18);

/** Everything in this arcology a long story could grow from, with how strongly it pulls. */
export function seedsFor(s: SaveState): { seed: SagaSeed; weight: number }[] {
  const out: { seed: SagaSeed; weight: number }[] = [];
  const add = (seed: SagaSeed, weight: number) => { if (weight > 0) out.push({ seed, weight }); };

  for (const l of lawsOf(s)) {
    const def = LAW_BY_ID[l.id];
    if (!def) continue;
    const c = compliance(s, def).total;
    const custom = l.id.startsWith("custom_");
    add({ id: `law:${l.id}`, kind: "law", text: `The ${def.name} ("${def.text}") is ${c < 45 ? "widely broken, and someone is organising against it" : c < 70 ? "kept grudgingly, and not everyone is keeping it" : "kept, and some people have made a living or a cause out of enforcing it"}. Follow it into bedrooms and onto the concourse, and show what it makes people do to each other, what it makes them want, and who gets off on enforcing it.` }, (custom ? 4 : 1.5) * (c < 45 ? 3 : c < 70 ? 2 : 1));
  }

  for (const p of owned(s)) {
    const r = read(p);
    if (p.bond.resentment >= 55) add({ id: `slave:${p.id}:hate`, kind: "slave", people: [p.id], text: `${p.name} has resented the player for a long time (resentment ${Math.round(p.bond.resentment)}), and has started doing something about it.` }, 3 + p.bond.resentment / 25);
    if (r.devotion >= 65) add({ id: `slave:${p.id}:love`, kind: "slave", people: [p.id], text: `${p.name} is devoted to the player (devotion ${Math.round(r.devotion)}), and that devotion is about to cost someone something.` }, 2 + r.devotion / 40);
    if (p.bond.fear >= 70) add({ id: `slave:${p.id}:fear`, kind: "slave", people: [p.id], text: `${p.name} is terrified of the player (fear ${Math.round(p.bond.fear)}), and fear like that has to go somewhere, sooner or later.` }, 2);
    // What she wants, grown past a preference: the richest seam there is.
    for (const f of p.persona.fetishes.filter((x) => x.strength >= 60 && x.name !== "none")) {
      const def = FETISHES.find((d) => d.id === f.name || d.name === f.name);
      add({ id: `slave:${p.id}:fetish:${f.name}`, kind: "desire", people: [p.id], text: `${p.name} ${fetishBand(f.strength)} ${def?.name ?? f.name} (${def?.note ?? ""}). It is getting stronger${p.persona.paraphilia ? `; it has already become ${p.persona.paraphilia}` : ""}, and this arcology's laws and customs decide what she's allowed to do about it, and who else gets pulled in.` }, 3 + f.strength / 35);
    }
    if (p.persona.flaw && p.psyche.libido >= 50) add({ id: `slave:${p.id}:flaw`, kind: "desire", people: [p.id], text: `${p.name} is ${p.persona.flaw.id} (${FLAW_BY_ID[p.persona.flaw.id]?.note ?? ""}), and her body wants a good deal more than her principles will allow (libido ${Math.round(p.psyche.libido)}), and sooner or later one of the two is going to have to give.` }, 2.5);
    if (p.psyche.state === "broken") add({ id: `slave:${p.id}:broken`, kind: "slave", people: [p.id], text: `${p.name} is broken, and someone from her old life has come looking for the woman she was.` }, 1.5);
  }

  // The city's own appetites, where they have gone furthest.
  const norms = cultureOf(s).norms;
  const era = Math.floor(s.arcology.week / 20);
  const HOT: Partial<Record<Norm, [string, string]>> = {
    exposure: ["Public sex has become ordinary here, and somebody is building a business, a religion or a scandal out of how far it can go.", "Sex is kept behind closed doors here, which means there is a very private club, and the player has been invited."],
    cruelty: ["Cruelty to slaves is entertainment here, and a new spectacle has started drawing crowds, so the player is expected to turn up and watch it, or better still to host it.", "Cruelty is frowned on here, and someone respectable has been caught enjoying it."],
    feet: ["Slaves' feet are worshipped here, and a devotion, a fashion and a black market have grown up around it.", "Feet are ignored here, which makes one owner's obsession the talk of the upper floors."],
    reversal: ["Owners kneeling to their slaves has become fashionable here, and one household has taken it about as far as it can go, so the player has been asked to come and judge it.", "No owner here would ever serve a slave, which is exactly what one of them has started doing in secret."],
    modification: ["Bodies are remade freely here, and a surgeon's latest fashion is spreading through the upper floors.", "Changing bodies is distrusted here, so an underground surgeon has a waiting list."],
  };
  for (const [n, [hi, lo]] of Object.entries(HOT) as [Norm, [string, string]][]) {
    const v = norms[n];
    if (Math.abs(v) >= 30) add({ id: `custom:${n}:${v > 0 ? "hi" : "lo"}:${era}`, kind: "custom", text: `${NORMS[n].name}: ${normLine(n, v)} ${v > 0 ? hi : lo}` }, 2 + Math.abs(v) / 30);
  }
  const mine = societies(s).find((x) => x.kind === "yours");
  const dress = mine ? household(mine).dress?.code : undefined;
  if (dress && dress.id !== "street") add({ id: `dress:${dress.id}:${era}`, kind: "dress", text: `The dress code this arcology has settled on is the one called ${dress.name}. ${dress.look} In practice that means citizens going about in ${dress.citizen} and slaves in ${dress.slave}, and sooner or later somebody is going to break it, or flaunt it, or push it a good deal further than anyone meant it to go.` }, 2.5);

  for (const f of Object.values(s.faces ?? {})) {
    if (f.role || f.seen < 2) continue;
    add({ id: `face:${keyOf(f.name)}`, kind: "face", faces: [keyOf(f.name)], text: `${f.name}, ${f.pronoun === "he" ? "a man" : "a woman"} of about ${f.age}${f.detail ? ` (${f.detail})` : ""}, keeps turning up in the player's life (${f.seen} times now), which is too often to be chance, and there's a reason for it that hasn't come out yet.` }, 1 + f.seen);
  }

  for (const [role, npc] of Object.entries(s.story?.cast ?? {})) {
    if (!npc || npc.status !== "around" || npc.person) continue;
    add({ id: `cast:${role}`, kind: "cast", faces: [keyOf(npc.name)], text: `${npc.name}, who ${npc.what}, and whose regard for the player is ${npc.disposition >= 30 ? "warm" : npc.disposition <= -30 ? "hostile" : "undecided"}, wants something bigger than before.` }, 1.5 + Math.abs(npc.disposition) / 40);
  }

  for (const n of s.arcology.neighbours) {
    const docs = n.doctrines.map((d) => DOCTRINE_BY_ID[d]?.noun).filter(Boolean).join(", ");
    if (n.attitude <= -35 || n.scheme) add({ id: `neighbour:${n.id}`, kind: "neighbour", text: `${n.name}, the arcology to the ${n.direction}${docs ? ` (${docs})` : ""}, is hostile (${Math.round(n.attitude)})${n.scheme ? ` and running a ${n.scheme.kind} against the player` : ""}.` }, 2 + (n.scheme ? 2 : 0));
    else if (n.attitude >= 45) add({ id: `neighbour:${n.id}`, kind: "neighbour", text: `${n.name}, the arcology to the ${n.direction}${docs ? ` (${docs})` : ""}, is friendly, and its owner wants a closer arrangement than trade.` }, 1.2);
  }

  const w = s.world ? worldOf(s) : undefined;
  if (w) {
    for (const [id, r] of Object.entries(w.regions)) {
      if (r.state === "war" || r.state === "collapse" || r.state === "plague") add({ id: `world:${id}:${r.state}`, kind: "world", text: `${id.replace(/_/g, " ")} is ${REGION_STATE_WORD[r.state]}, and its people and its trouble are arriving at the player's docks.` }, 2);
    }
    if (w.pollution >= 55) add({ id: "world:pollution", kind: "world", text: `The arcology's air is foul (pollution ${Math.round(w.pollution)}), and the lower levels are getting sick.` }, 1.5);
  }
  if (s.arcology.food && s.arcology.food.stores < 1000) add({ id: `city:hunger:${Math.floor(s.arcology.week / 20)}`, kind: "city", text: "Food is short, and the lower levels have noticed who still eats well." }, 2);
  if (s.arcology.crime >= 45) add({ id: `city:crime:${Math.floor(s.arcology.week / 20)}`, kind: "city", text: `Crime is high (${Math.round(s.arcology.crime)}), and one gang has started acting like a government.` }, 2);

  for (const e of s.genome ? genomeOf(s).edits : []) {
    if (e.citizens > 200) add({ id: `gene:${e.id}`, kind: "gene", text: `The ${e.name} program ("${e.text}") has changed ${e.citizens.toLocaleString()} citizens by now, and they're turning into a people of their own, with their own ways and some fairly firm opinions about the unedited.` }, 2);
    if (e.slaves.length) add({ id: `gene:${e.id}:slaves`, kind: "gene", people: e.slaves.slice(0, 2), text: `The ${e.name} program ("${e.text}") was run on the player's slaves, and it did something to them that nobody planned for and nobody quite understands yet.` }, 1.2);
  }

  const m = s.menials ? menialsOf(s) : undefined;
  if (m && m.owned >= 200) add({ id: `menials:${Math.floor(s.arcology.week / 26)}`, kind: "menials", text: `The player owns ${m.owned.toLocaleString()} menial slaves, and among that many of them, somebody has quietly become a leader the others listen to.` }, 1 + m.owned / 1000);

  for (const [id, d] of Object.entries(s.arcology.doctrines ?? {})) {
    const def = DOCTRINE_BY_ID[id];
    if (def && d && d.adoption >= 40) add({ id: `doctrine:${id}`, kind: "doctrine", text: `${def.noun} has taken hold of the arcology ("${def.creed}"), and its most zealous believers want to take it a good deal further than the player ever meant it to go, both in public and in bed.` }, 2.5);
  }

  for (const d of deedsOf(s).filter((x) => x.public && s.arcology.week - x.week <= 12).slice(-3)) {
    add({ id: `deed:${d.id}`, kind: "deed", people: d.person ? [d.person] : undefined, text: `Everyone knows what the player did, which was this: ${d.summary} And a thing like that has consequences, which are only now starting to arrive.` }, 1.5);
  }
  return out;
}

/** Pick what the next saga grows from: weighted, never the same thing twice, and not about someone already in a running saga. */
export function pickSeed(s: SaveState): SagaSeed | undefined {
  const st = sagasOf(s);
  const busy = new Set(running(s).flatMap((x) => x.seed.people ?? []));
  const pool = seedsFor(s).filter(({ seed }) => !st.used.includes(seed.id) && !(seed.people ?? []).some((p) => busy.has(p)));
  if (!pool.length) return undefined;
  const r = rng(`saga:${s.id ?? ""}:${s.arcology.week}:${st.used.length}`);
  return r.weighted(pool, (x) => x.weight).seed;
}

/* ── changing what a story is about ─────────────────────────────────────────────────────────── */

/** Back to the start: nothing written, due now. What the chapters already did to people stays done. */
function unwrite(s: SaveState, x: Saga): void {
  Object.assign(x, { status: "unwritten" as const, title: "", premise: "", stakes: "", tone: undefined, acts: [], act: 0, cast: [], facts: [], paths: [], history: [], chapter: undefined, due: s.arcology.week, told: undefined });
  x.restarts = (x.restarts ?? 0) + 1;
}

/** Another thing from this arcology to grow the story from, instead of the one it drew. False when
 *  there is nothing else unused to draw from. */
export function rerollSaga(s: SaveState, id: string): boolean {
  const st = sagasOf(s);
  const x = st.list.find((q) => q.id === id);
  if (!x || x.status !== "unwritten") return false;
  const busy = new Set(running(s).filter((q) => q.id !== id).flatMap((q) => q.seed.people ?? []));
  const pool = seedsFor(s).filter(({ seed }) => seed.id !== x.seed.id && !st.used.includes(seed.id) && !(seed.people ?? []).some((p) => busy.has(p)));
  if (!pool.length) return false;
  const seed = rng(`saga-reroll:${id}:${st.used.length}`).weighted(pool, (q) => q.weight).seed;
  st.used.push(seed.id);
  x.requested = true;
  x.seed = seed;
  return true;
}

/**
 * THE OWNER'S OWN IDEA. What they write becomes the thing the story grows from, in place of what
 * the arcology suggested; anyone of theirs, or anyone already met, named in it is written in by
 * name. A story already running is started over on it.
 */
export function steerSaga(s: SaveState, id: string, idea: string): boolean {
  const x = sagasOf(s).list.find((q) => q.id === id);
  const text = idea.trim().slice(0, 1200);
  if (!x || x.status === "ended" || !text) return false;
  const named = (name: string) => name.length > 1 && new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text);
  const people = owned(s).filter((p) => named(p.name) || named(p.name.split(" ")[0])).map((p) => p.id);
  const faces = Object.entries(facesOf(s)).filter(([, f]) => named(f.name)).map(([k]) => k);
  if (x.status !== "unwritten") unwrite(s, x);
  x.seed = { id: `own:${x.id}:${x.restarts ?? 0}`, kind: "own", text, people, faces };
  return true;
}

/**
 * A story with one of yours, on your say-so, instead of waiting weeks for the dice to offer one.
 * What you want it to be about, in your words, or left blank, the strongest thing going on with her
 * (what she resents, what she's into and getting worse, what her devotion is about to cost). One
 * open story per woman: if there's one already, that's the one to go back to. It waits on her page
 * and the Story screen until you begin it, and branches like any other.
 */
export function storyWith(s: SaveState, personId: string, idea = ""): Saga | null {
  const p = s.people[personId];
  if (!p) return null;
  const open = running(s).find((x) => x.seed.people?.includes(personId));
  if (open) return open;
  const st = sagasOf(s);
  const week = s.arcology.week;
  const best = s.story?.presets === true && seedsFor(s).filter((x) => x.seed.people?.includes(personId)).sort((a, b) => b.weight - a.weight)[0]?.seed;
  const seed: SagaSeed = best
    ? { ...best, id: `${best.id}:with:${week}` }
    : { id: `with:${personId}:${week}`, kind: "slave", people: [personId], text: `${p.name} works as ${p.assignment}. Build from her current motives, preferences and circumstances. Establish any new developments on the page.` };
  const x: Saga = { requested: true, id: `saga_${week}_${st.list.length}`, seed, status: "unwritten", title: "", premise: "", stakes: "", acts: [], act: 0, cast: [], facts: [], paths: [], history: [], due: week, started: week };
  st.list.push(x);
  st.used.push(seed.id);
  if (idea.trim()) {
    steerSaga(s, x.id, idea);
    if (!x.seed.people?.includes(personId)) x.seed.people = [personId, ...(x.seed.people ?? [])];
  }
  return x;
}

/** Start a running story over from the same seed: a new outline, new people, a new first chapter. */
export function restartSaga(s: SaveState, id: string): boolean {
  const x = sagasOf(s).list.find((q) => q.id === id);
  if (!x || x.status !== "running") return false;
  unwrite(s, x);
  return true;
}

/* ── the week ───────────────────────────────────────────────────────────────────────────────── */

export const MAX_RUNNING = 2;

/** Weekly: open a new saga when one is due (nothing written yet), and say when a chapter is waiting. */
export function tickSagas(s: SaveState, can = true): string[] {
  const st = sagasOf(s);
  const week = s.arcology.week;
  const lines: string[] = [];
  if (can && s.story?.presets === true && week >= st.next_start && running(s).length < MAX_RUNNING) {
    const seed = pickSeed(s);
    if (seed) {
      st.used.push(seed.id);
      st.list.push({ id: `saga_${week}_${st.list.length}`, seed, status: "unwritten", title: "", premise: "", stakes: "", acts: [], act: 0, cast: [], facts: [], paths: [], history: [], due: week, started: week });
      st.next_start = week + 6 + rng(`saga-gap:${week}`).int(0, 4);
      lines.push(`A story could start here if you want it: ${seed.text.split(/(?<=[.!?])\s/)[0]} It's on the Story screen, and nothing happens until you begin it.`);
    } else st.next_start = week + 2;
  }
  for (const x of running(s)) {
    if (x.status === "running" && x.due <= week && x.told !== x.due) {
      x.told = x.due;
      lines.push(`${x.title}: the next chapter is waiting.`);
    }
  }
  // Old endings go; a hundred sagas is a long game, and the list is for reading.
  if (st.list.length > 40) st.list = st.list.filter((x, i) => x.status !== "ended" || i >= st.list.length - 30);
  return lines;
}

/* ── the rules of a choice ─────────────────────────────────────────────────────────────────── */

const charOf = (x: Saga, name: string) => x.cast.find((c) => keyOf(c.name) === keyOf(name) || keyOf(c.name.split(" ")[0]) === keyOf(name));

/** Why an option can't be taken right now, or null. */
export function locked(s: SaveState, x: Saga, o: SagaOption): string | null {
  for (const n of o.needs ?? []) {
    if ("cash" in n && s.arcology.cash < n.cash) return `needs ¤${n.cash.toLocaleString()}`;
    if ("rep" in n && s.arcology.rep < n.rep) return `needs reputation ${n.rep.toLocaleString()}`;
    if ("standing" in n && s.arcology.public_standing < n.standing) return `needs the city's standing at ${n.standing}`;
    if ("security" in n && s.arcology.security < n.security) return `needs security ${n.security}`;
    if ("toward" in n) { const c = charOf(x, n.toward.name); if (c && c.toward < n.toward.at) return `${c.name} would need to think better of you`; }
    if ("fact" in n && !x.facts.some((f) => f.toLowerCase().includes(n.fact.toLowerCase().slice(0, 40)))) return `you'd need to know: ${n.fact}`;
    if ("fetish" in n) {
      const c = charOf(x, n.fetish.name);
      const p = c?.person ? s.people[c.person] : undefined;
      const have = p?.persona.fetishes.find((f) => f.name === n.fetish.fetish)?.strength ?? 0;
      if (p && have < n.fetish.at) return `${p.name.split(" ")[0]} would have to want it more (${FETISH_NAME(n.fetish.fetish)} ${Math.round(have)}/${n.fetish.at})`;
    }
    if ("skill" in n) {
      const have = s.player.skills[n.skill.id] ?? 0;
      const name = allSkills(s).find((k) => k.id === n.skill.id)?.name ?? n.skill.id;
      if (have < n.skill.at) return `needs ${name.toLowerCase()} ${n.skill.at} (you have ${Math.round(have)})`;
    }
    if ("norm" in n) {
      const v = cultureOf(s).norms[n.norm.norm];
      if (n.norm.at >= 0 ? v < n.norm.at : v > n.norm.at) return `the city isn't there yet (${NORMS[n.norm.norm].name.toLowerCase()} ${Math.round(v)}, needs ${n.norm.at})`;
    }
  }
  return null;
}

const num = (v: unknown, lo: number, hi: number) => (typeof v === "number" && Number.isFinite(v) ? clamp(Math.round(v), lo, hi) : undefined);
// Everything the narrator writes is kept coarse, so the next chapter reads plain words, not soft ones.
const str = (v: unknown, max = 400) => (typeof v === "string" && v.trim() ? coarsen(v.trim().slice(0, max)) : undefined);
const TREAT = ["kindness", "cruelty", "coercion", "promise_kept", "promise_broken"] as const;
const FETISH_NAME = (id: string) => FETISHES.find((f) => f.id === id)?.name ?? id;
const fetishId = (v: unknown) => { const t = String(v ?? "").toLowerCase().trim(); return FETISHES.find((f) => f.id !== "none" && (f.id === t || f.name === t))?.id; };

/** Whatever the model wrote, made into something the rules can run. Unknown keys drop; sizes are held to the scale of the game. */
export function cleanOption(s: SaveState, raw: Record<string, unknown>): SagaOption | null {
  const label = youFor(s, str(raw.label, 160));
  const outcome = str(raw.outcome, 1600);
  if (!label || !outcome) return null;
  const big = Math.max(20000, Math.abs(s.arcology.cash) * 0.6);
  const needs: Need[] = [];
  for (const n of Array.isArray(raw.needs) ? raw.needs : []) {
    if (!n || typeof n !== "object") continue;
    const o = n as Record<string, unknown>;
    const cash = num(o.cash, 0, 1e9), rep = num(o.rep, 0, 1e6), standing = num(o.standing, -10, 10), security = num(o.security, 0, 100), fact = str(o.fact, 160);
    if (cash !== undefined) needs.push({ cash });
    else if (rep !== undefined) needs.push({ rep });
    else if (standing !== undefined) needs.push({ standing });
    else if (security !== undefined) needs.push({ security });
    else if (fact) needs.push({ fact });
    else if (o.toward && typeof o.toward === "object") {
      const t = o.toward as Record<string, unknown>;
      const name = str(t.name, 60), at = num(t.at, -100, 100);
      if (name && at !== undefined) needs.push({ toward: { name, at } });
    } else if (o.fetish && typeof o.fetish === "object") {
      const t = o.fetish as Record<string, unknown>;
      const name = str(t.name, 60), fetish = fetishId(t.fetish), at = num(t.at, 0, 150);
      if (name && fetish && at !== undefined) needs.push({ fetish: { name, fetish, at } });
    } else if (o.norm && typeof o.norm === "object") {
      const t = o.norm as Record<string, unknown>;
      const norm = NORM_IDS.find((k) => k === t.norm), at = num(t.at, -100, 100);
      if (norm && at !== undefined) needs.push({ norm: { norm, at } });
    } else if (o.skill && typeof o.skill === "object") {
      const t = o.skill as Record<string, unknown>;
      const want = String(t.id ?? "").toLowerCase().trim(), at = num(t.at, 1, 100);
      const id = allSkills(s).find((k) => k.id === want || k.name.toLowerCase() === want || k.id === `custom:${want}`)?.id;
      if (id && at !== undefined) needs.push({ skill: { id, at } });
    }
  }
  const effects: Effect[] = [];
  for (const e of Array.isArray(raw.effects) ? raw.effects : []) {
    if (!e || typeof e !== "object") continue;
    const o = e as Record<string, unknown>;
    const cash = num(o.cash, -big, big), rep = num(o.rep, -2000, 2000), standing = num(o.standing, -3, 3), prosperity = num(o.prosperity, -10, 10),
      security = num(o.security, -15, 15), crime = num(o.crime, -15, 15), rumor = str(o.rumor, 200);
    if (cash !== undefined) effects.push({ cash });
    else if (rep !== undefined) effects.push({ rep });
    else if (standing !== undefined) effects.push({ standing });
    else if (prosperity !== undefined) effects.push({ prosperity });
    else if (security !== undefined) effects.push({ security });
    else if (crime !== undefined) effects.push({ crime });
    else if (rumor) effects.push({ rumor });
    else if (o.toward && typeof o.toward === "object") {
      const t = o.toward as Record<string, unknown>;
      const name = str(t.name, 60), by = num(t.by, -40, 40);
      if (name && by !== undefined) effects.push({ toward: { name, by } });
    } else if (o.treat && typeof o.treat === "object") {
      const t = o.treat as Record<string, unknown>;
      const name = str(t.name, 60), size = num(t.size, 1, 10), kind = TREAT.find((k) => k === t.kind);
      if (name && size !== undefined && kind) effects.push({ treat: { name, kind, size } });
    } else if (o.act && typeof o.act === "object") {
      const t = o.act as Record<string, unknown>;
      const name = str(t.name, 60), act = typeof t.act === "string" && ACT_BY_ID[t.act] ? t.act : undefined;
      if (name && act) effects.push({ act: { name, act, public: t.public === true } });
    } else if (o.arousal && typeof o.arousal === "object") {
      const t = o.arousal as Record<string, unknown>;
      const name = str(t.name, 60), by = num(t.by, -50, 50);
      if (name && by !== undefined) effects.push({ arousal: { name, by } });
    } else if (o.libido && typeof o.libido === "object") {
      const t = o.libido as Record<string, unknown>;
      const name = str(t.name, 60), by = num(t.by, -20, 20);
      if (name && by !== undefined) effects.push({ libido: { name, by } });
    } else if (o.fetish && typeof o.fetish === "object") {
      const t = o.fetish as Record<string, unknown>;
      const name = str(t.name, 60), fetish = fetishId(t.fetish), by = num(t.by, -30, 40);
      if (name && fetish && by !== undefined) effects.push({ fetish: { name, fetish, by } });
    } else if (o.norm && typeof o.norm === "object") {
      const t = o.norm as Record<string, unknown>;
      const norm = NORM_IDS.find((k) => k === t.norm), by = num(t.by, -6, 6);
      if (norm && by) effects.push({ norm: { norm, by } });
    }
  }
  const develops = (Array.isArray(raw.develops) ? raw.develops : []).flatMap((d) => {
    if (!d || typeof d !== "object") return [];
    const o = d as Record<string, unknown>;
    const name = str(o.name, 60);
    return name ? [{ name, now: str(o.now, 120), turn: str(o.turn, 300), desire: str(o.desire, 160), limit: str(o.limit, 160), secret_revealed: o.secret_revealed === true }] : [];
  });
  const opens = (Array.isArray(raw.opens) ? raw.opens : []).flatMap((p) => {
    const o = p as Record<string, unknown>;
    const id = str(o?.id, 40), l = str(o?.label, 140);
    return id && l ? [{ id, label: l }] : [];
  });
  return {
    label, outcome, note: str(raw.note, 120),
    needs: needs.length ? needs : undefined,
    effects: effects.length ? effects : undefined,
    develops: develops.length ? develops : undefined,
    facts: (Array.isArray(raw.facts) ? raw.facts : []).map((f) => str(f, 200)).filter((f): f is string => !!f).slice(0, 4),
    opens: opens.length ? opens : undefined,
    closes: (Array.isArray(raw.closes) ? raw.closes : []).map((c) => str(c, 40)).filter((c): c is string => !!c),
    advance: raw.advance === true,
    ends: str(raw.ends, 60),
  };
}

const money = (n: number) => `¤${Math.abs(Math.round(n)).toLocaleString()}`;

/** Take an option: run its effects, change the people in it, keep what it established. */
export function choose(s: SaveState, sagaId: string, index: number): { outcome: string; consequences: string[]; ended?: string; people: string[] } | null {
  const x = sagasOf(s).list.find((q) => q.id === sagaId);
  const ch = x?.chapter;
  const o = ch?.options[index];
  if (!x || !ch || !o || locked(s, x, o)) return null;
  return apply(s, x, ch, o);
}

export function apply(s: SaveState, x: Saga, ch: Chapter, o: SagaOption): { outcome: string; consequences: string[]; ended?: string; people: string[] } {
  const week = s.arcology.week;
  const out: string[] = [];
  const a = s.arcology;
  for (const e of o.effects ?? []) {
    if ("cash" in e) { a.cash += e.cash; out.push(`${e.cash >= 0 ? "+" : "−"}${money(e.cash)}`); }
    else if ("rep" in e) { a.rep = Math.max(0, a.rep + e.rep); out.push(`${e.rep >= 0 ? "+" : "−"}${Math.abs(e.rep)} reputation`); }
    else if ("standing" in e) { a.public_standing = clamp(a.public_standing + e.standing, -10, 10); out.push(`standing ${e.standing >= 0 ? "rises" : "falls"} ${Math.abs(e.standing)}`); }
    else if ("prosperity" in e) { a.prosperity = clamp(a.prosperity + e.prosperity, 5, 200); out.push(`prosperity ${e.prosperity >= 0 ? "+" : "−"}${Math.abs(e.prosperity)}`); }
    else if ("security" in e) { a.security = clamp(a.security + e.security, 0, 100); out.push(`security ${e.security >= 0 ? "+" : "−"}${Math.abs(e.security)}`); }
    else if ("crime" in e) { a.crime = clamp(a.crime + e.crime, 0, 100); out.push(`crime ${e.crime >= 0 ? "rises" : "falls"} ${Math.abs(e.crime)}`); }
    else if ("rumor" in e) { startRumor(s, e.rumor, { salience: 6 }); out.push("people talk"); }
    else if ("toward" in e) {
      const c = charOf(x, e.toward.name);
      if (c) { c.toward = clamp(c.toward + e.toward.by, -100, 100); out.push(`${c.name.split(" ")[0]} ${e.toward.by >= 0 ? "warms to you" : "cools"}`); }
      const f = c?.face ? facesOf(s)[c.face] : undefined;
      if (f) meet(s, f);
    } else if ("treat" in e) {
      const c = charOf(x, e.treat.name);
      const p = c?.person ? s.people[c.person] : undefined;
      if (p) { applyTreatment(p, { kind: e.treat.kind, size: e.treat.size, why: `${x.title}: ${o.label}`.slice(0, 80) }, week); out.push(`${p.name.split(" ")[0]} ${/kind|kept/.test(e.treat.kind) ? "won't forget it" : "will remember that"}`); }
    } else if ("norm" in e) {
      pushNorm(s, e.norm.norm, e.norm.by, `${x.title}: ${o.label}`.slice(0, 80));
      out.push(`${NORMS[e.norm.norm].name.toLowerCase()}: the city moves ${e.norm.by > 0 ? "toward" : "away from"} it`);
    } else {
      const who = "act" in e ? e.act.name : "arousal" in e ? e.arousal.name : "libido" in e ? e.libido.name : e.fetish.name;
      const c = charOf(x, who);
      const p = c?.person ? s.people[c.person] : undefined;
      if (!p) continue;
      const first = p.name.split(" ")[0];
      if ("act" in e) {
        const r = resolveAct(s, p, e.act.act, { public: e.act.public });
        if (!("error" in r)) out.push(`${first}: ${ACT_BY_ID[e.act.act]?.name ?? e.act.act}${e.act.public ? ", in public" : ""}`);
      } else if ("arousal" in e) p.psyche.arousal = clamp(p.psyche.arousal + e.arousal.by, 0, 100);
      else if ("libido" in e) { p.psyche.libido = clamp(p.psyche.libido + e.libido.by, 0, 100); out.push(`${first}'s appetite ${e.libido.by > 0 ? "grows" : "fades"}`); }
      else if (!setByYou(p,"fetishes")) {
        let f = p.persona.fetishes.find((q) => q.name === e.fetish.fetish);
        if (!f && e.fetish.by > 0) { f = { name: e.fetish.fetish, strength: 0, known: true }; p.persona.fetishes.push(f); }
        if (f) {
          const was = f.strength;
          f.strength = clamp(f.strength + e.fetish.by, 0, Math.max(120, f.strength));
          f.known = true;
          out.push(was < 10 && f.strength >= 10 ? `${first} discovers she likes ${FETISH_NAME(f.name)}` : `${first}'s taste for ${FETISH_NAME(f.name)} ${e.fetish.by > 0 ? "deepens" : "fades"}`);
        }
      }
    }
  }
  for (const d of o.develops ?? []) {
    const c = charOf(x, d.name);
    if (!c) continue;
    if (d.now) c.now = d.now;
    if (d.turn) c.turns.push({ week, text: d.turn });
    if (d.desire) c.desire = d.desire;
    if (d.limit) c.limit = d.limit;
    if (d.secret_revealed && c.secret) { c.known = true; out.push(`you learn ${c.name.split(" ")[0]}'s secret`); }
    // Someone who isn't yours keeps what happened on their own record, outside the saga too.
    const f = c.face ? facesOf(s)[c.face] : undefined;
    if (f) { if (d.turn) note(s, f, `${x.title}: ${d.turn}`); if (d.desire) f.likes = d.desire.slice(0, 120); f.toward = c.toward; f.kept = true; }
  }
  for (const f of o.facts ?? []) if (!x.facts.includes(f)) x.facts.push(f);
  if (x.facts.length > 30) x.facts = x.facts.slice(-30);
  for (const p of o.opens ?? []) if (!x.paths.some((q) => q.id === p.id)) { x.paths.push({ ...p, state: "open" }); out.push(`a new way this could end: ${p.label}`); }
  for (const id of o.closes ?? []) { const p = x.paths.find((q) => q.id === id && q.state === "open"); if (p) { p.state = "closed"; out.push(`closed: ${p.label}`); } }

  x.history.push({ week, title: ch.title, text: ch.text, chose: o.label, outcome: o.outcome, act: x.act });
  x.chapter = undefined;
  let ended: string | undefined;
  if (o.ends) {
    const p = x.paths.find((q) => q.id === o.ends) ?? x.paths.find((q) => q.label.toLowerCase().includes(o.ends!.toLowerCase()));
    if (p) p.state = "taken";
    for (const q of x.paths) if (q.state === "open") q.state = "closed";
    x.status = "ended";
    x.ended = { week, path: p?.label ?? o.ends, text: o.outcome };
    ended = p?.label ?? o.ends;
  } else {
    if (o.advance) x.act = Math.min(x.act + 1, Math.max(0, x.acts.length - 1) + 1);
    x.due = week + (o.advance ? 2 : 1);
  }
  const people = x.cast.map((c) => c.person).filter((p): p is string => !!p && !!s.people[p]);
  return { outcome: o.outcome, consequences: out, ended, people };
}

/* ── the narrator's side ────────────────────────────────────────────────────────────────────── */

/** The arcology as a saga needs it: what makes this place this place. */
export function arcologyBrief(s: SaveState): string {
  const a = s.arcology;
  const laws = lawsLine(s);
  const household = owned(s).slice(0, 12).map((p) => { const r = read(p); return `${p.name} (${p.age}, from ${fromOf(s, p)}, ${r.label}, devotion ${Math.round(r.devotion)}, fear ${Math.round(p.bond.fear)}, resentment ${Math.round(p.bond.resentment)}${p.assignment ? `, ${p.assignment}` : ""})`; });
  const neighbours = a.neighbours.map((n) => `${n.name} to the ${n.direction} (${n.attitude >= 30 ? "friendly" : n.attitude <= -30 ? "hostile" : "wary"})`);
  return [
    `THE ARCOLOGY: ${a.name}, in week ${a.week}, and the owner of it is YOU, the player${s.player.name && s.player.name !== "you" ? ` (named ${s.player.name})` : ""}, whom people call ${s.player.address || "Master"}; the owner is the reader, written as "you" all the way through, rather than a character in the cast. As things stand there's cash of ¤${Math.round(a.cash).toLocaleString()}, reputation ${Math.round(a.rep).toLocaleString()}, the city's opinion ${a.public_standing >= 3 ? "good" : a.public_standing <= -3 ? "poor" : "mixed"}, prosperity ${Math.round(a.prosperity)}, crime ${Math.round(a.crime)}, security ${Math.round(a.security)}, ${a.population.toLocaleString()} citizens.${s.player.owned_by ? ` The player wears the collar of ${s.people[s.player.owned_by]?.name ?? "a slave"}.` : ""}`,
    cultureBrief(s) ? `HOW PEOPLE HERE BEHAVE:\n${cultureBrief(s)}` : "",
    laws,
    s.genome ? genomeBrief(s) : "",
    s.world ? worldBrief(s) : "",
    neighbours.length ? `NEIGHBOURS: ${neighbours.join(", ")}` : "",
    household.length ? `THE PLAYER'S HOUSEHOLD: ${household.join(", ")}` : "",
    weightBrief(s),
    settledBrief(s, 10),
    directionBrief(s, "story", `saga:${a.week}`),
  ].filter(Boolean).join("\n");
}

/** Her tastes as the rules hold them, for a slave of yours in the cast. */
function tastes(p: Person): string {
  const fs = p.persona.fetishes.filter((f) => f.strength >= 10 && f.name !== "none").map((f) => `${fetishBand(f.strength)} ${FETISH_NAME(f.name)} (${Math.round(f.strength)})`);
  return [
    fs.length ? fs.join(", ") : "no particular fetish yet",
    p.persona.paraphilia ? `a paraphilia, ${p.persona.paraphilia}` : "",
    p.persona.quirk ? `the quirk ${p.persona.quirk.id}` : "",
    p.persona.flaw ? `the flaw ${p.persona.flaw.id}` : "",
    `attracted to ${p.persona.attracted_to}`,
    `libido ${Math.round(p.psyche.libido)}, arousal ${Math.round(p.psyche.arousal)}`,
    p.acts && Object.keys(p.acts).length ? `and she has done ${Object.entries(p.acts).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ×${v}`).join(", ")}` : "",
  ].filter(Boolean).join(", ");
}

const castLine = (s: SaveState) => (c: SagaChar) => {
  const p = c.person ? s.people[c.person] : undefined;
  const end = (t: string) => t.trim().replace(/[.;:,]+$/, "");
  const live = p ? [currentCast(s,[p]), personality(p, c.now)].join("\n") + "\n" : "";
  return live + `· ${p?.name ?? c.name} is in this as ${end(c.role)}, and what they want is ${end(c.want)}, while what they fear is ${end(c.fear)}.${c.desire ? ` In bed, what they're after is ${end(c.desire)}, and it runs through everything else they do in this.` : ""}${c.limit ? ` They won't do ${end(c.limit)}, or not yet anyway, whatever else they might be talked into along the way.` : ""}${p ? ` As things stand, her tastes run like this, by the game's own reckoning: ${tastes(p)}.` : ""}${c.secret ? ` They're hiding something, too, which the player ${c.known ? "knows about already" : "doesn't know yet"}, and it's that ${end(c.secret)}.` : ""} Their regard for the player is ${c.toward} out of 100, and right now, where this story has got to, they're ${end(c.now)}.${c.turns.length ? ` The story has changed them along the way, like this: ${c.turns.slice(-5).map((t) => `in week ${t.week}, ${end(t.text)}`).join(". ")}.` : ""}`;
};

/** What sex is here: the law, the custom, what people wear, what the doctrines preach, and what the household wants. */
export function desireBrief(s: SaveState): string {
  const n = cultureOf(s).norms;
  const mine = societies(s).find((x) => x.kind === "yours");
  const h = mine ? household(mine) : undefined;
  const code = h?.dress?.code;
  const doctrines = Object.entries(s.arcology.doctrines ?? {}).filter(([, d]) => d && d.adoption >= 25).map(([id, d]) => { const def = DOCTRINE_BY_ID[id]; return def ? `${def.noun} (${Math.round(d.adoption)}% adopted): "${def.creed}"` : ""; }).filter(Boolean);
  const wants = owned(s).slice(0, 10).map((p) => `${p.name}: ${tastes(p)}`);
  const done = deedsOf(s).slice(-5).map((d) => `· ${d.summary}`);
  return [
    `## SEX IN THIS ARCOLOGY\nThis is where the saga lives.`,
    `What the city thinks is normal: ${NORM_IDS.map((k) => `${NORMS[k].name.toLowerCase()} ${Math.round(n[k])} (${normLine(k, n[k])})`).join(", ")}.`,
    code ? `The dress code is ${code.name}. ${code.look} Citizens wear ${code.citizen}, and slaves wear ${code.slave}${code.collar ? ` and ${code.collar}` : ""}.` : "",
    doctrines.length ? `What the doctrines preach: ${doctrines.join(", ")}.` : "",
    wants.length ? `What the household wants:\n${wants.join("\n")}` : "",
    done.length ? `What the player has done lately:\n${done.join("\n")}` : "",
  ].filter(Boolean).join("\n");
}

export const SAGA_SYSTEM = `You write the long stories of one arcology in an explicit porn game about owning people. A saga is a dirty story told in chapters, with a plot and choices in it, and it grows out of the arcology itself, out of its laws and its customs and its dress code and its doctrines, and out of what the people who live there like to fuck and how they like to do it.

The story is about sex, so every chapter has some in it, written out crudely and explicitly, and it follows what these particular people are into, their fetishes and what they want done to them and what they won't do just yet. The city's rules shape all of that, so let them show: who's allowed to watch, what passes for normal in public here, who gets punished for it, what's in fashion this season and what would be a scandal.

People change over the course of a story, and that's half the fun of it. Someone finds out they like getting pissed on, someone who wouldn't take it up the ass is begging for it by act three, someone stops being ashamed of themselves or starts to be, and when it happens, it goes down in the record. Everyone wants something and is scared of something, and most of them are hiding something as well, and sex runs through all three of those whether they'd admit it or not.

Keep the bodies and the rooms and the things in them concrete, and let everyone talk like themselves, which means dirty if they're the dirty kind. What happens in one chapter comes back weeks later in another, and everybody in it has a life of their own beyond whatever the plot needs them for.

${HOUSE_STYLE}

That same plainness covers every field you write, the premise and the endings, the chapter text and the outcomes, what people want in bed and what they won't do, so all of it goes in crude everyday words, saying what bodies do rather than reaching for a euphemism, a poetic turn or a line about how somebody feels.

${FC_VOICE}

Choices matter here, and most of them are about sex: what the player does to whom, what they allow, who they hand over to whom, and what they do in public. Each option goes somewhere different from the others, so that different people get off or get hurt, a taste gets fed or starved, the city's customs get pushed or broken, and endings open up or close, rather than three versions of the same thing in different words. At least one option costs the player something they care about. An option can need something before it can be taken, like money, reputation, a fact learned earlier, someone's regard, how far someone's taste has gone or how far the city has gone, and it still gets shown even when the player can't take it yet, so they can see what they're missing.

Everyone in it is an adult, eighteen or older, and you reply with JSON only.`;

const VOCAB = (s?: SaveState) => `In the JSON, a FETISH is one of these: ${FETISHES.filter((f) => f.id !== "none").map((f) => f.id).join(", ")}; an ACT is one of these: ${ACTS.map((a) => a.id).join(", ")}; a NORM is one of these: ${NORM_IDS.join(", ")}; and a SKILL is one of the owner's skills, which are ${s ? allSkills(s).map((k) => `${k.id} (${k.name}, the owner has ${Math.round(s.player.skills[k.id] ?? 0)})`).join(", ") : PLAYER_SKILLS.map((k) => k.id).join(", ")}. Use "act" whenever a slave of the player's has sex in the outcome, so that the game counts it, and in most chapters give at least one option that only a skilled owner can take ({"skill":{"id":"SKILL","at":N}}), such as talking someone round, frightening them off, seeing through a lie, or using the owner's own skill.`;

const OPTION_SCHEMA = `{"label":"what the player does, 4-14 words","note":"cost or risk, a few words","needs":[{"cash":N}|{"rep":N}|{"standing":N}|{"security":N}|{"fact":"a fact from FACTS"}|{"toward":{"name":"cast name","at":N}}|{"fetish":{"name":"player's slave","fetish":"FETISH","at":N}}|{"norm":{"norm":"NORM","at":±N}}|{"skill":{"id":"SKILL","at":N}}],"outcome":"what happens, 2-5 sentences of prose","effects":[{"cash":±N}|{"rep":±N}|{"standing":±1..3}|{"prosperity":±N}|{"security":±N}|{"crime":±N}|{"toward":{"name":"cast name","by":±N}}|{"treat":{"name":"one of the player's slaves in the cast","kind":"kindness|cruelty|coercion|promise_kept|promise_broken","size":1-10}}|{"rumor":"what people say"}|{"act":{"name":"player's slave","act":"ACT","public":true|false}}|{"arousal":{"name":"player's slave","by":±N}}|{"libido":{"name":"player's slave","by":±N}}|{"fetish":{"name":"player's slave","fetish":"FETISH","by":±N}}|{"norm":{"norm":"NORM","by":±1..6}}],"develops":[{"name":"cast name","now":"where they are now, a few words","turn":"how this changed them, one sentence","desire":"what they want in bed now, if it changed","limit":"what they still won't do, if it changed","secret_revealed":true|false}],"facts":["something now true that later chapters should remember"],"opens":[{"id":"short_id","label":"a new way this could end"}],"closes":["path id this rules out"],"advance":true|false,"ends":"path id, only in the last act"}`;

/** Write the bible: who, what's at stake, the acts, the ways it can end. */
export function biblePrompt(s: SaveState, x: Saga): string {
  const people = (x.seed.people ?? []).map((id) => s.people[id]).filter((p): p is Person => !!p);
  const faces = (x.seed.faces ?? []).map((k) => facesOf(s)[k]).filter((f): f is Face => !!f);
  return [
    arcologyBrief(s),
    desireBrief(s),
    x.seed.kind === "own"
      ? `## WHAT THE OWNER WANTS THIS STORY TO BE ABOUT\n${x.seed.text}\n\nThe player wrote this premise. Build the saga on it exactly as they put it, and keep every person, place and situation they name. The arcology above is the world it happens in, and it's not a reason to change what they asked for.`
      : `## WHAT IT GROWS FROM\n${x.seed.text}`,
    people.length ? "## THE PLAYER'S PEOPLE AT ITS CENTRE\n" + currentCast(s,people) + "\n" +
      people.map(p => [p.name, p.persona.background, personality(p,x.seed.text)].join("\n")).join("\n\n") : "",
    faces.length ? `## PEOPLE ALREADY MET\n${faces.map((f) => `${f.name}, ${f.pronoun}, about ${f.age}${f.nation ? `, ${f.nation}` : ""}${f.detail ? `, ${f.detail}` : ""}`).join("\n")}` : "",
    `## WRITE THE SAGA'S BIBLE
The player is the owner and is written as "you". Do NOT put the player in the cast${s.player.name && s.player.name !== "you" ? `, under their name (${s.player.name}) or any other` : ""}, because the cast is everyone else. The story happens to and around "you", and "you" make its choices.

It's a porn story, so the premise says who is going to fuck whom, how, and what's dirty or dangerous about it here, under these laws and customs: a kink someone's hiding, a body someone wants, a rival who wants your girl, a public act that would be a scandal. Write the premise and stakes crude and concrete, about bodies and acts, the way a horny friend would pitch it, never as a drama logline about feelings, trust, identity or being known. It has three to five acts, each with a sexual turn, and three to six people in it, all of them adults. Use the player's people and the people already met above by their exact names, and invent the rest with full names. At least one character must be someone who isn't the player's slave. Give three or four ways it could end, each one a different sexual outcome, said crudely: who ends up fucking whom, who's on her knees for whom in public, whose kink takes over the house, who gets sold or bred or famous for it, and what the arcology starts doing because of it.
CHECK IT MAKES SENSE. A slave knows she's the player's slave, and so does everyone in the arcology who's met her. Nothing everybody already knows can be a secret, and nothing can depend on someone not knowing what the facts above say they know. Every stake has to be something that could actually happen to these people here.

JSON: {"title":"2-5 words","premise":"2-3 crude sentences: who fucks whom and what's filthy or risky about it","stakes":"one sentence: what the player could win or lose, concretely (a body, money, standing, a kink spreading)","tone":"a few words","acts":["act 1 aim","act 2 aim","..."],"paths":[{"id":"short_id","label":"one way it ends"}],"cast":[{"name":"full name","role":"their part in this","want":"...","fear":"...","secret":"...","toward":-100..100,"now":"where they stand, a few words","desire":"what they want in bed","limit":"what they won't do, yet","pronoun":"she|he","age":N,"nationality":"...","skin":"...","hair":"colour, style","eyes":"...","detail":"one visible detail"}]}`,
    REGISTER_TAIL,
  ].filter(Boolean).join("\n\n");
}

export function chapterPrompt(s: SaveState, x: Saga, own?: string): string {
  const last = x.act >= x.acts.length - 1;
  const past = x.history.slice(0, -5).map((h) => `in week ${h.week}, ${h.title}, ${h.chose}`).join(". ");
  const recent = x.history.slice(-5).map((h) => `### ${h.title} (week ${h.week}, act ${h.act + 1})\n${h.text.slice(0, 1200)}\nTHE PLAYER CHOSE: ${h.chose}\n${h.outcome}`).join("\n\n");
  return [
    arcologyBrief(s),
    desireBrief(s),
    `## THE SAGA: ${x.title}\n${x.premise}\nStakes: ${x.stakes}${x.tone ? `\nTone: ${x.tone}` : ""}\nActs: ${x.acts.map((a, i) => `${i + 1}. ${a}${i === x.act ? " ← NOW" : ""}`).join(" ")}`,
    `## THE PEOPLE IN IT\nThis doesn't include "you".\n${x.cast.filter((c) => !isOwnerName(s, c.name)).map(castLine(s)).join("\n")}`,
    x.facts.length ? `## FACTS\nThese are established, so keep them.\n${x.facts.map((f) => `· ${f}`).join("\n")}` : "",
    `## WAYS IT COULD END\n${x.paths.map((p) => `· ${p.id}: ${p.label} [${p.state}]`).join("\n")}`,
    past ? `## EARLIER\n${past}` : "",
    recent ? `## THE LAST CHAPTERS\n${recent}` : "## THIS IS THE FIRST CHAPTER",
    own
      ? `## THE PLAYER'S OWN ANSWER to "${x.chapter?.title}"\n${own}\n\n${VOCAB(s)}
Resolve it as ONE option in the same JSON shape, where the label is what they did, in a few words, and the outcome is what happens when they do it. Be fair about it, which means that what they tried may well work, or half work, or cost them something they hadn't counted on, the way things go in a place like this. JSON: {"option": ${OPTION_SCHEMA}}`
      : `## WRITE THE NEXT CHAPTER${last ? "\nThis is the last act, so every option ends the saga by one of the open paths (set \"ends\"), and its outcome is the epilogue, saying what became of each of the people in it." : `\nThis is act ${x.act + 1} of ${x.acts.length}, and an option gets "advance": true only when it completes this act's aim.`}
Write four to eight paragraphs in the present tense, in the second person for the player, who is "you" and only ever "you", all the way through, so the player's name stays out of the third person and "the owner" is never somebody else standing in the room. Something happens in the chapter, the sex is there on the page, and somebody comes out of it changed. Then give three or four options, most of them sexual choices with sexual consequences. Every option is something YOU do, written as an order to yourself ("Bend her over the desk", "Refuse the offer"), rather than a question about what somebody else ought to do.
${VOCAB(s)}

JSON: {"title":"chapter title","text":"the chapter; paragraphs separated by blank lines","options":[${OPTION_SCHEMA}]}`,
    REGISTER_TAIL,
  ].filter(Boolean).join("\n\n");
}

export type Writer = (system: string, user: string) => Promise<{ ok: boolean; text: string; error?: string }>;

const parse = <T,>(text: string): T | null => {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const body = fenced ? fenced[1] : text;
  const a = body.indexOf("{"), b = body.lastIndexOf("}");
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(body.slice(a, b + 1)) as T; } catch { /* repair once */ }
  try { return JSON.parse(body.slice(a, b + 1).replace(/,\s*([}\]])/g, "$1")) as T; } catch { return null; }
};

/** Match a name the model gave to one of yours, a face on file, or nobody. */
function whoIs(s: SaveState, name: string): { person?: string; face?: string } {
  const k = keyOf(name);
  const p = owned(s).find((x) => keyOf(x.name) === k || keyOf(x.name.split(" ")[0]) === k);
  if (p) return { person: p.id };
  const f = findFace(s, name);
  if (f) return { face: faceKey(s, f) };
  return {};
}

export function takeBible(s: SaveState, x: Saga, raw: Record<string, unknown>): boolean {
  const title = str(raw.title, 60), premise = str(raw.premise, 800);
  const acts = (Array.isArray(raw.acts) ? raw.acts : []).map((a) => str(a, 200)).filter((a): a is string => !!a).slice(0, 5);
  const paths = (Array.isArray(raw.paths) ? raw.paths : []).flatMap((p) => { const o = p as Record<string, unknown>; const id = str(o?.id, 40), label = str(o?.label, 160); return id && label ? [{ id, label, state: "open" as const }] : []; }).slice(0, 5);
  const cast = (Array.isArray(raw.cast) ? raw.cast : []).flatMap((c): SagaChar[] => {
    const o = c as Record<string, unknown>;
    const name = str(o?.name, 48);
    // The owner is "you", not a character; a model that casts them makes two people of one.
    if (!name || isOwnerName(s, name)) return [];
    let at = whoIs(s, name);
    if (!at.person && !at.face) {
      const f = meet(s, { name, pronoun: /^he$/i.test(String(o.pronoun ?? "")) ? "he" : "she", age: num(o.age, 18, 85), nation: nationFrom(str(o.nationality, 40)), skin: str(o.skin, 40), hair: str(o.hair, 60)?.split(",")[0].trim(), hair_style: str(o.hair, 60)?.split(",").slice(1).join(",").trim() || undefined, eyes: str(o.eyes, 30), detail: str(o.detail, 120) });
      if (f) at = { face: faceKey(s, f) };
    }
    return [{ name, ...at, role: str(o.role, 160) ?? "", want: str(o.want, 200) ?? "", fear: str(o.fear, 200) ?? "", secret: str(o.secret, 300), toward: num(o.toward, -100, 100) ?? 0, now: str(o.now, 120) ?? "", desire: str(o.desire, 200), limit: str(o.limit, 200), turns: [] }];
  }).slice(0, 7);
  if (!title || !premise || acts.length < 2 || paths.length < 2 || !cast.length) return false;
  Object.assign(x, { title, premise, stakes: str(raw.stakes, 300) ?? "", tone: str(raw.tone, 80), acts, paths, cast, status: "running" as const });
  return true;
}

export function takeChapter(s: SaveState, x: Saga, raw: Record<string, unknown>): boolean {
  const title = str(raw.title, 90), text = str(raw.text, 9000);
  const options = (Array.isArray(raw.options) ? raw.options : []).map((o) => (o && typeof o === "object" ? cleanOption(s, o as Record<string, unknown>) : null)).filter((o): o is SagaOption => !!o).slice(0, 4);
  if (!title || !text || options.length < 2) return false;
  // The last act ends. If the model forgot, the first open path is where each option lands.
  if (x.act >= x.acts.length - 1) {
    const open = x.paths.filter((p) => p.state === "open");
    options.forEach((o, i) => { if (!o.ends && open.length) o.ends = open[i % open.length].id; });
  }
  x.chapter = { title, text, options, week: s.arcology.week };
  return true;
}

/** Open a saga (bible, then first chapter) or write its next chapter. */
export async function writeNext(s: SaveState, sagaId: string, write: Writer): Promise<{ ok: boolean; error?: string }> {
  const x = sagasOf(s).list.find((q) => q.id === sagaId);
  if (!x || x.status === "ended") return { ok: false, error: "no such story" };
  if (x.chapter) return { ok: true };
  if (x.status === "unwritten") {
    const res = await write(SAGA_SYSTEM, biblePrompt(s, x));
    const raw = res.ok ? parse<Record<string, unknown>>(res.text) : null;
    if (!raw || !takeBible(s, x, raw)) return { ok: false, error: res.error ?? "the narrator's outline didn't come back usable. Try again." };
  }
  const res = await write(SAGA_SYSTEM, chapterPrompt(s, x));
  const raw = res.ok ? parse<Record<string, unknown>>(res.text) : null;
  if (!raw || !takeChapter(s, x, raw)) return { ok: false, error: res.error ?? "the chapter didn't come back usable. Try again." };
  return { ok: true };
}

/** Your own answer instead of the options: the narrator resolves it into one, and it's taken. */
export async function answerOwn(s: SaveState, sagaId: string, text: string, write: Writer): Promise<{ ok: boolean; error?: string; result?: ReturnType<typeof apply> }> {
  const x = sagasOf(s).list.find((q) => q.id === sagaId);
  if (!x?.chapter || !text.trim()) return { ok: false, error: "nothing to answer" };
  const res = await write(SAGA_SYSTEM, chapterPrompt(s, x, text.trim().slice(0, 800)));
  const raw = res.ok ? parse<{ option?: Record<string, unknown> }>(res.text) : null;
  const o = raw?.option ? cleanOption(s, raw.option) : null;
  if (!o) return { ok: false, error: res.error ?? "the narrator couldn't make that into a turn. Try again." };
  if (x.act >= x.acts.length - 1 && !o.ends) o.ends = x.paths.find((p) => p.state === "open")?.id;
  // Your own answer can't spend what you don't have.
  o.effects = o.effects?.filter((e) => !("cash" in e) || e.cash >= 0 || s.arcology.cash + e.cash >= 0);
  return { ok: true, result: apply(s, x, x.chapter, o) };
}

/** "Aurelia's orders" in an option the player takes is "your orders". Only the possessive, and
 *  the bare name in a label, are safe to swap; dialogue elsewhere may say the name out loud. */
function youFor(s: SaveState, text: string | undefined): string | undefined {
  const full = s.player.name && s.player.name !== "you" ? s.player.name.trim() : "";
  if (!text || !full) return text;
  let out = text;
  for (const name of [...new Set([full, full.split(" ")[0]])].filter((n) => n.length > 1)) {
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(`\\b${esc}['’]s\\b`, "g"), "your").replace(new RegExp(`\\b${esc}\\b`, "g"), "you");
  }
  return out.charAt(0).toUpperCase() + out.slice(1);
}

/**
 * For saves where a model already cast the owner as a character: take them out of every saga's
 * cast and out of the faces on file. Runs on load.
 */
export function forgetOwnerAsStranger(s: SaveState): void {
  for (const x of s.sagas?.list ?? []) x.cast = x.cast.filter((c) => !isOwnerName(s, c.name));
  for (const [k, f] of Object.entries(s.faces ?? {})) if (isOwnerName(s, f.name)) delete s.faces![k];
}

/** Faces in running sagas are not forgotten. */
export const sagaFaces = (s: SaveState) => new Set(running(s).flatMap((x) => x.cast.map((c) => c.face).filter((f): f is string => !!f)));
