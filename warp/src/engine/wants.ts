import { hasPending } from "./pending";
import { proposalBlend, proposalProfile, activePlan, pursuitReason, onHold } from "./pursuits";
import { approachWeight, characterVoice, disposition } from "./dialogue";
import { retiredIncident } from "./eventContext";
import { eventChoice, type ChoiceSource } from "./eventChoice";
import { continuitySlips } from "./continuity";
/**
 * WHAT SHE WANTS THIS WEEK — and whether it's worth bothering you with.
 *
 * With a model on, this replaces both the stock per-slave events (the escape attempt, the
 * breakdown, the feud, the nervous request for "a warmer blanket") and the two requests a week
 * that used to arrive whether or not anybody had a reason. Instead every woman in the house is read
 * for REASONS, each one a fact the engine can point at: a friend of hers was sold this week, a law
 * that just passed says something about women like her, she was refused last week and hasn't let
 * it go, she's thirty weeks pregnant, she's afraid of you, her room is worse than everyone's, a
 * thread left open between you. Reasons add up. Only a woman with enough of them gets an event,
 * one a week at most (two if the house is boiling). A ready personal initiative
 * follows its own clock, independent of unrelated requests.
 *
 * The model then writes what she wants out of all that, tied to what happened this week (the
 * snapshot) and her own goals. Answers use the closed effect table.
 */
import { fromOf } from "./origins";
import { keepingFew, theFew } from "./fewslaves";
import type { PendingEvent, Person, SaveState } from "./types";
import { read } from "./obedience";
import { experienced } from "./character";
import { romanceOf } from "./romance";
import { lawsOf } from "./court";
import { LAW_BY_ID } from "../data/laws";
import { hotHooks } from "./chronicle";
import { comfort } from "./rooms";
import { bansBrief, isBanned } from "./bans";
import { agreementsBrief } from "./agreements";
import { PLACE_BY_ID, PLACE_BY_NAME } from "../data/places";
import { call, parseJson } from "../llm";
import { coarsen, REGISTER_TAIL } from "./register";
import { gearLine } from "./makeup";
import { anatomyLock } from "./genitals";
import { dialogueContext, currentCast, sceneFrame, HOUSE_STYLE, NOT_PAPERWORK, personCard } from "./prompts";
import { PLAIN_RULES } from "./style";
import { chronicleBrief } from "./chronicle";
import { DYNAMIC_EFFECTS, effectList } from "./dynamic";
import { ACT_BY_ID } from "../data/intimacy";
import { EXTRA_BY_ID } from "../data/rooms";
import { betweenEvents, rulesLine } from "./houserules";
import { directionBrief, leanAsk, leansFrom, noteSign } from "./direction";
import { aroundBrief, cityPicture } from "./snapshot";

export interface Reason { tag: string; why: string; weight: number; /** Happened this week, as opposed to how things have been for a while. */ fresh?: boolean }

/** Tags that are always something that just happened. */
const FRESH = new Set(["friend", "rival", "law", "standing", "room", "talk", "home", "thread"]);

