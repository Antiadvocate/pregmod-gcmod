import { currentPace, historyWindow, nextPace, paceCue, perceived, recentDialogue } from "./conversation";
import { isAlone } from "./alone";
import { dialogueIssue, floorFor, instruction, readExchange, SPEAKER } from "./speaking";
import { freshDelivery, staleDelivery } from "./slop";
import { actionPreferences, motiveKey, personalFloor, interactionBeat, directBoundary, signalPursuit } from "./pursuits";
import { DIALOGUE } from "./dialogue";
import { dialogueContext, sceneFrame, conversationCard, currentCast } from "./prompts";
import { actDirection, directionLine, requestedDirection, reversed } from "./partnerRoles";
import { recordContact } from "./acquaintance";
/**
 * THE SCENE TURN — two models, one world, and a set of guards that assume both of them lie.
 *
 * The narrator writes prose. The bookkeeper turns that prose into world change. Neither is
 * trusted: the narrator invents people and teleports them, and the bookkeeper files departures
 * that never happened and memories for people who were in another building. Every guard in this
 * file exists because of a specific failure of that kind, and each one degrades to "nothing
 * happened" rather than to a corrupted world.
 *
 * The turn also works with NO MODEL AT ALL. `offlineBeat` renders a plain, honest stage direction
 * from state — who is there, what their bodies are doing, what the action was — and the rest of the
 * pipeline runs identically. You lose the paragraph. You do not lose the game.
 */
import { plainer } from "./tack";
import { conversationCheck, practiseFrom } from "./player";
import { meet as meetFace } from "./faces";
import { fitOf, ownerLimp, ownerSize } from "./fit";
import { applyMarks, marksForAct } from "./marks";
import { walkIn, walkInLine, misreads, misreadLine } from "./alive";
import { coarsen, REGISTER_TAIL } from "./register";
import { continuitySlips } from "./continuity";
import { inventsLaw } from "./lawguard";
import { clipRule, captureInstructions, keep, houseRules, agreementsOf } from "./agreements";
import { setManner } from "./manner";
import { deathsFrom } from "./deaths";
import type { ActionMode, Person, SaveState, TurnEntry } from "./types";
import { call, parseJson } from "../llm";
import { modelsAvailable } from "../config";
import { BOOKKEEPER_SYSTEM, NARRATOR_SYSTEM, bookkeeperContext, digest } from "./prompts";
import { didntFollow, finishLast } from "./style";
import { applyTreatment, refresh, type Treatment } from "./obedience";
import { clamp, shove, tickPsyche, addState, band, tensionCue } from "./psyche";
import { remember, learn } from "./memory";
import { moveEdge, addRole, startRumor } from "./social";
import { snapshot } from "./state";
import { hash } from "./rng";
import { resolveAct, actDirective, type ActOutcome } from "./intimacy";
import { writeAct, summarise, type Written } from "./writer";
import { ACT_BY_ID } from "../data/intimacy";
import { getLocalImage } from "../config";
import { generateLocalImage, DEFAULT_NEGATIVE } from "../lib/diffusion";
import { controlPrompt, CONTROL_NEGATIVE } from "../lib/dollrender";
import { scenePrompt, lockSignature, portraitPrompt, visualSignature, shownAnatomy } from "./portrait";
import { captureAllowance, spendPurse } from "./allowance";
import { noteSign, reactToDirection } from "./direction";

export interface Diff {
  summary?: string;
  minutes?: number;
  location?: string;
  present_add?: string[];
  present_remove?: string[];
  psyche?: { id: string; relaxation_delta?: number; mood?: string; states_add?: string[]; states_remove?: string[] }[];
  treatment?: { id: string; kind: Treatment["kind"]; size: number; why: string }[];
  memories?: { id: string; content: string; importance?: number; charge?: string; core?: boolean }[];
  edges?: { from: string; to: string; warmth_delta?: number; trust_delta?: number; attraction_delta?: number; note?: string; roles_add?: string[] }[];
  facts_learned?: { id: string; fact: string }[];
  body?: { id: string; field: string; value: string }[];
  rumors?: { content: string; truth?: "true" | "distorted" | "false"; from?: string }[];
  canon_add?: string[];
  /** Standing instructions she accepted about how she treats the owner. */
  agreements?: { id: string; rule: string; calls?: string }[];
  agreements_drop?: { id: string; rule: string }[];
  /** How she is with a particular person, settled by this turn. Replaces what was kept for them. */
  manner?: { id: string; toward: string; how: string }[];
  marks?: { on?: string; what?: string; where?: string; text?: string }[];
  washed?: string[];
  beat?: { on?: string; what?: string }[];
  /** What the prose did to her holes: sore, stretched or torn. Checked against how she fits (engine/fit). */
  strain?: { id: string; hole?: string; what?: string; by?: string }[];
  /** What a slave paid for out of her own purse (engine/allowance). */
  spent?: { id: string; amount?: number; what?: string }[];
  /** The exchange settled what the scene was about, so carrying on would change nothing. */
  settled?: boolean;
  /** Whoever the prose killed, by id or name, and how. */
  died?: { who: string; how?: string }[];
  /** What the owner did to where the world is going: −2 fought it hard … +2 embraced it (engine/direction). */
  direction?: number;
  /** What the prose showed of it, kept so the next thing builds on it. */
  direction_sign?: string;
}

export interface TurnResult {
  prose: string;
  entry: TurnEntry;
  notes: string[];
}

const MODE_FRAME: Record<ActionMode, (a: string) => string> = {
  do: (a) => `## THE PLAYER'S ACTION\n${a}\nWrite this happening, all the way through, and how the people it involves react.`,
  say: (a) => `## THE PLAYER SAYS\n"${a}"\nWrite how the people it's said to answer and what they do about it. Don't repeat the line back.${didntFollow(a) ? `\n${didntFollow(a)}` : ""}`,
  think: (a) => `## THE PLAYER IS THINKING\nThis is silent, and nobody hears it.\n${a}\nUse it to decide what the scene pays attention to. Nobody reacts to it.`,
  story: (a) => `## DIRECTION FOR THE WRITER\nThis isn't something that happens in the scene, so never quote it.\n${a}`,
};

