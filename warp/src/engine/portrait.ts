/**
 * WHAT TO SAY TO THE SAMPLER.
 *
 * The prompt is built in two halves, and keeping them apart is the whole trick of a cast that
 * holds still: BEDROCK (the face, the body, the colouring — written once at the first portrait and
 * then reused verbatim forever) and THIS MOMENT (clothes, belly, mood, what is being done, where).
 * Bedrock never gets re-derived from live state, because a clause re-derived every turn drifts a
 * few words at a time and hands you a stranger by the tenth picture.
 *
 * Dialect matters as much as content. Flux, SD3 and anything with a T5 encoder read sentences;
 * SD1.5, SDXL, Pony and their descendants parse comma-separated tags and stop attending past about
 * seventy tokens. Both are built here and the endpoint's `prompt_style` picks.
 */
import type { Person, SaveState } from "./types";
import { getLocalImage } from "../config";
import { ACT_BY_ID } from "../data/intimacy";
import { hash } from "./rng";
import { buildOf } from "./build";
import { playerBody, hasCock, hasPussy } from "./you";
import { dickWord, dickCM, ballsWord } from "./genitals";

/** The bedrock clause. Written once, stored on the person, never regenerated. */
export function visualSignature(p: Person, style: "natural" | "tags"): string {
  if (p.body.visual_signature) return p.body.visual_signature;
  const b = p.body;
  const w = buildOf(b.weight);
  const build = w === "slim" ? (b.muscle > 30 ? "athletic, toned" : "average build")
    : { skinny: "very thin, bony", thin: "thin", plump: "curvy, soft", chubby: "chubby", fat: "fat, heavy", obese: "obese" }[w];
  const chest = b.boobs > 1400 ? "enormous breasts" : b.boobs > 800 ? "huge breasts" : b.boobs > 450 ? "large breasts" : b.boobs > 200 ? "medium breasts" : "small breasts";
  const hair = `${b.hair_length > 60 ? "long" : b.hair_length > 20 ? "shoulder-length" : "short"} ${b.hair_color} hair`;
  const age = `${p.physical_age} years old`;

  if (style === "tags") {
    return [
      "1girl", `${p.origin.race}`, age, `${b.skin} skin`, hair, `${b.eye_color} eyes`,
      build, chest, b.butt >= 6 ? "wide hips, big ass" : "", b.face > 75 ? "beautiful face" : "",
    ].filter(Boolean).join(", ");
  }
  return `a ${age.replace(" years old", "-year-old")} ${p.origin.nationality} woman with ${b.skin} skin, ${hair} and ${b.eye_color} eyes, ${build}, ${chest}`;
}

/** Lock it in. Called the first time a portrait is actually produced. */
export function lockSignature(p: Person, style: "natural" | "tags"): string {
  if (!p.body.visual_signature) p.body.visual_signature = visualSignature(p, style);
  return p.body.visual_signature;
}

function style(): "natural" | "tags" {
  return getLocalImage()?.prompt_style === "tags" ? "tags" : "natural";
}

/** Her portrait: bedrock plus the smallest possible amount of the present. */
export function portraitPrompt(p: Person): { prompt: string; negative: string; seed: number } {
  const s = style();
  const sig = visualSignature(p, s);
  const worn = p.clothes === "no clothing" ? (s === "tags" ? "nude" : "wearing nothing") : `wearing ${p.clothes}`;
  const prompt = s === "tags"
    ? `${sig}, ${worn}, portrait, upper body, looking at viewer, plain background, soft light, photorealistic, detailed skin`
    : `Portrait of ${sig}, ${worn}. Head and shoulders, looking at the camera, plain background, soft even light, photographic.`;
  return {
    prompt,
    negative: "",
    seed: p.body.portrait_seed ?? (hash(p.id) % 2147483647),
  };
}

/* ── what's between their legs ───────────────────────────────────────────────────────────────── */