/** Every reason she has to want something this week, with how much it weighs. */
export function reasonsOf(s: SaveState, p: Person): Reason[] {
  const week = s.arcology.week - 1;
  const r = read(p, s.memory[p.id]);
  const rom = romanceOf(p);
  const out: Reason[] = [];
  const x = disposition(p);
  // Salience changes which real reasons enter the event brief and how much
  // each counts. Health, danger and urgent news retain their full weight.
  const salience: Record<string, number> = {
    friend: .85 + .45 * (p.persona.conscience ?? .5),
    rival: .7 + .6 * x.challenge,
    anger: .7 + .6 * x.challenge,
    thread: .65 + .7 * x.persistence,
    home: .7 + .6 * x.curiosity,
    talk: .75 + .5 * x.tact,
    standing: .7 + .6 * x.disclosure,
  };
  const log = s.event_log ?? {};
  const add = (tag: string, why: string, weight: number, fresh = FRESH.has(tag)) => {
    if (weight <= 0) return;
    // Something she's already had her say about weighs less until it changes.
    const said = log[`wanttag:${p.id}:${tag}`];
    const stale = !fresh && said !== undefined && s.arcology.week - said < 12 ? 0.35 : 1;
    out.push({ tag, why, weight: weight * stale * (salience[tag] ?? 1), fresh });
  };

  // People she cares about, and people she can't stand.
  for (const e of s.edges.filter((x) => x.from === p.id)) {
    const o = s.people[e.to];
    if (!o) continue;
    if (e.warmth > 40 && o.exit_week !== undefined && o.exit_week >= week) add("friend", `${o.name}, who she's close to, was ${o.status === "dead" ? "killed or died" : o.status === "sold" ? "sold" : "let go"} this week${o.exit_note ? ` (${o.exit_note})` : ""}.`, 4.5);
    if (e.warmth > 40 && o.status === "owned" && (o.psyche.state !== "intact" || o.health.health < -30)) add("friend", `${o.name}, who she's close to, is in a bad way (${o.psyche.state !== "intact" ? o.psyche.state : "ill"}).`, 2.5, false);
    if (e.warmth < -35 && o.status === "owned" && (o.romance?.since_week ?? -9) >= week) add("rival", `${o.name}, who she can't stand, just went up in the owner's favour.`, 2.5);
    if (e.attraction > 60 && o.status === "owned" && betweenEvents(s)) add("desire", `She wants ${o.name}, and it's getting hard to hide.`, 1.2);
  }

  // The laws, especially new ones.
  for (const x of lawsOf(s)) {
    const l = LAW_BY_ID[x.id];
    if (!l) continue;
    const fresh = x.week >= week - 1;
    const hurts = (l.pull.cruelty ?? 0) > 0 || (l.pull.personhood ?? 0) < 0;
    const helps = (l.pull.personhood ?? 0) > 0 || (l.pull.manumission ?? 0) > 0 || (l.pull.cruelty ?? 0) < 0;
    const minds = hurts ? 0.6 + p.persona.conscience + p.bond.resentment / 100 : helps ? 0.5 + p.bond.hope / 100 : 0.5;
    if (fresh) add("law", `The owner just made a law, the ${l.name}: "${l.text}" It changes something for her.`, 2.2 * minds);
  }

  // Her body and her days.
  if (p.womb.fetuses.length && p.womb.weeks >= 28) add("body", `She's ${p.womb.weeks} weeks pregnant.`, 1.8);
  if (p.health.health < -30) add("body", `She's ill (health ${p.health.health}).`, 2);
  if (p.health.energy < 15) add("body", "She's exhausted.", 1.2);
  if (!onHold(s,p) && p.psyche.arousal > 80) add("body", "She's aroused right now.", 1.2 * (p.psyche.libido / 60));
  if (p.health.addiction > 40) add("body", "She has a chemical dependency.", 1.5);

  // What she likes, and what she's worked out the owner likes. Sex is the coin of the house, and
  // plenty of the women in it are good at it, enjoy it, or have learned to spend it to stay safe.
  if (!onHold(s,p) && p.psyche.state !== "broken") {
    if (experienced(p)) add("pleasure", "She has experience. Let her own preferences decide how she feels about using it.", 1.8, false);
    if (p.psyche.libido > 60) add("pleasure", `She has a high libido (${Math.round(p.psyche.libido)}). This says nothing about her wishes right now.`, 1 + p.psyche.libido / 80, false);
    const fierce = ["arrogant", "bitchy", "liberated", "spiteful"].includes(p.persona.behavior?.flaw ?? "");
    if (!fierce && p.bond.fear >= 35 && r.devotion < 40) add("angle", "She's frightened of the owner and is trying to figure out what will keep her safe. She may try to please him without knowing what will work.", 2 + p.bond.fear / 50, false);
  }

  // How she is with you.
  if (r.flight_risk > 0.3) add("flight", `There is a risk she may run. No plan or attempt is established.`, 3 + r.flight_risk * 3);
  if (p.psyche.state === "fracturing") add("breaking", "She's coming apart.", 3.5);
  if (p.bond.resentment > 60) add("anger", "She resents you, a lot, and it's near the surface.", 2.5);
  if (p.bond.hope < 15 && r.trust > -20) add("hope", "She's lost hope that anything here will get better.", 2);
  if (rom.since_week >= week && rom.standing !== "property") add("standing", `She just became your ${rom.standing}.`, 3);
  if (rom.dominion >= 40) add("standing", "She has real say over you now and uses it.", 1.5, false);
  // One of the only ones: the owner's weight on her, and it wants out. Fresh the week it crosses a line.
  const few = s.player.few;
  const felt = few && keepingFew(s) ? few.power[p.id] ?? 0 : 0;
  if (felt >= 30) add("only", `She's one of only ${theFew(s).length === 1 ? "one" : "two"} women the owner keeps, and she feels it (${Math.round(felt)} out of 100). She's bolder, prouder and more in love, and she's starting to act in the owner's name.`, 1.5 + felt / 30, few!.leaked?.[p.id] === s.arcology.week - 1);
  const refused = Object.entries(p.counters).filter(([k, v]) => k.startsWith("ask_refused:") && week - v <= 2);
  if (refused.length) add("refused", "You refused her something in the last two weeks.", 1.8);

  // Where she sleeps.
  const others = Object.values(s.people).filter((o) => o.status === "owned" && o.id !== p.id);
  const mean = others.length ? others.reduce((n, o) => n + comfort(o), 0) / others.length : 0;
  if (comfort(p) < mean - 3) add("room", "Her living conditions are less comfortable than the household average.", 1.4, false);

  // What happened in the house this week that touches her.
  const about = s.rumors.filter((x) => x.about === p.id && x.week >= week);
  if (about.length) add("talk", `People are talking about her: ${about[0].content}.`, 2);
  const came = Object.values(s.people).filter((o) => o.origin.acquired_week >= week && o.status === "owned" && o.id !== p.id && o.origin.nationality === p.origin.nationality);
  if (came.length) add("home", `${came[0].name}, from ${fromOf(s, p) === fromOf(s, came[0]) ? "the same place she came from" : fromOf(s, came[0])}, just arrived in the house.`, 2.2);
  if (p.economics.weeks_owned > 0 && p.economics.weeks_owned % 52 === 0) add("home", `It's a year to the week since she was brought here.`, 2.5);

  // What the week report says happened to her, and what you did to her this week.
  const report = s.reports.at(-1);
  const mine = (report?.week === week ? report.lines : []).filter((l) => l.person === p.id && !retiredIncident(l.text) && l.weight >= 4 && !/^.{0,40} wants something\.$/.test(l.text)).slice(0, 2);
  for (const l of mine) add("week", `This week: ${l.text.split(/\n/)[0].slice(0, 200)}`, 1.6 + Math.min(1.5, (l.weight - 4) / 4), true);
  const done = (s.chronicle ?? []).filter((e) => e.week >= week && e.keys.includes(p.id)).slice(-2);
  for (const e of done) add("you", `What you did with her this week: ${e.text.slice(0, 200)}`, 2, true);

  // The detector supplies a trend, never a scripted incident or a prior conversation.
  for (const t of s.threads ?? []) {
    if (t.ended || t.pending !== undefined || t.misses || t.heat < 20 || !Object.values(t.cast).includes(p.id)) continue;
    const participants = Object.values(t.cast).map(id => s.people[id]?.name).filter(Boolean);
    add("trend:" + t.kind, "Possible tension (" + t.kind + ") involving " + participants.join(", ") + ". " + t.facts.join(" "), 2.5, false);
  }
  // Threads left open between you.
  for (const h of hotHooks(s, [p.id]).slice(0, 2)) add("thread", `Left open from week ${h.week}: ${h.hook}`, 2.5);

  const aim = pursuitReason(s,p);
  if (aim) add("pursuit",aim,5 + 2*x.initiative,true);
  return out.sort((a, b) => b.weight - a.weight);
}