export async function runTurn(
  s: SaveState,
  action: string,
  mode: ActionMode = "do",
  opts?: { onDelta?: (c: string) => void; onReset?: () => void; signal?: AbortSignal },
): Promise<TurnResult> {
  const original=action;
  if(mode==="say" || mode==="do") action=perceived(action) || "(You say nothing.)";
  snapshot(s);
  const started = Date.now();
  const notes: string[] = [];
  s.turn++;

  // The scene's own clock ticks before anything is written: bodies drift toward their resting
  // point between beats, the same as they do between weeks.
  for (const p of present(s)) { p.psyche.prev_relaxation = p.psyche.relaxation; tickPsyche(p.psyche); }

  // Anything you just told them about how to treat you is kept, whatever the narrator does with it.
  if (mode === "say" && directBoundary(action)) {
    const here=present(s);
    if(here.length===1 && here[0].pursuit?.focus) signalPursuit(s,here[0],"stop");
  }
  if (mode === "say" || mode === "do") notes.push(...captureInstructions(s, action, present(s).filter((p) => p.status !== "free" || s.player.owned_by !== p.id)));
  if (mode === "say" || mode === "do") { const paid = captureAllowance(s, action, present(s).filter((p) => p.status === "owned" || p.status === "indentured")); if (paid) notes.push(paid); }
  const listeners=present(s);
  const attempt=listeners.length===1 && (mode==="say" || mode==="do") && !directBoundary(action)
    ? conversationCheck(s,listeners[0],action) : undefined;
  if (mode === "say" || mode === "do") practiseFrom(s, action);

  let prose = "";
  let tokensIn = 0, tokensOut = 0, cost = 0;
  let bookkeeping: TurnEntry["bookkeeping"] = "offline";

  const location=s.scene.location;
  const speaker=mode==="say" && listeners.length===1 ? listeners[0] : undefined;
  const pace=speaker && currentPace(s,speaker,s.scene.pace);
  let pending:string|undefined;
  let track=!!speaker && !directBoundary(action);
  let roles = "", rejected = false;
  if (modelsAvailable()) {
    // Before the digest, so someone who walks in is in the room the narrator is shown.
    const conversational = mode === "say" && present(s).length > 0;
    const beats = conversational ? "" : aliveBeats(s, action, mode);
    const cast = present(s);
    const direction = cast.length === 1 && cast[0].age >= 18 && (mode === "say" || mode === "do") ? requestedDirection(action) : undefined;
    if (direction) roles = "\n" + directionLine(s, cast[0], direction);
    const recentTurns = conversational || mode==="do" ? s.history.filter(h => h.week === s.arcology.week && h.location === s.scene.location &&
          h.present.length === cast.length && cast.every(p => h.present.includes(p.id)) && (h.mode==="say" || h.mode==="do"))
          .slice(-historyWindow(s)) : [];
    const recent=recentDialogue(recentTurns.flatMap(h=>[
      {role:"you" as const,text:h.action},{role:"scene" as const,text:h.prose}
    ]));
    const baseFloor = conversational && !direction && cast.length===1 ? floorFor(cast[0],action,directBoundary(action) ? undefined : {persuasion:attempt?.id==="charisma" ? attempt.tier : undefined,alone:isAlone(s),recent,step:s.turn,pending:!!pace?.pending}) : undefined;
    const recentAction=recentTurns.findLast(h=>(h.mode==="say" || h.mode==="do") &&
      !/^(?:continue|go on|keep going)[.! ]*$/i.test(h.action.trim()))?.action ?? "";
    const floor = baseFloor && cast[0] ? personalFloor(s,cast[0],action,baseFloor,s.turn,!!pace?.pending,perceived(recentAction)) : baseFloor;
    const actionCue=cast.length===1 && (mode==="do" || mode==="say" && direction)
      ? actionPreferences(s,cast[0],action,perceived(recentAction)) : "";
    track=track && !!floor && !floor.correction;
    const aimKey=track && floor ? JSON.stringify([s.arcology.week,s.scene.location,cast[0].id,motiveKey(cast[0]),floor.profile]) : undefined;
    const priorAim=aimKey && s.scene.privateAim?.key===aimKey ? s.scene.privateAim.text : undefined;
    let wish:string|undefined;
    const request = { narration: true, tag: "scene", sceneContext:dialogueContext(s,cast,conversational), json: !!floor, shortDialogue: !!floor,
      system: floor ? SPEAKER : conversational ? DIALOGUE : NARRATOR_SYSTEM,
      user: conversational ? [
        sceneFrame(s), ...cast.map(p => conversationCard(s,p,action,s.turn,recent,cast.length>1)),
        recent,
        currentCast(s,cast), MODE_FRAME[mode](action), roles, actionCue,
        ...cast.map(p => actionCue || floor?.correction || floor?.activePreferences ? "" : interactionBeat(s,p,action,s.turn)),
        track && pace?.pending && "Her outstanding offer, subject to the current reply: "+JSON.stringify(pace.pending),
        floor && instruction(floor,cast[0].name,priorAim),
        track && paceCue(pace),
        !floor?.correction && attempt?.cue,
      ].filter(Boolean).join("\n\n") : `${digest(s, action)}\n\n## THIS TURN\n${MODE_FRAME[mode](action)}${beats}\n${actionCue}\n${attempt?.cue ?? ""}\n\n${REGISTER_TAIL}${roles}`,
      model: s.models.narrator_model,
      fallback: s.models.fallback_model,
      onDelta: floor || direction ? undefined : opts?.onDelta,
      onReset: opts?.onReset,
      signal: opts?.signal,
      maxTokens: floor?.tokens ?? 1200,
    } as const;
    const decode = (text:string) => {
      if (!floor) return salvage(text).trim();
      const result = readExchange(text,floor);
      pending=result.pending;
      wish=result.aim ?? priorAim;
      return result.quiet ? "(No reply.)" : floor.mute && result.prose.includes('"') ? "" : result.prose;
    };
    const res = await call(request);
    if (res.ok) {
      prose = conversational ? decode(res.text) : plainer(coarsen(finishLast(salvage(res.text))), `turn:${s.turn}`);
      const style = (draft:string)=>floor ? dialogueIssue(action,draft,recentTurns.map(h=>h.prose)) : "";
      const issue=style(prose);
      const usable=!!prose && !staleDelivery(prose);
      if (conversational && (!usable || issue)) {
        const originalWish=wish, originalPending=pending;
        opts?.onReset?.();
        const again = await call({ ...request, user: request.user + "\n\n" + (issue || freshDelivery) });
        if (again.ok) {
          tokensIn += again.usage.prompt_tokens; tokensOut += again.usage.completion_tokens; cost += again.usage.cost ?? 0;
        }
        const candidate = again.ok ? decode(again.text) : "";
        if (!usable || (candidate && candidate!=="(No reply.)" && !staleDelivery(candidate) && !style(candidate) && !reversed(candidate,direction))) prose=candidate;
        else {wish=originalWish;pending=originalPending;}
        if (!prose || staleDelivery(prose)) {
          opts?.onReset?.();
          rejected = true;
          prose = "Player request — " + action;
          notes.push("Discarded the repetitive reply. Only your input was kept.");
        }
      }
      if (!rejected && reversed(prose, direction)) { rejected = true; prose = ""; notes.push("The narrator reversed the roles. Kept the stage direction."); }
      if (floor && !rejected && prose!=="(No reply.)") opts?.onDelta?.(prose);
      if (floor && prose==="(No reply.)") rejected=true;
      if(conversational)s.scene.privateAim=!rejected && aimKey && wish ? {key:aimKey,text:wish} : undefined;
      tokensIn += res.usage.prompt_tokens; tokensOut += res.usage.completion_tokens; cost += res.usage.cost ?? 0;
    } else {
      notes.push(`the narrator did not answer (${res.error ?? "unknown"}), so the turn stands as a stage direction`);
    }
  }
  if (!prose) prose = roles ? "Player request — " + action : offlineBeat(s, action, mode);

  // ── the bookkeeper ────────────────────────────────────────────────────────────────────────
  let diff: Diff | null = null;
  if (modelsAvailable() && !rejected && mode!=="think") {
    const res = await call({
      sceneContext:{owner:""}, system: BOOKKEEPER_SYSTEM,
      user: `${bookkeeperContext(s,mode==="say" ? {people:listeners,location} : undefined)}${roles}\n\n## THE TURN\nWHAT THE OWNER DID OR SAID, as a ${mode} action. Here "I" is the owner.\n${mode==="story" ? "(narrative direction only)" : action}\n\nTHE PROSE, where "you" is the owner:\n${prose}`,
      model: s.models.bookkeeper_model,
      fallback: s.models.fallback_model,
      json: true,
      signal: opts?.signal,
    });
    if (res.ok) {
      diff = parseJson<Diff>(res.text);
      if (roles && diff) diff.strain = [];
      tokensIn += res.usage.prompt_tokens; tokensOut += res.usage.completion_tokens; cost += res.usage.cost ?? 0;
      bookkeeping = diff ? (isThin(diff, prose) ? "thin" : "ok") : "failed";
      if (!diff) notes.push("the bookkeeper returned nothing usable, so nobody remembers this turn until it is re-run");
      if (bookkeeping === "thin") notes.push("the bookkeeper recorded almost nothing despite a substantial turn");
    } else {
      bookkeeping = "failed";
      notes.push(`bookkeeping failed (${res.error ?? "unknown"})`);
    }
  }

  if (diff) notes.push(...applyDiff(s, diff, prose, mode==="story" ? "" : action));
  else if (!modelsAvailable()) applyOfflineDiff(s, action, mode);

  if (mode!=="think") {
    s.scene.pace=track && !rejected && speaker && location===s.scene.location &&
      s.scene.present.length===1 && s.scene.present[0]===speaker.id
      ? nextPace(s,speaker,pace,diff,pending) : undefined;
    if(!s.scene.pace)s.scene.privateAim=undefined;
  }

  // ── detectors: what the narrator did wrong, quoted back at it next turn ────────────────────
  s.corrections = {};
  const stock = findStock(prose);
  const filler = findFiller(prose);
  if (stock) { s.corrections.stock = stock; s.integrity.fires.push({ week: s.arcology.week, kind: "stock", detail: stock }); }
  if (filler) { s.corrections.filler = filler; s.integrity.fires.push({ week: s.arcology.week, kind: "filler", detail: filler }); }
  const maxim = findMaxim(prose);
  if (maxim) { s.corrections.maxim = maxim; s.integrity.fires.push({ week: s.arcology.week, kind: "maxim", detail: maxim }); }
  const contrast = findContrast(prose);
  if (contrast) { s.corrections.contrast = contrast; s.integrity.fires.push({ week: s.arcology.week, kind: "contrast", detail: contrast }); }
  const echo = findEcho(prose, action);
  if (echo) { s.corrections.echo = echo; s.integrity.fires.push({ week: s.arcology.week, kind: "echo", detail: echo }); }
  const reprint = findReprint(prose, s);
  if (reprint) { s.corrections.reprint = reprint; s.integrity.fires.push({ week: s.arcology.week, kind: "reprint", detail: reprint }); }
  if (s.integrity.fires.length > 200) s.integrity.fires = s.integrity.fires.slice(-200);

  const entry: TurnEntry = {
    turn: s.turn,
    week: s.arcology.week,
    action:original, mode, prose,
    summary: diff?.summary ?? offlineSummary(s, action, mode),
    present: [...s.scene.present],
    location: s.scene.location,
    time: s.scene.time,
    bookkeeping,
    tokens_in: tokensIn, tokens_out: tokensOut, cost,
  };
  if (mode === "say" && entry.present.length === 1 && s.people[entry.present[0]]) recordContact(s, s.people[entry.present[0]]);
  s.history.push(entry);
  if (s.history.length > 200) s.history.shift();
  s.telemetry.push({ turn: s.turn, ms: Date.now() - started, tokens_in: tokensIn, tokens_out: tokensOut, cost, ts: Date.now() });
  if (s.telemetry.length > 300) s.telemetry.shift();

  advanceClock(s, diff?.minutes ?? 10);
  for (const p of present(s)) refresh(p, s.memory[p.id]);
  return { prose, entry, notes };
}

