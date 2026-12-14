/**
 * THE PLAYER HAS TO BE ABLE TO FOLLOW IT — checked in code, after the writing, because the rule in
 * the prompt was there and the model wrote past it every time.
 *
 * What it caught, in a week-3 save: four citizens on a stairwell each answering the owner at once,
 * each with a line about something he'd never heard of as if he had, "the pumps", "the new ring",
 * "the mains", "the border's shut at nine hundred turned away", "the Switchboard feed", so that he
 * had to ask twice what any of it was. Two things are counted here. How many people speak in one
 * reply, and how many things get talked about with "the" in front of them that nobody in the scene
 * has named before. Too many of either and the reply goes back for one rewrite with the things
 * named, through the same door the continuity slips use.
 */

/** Things that need no introduction: the body, the room, the time, the place, the people in it. */
const COMMON = new Set(`way thing things time day days night morning evening afternoon week weeks year years hour minute moment end
start rest truth point lot same other others first last next whole one ones
door doors room rooms floor floors wall walls bed table chair window ceiling stairs stair stairwell landing corridor hall hallway lift kitchen bath shower light lights dark rain weather street streets deck decks level levels
city arcology tower place world house penthouse office market concourse
owner master boss guards guard drones drone police law laws rules rule people crowd others
money price cash news feeds feed
cup glass bottle drink food water coffee tea bread
head face eyes eye hand hands arm arms leg legs mouth lips hair back neck shoulder shoulders knees knee feet foot skin chest breasts body
way sea coast ship ships boat boats old new
word words man men woman women girl girls boy lucky fifth fourth third second sixth tenth top bottom middle side front lot kind sort wrong right`.split(/\s+/).filter(Boolean));

/** The kinds of thing a story gets invented around: places, outfits, posts and plant. */
const INSTITUTION = new RegExp(`^(?:${"office|department|registry|bureau|agency|authority|board|council|committee|union|guild|ministry|tribunal|clinic|hospital|ward|infirmary|records|archive|depot|warehouse|yard|plant|station|substation|pump|mains|reactor|grid|generator|laundry|canteen|mess|barracks|armou?ry|brig|lockup|supervisor|manager|foreman|overseer|administrator|director|inspector|clerk|official|magistrate|judge|registrar|bureaucrat|constable|warden|chief|captain|commander|sergeant|lieutenant|school|academy|university|church|chapel|temple|bank|exchange|ring|wing|annex|sector|quarter|hub|terminal|port|harbou?r|shaft|vault|garage|workshop|factory|mill|foundry|refinery|farm|hydroponics|greenhouse|switchboard|feed|network|line|shift|crew|gang|syndicate|cartel|firm|company|corporation|consortium|club|bar|brothel|arcade|spa|gym|pens|kennels|dormitory|dorm|hostel|checkpoint|gate|border"})s?$`);