/** How much she has going on, with a cooldown for unrelated requests. */
export function wantScore(s: SaveState, p: Person, reasons = reasonsOf(s, p)): number {
  const last = (s.event_log ?? {})[`want:${p.id}`];
  const cool = last !== undefined && s.arcology.week - last < 4 ? 0.25 : 1;
  const voice = p.persona.attachment?.style === "anxious" ? 1.15 : p.persona.attachment?.style === "avoidant" ? 0.85 : 1;
  const score=reasons.reduce((n, r) => n + r.weight, 0) * cool * voice * approachWeight(p);
  if (!reasons.some(r => r.tag === "pursuit")) return score;
  if (last === s.arcology.week) return 0;
  // A ready initiative has already earned its place via the personal clock.
  // An unrelated recent request should not keep a quieter character off the list.
  return Math.max(score, WANT_THRESHOLD * 1.5);
}

export const WANT_THRESHOLD = 5;

/** Who has enough going on to carry an event this week. Usually nobody or one; two only when the
 *  house is boiling. */
export function pickWants(s: SaveState): { p: Person; reasons: Reason[]; score: number }[] {
  const pool = Object.values(s.people)
    .filter((p) => (p.status === "owned" || p.status === "indentured") && p.age >= 18 && !p.governs && p.psyche.state !== "broken" && !hasPending(s,p.id))
    .filter(p => s.event_log?.["want:"+p.id] !== s.arcology.week)
    .map((p) => { const reasons = reasonsOf(s, p); return { p, reasons, score: wantScore(s, p, reasons) }; })
    // Something has to have happened: how things have been for weeks is not, on its own, an event.
    .filter((x) => x.score >= WANT_THRESHOLD && (x.reasons.length >= 2 || x.reasons.some(r=>r.tag==="pursuit")) && (x.reasons.some((r) => r.fresh) || x.score >= WANT_THRESHOLD * 1.6))
    .sort((a, b) => b.score - a.score ||
      ((s.event_log ?? {})["want:" + a.p.id] ?? -1) - ((s.event_log ?? {})["want:" + b.p.id] ?? -1));
  // A house that had one last week needs more to have one again.
  const last = (s.event_log ?? {})["want:last"];
  const bar = last !== undefined && s.arcology.week - last <= 1 ? WANT_THRESHOLD * 1.5 : WANT_THRESHOLD;
  const out = pool.filter((x) => x.score >= bar).slice(0, 1);
  if (out.length && pool[1] && pool[1].score >= WANT_THRESHOLD * 2) out.push(pool[1]);
  return out;
}