/** What a body has, for a picture. Her bedrock clause is her face and build and never says, so a
 *  frame with "she rubs her cock across his mouth" in it got a cock from nowhere, floating between
 *  two people. A size word alone ("large") came back as a nub, so it's said in centimetres and
 *  inches, against her hand, with her balls and where it sits on her. Built fresh each time,
 *  because surgery and arousal change it. */
export function anatomyClause(b: { dick?: number | null; balls?: number | null; vagina?: number | null; boobs?: number }, woman: boolean, dialect: "natural" | "tags", erect = false): string {
  const dick = (b.dick ?? 0) > 0, balls = (b.balls ?? 0) > 1, pussy = b.vagina !== null && b.vagina !== undefined;
  const cm = dick ? dickCM(b.dick!) : 0;
  const shown = erect ? cm : Math.round(cm * 0.75);
  const inch = Math.round(shown / 2.54);
  const word = dick ? dickWord(b.dick!) : "";
  const big = (b.dick ?? 0) >= 4;
  const bw = balls ? ballsWord(b.balls!) : "";
  if (dialect === "tags") {
    const cock = dick ? [erect ? "erect penis" : "flaccid penis", big ? (b.dick! >= 6 ? "huge penis" : "large penis") : (b.dick! <= 2 ? "small penis" : "penis"), balls ? (b.balls! >= 4 ? "large testicles" : "testicles") : ""] : [];
    if (woman && dick) return ["futanari", ...cock, pussy ? "pussy behind testicles" : ""].filter(Boolean).join(", ");
    if (!woman && pussy && !dick) return "trans man, pussy, no penis";
    return dick && !woman ? cock.filter(Boolean).join(", ") : "";
  }
  if (!dick) return !woman && pussy ? "he has a pussy and no penis" : "";
  const length = `about ${shown} cm (${inch} inches) long${big ? `, ${shown >= 18 ? "longer than her whole hand" : "as long as her hand"}` : ""}`;
  const how = erect
    ? `${word} erect penis, ${length}, and thick, standing up and out from the base of her belly`
    : `${word} soft penis, ${length}, and thick, hanging down heavy between her thighs`;
  const sack = balls ? `, with ${bw} balls in a loose sack hanging below it` : "";
  if (woman) return `she is a futanari: a woman with breasts and a real ${how}${sack}. It grows from her own pubic mound where a woman's slit would start, the same skin tone as the rest of her${pussy ? ", and her pussy is hidden behind her balls" : ""}`;
  return `he has a ${how.replace(/\bher\b/g, "his")}${sack}`;
}

/** Her anatomy for a whole-body picture of her: when she's naked, or always when it's a cock on a
 *  woman, because that's what she is under anything. Her locked face-and-build clause never says,
 *  so "make her real" came back with a woman who had none. */
export function shownAnatomy(p: Person, dialect: "natural" | "tags"): string {
  const woman = p.pronouns !== "he/him";
  const parts = anatomyClause(p.body, woman, dialect, p.psyche.arousal >= 60);
  return parts && (p.clothes === "no clothing" || (woman && (p.body.dick ?? 0) > 0)) ? parts : "";
}

/* ── you, in the frame ──────────────────────────────────────────────────────────────────────── */

/** The owner as the sampler should see them, from the body on the You screen. Built fresh each time
 *  (the body is yours to change), short, and never confused with a slave's bedrock clause. */
