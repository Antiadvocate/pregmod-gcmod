import { acquaintance } from "./acquaintance";
/**
 * WHO SHE HAS BECOME.
 *
 * A woman's voice and personality were written once, the week she arrived, and never again. Halyna
 * in week 48 was still the nervous engineer of week 1 ("says 'like' and 'just' a lot", "I mean,
 * it's just... you don't have to stand so close"), while her memories were of being courted in
 * front of the whole arcology, carried at the Feast of Soles and the owner's throat widened for
 * her; and her life history, the field meant to hold all that, was empty, because nothing ever
 * wrote it. Every scene got a dominant, worshipped woman's memories stapled to a frightened
 * captive's voice, and the model split the difference into beige.
 *
 * So every few weeks, a woman who has lived through something big since she was last read is read
 * again, from the card she arrived with, her body now, the orders she lives under, where she stands
 * with you, and the memories that matter most, and written as who she is now: traits, voice, two
 * or three habits of speech nobody else in the house has, example lines said to you in the
 * relationship you actually have, a short history of how she got here, and the one thing about her
 * nobody else has. The old card is replaced, not added to. One model call each, a woman at a time.
 */
import { setByYou, growTraits, LOCKABLE } from "./locks";
import { bodyNow } from "./makeup";
import { fromLine } from "./origins";
import { speechLine } from "./speech";
import type { Person, SaveState } from "./types";
import { call, parseJson } from "../llm";
import { modelsAvailable } from "../config";
import { inHousehold, isPartner, romanceOf } from "./romance";
import { describeGenitals, describeFeet } from "./genitals";
import { featureFacts } from "./features";
import { powerBetween } from "./self";
import { agreementsBrief } from "./agreements";
import { mannerLines } from "./manner";
import { read } from "./obedience";
import { coarsen, FC_VOICE } from "./register";
import { cleanList, OWN_LIFE_ASK, OWN_V } from "./ownlife";
import { surgeryPast } from "./health";
import { inBed } from "./sexlife";
import { conscienceLine } from "./prompts";
import { hardNature, unsoften } from "./soft";

/** Weeks between readings of the same woman. */
const EVERY = 6;
/** The version of the reading. A woman read by an older one is read again, whatever happened since:
 *  version 1 wrote quirk lists the narrator caricatured; 2 writes a grounded person and short
 *  ordinary exchanges instead; 3 gives her a life of her own (what she does with her time, what she
 *  wants in the long run) and knows that what's done is done; 4 gives those a sexual edge, from her
 *  personality; 5 is told who she is in bed (fetish, paraphilia, quirk, flaw) and writes her
 *  personality with room for it, after a dom with an abusive streak came out meek; 6 flattened every
 *  voice into the same plain, clumsy speech and was taken back, so 7 is 5 again, and a woman read
 *  by 6 is read again to get her own voice back. 7 still asked for "plain, ordinary sentences" and
 *  polite small talk as her sample lines, and every voice in the house stopped swearing or saying
 *  anything about a body; 8 asks for how she swears and talks dirty, in her own way, and one of her
 *  sample lines filthy. Everyone is read once more for it. */
export const GROW_V = 8;
/** A reading that has to be done again: anything before 8. */
const STALE_V = (v: number) => v < 8;

function lastRead(p: Person): number { return p.persona.grown_week ?? p.origin.acquired_week ?? 0; }

/** What has happened to her since she was last read that's worth reading her again for. */
function since(s: SaveState, p: Person): number {
  const w = lastRead(p);
  const mem = s.memory[p.id];
  const big = (mem?.episodic ?? []).filter((m) => m.week > w && (m.core || m.importance >= 8)).length;
  const orders = (p.agreements ?? []).filter((a) => a.week > w).length;
  const rung = (p.romance?.since_week ?? 0) > w ? 2 : 0;
  return big + orders * 2 + rung;
}

/** Who's due to be read again, most changed first. */
export function dueToGrow(s: SaveState): Person[] {
  const week = s.arcology.week;
  const stale = (p: Person) => p.persona.grown_week !== undefined && STALE_V(p.persona.grown_v ?? 1);
  // No ordinary exchanges yet: her voice has nothing at the length real talk runs to hold it, so
  // she's read as soon as there's a little to read (her third week), not at her sixth.
  const untalked = (p: Person) => !p.persona.exchanges?.length && p.economics.weeks_owned >= 3 && (p.persona.grown_week === undefined || week - p.persona.grown_week >= EVERY);
  return Object.values(s.people)
    .filter((p) => (inHousehold(s, p) || isPartner(s, p)) && p.age >= 18 && p.persona.voice && (p.economics.weeks_owned >= 4 || untalked(p)))
    .filter((p) => stale(p) || untalked(p) || (week - lastRead(p) >= EVERY && since(s, p) >= 2))
    .sort((a, b) => Number(stale(b)) - Number(stale(a)) || since(s, b) - since(s, a));
}