export const WANT_SYSTEM = `You write one event for Free Cities, an adult text game about owning an arcology where slavery is legal and ordinary. It's about ONE of the owner's slaves and what SHE wants this week, which might be to get something, stop something, change something, say something, or do something about her situation, whether by asking, bargaining, sulking, scheming, seducing, defying or running.

How to build it:
- Start from HER REASONS THIS WEEK, which are facts the game found. Pick the one or two that matter most to her and build what she wants out of them, filtered through who she is (her background, her career before, her personality, her fetishes and her flaws), how she stands with the owner, and the laws she lives under.
- Tie it to THIS WEEK. Something that actually happened, a person, a law, a sale, a rumour, the war or the weather, is the reason it's happening now, so name it.
- Keep her reactions specific. Whether a frightened woman withdraws or curries favour depends on her own habits. A story can be as filthy as sad. Neither her job nor any single trait dictates her decision.
- Write one or two short paragraphs in the second person and the present tense, ending where the owner has to answer, with her words in her own voice.

Then give three or four choices for the owner, each a real alternative. At least one of them lets it go.

${NOT_PAPERWORK}

${HOUSE_STYLE}

Output ONE strict JSON object and nothing else:
{"motive":1,"trigger":1,"title":"2-5 words","situation":"...","options":[{"label":"what you do, 2-9 words","note":"a few plain words for the player, like \"she won't forget it\" or \"costs you ¤2,000\", and never the effect's description","effect":"effect id","value":"optional"}],"hook":"what this leaves open for later, or empty"}`;