/**
 * AN ACT, PLAYED AS A SCENE.
 *
 * The interaction loop, end to end: the engine resolves what actually happened to her (arousal,
 * the nervous system, bond, resentment, skills, whatever she has just found out about herself),
 * hands the narrator that as law, and — where a local sampler is configured — paints the moment.
 * The prose and the picture are downstream of the resolution, never the other way round, so a
 * model that refuses, times out or writes something else does not change a single number.
 */
export async function runActTurn(
  s: SaveState,
  personId: string,
  actId: string,
  opts?: { onDelta?: (c: string) => void; onReset?: () => void; onImage?: (url: string) => void; onProgress?: (n: string) => void; public?: boolean; signal?: AbortSignal; lead?: boolean },
): Promise<{ outcome: ActOutcome | { error: string }; prose: string; notes: string[]; written?: Written; turn?: number }> {
  const p = s.people[personId];
  if (!p) return { outcome: { error: "she is not here" }, prose: "", notes: [] };

  snapshot(s);
  const outcome = resolveAct(s, p, actId, { public: opts?.public });
  if ("error" in outcome) return { outcome, prose: "", notes: [] };
  marksForAct(s, p, ACT_BY_ID[actId], !!outcome.finished);
  // Written before the model is asked, so there is always a scene on the page even while the
  // narrator is thinking, and a scene left behind if it never answers.
  const direction = actDirection(actId);
  const written = writeAct(s, p, outcome, { lead: opts?.lead });

  s.turn++;
  if (!s.scene.present.includes(personId)) s.scene.present.push(personId);
  const act = ACT_BY_ID[actId];
  const notes: string[] = [];
  let prose = "";
  let tokensIn = 0, tokensOut = 0, cost = 0;

  if (modelsAvailable()) {
    const res = await call({ narration: true, tag: "act",
      system: NARRATOR_SYSTEM,
      user: `${digest(s, act.name, p.id)}\n\n${actDirective(s, p, outcome)}`,
      model: s.models.narrator_model,
      fallback: s.models.fallback_model,
      onDelta: direction ? undefined : opts?.onDelta,
      onReset: opts?.onReset,
      signal: opts?.signal,
      maxTokens: 1500,
      temperature: 0.8,
      presence: 0.3,
    });
    if (res.ok) {
      prose = plainer(finishLast(salvage(res.text)), `act:${s.turn}`);
      if (reversed(prose, direction)) { prose = ""; notes.push("The narrator reversed the roles. Used the written scene."); }
      tokensIn = res.usage.prompt_tokens; tokensOut = res.usage.completion_tokens; cost = res.usage.cost ?? 0;
    } else notes.push(`the narrator did not answer (${res.error ?? "unknown"})`);
  }
  if (!prose) prose = [...written.paragraphs, written.said ? `"${written.said}"` : ""].filter(Boolean).join("\n\n");

  const entry: TurnEntry = {
    turn: s.turn, week: s.arcology.week,
    action: act.name, mode: "do", prose,
    summary: summarise(p, outcome),
    present: [...s.scene.present], location: s.scene.location, time: s.scene.time,
    bookkeeping: modelsAvailable() && !notes.length ? "ok" : "offline",
    tokens_in: tokensIn, tokens_out: tokensOut, cost,
  };
  s.history.push(entry);
  if (s.history.length > 200) s.history.shift();
  advanceClock(s, 45);

  // The picture is the caller's (engine/paint), after the prose is on the page: it used to be
  // painted here, and the scene waited on the GPU before a word of it showed.
  refresh(p, s.memory[p.id]);
  return { outcome, prose, notes, written, turn: entry.turn };
}