/** The quoted speech in a passage, in double quotes or in single ones used as quotes. */
export function quotesOf(prose: string): string[] {
  const dbl = [...prose.matchAll(/["“]([^"”]+)["”]/g)].map((m) => m[1]);
  const sgl = [...prose.matchAll(/(?:^|[\s(—])[‘']([A-Z][^]*?[,.!?—-])[’'](?=\s|$)/gm)].map((m) => m[1]);
  return [...dbl, ...sgl];
}

const NOT_NAME = /^(You|Your|She|He|Her|His|Him|They|Their|Them|The|It|Its|A|An|And|But|Then|When|While|For|After|Before|Behind|In|On|At|Two|One|Somebody|Someone|Nobody|Everyone|This|That|There|What|Who|Rain|Master|Sir|I)$/;
const SAYS = "says|asks|adds|answers|snaps|mutters|tells|calls|whispers|goes on|puts in|cuts in";
const NAME = "[A-ZÀ-Ý][a-zß-ÿ]+";
const NAME_AT_START = new RegExp(`^(${NAME})`);
const SAYS_RE = new RegExp(`(${NAME}) (?:${SAYS})\\b`, "g");

/** The people who speak in it: the name a speaking paragraph opens on, or whoever "says" something. Rough, and meant to be. */
export function speakersOf(prose: string): string[] {
  const who = new Set<string>();
  for (const para of prose.split(/\n\s*\n/)) {
    if (!/["“]|(?:^|\s)[‘'][A-Z]/.test(para)) continue;
    const first = para.trim().match(NAME_AT_START)?.[1];
    if (first && !NOT_NAME.test(first)) who.add(first);
    for (const m of para.matchAll(SAYS_RE)) if (!NOT_NAME.test(m[1])) who.add(m[1]);
  }
  return [...who];
}

const ADJ = new Set("new old big little other same whole first last next main real only bloody whole wrong right".split(" "));

/** Things spoken about as "the X" that nothing before has named, in the order they come. */
export function unnamedRefs(prose: string, before: string): string[] {
  const known = before.toLowerCase();
  const out: string[] = [];
  for (const q of quotesOf(prose)) {
    for (const m of q.matchAll(/\bthe ([A-Za-z]+)(?: ([A-Za-z]+))?/g)) {
      const head = (ADJ.has(m[1].toLowerCase()) && m[2] ? m[2] : m[1]).toLowerCase();
      if (head.length < 3 || COMMON.has(head) || COMMON.has(head.replace(/s$/, ""))) continue;
      if (known.includes(head.replace(/s$/, ""))) continue;
      const said = `the ${ADJ.has(m[1].toLowerCase()) && m[2] ? `${m[1]} ${m[2]}` : m[1]}`;
      if (!out.some((x) => x.toLowerCase() === said.toLowerCase())) out.push(said);
    }
  }
  return out;
}

/**
 * What to put right, or nothing. `before` is everything the player has already read in this scene
 * plus what he said; `room` is how many people may properly answer him at once.
 */
export function unclearSlips(prose: string, before: string, room = 1, given = ""): string[] {
  const out: string[] = [];
  // Made up: talked about as a thing that exists, and nowhere in what the writer was given, so not
  // anything in this arcology. "The pumps" a whole stairwell complained about, that nothing had.
  if (given) {
    const lower = given.toLowerCase();
    // A thing on a shelf needs no account; a place, an outfit, a post or a machine big enough to run
    // a story on does, and so does anything with a capital letter.
    const made = unnamedRefs(prose, before).filter((r) => {
      const head = r.split(" ").at(-1)!;
      if (!/^[A-Z]/.test(head) && !INSTITUTION.test(head.toLowerCase())) return false;
      return !lower.includes(head.toLowerCase().replace(/s$/, ""));
    });
    if (made.length) out.push(`Nothing in this arcology is ${made.join(" or ")}; the game has no such thing, so nobody talks about it, and whatever they were saying about it goes. People talk about what's actually here, what's in the scene and what the owner has been told.`);
  }
  const who = speakersOf(prose);
  if (who.length > Math.max(2, room)) out.push(`${who.join(", ")} all answer at once, so the reply is a pile of separate lines the owner has to sort out. One or two of them answer him, the one he spoke to first, and the rest keep quiet, nod, or go about their business.`);
  const refs = unnamedRefs(prose, before);
  if (refs.length >= 3) out.push(`People talk about ${refs.slice(0, 6).join(", ")} as if the owner already knew what those were, and he doesn't. Whoever brings one up says in a whole plain sentence what it is, where, and what it has to do with them, the way you'd tell somebody who wasn't there, or leaves it out.`);
  return out;
}

/**
 * Free people don't call him Master. On a street, a stairwell full of citizens said it to him in
 * every line, the way his slaves do. In a scene with none of his own speaking, it becomes sir, ma'am
 * or his name, inside what people say and nowhere else.
 */
export function freeAddress(prose: string, address: string, pronouns: string, household: string[]): string {
  if (!address || speakersOf(prose).some((n) => household.includes(n))) return prose;
  const to = pronouns === "she/her" ? "ma'am" : pronouns === "he/him" ? "sir" : "boss";
  const safe = address.replace(/[.*+?^$()|[\]\\{}]/g, "\\$&");
  const re = new RegExp(`\\b${safe}\\b`, "g");
  return prose.replace(/["“][^"”]+["”]/g, (q) => q.replace(re, (_w, i: number) => (i <= 1 ? to[0].toUpperCase() + to.slice(1) : to)));
}