export function ownerSignature(s: SaveState, dialect: "natural" | "tags", now?: string): { who: string; clause: string; tag: string } {
  const b = playerBody(s);
  const man = s.player.pronouns === "he/him" || (s.player.pronouns === "they/them" && hasCock(s) && !hasPussy(s));
  const w = buildOf(b.weight);
  const build = w === "slim" ? (b.muscle > 40 ? "muscular" : "fit") : { skinny: "skinny", thin: "lean", plump: "heavy-set", chubby: "chubby", fat: "fat", obese: "obese" }[w];
  const hair = `${b.hair_length > 40 ? "long" : b.hair_length > 12 ? "medium-length" : "short"} ${b.hair_color} hair`;
  const naked = now ? BARE.test(now) : (s.player.clothes ?? "no clothing") === "no clothing";
  const parts = anatomyClause(b, !man, dialect, true);
  const worn = now ? (/^(wearing|naked|nude)\b/i.test(now) ? now : `wearing ${now}`) : naked ? (dialect === "tags" ? "nude" : "naked") : `wearing ${s.player.clothes}`;
  const age = `${s.player.age}`;
  const futa = !man && hasCock(s);
  const who = man ? "the man" : "the woman";
  if (dialect === "tags") {
    return { who, tag: man ? "1boy" : "1girl", clause: [man ? "1boy, adult man" : futa ? "futanari woman" : "adult woman", `${age} years old`, `${b.skin} skin`, hair, build, man ? "" : b.boobs > 700 ? "large breasts" : "", worn, parts].filter(Boolean).join(", ") };
  }
  const kind = man ? "man" : futa ? "woman with a cock" : "woman";
  return { who, tag: man ? "1boy" : "1girl", clause: `${who} is a ${age}-year-old ${build} ${kind} with ${b.skin} skin and ${hair}, ${worn}${parts && (naked || !man) ? `; ${parts}` : ""}` };
}


/** Verbs the acts and the prose use for what "you" do, so a second verb in the same sentence ("you
 *  soak her feet and rub lotion…") is conjugated with the first. */
const VERBS = new Set(("rub paint lick suck kiss hold pull push fuck take use make tell put tie spank cum finish press keep give let slide work stroke " +
  "squeeze pin grab bend spread kneel lie sit watch call slap walk pet milk drip peel draw ambush bring stop decide breathe smell worship massage " +
  "soak hand thank swallow open beat cane whip fill plug piss shit dress lock hang jerk aim grind rest lift bury jerk crouch stand step wash feed " +
  "choke lean climb straddle mount ride enter thrust reach cup bite spit carry pick run turn roll trace follow tease edge deny pump suckle nurse " +
  "kneel guide hug cuddle sleep talk sing whisper laugh look stare move bend wrap get come go").split(" "));
const IRREGULAR: Record<string, string> = { are: "is", have: "has", do: "does", go: "goes", "don't": "doesn't", "aren't": "isn't", "haven't": "hasn't", were: "was" };
const conj = (v: string) => IRREGULAR[v] ?? (/(s|sh|ch|x|z|o)$/.test(v) ? `${v}es` : /[^aeiou]y$/.test(v) ? `${v.slice(0, -1)}ies` : `${v}s`);

/** "you soak her feet and rub lotion into your palms" → "the man soaks her feet and rubs lotion into
 *  his palms". A sampler has no "you", so whoever "you" is has to be a person in the picture. */
