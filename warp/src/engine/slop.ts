/**
 * THE TELLS. What makes a reply read as machine-written, caught in code because no rule in a
 * prompt has held them off: narration strung along on "and" after "and" until every beat is the
 * same length and weight; people announcing what they're about to say and then explaining why they
 * said it ("I'm not saying it to be cruel. I'm saying it so you know where you stand."); a tag that
 * tells you how a line was said ("she says it plain") after the line already did; dialogue that
 * keeps breaking off on a dash to restart itself. Each one found is sent back with the reply.
 */

const QUOTE = /["“][^"”]*["”]/g;
const sentences = (t: string) => t.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [];

const ANNOUNCE = /\b(?:there'?s (?:a|one|some)thing I (?:want|need|have) to (?:say|tell you)|I (?:want|need) to say (?:it|this|something)|I'?m (?:only )?going to say (?:it|this) once|I'?m not going to say (?:it|this) (?:twice|again)|let me (?:just )?say (?:this|it)|I'?ll say (?:it|this) (?:once|plainly|straight))\b/i;
const EXPLAIN = /\b(?:I'?m not saying (?:it|this|that) (?:to|because)|I'?m saying (?:it|this|that) (?:so|because|to)|so you know where you stand|I just (?:want|need)(?:ed)? you to know|I need you to (?:understand|hear)|that'?s not (?:me|what I)[^"”]{0,20}(?:being|saying)|I'?m telling you (?:so|because))\b/i;
const TAG = /\b(?:says?|said) it (?:plain(?:ly)?|flat(?:ly)?|simply|straight|like (?:it'?s|a) (?:a )?(?:fact|nothing))\b|\band (?:she|he) says it\b/i;

/** What in this prose reads as slop, as notes for the rewrite. Empty when it's clean. */
export function slopSlips(prose: string): string[] {
  const out: string[] = [];
  const said = (prose.match(QUOTE) ?? []).join(" ");
  if (/\b(?:tell me (?:what|who) i am(?=[.!?,"”])|i(?:'m|’m| am) tired of guessing|there['’]s a difference and i['’]m not going to pretend|i['’]m not (?:sorry|angry) about [^.!?]{1,60}[.!?]\s*i['’]m (?:sorry|angry) about)\b/i.test(said)) {
    out.push("Replace the abstract demand or rehearsed contrast with the specific thing she wants done now, in her own words.");
  }
  const told = prose.replace(QUOTE, ". ");
  const chains = sentences(told).filter((x) => (x.match(/\band\b/gi) ?? []).length >= 4);
  if (chains.length >= 2 || chains.some((x) => (x.match(/\band\b/gi) ?? []).length >= 6)) {
    out.push(`The narration runs on "and" after "and" (${chains.length > 1 ? `${chains.length} sentences` : "one sentence"} chaining four or more beats), which flattens every moment to the same weight, so break those up and let each sentence carry one or two things, varying their length the way a person telling it would.`);
  }
  if (ANNOUNCE.test(said) || EXPLAIN.test(said)) {
    out.push("Somebody announces what they're about to say or explains why they're saying it, which nobody does in real talk, so cut the preamble and the self-explanation and let them just say the thing, leaving the reason for the owner to read from what they said and how.");
  }
  if (TAG.test(told)) out.push(`A dialogue tag tells the reader how a line was said ("${told.match(TAG)![0]}") when the line itself already showed it, so drop the commentary and keep the tag to "says" or nothing.`);
  const dashes = (said.match(/\w\s*[—–]\s*(?:I|I'm|I'd|it's|that's|he|she|you)\b/g) ?? []).length;
  if (dashes >= 2) out.push("Speech keeps breaking off on a dash to restart itself, which is a written habit and not how she talks, so let her finish what she starts, or stop and say nothing more.");
  return out;
}

// A tell in generated prose invalidates the draft as a whole, including the
// intent and choices the narrator made up for it. Never scan player input.
const manner = /\b(?:say(?:s|ing)?|said)\s+it\s+plain(?:ly)?\b/i;
export const staleDelivery = (text:string) => manner.test(text);
export const freshDelivery = "Discard the entire draft, including its invented business and gestures. Start again from this person's immediate interest in the player. Answer the last line in her own vocabulary. Let a single line stand if it does the job. Skip commentary about how anyone speaks, instructions on delivery, and a closing recap.";

// Reduce imitation in old saves. Only change the model's view of prior prose.
export function historyForDialogue(text:string) {
  return text.replace(/\b(say(?:s|ing)?|said)\s+it\s+plain(?:ly)?\b/gi, "$1 it");
}
