import { setByYou } from "./locks";
/**
 * MORE OF A PERSON — her behaviour, a trait with some grain to it, and what she's good at.
 *
 * Generated women came from a short list: fourteen traits, twenty careers, a handful of ways to be
 * enslaved, and nothing she was good at besides what the skills table counts. So the household
 * blurred: every third girl was "nervous and fidgety", none of them could cook, and none of them
 * had the original's behavioural flaws, the friction love alone doesn't fix.
 *
 * Seeded once per woman from her own stream (so nothing else rolled for her shifts), and on load for
 * older saves:
 *   · a behavioural flaw or quirk (data/behavior), weighted by the life she had;
 *   · one of her three traits swapped for one from a long list of specific, contradictory ones;
 *   · what she's good at besides sex, from her career, which earns a little more when her job uses it.
 */
import type { Person } from "./types";
import { rng, type Rng } from "./rng";
import { BEHAVIOR_FLAWS, BEHAVIOR_FLAW_BY_ID, BEHAVIOR_QUIRKS, BEHAVIOR_QUIRK_BY_ID } from "../data/behavior";
import { FETISHES, FETISH_BY_ID } from "../data/intimacy";

const TRAITS = [
  "lies easily and well, and is kind to animals", "proud of her body and ashamed of wanting", "funny when she's scared",
  "keeps promises, even stupid ones", "petty about small things and generous about big ones", "talks to herself while she works",
  "can't stand being laughed at", "flirts when she's nervous", "remembers every slight, word for word", "fiercely loyal once she's won over",
  "sulks in silence instead of arguing", "brave in a crisis and a coward about small things", "superstitious about everything",
  "competitive about everything, even who finishes her plate first", "hates being pitied", "dramatic about small hurts and silent about big ones",
  "curious about things she shouldn't be", "a good liar and a bad actress", "cheerful in a way that wears people out", "stubborn, and proud of it",
  "polite to everyone and warm to almost no one", "can't keep a secret", "keeps everyone's secrets but her own", "jealous, and knows it",
  "vain about her hair", "blunt to the point of rudeness", "bored within a day of anything", "a romantic who'd never admit it",
  "a snob about food", "practical to the bone", "secretly sentimental", "hates silence and fills it", "obsessed with what's fair",
  "a show-off", "a worrier who plans for the worst", "a schemer who can't help it", "sweet to your face, sharp behind your back",
  "quick to cry and quick to forgive", "slow to anger and frightening once she gets there", "lazy until someone she likes is watching",
];

/** What she's good at, by the life she had, and the work it helps. */
const TALENTS: Record<string, [string, Tag][]> = {
  nurse: [["nursing and first aid", "care"]], doctor: [["medicine", "care"]], masseuse: [["massage", "care"]],
  "flight attendant": [["calming frightened people", "care"]], nun: [["patience", "care"]], "social worker": [["looking after people", "care"]],
  cook: [["cooking", "house"]], housewife: [["cooking and keeping a house", "house"]], waitress: [["waiting tables", "house"]],
  maid: [["keeping a house spotless", "house"]], servant: [["service", "house"]], refugee: [["making do with nothing", "house"]],
  teacher: [["teaching", "teach"]], librarian: [["teaching", "teach"]], student: [["learning fast", "teach"]],
  dancer: [["dancing", "show"]], stripper: [["dancing", "show"]], actress: [["acting", "show"]], cheerleader: [["dancing", "show"]],
  musician: [["music", "show"]], camgirl: [["performing for a camera", "show"]], influencer: [["performing for a camera", "show"]],
  model: [["posing", "show"]], artist: [["drawing", "show"]], hairdresser: [["hair and makeup", "show"]], bartender: [["reading a room", "show"]],
  soldier: [["fighting", "fight"]], mercenary: [["fighting", "fight"]], "police officer": [["fighting", "fight"]], "gang member": [["fighting", "fight"]],
  athlete: [["fitness", "fight"]], "personal trainer": [["fitness", "fight"]],
  engineer: [["fixing machines", "tech"]], mechanic: [["fixing machines", "tech"]], programmer: [["computers", "tech"]], scientist: [["working things out", "tech"]], gamer: [["computers", "tech"]],
  escort: [["reading what a man wants", "sex"]], prostitute: [["reading what a client wants", "sex"]], dominatrix: [["reading what a client wants", "sex"]], "porn actress": [["performing sex", "sex"]],
  farmer: [["growing things and handling animals", "farm"]],
  lawyer: [["talking her way through anything", "people"]], journalist: [["getting people to talk", "people"]], translator: [["languages", "people"]],
  "office worker": [["organising people", "people"]], heiress: [["manners", "people"]], criminal: [["picking locks and lying", "people"]],
};
type Tag = "care" | "house" | "teach" | "show" | "fight" | "tech" | "sex" | "farm" | "people";
const EXTRA: [string, Tag][] = [["singing", "show"], ["sewing", "house"], ["languages", "people"], ["cards", "people"], ["cooking", "house"], ["massage", "care"], ["make-up", "show"]];

