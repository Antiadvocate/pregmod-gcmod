import { acquaintance } from "./acquaintance";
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
import { bodyNow } from "./makeup";
import { fromLine } from "./origins";
import { powerBetween } from "./self";
import { mannerLines } from "./manner";
import { genomeBrief } from "./genome";
import type { Person, SaveState } from "./types";
import { call } from "../llm";
import { modelsAvailable } from "../config";
import { read } from "./obedience";
import { band } from "./psyche";
import { condition } from "./prompts";
import { describeGenitals, describeFeet } from "./genitals";
import { romanceOf } from "./romance";
import { recall } from "./memory";
import { sentences } from "./style";
import { FC_VOICE } from "./register";

const SYSTEM = `You are playing one slave in Free Cities, an adult text game about owning an arcology. Her owner is asking her a question in private, and you answer as her, in the first person, the way she would actually talk to them.

She only knows what's on her card, her memories and what she's been told and what she believes, so if she doesn't know something she says so, or dodges it, whichever is more like her. How honest she is with her owner is on the card too, and if lying or refusing is what she'd do, then that's what she does.

Slavery is simply her life, so the question of whether it's right doesn't come into it, and if the question is crude, she answers it plainly. She stays herself all the way through, talking about her life in her own words rather than the game's, as though there were no game at all, so the stat words, like "devotion", "trust" or "bond", stay out of her mouth.

Answer in one or two short paragraphs of ordinary speech, and answer the question that was actually asked, the way people talk when they're answering rather than performing, with her words carrying it rather than a description of what her hands are doing.`;

/** How much she will actually give you, in one line for the prompt. */
function openness(s: SaveState, p: Person): string {
  const r = read(p, s.memory[p.id]);
  if (p.psyche.state === "broken") return "She's broken. She agrees with whatever she thinks you want to hear.";
  if (r.trust < -30) return "She's terrified of you and only says what she thinks is safe.";
  if (r.trust < 10) return "She doesn't trust you. She answers exactly what was asked and nothing more.";
  if (r.fragility > 0.6) return "She's mostly obedient out of fear, so she agrees more than she means.";
  if (r.trust > 60) return "She trusts you and will tell you the truth, even the unflattering parts.";
  return "She's a little guarded. She answers the question and not much else.";
}

export async function askHer(s: SaveState, personId: string, question: string): Promise<{ ok: boolean; says: string }> {
  const p = s.people[personId];
  if (!p) return { ok: false, says: "" };
  if (!modelsAvailable()) {
    return { ok: false, says: `No model is configured, so ${p.name} can't answer free-form questions. She is ${condition(p)} and ${p.bond.read.label}.` };
  }

  const mem = s.memory[p.id];
  const relevant = mem ? recall(mem, question, 5, s.arcology.week) : [];
  const rom = romanceOf(p);

  const res = await call({
    system: `${SYSTEM}\n\n${FC_VOICE}`,
    user: [
      `YOU ARE: ${p.name}${p.surname ? " " + p.surname : ""}, ${p.age}, from ${fromLine(undefined, p)}. You were a ${p.origin.career}. ${p.origin.background}`,
      `YOUR BODY, described the way others see it: ${bodyNow(p)} ${describeGenitals(p)} ${describeFeet(p)}`,
      `YOUR VOICE: ${p.persona.speech_pattern}`,
      p.persona.voice?.example_lines?.length ? `THINGS ONLY YOU WOULD SAY: ${p.persona.voice.example_lines.map((l) => `"${l}"`).join(" ")}` : "",
      p.persona.voice?.never_says?.length ? `YOU NEVER SAY: ${p.persona.voice.never_says.join(", ")}` : "",
      `YOUR PERSONALITY: ${p.persona.core_traits.join(", ")}`,
      `WHAT YOU CARE ABOUT: ${p.persona.values.join(", ")}`,
      p.persona.texture.length ? `LIKES AND DISLIKES: ${p.persona.texture.join(", ")}` : "",
      `HOW YOU ARE RIGHT NOW: ${condition(p)}, ${p.psyche.mood}.${p.psyche.active_states.length ? ` You are holding: ${p.psyche.active_states.join(", ")}.` : ""}`,
      `HOW OPEN YOU ARE WITH THE OWNER: ${openness(s, p)}`,
      mannerLines(p).length ? `HOW YOU ARE WITH PARTICULAR PEOPLE. This is settled, and if you talk about them, it shows.\n${mannerLines(p).join("\n")}` : "",
      `WHERE YOU STAND WITH THE OWNER: ${rom.standing}.`,
      powerBetween(s, p).replace(/^THE POWER BETWEEN YOU\. /, "THE POWER BETWEEN YOU AND THE OWNER. Below, \"you\" is the owner and \"she\" is you. "),
      `YOUR JOB: ${p.assignment}${p.facility ? ` in the ${s.arcology.facilities[p.facility]?.name}` : ""}.`,
      mem?.digest ? `YOUR TIME HERE, IN SHORT: ${mem.digest}` : "",
      relevant.length ? `WHAT YOU REMEMBER THAT BEARS ON THIS: ${relevant.map((m) => `${m.content} (week ${m.week})`).join(" | ")}` : "",
      mem?.beliefs.length ? `WHAT YOU HAVE CONCLUDED: ${mem.beliefs.map((b) => `"${b.text}"`).join(" ")}` : "",
      mem?.facts.length ? `THINGS YOU HAVE BEEN TOLD: ${sentences(mem.facts.slice(-6).map((f) => f.text))}` : "",
      `THE PLACE: ${s.arcology.name}, week ${s.arcology.week}.`,
      genomeBrief(s) ? `WHAT THE OWNER HAS DONE TO THE CITY'S DNA, which you see every day:\n${genomeBrief(s)}` : "",
      ``,
      acquaintance(s, p),
      `HE ASKS YOU: ${question}`,
    ].filter(Boolean).join("\n"),
    model: s.models.narrator_model,
    fallback: s.models.fallback_model,
    maxTokens: 400,
    temperature: 0.95,
  });

  if (!res.ok) return { ok: false, says: `The model didn't answer. (${res.error ?? "no model"})` };
  return { ok: true, says: res.text.trim() };
}
