import type { Person } from "./types";
import { characterVoice } from "./dialogue";
import { slopSlips } from "./slop";

// A retired offline incident can still be in the last few reports of an older save.
export const retiredIncident = (text: string) =>
  /was caught in a supply closet with one of the guards on his shift|put salt in a guard's coffee every morning/i.test(text);

export function impossibleGuard(text: string) {
  return retiredIncident(text) ||
    /\b(?:guards?|security (?:officer|machine))\b[^.!?]{0,70}\b(?:on his shift|kissed|flirted|blushed|asked me out|his coffee|his wife)\b/i.test(text) ||
    (/\bsupply closet\b/i.test(text) && /\b(?:the|a|one of the) guards?\b/i.test(text) &&
      /\b(?:he|him|his|asked (?:me|her) in|on shift|that was me)\b/i.test(text));
}

export function eventVoice(p: Person) {
  return [
    "Open with the immediate problem in a complete sentence before anyone speaks. Assume the player never saw the weekly report. Show who did what and how the player finds out. If it is only a suspicion, keep it uncertain.",
    "Let her choice of detail, what she leaves out, or what she does before asking reveal her priorities. End at a specific decision the player can make. Skip entrance choreography, repeated gestures, invented routines and speeches about identity.",
    "Security is automated. No human guards on shift. Never invent an offscreen encounter or a breach of contact rules to explain a feeling.",
    characterVoice(p),
  ].join("\n");
}

export function unclearEvent(text: string) {
  const intro = text.split(/["“]/, 1)[0];
  if (intro.trim().split(/\s+/).length < 4 || !/[.!?]/.test(intro)) return true;
  // A walk to the desk and a pause give no context for a confession.
  if (/^["“](?:the |about |that was me|i (?:know|did it|thought you knew))/i.test(text.slice(intro.length)) &&
      /\b(?:stands?|walks?|steps?|comes? in|waits?|sits?|desk|doorway)\b/i.test(intro) &&
      !/\b(?:brings?|puts?|sets?|holds?|shows?|finds?|carries|asks?|found|missing|broke|broken|heard|caught)\b/i.test(intro)) return true;
  // Detect a generation loop independently of the length of a genuine answer.
  const sentences = text.toLowerCase().split(".").map(x => x.trim()).filter(x => x.length > 10);
  return sentences.length - new Set(sentences).size >= 3 || slopSlips(text).length > 0;
}