/** What each job or facility uses. */
const USES: Record<string, Tag> = {
  "house servant": "house", servants: "house", "be an idol": "show", club: "show", whore: "sex", brothel: "sex", "public servant": "sex", arcade: "sex",
  "work in an office": "people", "be your secretary": "people", "recruit girls": "people", "be your Head Girl": "people",
  classes: "teach", schoolroom: "teach", clinic: "care", spa: "care", nursery: "care", "guard you": "fight", barracks: "fight", pit: "fight", farmyard: "farm",
};

/** Roll what she hasn't got yet. */
export function seedCharacter(p: Person, r: Rng = rng(`character:${p.id}`), fresh = true): void {
  const per = p.persona;
  if (!per.behavior && !setByYou(p,"behavior")) {
    const career = (p.origin.career ?? "").toLowerCase();
    // The life she had leans her one way.
    const lean: Record<string, string> = { nun: "devout", heiress: "arrogant", lawyer: "liberated", journalist: "liberated", "social worker": "liberated", student: "liberated", model: "arrogant", dominatrix: "arrogant", "gang member": "bitchy", mercenary: "arrogant", influencer: "arrogant" };
    const roll = r();
    if (roll < 0.45) {
      // A woman whose living was sex isn't rolled a flaw that refuses it.
      const trade = SEX_TRADES.test(career);
      const pool = trade ? BEHAVIOR_FLAWS.filter((f) => f.id !== "devout") : BEHAVIOR_FLAWS;
      const flaw = lean[career] && r.chance(0.5) ? lean[career] : r.pick(pool).id;
      per.behavior = { flaw, worn: 0 };
    } else if (roll < 0.72) per.behavior = { quirk: r.pick(BEHAVIOR_QUIRKS).id };
    else per.behavior = {};
  }
  if (!per.talents && !setByYou(p,"talents")) {
    const career = (p.origin.career ?? "").toLowerCase();
    const mine = (TALENTS[career] ?? []).map(([t]) => t);
    const extra = r.chance(0.35) ? r.pick(EXTRA)[0] : undefined;
    per.talents = [...new Set([...mine, ...(extra ? [extra] : [])])];
  }
  // Only a woman being made now: one already in a save has traits someone wrote for her.
  if (!fresh) per.grain = true;
  if (!per.grain) {
    // One of her traits becomes something with some grain to it; the others stay.
    const t = r.pick(TRAITS);
    if (!per.core_traits.includes(t) && per.core_traits.length) per.core_traits = [...per.core_traits.slice(0, -1), t];
    per.grain = true;
  }
  if (!setByYou(p,"attachment")) varyAttachment(p);
}

/**
 * HOW SHE TAKES A THREAT, AND WHAT SETTLES HER, IN HER OWN WAY.
 *
 * The generator wrote these from a four-way lookup on attachment style, so every anxious woman in
 * the house had the same sentence, word for word, and three anxious housemates went to the forge
 * and the narrator as one card. Each style now has several ways to be that style, picked from her
 * own seed (so nothing else rolled for her shifts). A line someone wrote for her (the editor, a
 * model) is not one of the stock four and is left alone; a stock one is replaced, in older saves too.
 */
const STOCK_THREAT: Record<string, string> = {
  secure: "complains once and then gets on with it",
  anxious: "gets clingy and keeps asking if she's done something wrong",
  avoidant: "shuts down and tries to avoid you",
  disorganized: "panics and can't decide whether to cling or run",
};
const STOCK_SOOTHED: Record<string, string> = {
  secure: "being told honestly what's going to happen",
  anxious: "company and reassurance",
  avoidant: "being left alone for a while",
  disorganized: "a strict, predictable routine",
};
export const UNDER_THREAT: Record<string, string[]> = {
  secure: [
    "complains once and then gets on with it",
    "asks one straight question about what's going to happen and then does what she has to",
    "gets very practical, finds the next small job and does it",
    "goes quiet for a minute, then tries to make a joke of it",
    "argues her case once, politely, and lets it go if she loses",
  ],
  anxious: [
    "gets clingy and keeps asking if she's done something wrong",
    "over-apologises for things nobody has blamed her for yet",
    "starts doing favours nobody asked for, trying to get back in good books",
    "watches your face for every flicker and reads the worst into it",
    "talks too much and too fast, trying to fill the silence before it turns on her",
    "goes looking for one of the other girls to tell her it's fine",
  ],
  avoidant: [
    "shuts down and tries to avoid you",
    "goes flat and polite, answers in as few words as she can, and gets out of the room",
    "throws herself into work so she doesn't have to think about it",
    "acts like she doesn't care, and gets colder the more it matters",
    "makes herself scarce and turns up only when she's sent for",
  ],
  disorganized: [
    "panics and can't decide whether to cling or run",
    "swings from begging to snapping and back inside a minute",
    "freezes, then does something sudden and stupid",
    "laughs at the wrong moment and then can't stop shaking",
    "goes looking for the person who frightened her, then can't say what she wanted",
  ],
};
export const SOOTHED_BY: Record<string, string[]> = {
  secure: [
    "being told honestly what's going to happen",
    "a job she knows how to do",
    "a decent meal and a night's sleep",
    "a straight answer, even a bad one",
  ],
  anxious: [
    "company and reassurance",
    "being touched, a hand on her, anything that says she's still wanted",
    "being told plainly that she did well",
    "being let to stay close by, even just in the same room",
    "being given something to look after",
  ],
  avoidant: [
    "being left alone for a while",
    "a closed door and nobody asking how she is",
    "something to do with her hands",
    "being treated as if nothing happened",
  ],
  disorganized: [
    "a strict, predictable routine",
    "being told exactly what to do, step by step",
    "the same person, the same place, the same time every day",
    "being held still, firmly, until it passes",
  ],
};