const GROW_SYSTEM = `You re-read a woman in Free Cities, an adult text game about owning an arcology, after weeks in the owner's house, and write who she is NOW, as one strict JSON object.

Her first card was written the week she arrived, and a lot has happened since. What was done to her, the orders she lives under, where she stands with the owner, how she is with people now: that is the truth about her. Write the real, grounded person all of it has made, not a bundle of quirks.

Rules that matter most:
- Her voice comes from who she is, not from a default. Build "speech_pattern", "voice" and the exchanges out of her age, her schooling, where she grew up, the job she had, and how frightened or easy she is now: a nineteen-year-old with no schooling, a forty-year-old lawyer and a randy housewife do not talk alike, even when all three are scared. "Quiet, and talks in short sentences" is what every woman gets when nobody thinks about her, so never write it, and never write a description that could fit anyone ("full sentences, the odd false start, like anyone"). Under HOW THE OTHERS TALK you're told how the rest of the house talks. She sounds unlike every one of them.
- She talks like a real person from her background, and in this house that includes sex and bodies. Describe her voice the way you'd describe someone you know (blunt, quiet, quick, mouthy, filthy, prim, dry), not as a list of gimmicks. Say how she swears and how she talks dirty, in her own way: a street girl says "fuck" every other word, a prim one says "cock" like it costs her and goes red, a bored one talks about cum like it's laundry. Nobody in this game talks like a therapist or a novel.
- Don't turn a one-off joke, image or number from a scene into who she is. If a scene had her call herself bread, or count to eighty-nine, that was one moment. Leave it there.
- "tics" is at most two small, believable habits that real people have, like a word from her own language when she swears, what she calls the owner, or a way she laughs. Each is something she does only now and then. Leave it empty if nothing fits, and never use generic fillers like "like", "just", "honestly", "okay" or "I mean".
- Her body is fact. Where a memory says something her body couldn't have done, such as taking a cock that's far too big for her throat all the way down, the body wins. It went as far as it physically could, and that's who she is and what she remembers.
- IN BED is fact. Her core traits, voice and agenda must have room for it and say how it comes out, because a quiet, careful or obedient woman can be a dom or a sadist in bed. Write the contrast. Never write it away.
- HER NATURE IS FIXED. Her fetishes, her paraphilia and her conscience are the game's, and scenes don't change them. The writer of those scenes sometimes went soft on her: a sadist stopping to check whether he could take it, an abuser pulling out because he begged, a cold woman going pink and apologising. That was the writer's slip, not who she is. Never write checking in, stopping when asked, gentleness, aftercare or apologies into her traits, history or signature when her nature says otherwise.
- What's done is done. An operation, a punishment, a promise or a scene that already happened is in her past. It can have changed her, but she doesn't count the days since it, wait for it, or bring it up every time she talks. DONE TO HER BODY and the weeks on everything tell you what's over.
- She has a life of her own besides the owner and what's been done to her. This is a porn game, so it has a sexual edge, and it grows out of her personality traits first, then her fetishes, then the job she had. "interests": ${OWN_LIFE_ASK.interests}. "goals": ${OWN_LIFE_ASK.goals}. Keep the ones on her card that still fit, and change what her weeks here would have changed.
- "exchanges" is three short exchanges with the owner, the kind that happen every day, in the relationship they actually have. THE POWER BETWEEN THEM and her STANDING ORDERS decide how she speaks to him. The owner says something ordinary ("How are you?", "Come here.", "What do you think of the new room?"), and she answers as herself. Vary the length the way a real person would: one answer is a few words, one runs on for three or four joined-up sentences, and at least one has her fumbling (a restart, a lost word, a correction, trailing off). At least one of the three is about sex or her body, in her own crude words ("My ass is still—it's still sore from Tuesday, Master, but you can, I mean, you can have it."). They set the mouth she talks with, so keep them human, not clipped.

Also:
- "core_traits" is 3 to 5 traits, concrete and specific to her now, listed the way the game lists them ("fixes anything that rattles", "fucks the owner's throat the moment she sees him").
- "voice" has diction, syntax and rhythm (a short sentence each, with diction saying how she swears and talks about sex), plus never_says and agenda.
- "life_history" is 4 to 6 blunt sentences about who she has become here and what was done to her and by her that made her, with the weeks. What happened, not how it felt to grow.
- "signature" is one sentence about the one thing she has that nobody else in the house has, shown as something she does.
Use everyday, crude words. Nothing literary or therapeutic. Keep everything true to the facts given, and invent nothing that contradicts them.

{"core_traits":["..."],"interests":["..."],"goals":["..."],"speech_pattern":"a few words","voice":{"diction":"...","syntax":"...","rhythm":"...","tics":["..."],"never_says":["..."],"agenda":"..."},"exchanges":[{"you":"...","her":"..."}],"life_history":"...","signature":"..."}`;

