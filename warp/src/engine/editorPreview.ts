import { personalFloor, interactionBeat } from "./pursuits";
import { dossier } from "./dynamic";
import { whereabouts } from "./whereabouts";
import { reasonsOf } from "./wants";
import { weeklyMoney, valuePerson } from "./economy";
import { nextRung } from "./romance";
import { roomUpkeep, comfort } from "./rooms";
import { eventChoice } from "./eventChoice";
import { call } from "../llm";
import { floorFor, instruction, readExchange, SCENE_TOKENS, SPEAKER } from "./speaking";
import { disposition, socialRead, subjects } from "./dialogue";
import { sceneFrame, conversationCard, currentCast, personCard } from "./prompts";
import { feetOf } from "./genitals";
import { romanceOf } from "./romance";
import { dealingOf } from "./tack";
import { dialsOf, temperamentOf } from "./speech";
import type { Person, PersonMemory, SaveState } from "./types";

// Older saves acquire these records lazily. Materialize them on a private
// copy so opening Cheats never permanently rolls an untouched character.
export function editablePerson(source: Person): Person {
  const p = structuredClone(source);
  feetOf(p);
  romanceOf(p);
  temperamentOf(p);
  dialsOf(p);
  dealingOf(p);
  return p;
}

export function previewEdit(save: SaveState, person: Person, memory: PersonMemory | undefined, query: string) {
  // Both sides see the same week, query, witnesses and surroundings. Some
  // helpers look the person up by ID rather than using the argument directly.
  const p = editablePerson(person);
  const s = structuredClone(save);
  s.people[p.id] = p;
  if (memory) s.memory[p.id] = structuredClone(memory);
  else delete s.memory[p.id];
  const d = disposition(p);
  const owned = (p.status === "owned" || p.status === "indentured") && p.age >= 18;
  const simulation = owned ? [
    ["Last applied rules",p.rules_applied], ["Location", whereabouts(s,p)], ["Motives",reasonsOf(s,p)], ["Weekly finances",weeklyMoney(s,p)],
    ["Value",valuePerson(s,p)], ["Next relationship step",nextRung(s,p)],
    ["Room comfort",comfort(p)],["Room cost",roomUpkeep(p)]
  ].map(([key,v])=>key+" — "+JSON.stringify(v)).join("\n") : "";
  const floor=personalFloor(s,p,query,floorFor(p,query,{recent:"",step:s.turn+1}),`say:${s.turn+1}`);
  const scores = {
    Initiative: d.initiative, Disclosure: d.disclosure, Pushback: d.challenge,
    Curiosity: d.curiosity, Persistence: d.persistence, Tact: d.tact, Bandwidth: d.bandwidth,
  };
  return {
    scores, simulation,
    event: owned ? [dossier(s,p,query),eventChoice(s,p,[]).brief].join("\n") : "",
    social: socialRead(p),
    topics: subjects(p, query).slice(0, 2).map(x => x.text).join(" · "),
    conversation: [sceneFrame(s),conversationCard(s, p, query), currentCast(s, [p]), floor.correction || floor.activePreferences ? "" : interactionBeat(s,p,query), instruction(floor,p.name)].join("\n\n"),
    narrator: personCard(s, p, query),
  };
}

// Compare lines as a multiset. A new line at the top shouldn't highlight the
// entire card. The full text is available separately to inspect order.
export function changedLines(text: string, other: string) {
  const lines = other.split("\n");
  return text.split("\n").filter(line => {
    if (!line.trim()) return false;
    const index = lines.indexOf(line);
    if (index < 0) return true;
    lines.splice(index, 1);
    return false;
  }).join("\n");
}

// Optional paired audition. Use separate requests so a model never sees the
// alternate character or its reply. No state, transcript or bookkeeper writes.
export async function compareReplies(model: string, query: string, before: string, after: string, signal: AbortSignal) {
  if (signal.aborted || !query.trim() || before === after) return [];
  const replies: string[] = [];
  for (const card of [before, after]) {
    if (signal.aborted) return [];
    const result = await call({
      model, signal, tag: "dialogue preview", narration: true,
      temperature: 0, maxTokens: SCENE_TOKENS, json:true, shortDialogue:true,
      system: SPEAKER,
      user: card + "\n\n## THE PLAYER'S REPLY\n" + query.trim(),
    });
    if (signal.aborted) return [];
    if (!result.ok || !result.text.trim()) throw new Error(result.error || "No usable reply from the narrator.");
    const answer=readExchange(result.text,{tokens:SCENE_TOKENS,direction:"",mute:false,correction:false});
    if(answer.invalid) throw new Error("No usable reply in the comparison.");
    replies.push(answer.quiet ? "(No reply.)" : answer.prose);
  }
  return replies;
}