export function thirdPerson(text: string, s: SaveState): string {
  const man = s.player.pronouns !== "she/her";
  const [he, him, his, himself] = man ? ["he", "him", "his", "himself"] : ["she", "her", "her", "herself"];
  let first = true;
  const subj = () => { if (first) { first = false; return man ? "the man" : "the woman"; } return he; };
  return text.split(/(?<=[.!?])\s+/).map((sentence) => {
    let ours = false;
    const out = sentence
      .replace(/\byou're\b/gi, () => { ours = true; return `${subj()} is`; })
      .replace(/\byou've\b/gi, () => { ours = true; return `${subj()} has`; })
      .replace(/\byourself\b/gi, himself)
      .replace(/\byour\b/gi, his)
      // "you" then a verb is the subject; anywhere else it's the object.
      .replace(/(^|[;,]\s*|\b(?:and|then|while|until|when|as|before|after|so)\s+)you\s+([a-z']+)/gi, (_m, pre: string, v: string) => { ours = true; return `${pre}${subj()} ${conj(v.toLowerCase())}`; })
      .replace(/\byou\b/gi, him);
    // The same subject carries on through "and", "then" and commas.
    return ours ? out.replace(/(,\s*|\b(?:and|then)\s+)([a-z]+)\b/g, (m, pre: string, v: string) => (VERBS.has(v) ? `${pre}${conj(v)}` : m)) : out;
  }).join(" ");
}

/** Words after "her" that mean it's the object ("hold her down"), not whose ("her feet"). */
const AFTER_OBJECT = new Set("and until while with to in on over up down back out off again hard slowly for so as from into onto through at by then when like how what whatever wherever around open apart close still there here".split(" "));

/** Her name in place of "her", possessive where it's hers: "her feet" → "Irina's feet". */
export function namedHer(text: string, name: string): string {
  return text.replace(/\bher\b(\s+([a-z']+)|(?=[^a-z]|$))/gi, (m, gap: string | undefined, next: string | undefined) => {
    if (!next) return name;
    return AFTER_OBJECT.has(next.toLowerCase()) ? `${name}${gap}` : `${name}'s${gap}`;
  });
}

/** What she's doing to whom, for a picture: the act's own line, turned round so "you" is somebody. */
export function actLine(s: SaveState, actId: string, her: Person): string {
  const act = ACT_BY_ID[actId];
  if (!act) return "";
  const line = namedHer(thirdPerson(act.what, s), her.name.split(" ")[0]);
  return line.charAt(0).toUpperCase() + line.slice(1);
}

/** A frame: who is in it and what's happening, in plain words. Written by a model from the prose,
 *  or built from the act without one (engine/paint). */
export interface Frame {
  people: string[]; you: boolean; action: string; shot?: string;
  /** What each one has on in this moment, by person id or "you", when the scene changed it from the
   *  outfit they were given ("her boyshorts pulled down to her knees"). Wins over the outfit. */
  wearing?: Record<string, string>;
}

/** Whether what someone has on leaves them bare where it matters, so their anatomy shows. */
const BARE = /\b(naked|nude|nothing|bare|topless|bottomless|pulled (down|aside|off|up)|down (to|around) (her|his)|open|undone|unzipped|out\b|off\b|hiked up|pushed (up|aside))/i;

/** The picture for a frame: bedrock for every slave in it, you as you are, and the one moment. */
export function framePrompt(s: SaveState, f: Frame): { prompt: string; negative: string; seed: number; refs: string[] } {
  const dialect = style();
  const cast = f.people.map((id) => s.people[id]).filter(Boolean).slice(0, f.you ? 2 : 3) as Person[];
  const me = f.you ? ownerSignature(s, dialect, f.wearing?.you) : undefined;
  const bodies = cast.map((p) => {
    const bits: string[] = [visualSignature(p, dialect)];
    // What the scene has done to her outfit wins over the outfit.
    const now = f.wearing?.[p.id];
    bits.push(now ? (/^(wearing|naked|nude)\b/i.test(now) ? now : `wearing ${now}`) : p.clothes === "no clothing" ? (dialect === "tags" ? "nude" : "naked") : `wearing ${p.clothes}`);
    if (p.womb.weeks > 16) bits.push(dialect === "tags" ? "pregnant, big belly" : "visibly pregnant");
    if (p.collar && p.collar !== "none") bits.push(`wearing ${p.collar}`);
    // In a frame with someone else in it she's at least half hard; alone, it's her arousal.
    const parts = anatomyClause(p.body, p.pronouns !== "he/him", dialect, p.psyche.arousal >= 60 || !!f.you || cast.length > 1);
    const named = dialect === "tags" ? [...bits, parts].filter(Boolean).join(", ") : `${p.name.split(" ")[0]} is ${bits.join(", ")}${parts ? `; ${parts}` : ""}`;
    return named;
  });
  const place = s.scene.location;
  const girls = cast.length;
  const count = dialect === "tags"
    ? [girls ? (girls > 1 ? `${girls}girls` : "1girl") : "", me ? me.tag : ""].filter(Boolean).join(", ")
    : "";
  const people = girls + (me ? 1 : 0);
  const prompt = dialect === "tags"
    ? [count, ...bodies, me?.clause ?? "", f.action, f.shot ?? "", place, "detailed, photorealistic, cinematic light"].filter(Boolean).join(", ")
    : `${people === 1 ? "Just one person" : `Exactly ${people} people`} in the frame, with nobody else anywhere in shot. ${[...bodies, me?.clause ?? ""].filter(Boolean).join(". ")}. ${f.action}${/[.!?]$/.test(f.action) ? "" : "."} ${f.shot ? `${f.shot}. ` : ""}The setting is ${place}, shot as a photograph in cinematic light with a shallow depth of field.`;
  const neg = ["text, watermark, logo, extra limbs, deformed hands, blurry, lowres, child, underage"];
  if (people <= 2) neg.push("crowd, group of people, extra people, third person");
  if (people === 2 && me) neg.push(me.tag === "1boy" ? "two women, only women" : "");
  const lock = getLocalImage()?.lock_seed !== false;
  const key = `${place}:${[...f.people].sort().join(",")}:${f.you ? "you" : ""}`;
  return {
    prompt,
    negative: neg.filter(Boolean).join(", "),
    seed: lock ? hash(key) % 2147483647 : Math.floor(Math.random() * 2147483647),
    refs: cast.map((p) => p.body.portrait_url ?? "").filter(Boolean),
  };
}

/** The moment. Bedrock for everybody in it, plus what is actually happening. */
export function scenePrompt(s: SaveState, opts?: { act?: string; people?: string[]; summary?: string }): { prompt: string; negative: string; seed: number; refs: string[] } {
  const dialect = style();
  const ids = opts?.people ?? s.scene.present;
  const cast = ids.map((id) => s.people[id]).filter(Boolean).slice(0, 3) as Person[];
  const act = opts?.act ? ACT_BY_ID[opts.act] : undefined;

  const bodies = cast.map((p) => {
    const sig = visualSignature(p, dialect);
    const bits: string[] = [sig];
    if (p.clothes === "no clothing") bits.push(dialect === "tags" ? "nude" : "naked");
    else bits.push(`wearing ${p.clothes}`);
    if (p.womb.weeks > 16) bits.push(dialect === "tags" ? "pregnant, big belly" : "visibly pregnant");
    if (p.body.lactation) bits.push("lactating");
    if (p.collar && p.collar !== "none") bits.push(`wearing ${p.collar}`);
    if (p.psyche.relaxation <= -6) bits.push(dialect === "tags" ? "tense, distressed" : "visibly braced, holding herself still");
    return bits.join(dialect === "tags" ? ", " : " ");
  });

  const doing = act ? act.what : opts?.summary ?? "";
  const place = s.scene.location;

  const prompt = dialect === "tags"
    ? [cast.length > 1 ? `${cast.length}girls` : "1girl", ...bodies, doing, place, "detailed, photorealistic, cinematic light"].filter(Boolean).join(", ")
    : `${bodies.join("; and ")}. ${doing ? `${doing.charAt(0).toUpperCase()}${doing.slice(1)}.` : ""} The setting is ${place}, shot as a photograph in cinematic light with a shallow depth of field.`;

  // A sampler has no "not", so the things this frame must not contain go in the negative and are
  // built per picture: a scene with two people in it bars a crowd.
  const negParts = ["text, watermark, logo, extra limbs, deformed hands, blurry, lowres, child, underage"];
  if (cast.length <= 2) negParts.push("crowd, group of people, extra people");

  // The seed is held per place-and-cast, so one room keeps its framing across a dozen turns while
  // the action changes. Asking again for a turn that already has a picture breaks the lock on
  // purpose — "another take" means another take.
  const lock = getLocalImage()?.lock_seed !== false;
  const seed = lock ? hash(`${place}:${ids.slice().sort().join(",")}`) % 2147483647 : Math.floor(Math.random() * 2147483647);

  return {
    prompt,
    negative: negParts.join(", "),
    seed,
    refs: cast.map((p) => p.body.portrait_url ?? "").filter(Boolean),
  };
}