function brief(s: SaveState, p: Person): string {
  const r = read(p, s.memory[p.id]);
  const rom = romanceOf(p);
  const mem = s.memory[p.id];
  const memories = [...(mem?.episodic ?? [])]
    .sort((a, b) => (Number(!!b.core) - Number(!!a.core)) || (b.importance - a.importance) || (b.week - a.week))
    .slice(0, 22)
    .sort((a, b) => a.week - b.week)
    .map((m) => `· week ${m.week}${m.times && m.times > 1 ? ` (×${m.times})` : ""}: ${m.content}`);
  const v = p.persona.voice;
  const bed = inBed(p);
  return [
    (p.persona.set_by_you ?? []).length ? `## WHAT THE PLAYER SET, WHICH STAYS EXACTLY AS IT IS\nThe player wrote these parts of her themselves: ${(p.persona.set_by_you ?? []).map((k) => LOCKABLE[k] ?? k).join(", ")}. They don't change, so write everything else about her to fit them and grow out of them, and never against them.` : "",
    `## WHO SHE WAS WHEN SHE ARRIVED (week ${p.origin.acquired_week})`,
    `${p.name}, ${p.age}, from ${fromLine(undefined, p)}, was a ${p.origin.career}. ${p.persona.background}`,
    `Her traits back then were these, ${p.persona.core_traits.map((t) => t.replace(/[.;]\s*$/, "")).join(", ")}, and she talked like this: ${p.persona.speech_pattern}.${p.persona.speech_own ? " The player set how she talks themselves, so keep to it exactly, and write her voice and her lines to match it." : ""} ${v?.diction ?? ""} The habits she had back then, the little things she did without thinking about them, were ${(v?.tics ?? []).join(", ") || "none in particular"}.`,
    p.persona.life_history ? `This is who she'd become the last time she was read, in week ${p.persona.grown_week}: ${p.persona.life_history}` : "",
    `## HER BODY NOW\n${bodyNow(p)} ${featureFacts(p)}\nBetween her legs: ${describeGenitals(p)}\nHer feet: ${describeFeet(p)}${p.body.traits?.length ? `\nWhat's been altered: ${p.body.traits.join(", ")}` : ""}`,
    surgeryPast(s, p, 999) ? `## DONE TO HER BODY\nThis is over and in the past.\n${surgeryPast(s, p, 999)}` : "",
    `## HER OWN LIFE, AS HER CARD HAS IT NOW\nWhat she does with her time is ${(p.persona.interests ?? []).join(", ") || "nothing written yet"}.\nWhat she wants in the long run is ${(p.persona.goals ?? []).join(", ") || "nothing written yet"}.\nShe ${p.persona.texture.join(", and she ")}.\nShe works as ${p.assignment}. Before she was taken, she was ${p.origin.career}.`,
    hardNature(s, p) ? `## HER NATURE, WHICH IS FIXED\n${[bed, conscienceLine(p)].filter(Boolean).join("\n")}\nWhatever the memories below say, she is this. Gentleness in them was the writer's, not hers.` : "",
    acquaintance(s, p),
    "Time here can change her without a single conversation. Never turn a hypothetical exchange into her history.",
    `## WHERE SHE STANDS WITH THE OWNER (week ${s.arcology.week})\nShe stands as ${rom.standing}. Toward the owner she's ${r.label}, ${r.trust_label}.${bed ? `\nIN BED, which is a fact: ${bed}` : ""}\n${powerBetween(s, p)}`,
    agreementsBrief(s, p),
    mannerLines(p).length ? `## HOW SHE IS WITH OTHER PEOPLE\n${mannerLines(p).join("\n")}` : "",
    (mem?.facts ?? []).length ? `## WHAT SHE HAS LEARNED\nEach one has the week she learned it.\n${mem!.facts.map((f) => `· week ${f.week}: ${f.text}`).join("\n")}` : "",
    mem?.digest ? `## HER TIME HERE, IN SHORT, IN HER WORDS\n${mem.digest}` : "",
    `## WHAT HAS HAPPENED TO HER\nThese are the things that matter most, in order.\n${memories.join("\n")}`,
    `## WHAT HER VOICE IS MADE OF\nShe's ${p.age}. Schooling: ${schooling(p.persona.education ?? 50)}. Her head: ${p.persona.intelligence}. Her nerves right now: ${nerves(p)}.\n${speechLine(p)}\nThose numbers are fixed and are the game's, like her body. Write her voice, speech_pattern and exchanges so they fit them.`,
    othersTalk(s, p),
  ].filter(Boolean).join("\n\n");
}