export function varyAttachment(p: Person): void {
  const a = p.persona.attachment;
  if (!a) return;
  const r = rng(`attach:${p.id}`);
  const threats = UNDER_THREAT[a.style], soothes = SOOTHED_BY[a.style];
  if (threats && a.under_threat === STOCK_THREAT[a.style]) a.under_threat = r.pick(threats);
  if (soothes && a.soothed_by === STOCK_SOOTHED[a.style]) a.soothed_by = r.pick(soothes);
}

/** What her job uses of what she's good at: a little more money when it fits. */
export function talentFits(p: Person): string | undefined {
  const tag = USES[p.facility ?? ""] ?? USES[p.assignment];
  if (!tag) return undefined;
  const career = (p.origin.career ?? "").toLowerCase();
  const all = [...(TALENTS[career] ?? []), ...EXTRA];
  return (p.persona.talents ?? []).find((t) => all.some(([x, g]) => x === t && g === tag));
}

/** Careers that were sex for money: a woman who did one of these for years doesn't treat sex as the
 *  thing to hold back, whatever she thinks of the man she's doing it with. */
export const SEX_TRADES = /\b(prostitute|escort|whore|stripper|porn|camgirl|cam girl|courtesan|dominatrix|call girl|sex worker|sugar baby|massage)\b/i;

/** She knows her way around a bed: sex was her trade, or her skills say she's had a great deal of it. */
export function experienced(p: Person): boolean {
  const k = p.skills;
  const top = [k.oral, k.vaginal, k.anal, k.whoring].map((x) => (typeof x === "number" ? x : 0)).sort((a, b) => b - a);
  return SEX_TRADES.test(p.origin.career ?? "") || (top[0] + top[1]) / 2 >= 40;
}

/** For her card. */
export function characterLines(p: Person): string[] {
  const out: string[] = [];
  const b = p.persona.behavior;
  const flaw = b?.flaw ? BEHAVIOR_FLAW_BY_ID[b.flaw] : undefined;
  const quirk = b?.quirk ? BEHAVIOR_QUIRK_BY_ID[b.quirk] : undefined;
  // A devout porn actress is guilty about it, not unable to do it (engine/compliance, professional).
  if (flaw?.id === "devout" && experienced(p)) out.push(`HER FLAW, devout. She's every bit as religious as she was brought up to be, and every bit the slut her trade made her, and somewhere along the way the two got thoroughly tangled up, so her faith comes out of her filthy rather than ashamed. She prays to be fucked, thanks the Lord out loud for a good hard cock, calls an orgasm a blessing and a gangbang a congregation, wears her little gold cross while she's on her knees and kisses it afterwards, and if she ever does call it a sin she says it the way other women say "delicious". Ask her what she prays for and she'll tell you, with a perfectly straight face, that she prays to be used as much as possible. Anything written about her elsewhere that makes her ashamed of it was the girl her mother raised, and this is the woman the cameras made, so this is the one who's in the scene.`);
  else if (flaw) out.push(`HER FLAW, ${flaw.id}. ${flaw.note} When she's told what to do, ${flaw.friction}, and being fond of the owner doesn't fix that, because the only thing that wears it down is being made to answer for it, again and again, until it costs her more than it's worth.`);
  // One written in by hand (the editor, or a model) isn't in the table: it's shown as written.
  else if (b?.flaw) out.push(`HER FLAW: ${b.flaw}. It shows whenever it can, and being fond of the owner doesn't fix it. It shows in what she does, expects and reaches for, and she never says it in these words or explains it.`);
  if (quirk) out.push(`HER WAY (${quirk.id}): ${quirk.note}`);
  // One written in by hand: said to be how she is all day, and if it names a kink, what that kink is.
  else if (b?.quirk) {
    const k = b.quirk.trim().toLowerCase();
    const kink = FETISH_BY_ID[k] ?? FETISHES.find((f) => f.name.toLowerCase() === k);
    out.push(`HER WAY: ${b.quirk}. This is how she is day to day, not only in bed, so it shows in what she does and says in every scene.${kink ? ` ${kink.note}` : ""}`);
  }
  if (p.persona.talents?.length) out.push(`WHAT SHE'S GOOD AT, BESIDES SEX: ${p.persona.talents.join(", ")}.`);
  return out;
}