// The full current profile informs the decision. Only the influences that
// actually shaped this move carry forward as part of the welcomed proposal.
export const INITIATIVE_SYSTEM = `Write one character-initiated event between adults. No player prompt. She wants something specific with the player. Read the entire profile and decide what she wants them to experience together. Let the current opportunity, her personality, circumstances and actual limits determine how she starts.
Show the first action she takes herself and a concrete, optional invitation. Choose the motives that fit this opportunity. A quieter interest can lead when it fits better. Combine them in one recognizable romantic or sexual advance. Let conflicting or premature wishes wait. Strength sets importance, never permission. A chore, countdown, or general request to be in charge is insufficient. Keep profile labels and planning out of the prose.
Use non-graphic second person, present tense. No invented history, participants, props, promises or player actions. A prior welcome means the player said yes to an idea. They have NOT performed it. No praise for imaginary conduct. Never restate terms, ask for the same thing again, or recount last time. Put the next action in the scene now. Let a different part of her profile change what she actually does next. Stop for the player's decision.
Return JSON only. If unsuitable return {"quiet":true}.`;

type InitiativeDraft = {
  title?: string; situation?: string; dialogue?: string; invitation?: string;
  offer?: string; intention?: string; evidence?: Record<string,string>; quiet?: boolean;
  assumedPlayerAction?: string | null;
};

const normalized = (text:string) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu)?.join(" ") ?? "";
const filled = (text:unknown): text is string => typeof text === "string" && !!normalized(text);

