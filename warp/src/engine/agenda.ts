/**
 * WHAT SHE'S AFTER IN THIS SCENE — decided before a word of it is written.
 *
 * Her values, goals, hidden flaw and fetish, recent memories and intelligence all existed, and all
 * reached the narrator the same way: as a list of labels on her card, all at once, every scene. A
 * model handed a list averages it, and every woman came out as the same pleasant reactor, answering
 * what she was asked and bringing nothing of her own. The player's lines had a history, an opinion,
 * a change of subject; hers didn't.
 *
 * So for each scene the engine picks a few things from what she is (not all of them, and a
 * different few as the scene goes on), says how far her head reaches, and asks the narrator to
 * decide three things before the prose: what she wants out of this exchange, what she's keeping
 * back, and what she's noticed. That plan is written first, in a block the player never sees and
 * the engine strips. What she wanted is kept on the scene, so she keeps after it turn after turn
 * until she gets it or gives it up, which is behaviour no rule wrote.
 */
import type { Person, SaveState } from "./types";
import { conversationalVoice } from "./speech";
import { rng } from "./rng";
import { FETISH_BY_ID, FLAW_BY_ID } from "../data/intimacy";
import { BEHAVIOR_FLAW_BY_ID } from "../data/behavior";
import { cowed, silenced } from "./agreements";
import { tackLine, type TackKind } from "./tack";

/** How far she sees, by her head: what she notices, and what she makes of what's said. */
export const MIND: Record<Person["persona"]["intelligence"], string> = {
  impaired: "She takes everything at face value and misses a good deal of what's going on around her, so she tends to answer the words rather than what was meant by them, and now and then she answers a different question altogether.",
  slow: "She takes what's said at face value and answers the question exactly as it was put to her, and she notices what's right in front of her without quite getting round to what it means.",
  average: "She notices the obvious things, and every so often she catches what's sitting behind them as well.",
  sharp: "She notices what's sitting behind what people say, and she remembers what was said last time, and holds onto it.",
  brilliant: "She notices the thing two steps further on and connects it to something from days or weeks ago, and sometimes she's answered the question before anyone's got round to asking it.",
};

/** What she might be after or keeping back, as facts the engine can point at. */
export function agendaMaterial(s: SaveState, p: Person, seed: string): string[] {
  const r = rng(seed);
  const per = p.persona;
  const pick = <T,>(xs: readonly T[] | undefined): T | undefined => (xs?.length ? r.pick(xs) : undefined);
  const wants: string[] = [];
  const goal = pick(per.goals);
  if (goal) wants.push(`In the long run she wants ${goal.replace(/\.$/, "")}.`);
  const value = pick(per.values);
  if (value) wants.push(`She cares about ${value.replace(/\.$/, "")}.`);
  const interest = pick(per.interests);
  if (interest) wants.push(`With her own time she ${interest.replace(/\.$/, "")}.`);
  const state = pick(p.psyche.active_states);
  if (state) wants.push(`On her mind lately: ${state}.`);
  // What the owner hasn't found out yet: the things she keeps back.
  const hidden: string[] = [];
  const flaw = per.flaw && !per.flaw.known ? FLAW_BY_ID[per.flaw.id] : undefined;
  if (flaw) hidden.push(`He doesn't know this yet: ${flaw.note}`);
  const fet = per.fetishes.filter((f) => !f.known && f.strength >= 60 && FETISH_BY_ID[f.name]);
  const f = pick(fet);
  if (f) hidden.push(`He doesn't know this yet: ${FETISH_BY_ID[f.name].note}`);
  if (per.preferred_hole && !per.preferred_hole.known) hidden.push(`He doesn't know that she'd rather be fucked in her ${per.preferred_hole.hole} than anywhere else.`);
  const b = per.behavior?.flaw ? BEHAVIOR_FLAW_BY_ID[per.behavior.flaw] : undefined;
  if (b) hidden.push(`Her flaw, ${b.id}: ${b.note}`);
  // Something recent she might bring up or be sitting on.
  const week = s.arcology.week;
  const recent = (s.memory[p.id]?.episodic ?? []).filter((m) => week - m.week <= 3 && m.importance >= 5);
  const mem = pick(recent);
  const out = [...r.shuffle(wants).slice(0, 2), ...r.shuffle(hidden).slice(0, 1)];
  if (mem) out.push(`Week ${mem.week}, in her words: ${mem.content}`);
  return out;
}

// Keep a short name when unique. Shared names get an explicit plan-only label.
function planName(p: Person, people: Person[]): string {
  const first = p.name.trim().split(/\s+/)[0];
  return people.some((q) => q !== p && q.name.trim().split(/\s+/)[0].toLowerCase() === first.toLowerCase())
    ? first + " [" + p.id + "]" : first;
}

