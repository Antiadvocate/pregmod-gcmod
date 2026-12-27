/**
 * ASKING HER SOMETHING.
 *
 * A quiet aside, out of scene, that leaves no trace in the world. She answers as herself: her
 * voice, her register, and — the part that matters — HER KNOWLEDGE AND ONLY HERS. She answers out
 * of her own memories, her own beliefs and the facts she has actually been told. If she does not
 * know something she does not know it, and she may deflect, lie, or refuse exactly as this person
 * would.
 *
 * Nothing here writes to the world. No memory is formed, no bond moves, no clock advances. That is
 * deliberate: a channel where you can ask a woman what she thinks without it becoming an event is
 * a different and much more useful thing than another scene, and the genre has never had one.
 */
import { floorFor, instruction, readExchange, SPEAKER } from "./speaking";
import type { SaveState } from "./types";
import { call } from "../llm";
import { modelsAvailable } from "../config";
import { perceived } from "./conversation";
import { dialogueContext, condition, conversationCard, currentCast } from "./prompts";

const SYSTEM = "Answer the player's private question in character, first person. In the record, you refers to the player. Give her actual answer without narrating a scene. She may disagree, decline, or be uncertain. Respect any limits on speaking or hearing. Use only her own knowledge. Current facts take priority over beliefs and earlier recollections. Never invent shared history. Leave before and act empty. Choose how fully to answer based on the subject. If the question touches something she cares about, let her make a specific point in her own idiom.";

export async function askHer(s: SaveState, personId: string, question: string): Promise<{ ok: boolean; says: string }> {
  const p = s.people[personId];
  if (!p) return { ok: false, says: "" };
  if (!modelsAvailable()) {
    return { ok: false, says: `No model is configured, so ${p.name} can't answer free-form questions. She is ${condition(p)} and ${p.bond.read.label}.` };
  }

  // This channel is observational. Some legacy helpers initialize defaults
  // on read, so keep them off the live save.
  const view = { ...s, people: { ...s.people, [p.id]: structuredClone(p) },
    memory: { ...s.memory, [p.id]: structuredClone(s.memory[p.id]) } };
  const who = view.people[p.id];
  question=perceived(question);
  const floor=floorFor(who,question);
  const res = await call({
    sceneContext:dialogueContext(view,[who]),
    system: SPEAKER+"\n"+SYSTEM, tag:"private question", json:true, shortDialogue:true,
    user: [conversationCard(view,who,question), currentCast(view,[who]), instruction(floor,who.name),
      "Place " + s.arcology.name, "Player's question\n" + question].join("\n\n"),
    model: s.models.narrator_model,
    fallback: s.models.fallback_model,
    maxTokens: floor.tokens,
    temperature: 0.95,
  });

  if (!res.ok) return { ok: false, says: `The model didn't answer. (${res.error ?? "no model"})` };
  const answer=readExchange(res.text,floor);
  if (answer.invalid || (floor.mute && answer.prose.includes('"'))) return {ok:false,says:"No usable reply. Try again."};
  return { ok: true, says: answer.quiet ? "(No reply.)" : answer.prose };
}