/** Her portrait, on demand. The clause that draws her is locked the first time and reused after. */
export async function paintPortrait(s: SaveState, personId: string, onProgress?: (n: string) => void): Promise<string | null> {
  const p = s.people[personId];
  if (!p || !getLocalImage()) return null;
  lockSignature(p, getLocalImage()?.prompt_style === "tags" ? "tags" : "natural");
  const { prompt, seed } = portraitPrompt(p);
  const img = await generateLocalImage({ prompt, seed, aspect: "portrait", onProgress });
  p.body.portrait_url = img.url;
  p.body.portrait_seed = img.seed;
  return img.url;
}

/**
 * THE REALISTIC PASS, OVER THE FIGURE THE GAME ALREADY DREW.
 *
 * The caller hands in a PNG of the vector doll — see lib/dollrender.ts for why that is the whole
 * trick — and it goes to the sampler as a ControlNet image. What comes back is the same body, at
 * the same proportions, in the same pose, made of skin instead of flat colour.
 *
 * The prompt is deliberately thin. The control image is already carrying her shape, and a prompt
 * that describes it again only gives the sampler a second opinion to argue with; the words are
 * left to do material and light, which is what the line art cannot say.
 */
export async function paintRealistic(
  s: SaveState, personId: string, poseDataUrl: string,
  opts?: { denoise?: number; onProgress?: (n: string) => void },
): Promise<string | null> {
  const p = s.people[personId];
  if (!p || !getLocalImage()) return null;
  const dialect = getLocalImage()?.prompt_style === "tags" ? "tags" : "natural";
  lockSignature(p, dialect);
  const worn = p.clothes === "no clothing" ? (dialect === "tags" ? "nude" : "wearing nothing") : `wearing ${p.clothes}`;
  const img = await generateLocalImage({
    prompt: controlPrompt(`${p.body.visual_signature ?? visualSignature(p, dialect)}, ${worn}${shownAnatomy(p, dialect) ? `, ${shownAnatomy(p, dialect)}` : ""}`),
    negative: `${CONTROL_NEGATIVE}, ${DEFAULT_NEGATIVE}`,
    pose: poseDataUrl,
    denoise: opts?.denoise ?? getLocalImage()?.pose_denoise ?? 0.72,
    seed: p.body.portrait_seed ?? (hash(p.id) % 2147483647),
    aspect: "portrait",
    onProgress: opts?.onProgress,
  });
  p.body.portrait_url = img.url;
  p.body.portrait_seed = img.seed;
  return img.url;
}

function present(s: SaveState): Person[] {
  return s.scene.present.map((id) => s.people[id]).filter(Boolean) as Person[];
}

/* ── APPLYING THE DIFF, WITH THE GUARDS ON ─────────────────────────────────────────────────── */

/** Whether a rule the bookkeeper wants to keep was actually said by the owner: it has to share real
 *  words with what the owner said. Without this a slave's own terms ("he sits at my table first")
 *  were filed as the owner's standing orders and read back to every later scene as law. */