/** For the scene prompt: the plan to write first, and her material, and anyone else's. */
export function agendaBrief(s: SaveState, m: { id: string; log: { role: string }[]; agenda?: Record<string, string>; tack?: Record<string, TackKind> }, people: Person[]): string {
  if (!people.length) return "";
  // A new few things every three of your lines, so a long scene isn't one note held.
  const step = Math.floor(m.log.filter((l) => l.role === "you").length / 3);
  const blocks = people.map((p) => {
    const first = planName(p, people);
    // Too frightened to want anything out loud. What she was after before doesn't carry over: a
    // woman who just watched you kill a man doesn't come back round to her shift rota.
    if (cowed(p)) return [
      `FOR ${first.toUpperCase()}:`,
      silenced(p) ? `· She's been told to keep quiet, and she's frightened of what you'd do to her if she didn't.` : `· She's far too frightened of you right now to go after anything by talking.`,
      `· So what she WANTS out of this is just to get through it in one piece: to do as she's told, to not catch your eye, and to not end up being the next one. If there's anything else she wants, and there probably is, it only shows in what she does with her body and where she looks, because she isn't about to push for it, or explain herself, or bargain, or ask, or offer you anything you didn't ask for, and whatever she was after earlier has stopped mattering next to this.`,
    ].join("\n");
    const stuff = agendaMaterial(s, p, `${m.id}:${p.id}:${step}`);
    const voice = conversationalVoice(p);
    const last = m.agenda?.[p.id];
    return [
      `FOR ${first.toUpperCase()}:`,
      voice ? `· ${voice}` : "",
      ...stuff.map((x) => `· ${x}`),
      `· How her head works: ${MIND[p.persona.intelligence] ?? MIND.average}`,
      m.tack?.[p.id] ? `· How she plays it this time: ${tackLine(p, m.tack[p.id], `${m.id}:${p.id}:${m.log.length}`)}` : "",
      last ? `· Last time she was after this: ${last}, and she keeps after it, unless she's got it already, or been refused outright, or something bigger has come along and pushed it out of her head.` : "",
    ].filter(Boolean).join("\n");
  });
  return `## WHAT SHE'S AFTER (decide this first)
Start your reply with a block between <plan> and </plan>. The player never sees it. In it, one line for each of the owner's women who speaks in this reply, like this:
Copy the label after FOR exactly in the plan only.
NAME | WANTS: her aim | KEEPING BACK: what she leaves unsaid | NOTICED: one detail in this scene that matters to her aim | LIE: what she tells him => what's really so
Include LIE only when directed. Follow each woman's chosen approach and limits below. Let her aim shape which part of the player's words she picks up on, sidesteps or acts on. Keep the rest private. In company let them react to each other instead of taking turns answering the same question.

${blocks.join("\n\n")}`;
}

/**
 * Takes the plan off the front of a reply. Returns the reply without it, and what each woman was
 * after, by id, matched on her first name. A plan cut off before it closed is dropped up to the
 * first blank line, so it never reaches the player.
 */
export function takePlan(text: string, people: Person[]): { prose: string; wants: Record<string, string>; lies: Record<string, { said: string; truth: string }> } {
  const wants: Record<string, string> = {};
  const lies: Record<string, { said: string; truth: string }> = {};
  let body = "", prose = text;
  const closed = /<plan>([\s\S]*?)<\/plan>/i.exec(text);
  if (closed) { body = closed[1]; prose = text.slice(0, closed.index) + text.slice(closed.index + closed[0].length); }
  else {
    const open = /^\s*<plan>([\s\S]*?)(?:\n\s*\n|$)/i.exec(text);
    if (open) { body = open[1]; prose = text.slice(open[0].length); }
  }
  for (const line of body.split("\n")) {
    const w = /WANTS:\s*([^|]+)/i.exec(line);
    if (!w) continue;
    // Only the speaker field identifies her. Names in the wish may belong to someone else.
    const label = line.slice(0, w.index).replace(/^[\s*•-]+|[\s*|:–—-]+$/g, "").toLowerCase();
    const who = people.length === 1 ? people[0] : people.find((p) => planName(p, people).toLowerCase() === label);
    if (!who) continue;
    wants[who.id] = w[1].trim().replace(/[.;,\s]+$/, "").slice(0, 200);
    const l = /LIE:\s*([^|]+?)\s*(?:=>|->|→)\s*([^|]+)/i.exec(line);
    if (l && !/^(none|n\/a|nothing|no lie|-+)\b/i.test(l[1].trim())) lies[who.id] = { said: l[1].trim(), truth: l[2].trim() };
  }
  return { prose: prose.trim(), wants, lies };
}

/**
 * Streaming: the plan is held back and everything after it passes through. Anything that doesn't
 * open with a plan passes straight through once that's clear.
 */
export function planFilter(onDelta: (c: string) => void): { push: (c: string) => void; reset: () => void } {
  let held = "", state: "unsure" | "plan" | "pass" = "unsure";
  return {
    push(c: string) {
      if (state === "pass") { onDelta(c); return; }
      held += c;
      if (state === "unsure") {
        const t = held.trimStart();
        if (t.length < 6 && "<plan>".startsWith(t.toLowerCase())) return;
        if (!t.toLowerCase().startsWith("<plan>")) { state = "pass"; onDelta(held); held = ""; return; }
        state = "plan";
      }
      const end = held.toLowerCase().indexOf("</plan>");
      if (end >= 0) { const rest = held.slice(end + 7).replace(/^\s+/, ""); state = "pass"; held = ""; if (rest) onDelta(rest); }
    },
    reset() { held = ""; state = "unsure"; },
  };
}