function nerves(p: Person): string {
  const r = p.psyche.relaxation;
  return p.psyche.state === "broken" ? "broken" : r <= -6 ? "terrified" : r <= -3 ? "on edge" : r >= 4 ? "at ease" : "steady enough";
}

function schooling(ed: number): string {
  return ed < 20 ? "next to none" : ed < 45 ? "some, left early" : ed < 70 ? "finished school" : ed < 85 ? "university" : "a lot, and it shows";
}

/** How everyone else in the house talks, so she can be written unlike them. */
function othersTalk(s: SaveState, p: Person): string {
  const rest = Object.values(s.people).filter((x) => x.id !== p.id && (x.status === "owned" || x.status === "indentured") && x.persona.speech_pattern);
  if (!rest.length) return "";
  return `## HOW THE OTHERS TALK\n${rest.slice(0, 12).map((x) => `· ${x.name.split(" ")[0]}: ${x.persona.speech_pattern}`).join("\n")}`;
}

interface GrowOut {
  exchanges?: { you?: string; her?: string }[];
  interests?: string[];
  goals?: string[];
  core_traits?: string[];
  speech_pattern?: string;
  voice?: Person["persona"]["voice"];
  life_history?: string;
  signature?: string;
}

/** Read her again and write who she is now. Returns whether it took. */
export async function growPersona(s: SaveState, p: Person, signal?: AbortSignal): Promise<boolean> {
  if (!modelsAvailable() || s.models.lean_mode) return false;
  const res = await call({
    system: `${GROW_SYSTEM}\n\n${FC_VOICE}`,
    user: brief(s, p),
    model: s.models.forge_model,
    fallback: s.models.fallback_model,
    json: true,
    maxTokens: 2400,
    temperature: 0.85,
    signal,
  });
  if (!res.ok) return false;
  const out = parseJson<GrowOut>(coarsen(res.text));
  if (!out?.voice || !out.life_history) return false;
  const live = s.people[p.id];
  if (!live) return false;
  const clip = (x: unknown, n: number) => String(x ?? "").replace(/\s+/g, " ").trim().slice(0, n);
  const list = (xs: unknown, k: number, n: number) => (Array.isArray(xs) ? xs : []).map((x) => clip(x, n)).filter(Boolean).slice(0, k);
  const traits = list(out.core_traits, 5, 180);
  const mine = (k: string) => setByYou(live, k);
  // Her traits move only when something big has happened to her since the last reading; a reading
  // for her voice or for a newer version of the reading leaves who she is alone.
  const earned = since(s, live) >= 2 && s.arcology.week - lastRead(live) >= EVERY;
  // She grows a trait at a time, and the ones the player set don't move at all.
  if (traits.length && earned && !mine("core_traits")) live.persona.core_traits = growTraits(live.persona.core_traits, traits);
  if (out.speech_pattern && !mine("speech_pattern")) live.persona.speech_pattern = clip(out.speech_pattern, 120);
  if (!mine("voice")) live.persona.voice = {
    diction: clip(out.voice.diction, 300) || live.persona.voice?.diction,
    syntax: clip(out.voice.syntax, 300) || live.persona.voice?.syntax,
    rhythm: clip(out.voice.rhythm, 300) || live.persona.voice?.rhythm,
    tics: list(out.voice.tics, 2, 160),
    // The player set how she talks: a list of words she never says can only argue with it.
    never_says: live.persona.speech_own ? [] : list(out.voice.never_says, 4, 80),
    agenda: clip(out.voice.agenda, 200) || live.persona.voice?.agenda,
    // Kept unless the reading wrote new ones: emptied, they read as a woman with no voice, and the
    // generator for new slaves ran on her again the next week and rewrote her all over.
    example_lines: list(out.voice.example_lines, 3, 240).length ? list(out.voice.example_lines, 3, 240) : live.persona.voice?.example_lines ?? [],
  };
  const talk = (Array.isArray(out.exchanges) ? out.exchanges : [])
    .map((x) => ({ you: clip(x?.you, 120), her: clip(x?.her, 240) }))
    .filter((x) => x.you && x.her)
    .slice(0, 3);
  if (talk.length && !mine("exchanges")) live.persona.exchanges = talk;
  const does = cleanList(out.interests, 3), wants = cleanList(out.goals, 2);
  if (does.length && !mine("interests")) live.persona.interests = does;
  if (wants.length && !mine("goals")) live.persona.goals = wants;
  if (does.length && wants.length) live.persona.own_v = OWN_V;
  if (!mine("life_history")) live.persona.life_history = clip(out.life_history, 1200);
  if (out.signature && (earned || !live.persona.signature) && !mine("signature")) live.persona.signature = clip(out.signature, 240);
  unsoften(s, live);
  live.persona.grown_week = s.arcology.week;
  live.persona.grown_v = GROW_V;
  return true;
}