// Only published drafts should consume a character's weekly opportunity.
type AcceptDraft = (seed:string)=>boolean;
async function generateInitiative(s:SaveState, p:Person, reasons:Reason[], reason:Reason, plan:NonNullable<ReturnType<typeof activePlan>>, accept:AcceptDraft): Promise<PendingEvent|null> {
  const ids = proposalBlend(s,p,plan.focus);
  if (!ids.length || hasPending(s,p.id)) return null;
  const choice = eventChoice(s,p,[reason.why]);
  const trigger = choice.triggerNumber(reason.why);
  const week = s.arcology.week;
  const profile = proposalProfile(p,ids);
  const last = p.pursuit?.last;
  const next = p.pursuit?.intention;
  // The record is of an answer, never a performed act. Even an old save
  // with a sequence of instructions must not carry poses into the new week.
  const history = plan.stage > 0 && last?.result === "encourage" ? {
    weekOfAnswer:last.week, welcomedIdea:last.proposal, confirmedPerformance:false,
    interests:p.pursuit?.blend, privateWish:next
  } : undefined;
  const place = PLACE_BY_NAME[s.scene.location] ?? PLACE_BY_ID[s.scene.location];
  const recent = reasons.filter(r => r.tag !== "pursuit" && r.fresh && !isBanned(s,r.why)).slice(0,3);
  const exchange=(s.moments??[]).filter(m=>m.person===p.id && !m.others?.length && (m.updated??m.week)>=week-1)
    .flatMap(m=>m.log.filter(l=>!l.disputed && (l.week??m.week)>=week-1 && l.text.trim())
      .map(l=>({week:l.week??m.week,role:l.role,text:l.text.slice(0,320)})))
    .filter(l=>!isBanned(s,l.text)).sort((a,b)=>a.week-b.week).slice(-3);
  const user = [
    sceneFrame(s), place && "Location privacy: "+place.privacy,
    currentCast(s,[p]), gearLine(p), anatomyLock(p), characterVoice(p), rulesLine(s), agreementsBrief(s,p), bansBrief(s),
    "Arousal "+p.psyche.arousal+"/100. Values: "+p.persona.values.join(", ")+". Personal interests: "+(p.persona.interests??[]).join(", "),
    exchange.length && "Recent exchange as background only. Do not resume a past location or treat a suggestion as an event. "+JSON.stringify(exchange),
    "Her current circumstances: "+p.assignment+", "+p.psyche.mood+". "+p.persona.core_traits.join(", "),
    p.psyche.active_states.length && "How she feels: "+p.psyche.active_states.join(", "),
    recent.length && "Relevant circumstances this week, only if useful: "+recent.map(r => r.why).join(" "),
    "Her initiative: "+reason.why,
    "Complete private profile (ID, role, strength, motivation):\n"+profile,
    history && "Previous decision record: "+JSON.stringify(history),
    "For each ID actually expressed, describe how her invitation embodies that specific adult dynamic and who takes which role. A shared object, word or routine activity alone is insufficient. Omit unrelated IDs. Never copy the profile into evidence.",
    history && "NEW MEETING in week "+week+". They start apart. The ONLY result of that earlier proposal was a yes to the idea. Nothing is in progress. Treat privateWish as a desire, discarding any assumptions inside it. Have her take a fresh step she can do alone, before the player moves or speaks. It must make sense if they have had no contact since that answer. Do not recap, repeat a request or give feedback on things the player never did.",
    ids.length > 1 && "Show several compatible interests through the same action. Give each a distinct reason to matter.",
    JSON.stringify({
      ...(history ? {assumedPlayerAction:"What prior performance by the player does this require? Must be null. If it needs any, choose a different move."} : {}),
      title:"Short title", situation:"One complete sentence placing her and showing her first move.",
      dialogue:"Her actual words. Invite the player to a specific intimate experience she wants.",
      invitation:"A short summary of the offer she just made.",
      evidence:Object.fromEntries(ids.map(id => [id, ""])),
      offer:"Short player option welcoming only this step",
      intention:"Her private goal for a DIFFERENT meeting next week. Write a short infinitive starting with 'to'. A desired experience, no instructions, actions in progress or assumptions. Under 140 characters."
    })
  ].filter(Boolean).join("\n");
  const res = await call({narration:true, tag:"want", sceneContext:dialogueContext(s,[p]), system:INITIATIVE_SYSTEM, user, model:s.models.narrator_model,
    fallback:s.models.fallback_model, json:true, shortDialogue:true, maxTokens:1400, temperature:.85});
  if (!res.ok) return null;
  const out = parseJson<InitiativeDraft>(res.text);
  if (!out || out.quiet || !filled(out.dialogue) || !filled(out.situation) ||
      !filled(out.invitation) || !filled(out.intention) || !filled(out.offer) ||
      !out.evidence || Array.isArray(out.evidence) || typeof out.evidence !== "object") return null;
  if (history && out.assumedPlayerAction != null && out.assumedPlayerAction !== "") return null;
  const live = activePlan(s,p);
  if (!live?.ready || live.focus !== plan.focus || live.stage !== plan.stage || s.arcology.week !== week ||
      hasPending(s,p.id) || profile !== proposalProfile(p,proposalBlend(s,p,live.focus)) ||
      last !== p.pursuit?.last || next !== p.pursuit?.intention) return null;

  // The action can be in narration or speech. Exact quote checks discarded
  // paraphrased offers and summaries of gestures, especially across weeks.
  const evidence = out.evidence;
  if (Object.keys(evidence).some(id => !ids.includes(id))) return null;
  const blend = ids.filter(id => filled(evidence[id]) && normalized(evidence[id]).length >= 4 &&
    normalized(evidence[id]) !== normalized(id));
  // Readiness determines when she can ask, not the content of the offer.
  if (!blend.length) return null;
  const seed = out.situation.trim()+"\n\n“"+out.dialogue.trim().replace(/^["“]|["”]$/g,"")+"”";
  const invitation = out.invitation.trim();
  const intention = out.intention.trim();
  const title = filled(out.title) ? out.title.trim().slice(0,60) : "A proposal";
  // A work setting is fine. The invitation itself cannot just be a chore.
  if (/\b(?:paperwork|reports?|accounts?|filing|rota|shifts?|invoices?|laundry|cleaning|chores?)\b/i.test(invitation) &&
      !/\b(?:kiss\w*|intima\w*|romanc\w*|flirt\w*|lover\w*|caress\w*|sex\w*|date|fantas\w*)\b/i.test(out.dialogue)) return null;
  if (seed.length > 2400 || normalized(invitation) === normalized(intention) ||
      (plan.stage && last?.proposal && normalized(invitation) === normalized(last.proposal)) ||
      !choice.accepts({trigger,motive:1},seed) || continuitySlips(s,seed,[p]).length ||
      isBanned(s,[title,seed,invitation,out.offer,intention].join(" "))) return null;
  if(!accept(seed))return null;
  (s.event_log ??= {})["want:"+p.id] = week;
  s.event_log["want:last"] = week;
  choice.remember("want:"+p.id,seed,title);
  return {id:"want-"+week+"-"+p.id,kind:"dynamic",person:p.id,week,severity:"notable",
    seed,written:{model:res.model,title},
    proposal:{invitation:invitation.slice(0,500),focus:plan.focus,stage:plan.stage,intention:intention.slice(0,140),blend},
    options:[
      {id:"plan:yes",label:out.offer.trim().slice(0,90),note:"Encourage this step only"},
      {id:"plan:later",label:"Not now",note:last?.result==="later"?"Close after a second deferral":"Pause for four weeks"},
      {id:"plan:stop",label:"Drop it",note:"Stop private approaches until you reopen them"}
    ]};
}

