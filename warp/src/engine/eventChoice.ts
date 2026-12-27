import { eventProfile, pursuitReason } from "./pursuits";
import { storyEntry } from "./chronicle";
import { subjects } from "./dialogue";
import { eventVoice, impossibleGuard, retiredIncident, unclearEvent } from "./eventContext";
import { contactWeeks } from "./acquaintance";
import type { Person, SaveState } from "./types";

export interface ChoiceSource { motive?: unknown; trigger?: unknown; quiet?: boolean }

const camera = /\b(?:cam[ -]?girl|webcam|cam[ -]?show|onlyfans|livestream|live stream|streaming for tips|cam site|camming|go(?:es|ing)? live|perform(?:s|ing)? (?:on|for the) camera)\b/i;
const meals = /\b(?:anorexi\w*|hunger strike|starv(?:e|es|ing) herself|(?:not|barely|isn't|isn’t|stops) eating|(?:leaves|left) (?:her )?(?:plate|tray|food|meal) untouched|(?:refus\w*|won't|won’t|doesn't|hasn't|stopped|skipp\w*|missed|skips)\s+(?:to |her |any |all |a )?(?:eat\w*|food|meals?|dinner|breakfast|lunch))\b/i;

function motives(p: Person) {
  const a = p.persona;
  return [...new Set([...(a.goals ?? []), ...a.values,
    ...(a.interests ?? []), ...a.core_traits, ...p.psyche.active_states.slice(-2),
    ...(a.talents ?? []), ...a.texture, a.behavior?.quirk ?? "", a.voice?.agenda ?? ""]
    .filter(Boolean).map(x => x.slice(0, 140)))];
}

// Compare plot openings across the household, even after the names have changed.
function opening(s: SaveState, text: string) {
  const names = new Set(Object.values(s.people).flatMap(x => x.name.toLowerCase().split(/\s+/)));
  return (text.toLowerCase().match(/[\p{L}]+/gu) ?? []).filter(x => !names.has(x) && x.length > 2).slice(0, 12).join(" ");
}

export function eventChoice(s: SaveState, p: Person, facts: string[]) {
  const who = motives(p);
  const aim = pursuitReason(s,p);
  if (aim && facts.includes(aim)) who.unshift(aim.slice(0,140));
  if (!who.length) who.push("Her current mood: " + p.psyche.mood);
  const recent = (s.goings_seen ?? []).filter(x => s.arcology.week - x.week < 8);
  const triggers = [...new Set([
    ...(s.chronicle ?? []).filter(e => storyEntry(e) && e.keys.includes(p.id) && e.week >= s.arcology.week - 2).slice(-2).map(e => e.text),
    ...facts, ...p.psyche.active_states, "Current assignment: " + p.assignment
  ].filter(x => x && !retiredIncident(x)))].slice(0, 9);
  const profile = eventProfile(s,p,triggers);
  const firstPrivate = who.length + 1;
  who.push(...profile.options);
  const numbered = (xs: string[]) => xs.map((x,i) => (i+1) + ". " + x.slice(0, 180)).join("\n");
  // Keep IDs stable while ranking candidates against the current circumstances.
  const strongest = profile.priority >= 0 ? firstPrivate + profile.priority :
    subjects(p, triggers.join(" ")).filter(x => x.direct)
    .map(x => who.indexOf(x.text.slice(0, 140)) + 1).find(n => n > 0);
  const brief = [
    "## HER DECISION — " + p.name,
    "Motive choices from her record\n" + numbered(who),
    "Trigger choices from her circumstances\n" + numbered(triggers),
    strongest && "Consider motive " + strongest + " first if it fits the circumstances. A motive is private, never proof that anything happened.",
    "A hobby can set the scene. Give her a stake beyond doing or talking about it. Connect her motive to another part of her life and show how it changes the decision facing the player.",
    profile.options.length && "Pair the best fitting private preference with a goal, value or tension in this relationship. Either can drive the choice. Show the difference it makes to an action or option, even when the trigger is ordinary.",
    "Pick one of each. Set motive and trigger to the matching line numbers in the JSON. The sample numbers are placeholders. Decide what she does first and show the consequence that gives the player a choice. Preserve her voice, limits and actual time here. A former job alone establishes no current ambition. Never invent illness or shared history. If swapping her name would leave the story intact, or nothing fits, return {\"quiet\":true}.",
    eventVoice(p), profile.text,
    recent.length ? "Recent household events to avoid repeating, even with another person: " + recent.slice(-5).map(x => x.title || x.topic).join(" / ") : ""
  ].filter(Boolean).join("\n");
  const selectedTrigger = (out: ChoiceSource) => triggers[Number(out.trigger) - 1];
  function accepts(out: ChoiceSource, text: string) {
    if (out.quiet === true || !text.trim() || p.age < 18) return false;
    if (impossibleGuard(text) || unclearEvent(text)) return false;
    if (/\b(?:the way she usually does|as (?:she|you) (?:always|usually) (?:do|does)|her usual (?:seat|chair|spot) (?:at|by) your)\b/i.test(text) && contactWeeks(s, p).length < 2) return false;
    const valid = (n: unknown, xs: string[]) => {
      const index=typeof n==="string" && /^[1-9]\d*$/.test(n.trim()) ? Number(n) : n;
      return typeof index==="number" && Number.isInteger(index) && index>=1 && index<=xs.length;
    };
    if (!valid(out.motive, who) || !valid(out.trigger, triggers)) return false;
    const evidence = [who[Number(out.motive) - 1], selectedTrigger(out), p.persona.behavior?.flaw].join(" ");
    for (const theme of [camera, meals]) {
      if (theme.test(text) && (!theme.test(evidence) || recent.some(x => theme.test(x.topic ?? "")))) return false;
    }
    const key = opening(s, text);
    return key.length > 0 && !recent.some(x => x.topic && opening(s, x.topic) === key);
  }
  function remember(key: string, situation: string, title?: string, names: string[] = []) {
    s.goings_seen = [...(s.goings_seen ?? []), { week: s.arcology.week, person: p.id, key,
      title: String(title ?? "").slice(0,60), who: names, topic: situation.slice(0, 350) }].slice(-30);
  }
  return { brief, accepts, remember, selectedTrigger, triggerNumber:(text:string)=>triggers.indexOf(text)+1 };
}