export function ownerSaidIt(rule: string, said: string): boolean {
  const words = (t: string) => new Set(t.toLowerCase().match(/[a-z']{4,}/g) ?? []);
  const a = words(rule), b = words(said);
  let n = 0;
  for (const w of a) if (b.has(w)) n++;
  return n >= 2 || (a.size > 0 && n / a.size >= 0.4);
}

// A side conversation has its own witnesses and location. Never leave its room
// or previous-occupant list on the main scene, even if a malformed diff throws.
export function applySceneDiff(s: SaveState, scene: { people: Person[]; location: string }, diff: Diff, prose: string, said: string): void {
  const before = s.scene;
  s.scene = { ...before, present: scene.people.map((p) => p.id), location: scene.location };
  try {
    applyDiff(s, { ...diff, present_add: [], present_remove: [], location: undefined }, prose, said);
  } finally {
    s.scene = before;
  }
  s.scene.present = s.scene.present.filter((id) => s.people[id]?.status !== "dead");
  for (const p of scene.people) refresh(p, s.memory[p.id]);
}

export function applyDiff(s: SaveState, d: Diff, prose: string, said?: string): string[] {
  const notes: string[] = [];
  // A writer can still contradict the save after a retry. Don't teach that
  // contradiction to the next turn as a first-person memory or permanent fact.
  const witnesses = present(s);
  const disputed = !!witnesses.length && continuitySlips(s, prose, witnesses).length > 0;
  const reliable = (id: string, text: string) => {
    const p = s.people[id];
    if (!p || !text || inventsLaw(s, text)) return false;
    if (!disputed && !/\b(?:years? old|always|last time|pregnant|known each other|been here|owned me)\b/i.test(text)) return true;
    return !continuitySlips(s, `"${text}"`, [p]).length;
  };
  // Nothing that adds clauses, exemptions or amendments to a law gets recorded as true.
  d = {
    ...d,
    canon_add: disputed ? [] : d.canon_add?.filter((c) => !inventsLaw(s, c)),
    rumors: d.rumors?.filter((r) => !inventsLaw(s, r.content)),
    memories: d.memories?.filter((m) => reliable(m.id, m.content)),
    facts_learned: d.facts_learned?.filter((f) => reliable(f.id, f.fact)),
  };
  const wasPresent = new Set(s.scene.present);
  // Where the world is going: what the owner did to it this turn, and what the scene showed of it.
  if (typeof d.direction === "number") reactToDirection(s, d.direction, d.summary ?? said ?? "");
  if (d.direction_sign) noteSign(s, d.direction_sign);
  // What this turn left on people's bodies, and what one of them just did.
  applyMarks(s, d);

  // LOCATION
  if (d.location && d.location !== s.scene.location) {
    s.scene.location = d.location;
    s.scene.arrivals_pending = [];
  }

  // PRESENCE — with the departure evidence guard. A character who was in the room when the turn
  // began cannot be moved out of it unless the PROSE shows them leaving. The failure this stops is
  // specific and silent: the bookkeeper empties a room the narrator wrote as full, and the next
  // turn opens on nobody.
  for (const id of d.present_remove ?? []) {
    if (!wasPresent.has(id)) continue;
    const p = s.people[id];
    if (!p) continue;
    if (!showsDeparture(prose, p.name)) {
      notes.push(`bookkeeping correction: ${p.name} stays, because the prose never showed her leave`);
      continue;
    }
    s.scene.present = s.scene.present.filter((x) => x !== id);
  }
  for (const id of d.present_add ?? []) {
    if (!s.people[id] || s.scene.present.includes(id)) continue;
    // Nobody arrives without a door: the name has to be on the page.
    if (!prose.toLowerCase().includes((s.people[id].name || "").toLowerCase())) {
      notes.push(`bookkeeping correction: ${s.people[id].name} was not written into the room`);
      continue;
    }
    s.scene.present.push(id);
  }
  s.scene.present_prev = [...wasPresent];

  // Only witnesses learn. Everything below this line is restricted to people who were in the room.
  const witness = (id: string): boolean => wasPresent.has(id) || s.scene.present.includes(id);

  for (const row of d.psyche ?? []) {
    const p = s.people[row.id];
    if (!p || !witness(row.id)) continue;
    if (typeof row.relaxation_delta === "number") shove(p.psyche, clamp(row.relaxation_delta, -4, 4));
    if (row.mood) p.psyche.mood = row.mood.slice(0, 40);
    for (const st of row.states_add ?? []) addState(p.psyche, st.slice(0, 60), s.arcology.week);
    for (const st of row.states_remove ?? []) {
      p.psyche.active_states = p.psyche.active_states.filter((x) => x !== st);
      delete p.psyche.state_ages[st];
    }
  }

  for (const t of d.treatment ?? []) {
    const p = s.people[t.id];
    if (!p || !witness(t.id)) continue;
    applyTreatment(p, { kind: t.kind, size: clamp(t.size ?? 3, 0, 10), why: (t.why ?? "").slice(0, 120) } as Treatment, s.arcology.week);
  }

  for (const m of d.memories ?? []) {
    const p = s.people[m.id];
    const mem = s.memory[m.id];
    if (!p || !mem || !witness(m.id)) continue;
    remember(mem, {
      content: m.content.slice(0, 200),
      week: s.arcology.week,
      importance: clamp(m.importance ?? 5, 0, 10),
      charge: (["warm", "cold", "sharp", "dull", "bright"].includes(String(m.charge)) ? m.charge : "dull") as "warm",
      where: s.scene.location,
      core: !!m.core,
    });
  }

  for (const e of d.edges ?? []) {
    if (!s.people[e.from] && e.from !== "owner") continue;
    if (!s.people[e.to] && e.to !== "owner") continue;
    moveEdge(s.edges, e.from, e.to, {
      warmth: clamp(e.warmth_delta ?? 0, -25, 25),
      trust: clamp(e.trust_delta ?? 0, -25, 25),
      attraction: clamp(e.attraction_delta ?? 0, -15, 15),
    });
    for (const role of e.roles_add ?? []) addRole(s.edges, e.from, e.to, role.slice(0, 30));
  }

  // Bodies are real: what the prose did to her holes stays done, as far as the sizes allow.
  for (const x of d.strain ?? []) {
    const p = s.people[x.id];
    const hole = x.hole === "vagina" || x.hole === "anus" || x.hole === "throat" ? x.hole : undefined;
    if (!p || !witness(x.id) || !hole || (hole === "vagina" && p.body.vagina === null)) continue;
    // Whose it was: one of yours with a cock, or the owner.
    const by = x.by && x.by !== "owner" ? s.people[x.by] : undefined;
    // A limp owner's cock never went in, whatever the prose said.
    if (!by && ownerLimp(s)) continue;
    const f = fitOf(p, hole, by?.body.dick ? by.body.dick : ownerSize(s).size, s);
    const week = s.arcology.week;
    // A cock far smaller than the hole can't make it sore, whatever the prose said: that soreness
    // went on her card and the next scene had her wincing again.
    if ((x.what === "sore" && f.over > -1.5) || f.over > 0) (p.health.sore ??= {})[hole] = Math.max(p.health.sore?.[hole] ?? -1, week + (f.word === "damage" ? 2 : 1));
    if (x.what === "stretched" && f.over > 0 && hole !== "throat") {
      if (hole === "vagina") { p.body.vagina = Math.min(10, (p.body.vagina ?? 0) + 1); p.body.hymen = false; }
      else p.body.anus = Math.min(4, (p.body.anus ?? 0) + 1);
    }
    if (x.what === "torn" && (f.word === "struggle" || f.word === "damage") && hole !== "throat" && !p.health.injuries.some((i) => !i.healed_week && i.what === `torn ${hole === "vagina" ? "pussy" : "ass"}`)) {
      p.health.injuries.push({ what: `torn ${hole === "vagina" ? "pussy" : "ass"}`, severity: f.over > 5 ? "grave" : "notable", week });
      p.health.health = Math.max(-100, p.health.health - (f.over > 5 ? 18 : 8));
    }
  }

  for (const f of d.facts_learned ?? []) {
    const mem = s.memory[f.id];
    if (mem && witness(f.id)) learn(mem, f.fact.slice(0, 160), s.arcology.week);
  }

  for (const b of d.body ?? []) {
    const p = s.people[b.id];
    if (!p || !witness(b.id) || typeof b.value !== "string" || disputed) continue;
    if (b.field === "appearance_now") p.body.appearance_now = b.value.slice(0, 200);
    else if (b.field === "clothes") p.clothes = b.value.slice(0, 60);
    else if (b.field === "collar") p.collar = b.value.slice(0, 60);
  }

  for (const r of d.rumors ?? []) {
    startRumor(s, r.content.slice(0, 160), { truth: r.truth ?? "true", from: r.from && s.people[r.from] ? r.from : undefined });
  }

  // Standing orders she agreed to, kept for every scene after this one.
  for (const a of (d.agreements ?? []).slice(0, 3)) {
    if (!a?.rule || (a.id !== "household" && !witness(a.id))) continue;
    const rule = clipRule(String(a.rule));
    const calls = a.calls ? String(a.calls).slice(0, 32) : undefined;
    if (said !== undefined && (calls ? !said.toLowerCase().includes(calls.toLowerCase()) : !ownerSaidIt(rule, said))) continue;
    if (a.id === "household") { keep(houseRules(s), { rule, week: s.arcology.week, by: "you", calls }); if (calls) s.player.address = calls; }
    else if (s.people[a.id]) keep(agreementsOf(s.people[a.id]), { rule, week: s.arcology.week, by: "you", calls });
  }
  for (const a of d.agreements_drop ?? []) {
    if (!a?.rule || (a.id !== "household" && !witness(a.id))) continue;
    const list = a.id === "household" ? houseRules(s) : s.people[a.id] ? agreementsOf(s.people[a.id]) : null;
    if (list) { const i = list.findIndex((x) => x.rule.toLowerCase().includes(String(a.rule).toLowerCase().slice(0, 20))); if (i >= 0) list.splice(i, 1); }
  }

  // Whoever died in it is dead, one of yours or anybody else (engine/execute).
  if (Array.isArray(d.died) && d.died.length) {
    const seen = s.scene.present.filter((id) => s.people[id]).length > 1;
    for (const line of deathsFrom(s, d.died.map((x) => ({ who: String(x?.who ?? ""), how: x?.how ? String(x.how) : undefined })), { seen, why: d.summary })) s.canon.push(line.endsWith("dead") ? `${line}, killed in week ${s.arcology.week}${d.summary ? `: ${d.summary}` : ""}` : line);
    s.scene.present = s.scene.present.filter((id) => s.people[id]?.status !== "dead");
  }

  // What she paid for herself, out of her own allowance.
  for (const x of (d.spent ?? []).slice(0, 3)) {
    const p = x?.id ? s.people[x.id] : undefined;
    if (p && witness(p.id) && Number(x.amount) > 0) spendPurse(p, Number(x.amount));
  }

  // How she is with a particular person, kept for every scene after this one.
  for (const m of (d.manner ?? []).slice(0, 4)) {
    const p = m?.id ? s.people[m.id] : undefined;
    if (!p || !witness(p.id) || !m.toward || !m.how) continue;
    setManner(s, p, String(m.toward), String(m.how), "scene");
    // Someone she's settled how she is with is someone: put them on file, so her card keeps them
    // (it drops names nobody in the save has; engine/manner).
    const first = String(m.toward).trim().split(/\s+/)[0].toLowerCase();
    if (!Object.values(s.people).some((x) => x.name.split(" ")[0].toLowerCase() === first)) meetFace(s, { name: String(m.toward).trim() });
  }

  // Canon is a constraint on what may exist, so it is the one field a single turn cannot spray.
  for (const c of (d.canon_add ?? []).slice(0, 2)) {
    const text = c.slice(0, 200);
    if (!s.canon.includes(text)) s.canon.push(text);
  }
  if (s.canon.length > 30) s.canon = s.canon.slice(-30);

  return notes;
}

const DEPART = /\b(left|leaves|leaving|exits?|exited|went out|walked out|headed off|withdrew|dismissed|gone|stepped out|sent (her|him|them) (away|back|out))\b/i;
/** Somebody else doing the leaving, in the same sentence as the person who is not. */
const OTHER_SUBJECT = /\b(the others|everyone else|everybody else|the rest of them|they|we|the guards?|the crowd)\b/i;

/**
 * DID THE PROSE ACTUALLY SHOW THIS PERSON GOING?
 *
 * The first version of this asked whether a departure verb appeared within 160 characters of the
 * name, which is the shape Weft's guard has, and it passes this sentence:
 *
 *     Mara was still sitting there when the others left the floor above.
 *
 * — a sentence that says the exact opposite. A proximity window cannot tell whose verb it is. So:
 * work sentence by sentence, require the verb to come AFTER the name, and reject when somebody
 * else is standing between the two doing the leaving. Name probes use each word of the name,
 * because prose says "Mara left" and never "Mara Volkova left".
 */
export function showsDeparture(prose: string, name: string): boolean {
  const probes = [name, ...name.split(/\s+/)].filter((w) => w.length > 2);
  for (const sentence of prose.split(/(?<=[.!?])\s+/)) {
    for (const probe of probes) {
      const at = sentence.toLowerCase().indexOf(probe.toLowerCase());
      if (at < 0) continue;
      const after = sentence.slice(at + probe.length);
      const verb = DEPART.exec(after);
      if (!verb) continue;
      const between = after.slice(0, verb.index);
      if (OTHER_SUBJECT.test(between)) continue;   // it is somebody else who left
      return true;
    }
  }
  return false;
}

/** Someone walks in, or she hears you wrong: decided from the house, not asked of the model. */
/** Nobody walks in on a scene on a dice roll and she doesn't mishear one: both used to be thrown in
 *  here every few turns and read as the writer losing the plot. Kept as a hook, empty. */
function aliveBeats(_s: SaveState, _action: string, _mode: ActionMode): string {
  return "";
}

/* ── DETECTORS ─────────────────────────────────────────────────────────────────────────────── */

/** The handful of stock gestures a model reaches for when it has nothing to say. Only these: a
 *  woman who won't look at you, fidgets or drops her shoulders is a person, and an earlier, wider
 *  list taught the narrator to strip every human thing out of a scene. */
const FILLER = /\b(breath (catches|caught|hitches|hitched)|throat (moves|moved|works|worked)|jaw (tightens|tightened|works|worked)|something (tightened|shifted|flickered|passed|hardened|softened) (in|across|behind)|the rhythm falters|exhales? through (her|his|their) nose)\b/i;

/** The assistant's stock lines and stage business, turning up in people's mouths. Quoted back to
 *  whichever writer goes next, so it isn't written twice. */
const STOCK: RegExp[] = [
  /\bI'?ll be (honest|straight|frank) with you\b/i, /\bto be (honest|frank)\b/i, /\bI'?m not asking\b[^.?!]*\bI'?m telling\b/i,
  /\bone more thing\b/i, /\blike a shield\b/i, /\bdoesn'?t wait to be asked\b/i, /\b(hand|fingers) on the (door|handle)\b/i,
  /\bI'?m done guessing\b/i, /\bso you know (where|what)\b/i, /\bnot saying (that|this|it) to\b/i, /\bfrom my side\b/i,
  /\bmeans it, (he|she) does\b/i, /\brain (still )?(dark|dripping|beading|running) (on|off|from)\b/i, /\bwhat do you tell (him|her|them)\b/i,
  /\bwhat'?s it (going to|gonna) be\b/i, /\bI need you to (understand|know)\b/i, /\bwhere (I|we) stand\b/i,
  /\b(coat|boots|hair|shoulders|sleeves?) (still )?(streaming|wet|dripping|grey|dusty|soaked)\b/i, /\b(dust|rain|soot|mud) still\b/i,
  /\b(rain|wind|storm) (hammers|lashes|throws|batters|beats)\b/i, /\bwith a jaw like\b/i, /\bwithout blinking\b/i,
  /\byour call,? (boss|sir|master)?\b/i, /\bI'?m not here to be\b/i, /\bI'?m here because\b/i, /\btaps (it|one|the \w+) with a (finger|fingernail)\b/i,
  // Purple prose for sensation, taken out of the house style's word lists (quoting them put them in
  // context) and caught here instead, after the fact.
  /\bwaves? of (pleasure|heat|sensation)\b/i, /\belectricity (shoots|shot|runs|ran|crackles|crackled)\b/i, /\bfire in (her|his|my|your) veins\b/i,
  /\bcoiled tension\b/i, /\bcame undone\b/i, /\b(her|his) body sang\b/i, /\bstars (behind|in front of) (her|his) eyes\b/i, /\bmelt(s|ed)? into (you|him|her)\b/i, /\bevery nerve\b/i,
];

export function findStock(prose: string): string | undefined {
  // The one that spans two sentences: "I'm not asking you to. I'm telling you."
  const across = /I'?m not asking[^"]{0,80}?I'?m telling( you)?\.?/i.exec(prose);
  if (across) return across[0].slice(0, 180);
  for (const sentence of prose.split(/(?<=[.!?"])\s+/)) if (STOCK.some((re) => re.test(sentence))) return sentence.trim().slice(0, 180);
  return undefined;
}

/** Remember the last stock line any writer produced, or forget it once one writes clean. */
export function noteStock(s: SaveState, prose: string): void {
  const hit = findStock(prose);
  if (hit) s.corrections.stock = hit; else delete s.corrections.stock;
}

/** For any writer's prompt: what the last one did that it shouldn't have. */
export function stockLine(s: SaveState): string {
  return s.corrections.stock ? `## DON'T WRITE THIS AGAIN\nLast time the writer put this in: "${s.corrections.stock}". It's a stock line, and nobody in this game talks like that. Give people something of their own to say, or nothing.` : "";
}

/** A sentence of filler body language standing in for the action. Quoted back next turn. */
export function findFiller(prose: string): string | undefined {
  for (const sentence of prose.split(/(?<=[.!?])\s+/)) {
    if (sentence.includes('"')) continue;
    if (FILLER.test(sentence)) return sentence.trim().slice(0, 180);
  }
  return undefined;
}

const QUOTED = /"([^"]{3,160})"/g;
/** Fragments and closed sayings: "Not like this." "Almost." "Some things don't need saying." */
const APHORISM = /\b(always|never|everyone|everybody|nobody|no one|people|the world|life|men|women|some things|that's how it|that is how it)\b/i;

/** A portable line of wisdom or a dramatic fragment where a person should have said something. */
export function findMaxim(prose: string): string | undefined {
  for (const m of prose.matchAll(QUOTED)) {
    const said = m[1].trim();
    const words = said.split(/\s+/);
    if (APHORISM.test(said) && !/\b(I|you|we|me|my|your)\b/.test(said) && words.length <= 18) return said;
  }
  // Narration that ends a paragraph on a fragment: "Almost." "Not quite." "Not yet."
  for (const para of prose.split(/\n+/)) {
    const last = para.trim().split(/(?<=[.!?])\s+/).at(-1) ?? "";
    if (!last.includes('"') && /^(almost|not quite|not yet|not like this|not really|just barely|nothing more|and then nothing)[.!]?$/i.test(last)) return last;
  }
  return undefined;
}

/** The narrator telling the player what it isn't before what it is ("Not the way a slave says it to
 *  her owner. She says it like it's been sitting in her chest for weeks."), or vouching for a
 *  feeling instead of showing it ("She means it. Everything about her says so."). The first move a
 *  model makes when it wants a line to sound like it matters. */
const NOT_OPENER = /^(not|it's not|it isn't|it wasn't|this isn't|this wasn't|that isn't|that wasn't)\b[^"]{0,140}[.!?]$/i;
const NOT_BUT = /\b(it's|it is|it was|this is|this was|that's|that was) not\b[^."]{1,80}[,;:]\s*(it's|it is|it was|but|this is|that's)\b/i;
const VOUCH = /^(and )?(she|he|they) (means|meant|mean) (it|every word( of it)?)[.!]$|^everything about (her|him|them) says so[.!]$|^(she|he) (can't|couldn't) hold it (in )?any ?(more|longer)[.!]$|^there's no mistaking it[.!]$/i;
export function findContrast(prose: string): string | undefined {
  for (const sentence of prose.split(/(?<=[.!?])\s+/)) {
    const t = sentence.trim();
    if (!t || t.includes('"')) continue;
    if (NOT_OPENER.test(t) || NOT_BUT.test(t) || VOUCH.test(t)) return t.slice(0, 180);
  }
  return undefined;
}

/** The narrator handing the owner's own line back — quoted at them or demanded again. */
export function findEcho(prose: string, action: string): string | undefined {
  const a = action.trim().toLowerCase().replace(/[^a-z0-9 ]/g, "");
  if (a.split(/\s+/).length < 5) return undefined;
  const p = prose.toLowerCase().replace(/[^a-z0-9 ]/g, "");
  return p.includes(a) ? action.trim().slice(0, 140) : undefined;
}

/** The narrator reprinting its own previous turn. */
export function findReprint(prose: string, s: SaveState): string | undefined {
  const prev = s.history.at(-1)?.prose;
  if (!prev) return undefined;
  const sentences = prose.split(/(?<=[.!?])\s+/).filter((x) => x.length > 40);
  for (const sen of sentences) if (prev.includes(sen.trim())) return sen.trim().slice(0, 160);
  return undefined;
}

function isThin(d: Diff, prose: string): boolean {
  const filed = (d.psyche?.length ?? 0) + (d.memories?.length ?? 0) + (d.edges?.length ?? 0) + (d.treatment?.length ?? 0);
  return filed === 0 && prose.split(/\s+/).length > 120;
}

/** Prose salvage: models wrap the turn in headers, labels, or an unclosed preamble. Take the story. */
export function salvage(raw: string): string {
  let t = raw.trim();
  t = t.replace(/^\s*(?:#+\s*)?(?:turn\s*\d+|scene|narration|response)\s*[:\-—]?\s*/i, "");
  t = t.replace(/^\s*```[a-z]*\s*/i, "").replace(/```\s*$/i, "");
  // A model that "redrafts" hands you two versions; the last one is the one it meant.
  const redraft = /(?:^|\n)\s*(?:final|revised|draft\s*2)\s*[:\-—]\s*\n?/i.exec(t);
  if (redraft) t = t.slice(redraft.index + redraft[0].length);
  return t.trim();
}

/* ── THE OFFLINE PATH ──────────────────────────────────────────────────────────────────────── */

/** No key, no local server: the turn still happens, rendered as a stage direction from state. It
 *  is deliberately plain rather than pretending to be prose — a flat true sentence is better
 *  company than a generated one that is wrong. */
export function offlineBeat(s: SaveState, action: string, mode: ActionMode): string {
  const people = present(s);
  const lines: string[] = [];
  lines.push(`${s.scene.time} — ${s.scene.location}.`);
  if (mode === "say") lines.push(`You say: "${action}"`);
  else if (mode === "think") lines.push(`(You think: ${action})`);
  else if (mode === "story") lines.push(`[direction: ${action}]`);
  else lines.push(`You ${action.replace(/^i\s+/i, "")}.`);
  if (!people.length) lines.push(`Nobody is here.`);
  for (const p of people) {
    const cue = tensionCue(p.psyche);
    const mood = p.psyche.mood && p.psyche.mood !== band(p.psyche) && p.psyche.mood !== "flat" ? `, ${p.psyche.mood}` : "";
    lines.push(`${p.name} — ${band(p.psyche)}${cue ? `, ${cue}` : ""}. ${p.bond.read.label}${mood}.`);
  }
  return lines.join("\n");
}

function offlineSummary(s: SaveState, action: string, mode: ActionMode): string {
  return `${mode === "say" ? "Said" : mode === "think" ? "Thought" : "Did"}: ${action.slice(0, 120)} (${s.scene.present.length} present)`;
}

/** With no bookkeeper, the engine still records the one thing it can be sure of: the people in the
 *  room registered that the owner was there and did something. */
function applyOfflineDiff(s: SaveState, action: string, mode: ActionMode): void {
  if (mode === "think" || mode === "story") return;
  for (const p of present(s)) {
    const mem = s.memory[p.id];
    if (mem) remember(mem, { content: `the owner: ${action.slice(0, 120)}`, week: s.arcology.week, importance: 3, charge: "dull", where: s.scene.location });
  }
}

/** Time. The scene clock and the week clock are the same clock, read at different resolutions. */
export function advanceClock(s: SaveState, minutes: number): void {
  const m = /Week (\d+), (\w+) (\d{2}):(\d{2})/.exec(s.scene.time);
  const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  let week = s.arcology.week, dayIdx = 0, hh = 9, mm = 0;
  if (m) { week = Number(m[1]); dayIdx = Math.max(0, days.indexOf(m[2])); hh = Number(m[3]); mm = Number(m[4]); }
  mm += clamp(minutes, 0, 720);
  hh += Math.floor(mm / 60); mm %= 60;
  dayIdx += Math.floor(hh / 24); hh %= 24;
  if (dayIdx > 6) { dayIdx=6; hh=23; mm=59; }    // the week ends when you end it, not when the clock says so
  s.scene.time = `Week ${week}, ${days[dayIdx]} ${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}