/** Write her event. Null when there's no model or it came back unusable. */
export async function generateWant(s: SaveState, p: Person, reasons: Reason[], snapshot: string, accept:AcceptDraft=()=>true): Promise<PendingEvent | null> {
  const plan=activePlan(s,p);
  const aim=reasons.find(r=>r.tag==="pursuit");
  if (aim && plan?.ready && aim.weight >= reasons[0].weight) return generateInitiative(s,p,reasons,aim,plan,accept);
  reasons=reasons.filter(r=>r.tag!=="pursuit");
  if(!reasons.length)return null;
  const choice = eventChoice(s, p, reasons.slice(0, 6).map(r => r.why));
  const res = await call({ narration: true, tag: "want", sceneContext:dialogueContext(s,[p]),
    system: WANT_SYSTEM,
    user: [
      `## HER\n${personCard(s, p)}`,
      chronicleBrief(s, [p.id], 8),
      cityPicture(s),
      aroundBrief(s,{publicOnly:true}),
      directionBrief(s, "event", `want:${p.id}`),
      `## HER REASONS THIS WEEK\n${reasons.slice(0, 6).map((r) => `· ${r.why}`).join("\n")}`,
      rulesLine(s),
      `## EFFECT IDS\n${effectList()}\nACT IDS: ${Object.keys(ACT_BY_ID).join(", ")}\nROOM ITEM IDS: ${Object.keys(EXTRA_BY_ID).join(", ")}`,
      leanAsk(s),
      PLAIN_RULES,
      REGISTER_TAIL,
      choice.brief,
    ].filter(Boolean).join("\n\n"),
    model: s.models.narrator_model,
    fallback: s.models.fallback_model,
    json: true,
    maxTokens: 1100,
    temperature: 0.95,
  });
  if (!res.ok) return null;
  const out = parseJson<ChoiceSource & { offer?:string; intention?:string; title?: string; situation?: string; options?: { label?: string; note?: string; effect?: string; value?: string | number; toward?: number }[]; hook?: string; sign?: string }>(coarsen(res.text));
  if (typeof out?.situation !== "string" || !Array.isArray(out.options) || !choice.accepts(out, out.situation)) return null;
  if (isBanned(s, [out.title, out.situation, out.hook].join(" ")) || continuitySlips(s, out.situation, [p]).length) return null;
  const selected = reasons.find(r => r.why === choice.selectedTrigger(out));
  const known = (id: string) => !!DYNAMIC_EFFECTS[id];
  const kept = out.options.filter((o) => o?.label && o.effect && known(String(o.effect))).slice(0, 4);
  const options = kept
    .map((o, i) => ({ id: `d${i}:${o.effect}:${o.value ?? ""}`, label: String(o.label).slice(0, 80), note: o.note ? String(o.note).slice(0, 90) : undefined }));
  if (options.length < 2 || !accept(out.situation.slice(0,2400))) return null;
  const week = s.arcology.week;
  (s.event_log ??= {})[`want:${p.id}`] = week;
  s.event_log["want:last"] = week;
  // Only the selected reason goes on cooldown.
  if (selected) s.event_log[`wanttag:${p.id}:${selected.tag}`] = week;
  choice.remember("want:" + p.id, out.situation, out.title);
  noteSign(s, out.sign);
  return {
    id: `want-${week}-${p.id}`,
    kind: "dynamic",
    person: p.id,
    seed: String(out.situation).slice(0, 2400),
    options,
    week,
    severity: selected?.tag === "flight" || selected?.tag === "breaking" ? "major" : "notable",
    written: { model: res.model, title: out.title ? String(out.title).slice(0, 60) : undefined },
    hook: out.hook ? String(out.hook).slice(0, 200) : undefined,
    leans: leansFrom(kept, options.map((o) => o.id)),
  };
}
