import type { Person } from "./types";
import { conversationalVoice, liveDials } from "./speech";
import { silenced } from "./agreements";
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
  const words = Math.max(8, Math.min(45, Math.round(liveDials(p).words)));
  const silent = !p.body.voice || silenced(p);
  return [
    "Open with the immediate problem in a complete sentence before anyone speaks. Assume the player never saw the weekly report. Show who did what and how the player finds out. If it is only a suspicion, keep it uncertain.",
    "Let her choice of detail, what she leaves out, or what she does before asking reveal her priorities. End at a specific decision the player can make. Skip entrance choreography, repeated gestures, invented routines and speeches about identity.",
    "Security is automated. No human guards on shift. Never invent an offscreen encounter or a breach of contact rules to explain a feeling.",
    silent ? "She communicates without speaking." : [p.persona.speech_own ? p.persona.speech_pattern : conversationalVoice(p), "Give her at most " + words + " spoken words. She can act without saying anything."].filter(Boolean).join(" ")
  ].join("\n");
}

export function unclearEvent(text: string) {
  const intro = text.split(/["“]/, 1)[0];
  if (intro.trim().split(/\s+/).length < 4 || !/[.!?]/.test(intro)) return true;
  // A walk to the desk and a pause give no context for a confession.
  if (/^["“](?:the |about |that was me|i (?:know|did it|thought you knew))/i.test(text.slice(intro.length)) &&
      /\b(?:stands?|walks?|steps?|comes? in|waits?|sits?|desk|doorway)\b/i.test(intro) &&
      !/\b(?:brings?|puts?|sets?|holds?|shows?|finds?|carries|asks?|found|missing|broke|broken|heard|caught)\b/i.test(intro)) return true;
  if (slopSlips(text).length) return true;
  const speech = [...text.matchAll(/["“]([^"”]*)["”]/g)].map(m => m[1]);
  return speech.some(x => x.trim().split(/\s+/).length > 55) ||
    speech.join(" ").trim().split(/\s+/).length > 85;
}
