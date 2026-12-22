/**
 * CONTINUITY, CHECKED IN CODE.
 *
 * Everything on a card is a sentence the narrator is asked to respect, and nothing checked that it
 * did. This reads the finished prose against plain facts the game keeps, with no model call: a mute
 * woman given lines, a blind woman looking at things, someone dead, driven out or dropped by the
 * player turning up again. A scene that breaks one is written once more with the fact named, and
 * if it still breaks it, the player is shown what slipped.
 */
import type { Person, SaveState } from "./types";
import { contactWeeks } from "./acquaintance";
import { shortName } from "./faceid";
import { childrenOf } from "./pregnancy";

const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const SPEAKS = "says|said|whispers|whispered|murmurs|asks|asked|answers|replies|mutters|hisses|shouts|yells|tells you|calls out";
const SEES = "looks at|looks up at|looks down at|watches|glances|stares|sees|meets your eyes|meets your gaze|catches your eye";
const ACTS = "says|walks|comes|steps|stands|smiles|laughs|nods|waves|is waiting|arrives|turns up";

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const AGE_NUM = `\\d{1,2}|(?:${TENS.slice(2).join("|")})(?:[- ](?:${ONES.slice(1, 10).join("|")}))?|${ONES.slice(10).join("|")}`;
function ageOf(t: string): number | undefined {
  const x = t.toLowerCase().trim();
  if (/^\d+$/.test(x)) return Number(x);
  if (ONES.includes(x)) return ONES.indexOf(x);
  const [ten, one] = x.split(/[- ]/);
  const t10 = TENS.indexOf(ten);
  return t10 >= 2 ? t10 * 10 + (one ? ONES.indexOf(one) : 0) : undefined;
}

/** The age the prose gives her, when it gives one plainly: "I'm twenty-two", "I'm 22 years old",
 *  "Mia is 22 years old", "the 22-year-old Mia". Ages she was once ("I was nineteen when") aren't. */
function statedAges(prose: string, who: string, solo: boolean): number[] {
  const out: number[] = [];
  const grab = (re: RegExp) => { for (const m of prose.matchAll(re)) { const n = ageOf(m[1]); if (n !== undefined) out.push(n); } };
  if (solo) grab(new RegExp(`["“][^"”]*?\\bI(?:'m|’m| am)\\s+(?:only\\s+|just\\s+)?(${AGE_NUM})(?:\\s+years?\\s+old|(?=\\s*[.,!?…—"”]))`, "gi"));
  grab(new RegExp(`\\b${who}(?:'s|’s|\\s+is)\\s+(?:only\\s+|just\\s+)?(${AGE_NUM})\\s*(?:years?\\s+old|-year-old)`, "gi"));
  grab(new RegExp(`\\b(${AGE_NUM})-year-old\\s+${who}\\b`, "gi"));
  return out;
}

/** The facts the prose broke, each as a line the narrator can be handed. Empty when none. */
export function continuitySlips(s: SaveState, prose: string, people: Person[]): string[] {
  const out: string[] = [];
  const solo = people.length === 1;
  // Clothes on a woman who's naked: "this washed-out blouse" on a slave whose card says no clothing.
  const GARMENT = "silks?|satin|lingerie|corset|leotard|bikini|kimono|sari|smock|overalls|scrubs|hoodie|vest|shorts|leggings|blouse|shirt|t-shirt|dress|skirt|trousers|jeans|slacks|top|bra|panties|knickers|underwear|uniform|jacket|coat|sweater|jumper|cardigan|robe|gown|towel|apron|stockings|tights|socks|shoes|boots|heels|slippers|sleeves?|collar of her|hem|neckline|buttons?|pockets?|lapels?";
  for (const p of people) {
    if (!/^(no clothing|naked|nude|nothing)/i.test(p.clothes ?? "")) continue;
    const first = esc(p.name.split(" ")[0]);
    const hers = new RegExp(`\\b(?:${solo ? "her|my|in this|in that|in a|in an|" : ""}${first}'s)\\s+(?:[a-z-]+\\s+){0,2}?(${GARMENT})\\b|\\b${solo ? "(?:she|I)" : first}\\s+(?:is |was |am |'m )?(?:wearing|dressed in|in a|in her|in my|buttons|unbuttons|tugs at|smooths)\\s+(?:[a-z-]+\\s+){0,2}?(${GARMENT})\\b`, "i");
    const m = prose.match(hers);
    if (m) out.push(`${p.name.split(" ")[0]} is naked and has been since the owner took her clothes away, so there's no ${m[1] ?? m[2]} on her or anything else, and she's written the way she actually is, with nothing on.`);
  }
  for (const p of people) {
    const first = esc(p.name.split(" ")[0]);
    // In a scene with only her, "she" is her.
    const who = solo ? `(?:she|${first})` : first;
    if (p.body.voice === 0) {
      const talks = new RegExp(`\\b${who}\\s+(?:${SPEAKS})\\b`, "i").test(prose) || new RegExp(`["“][^"”]{2,}["”],?\\s+${who}\\s+(?:${SPEAKS})\\b`, "i").test(prose);
      if (talks) out.push(`${p.name} is mute and can't say a single word, so whatever she has to get across comes out in wordless sounds, in gestures, or in writing, and never as dialogue.`);
    }
    // A pregnancy, or a baby, the game doesn't have. Written once, it was remembered, and every
    // scene after it talked about a child nobody could find.
    if (!p.womb.fetuses.length) {
      const claims = new RegExp(`\\b${who}(?:'s|\\s+is|\\s+was)\\s+(?:now\\s+|already\\s+|visibly\\s+)?(?:pregnant|expecting|with child|carrying (?:your|the owner's|his|a|the) (?:child|baby))`, "i").test(prose)
        || (solo && /["“][^"”]*\bI(?:'m| am)\s+(?:pregnant|carrying your (?:child|baby))/i.test(prose));
      if (claims) out.push(`${p.name} is not pregnant. Don't write her pregnant, expecting or carrying a baby.`);
    }
    if (solo && !childrenOf(s, p).length && /\b(?:our|your) (?:baby|son|daughter|little one)\b/i.test(prose) && !p.womb.fetuses.length) {
      out.push(`${p.name} has no child with the owner. There's no baby.`);
    }
    // Asked how old she is, she'd answer with a number the model liked better than the one on her
    // page.
    const wrong = statedAges(prose, who, solo).find((n) => n !== p.age);
    if (wrong !== undefined) out.push(`${p.name} is ${p.age}, not ${wrong}. Whenever her age comes up, she's ${p.age}.`);
    if (p.body.eyes === "blind" && new RegExp(`\\b${who}\\s+(?:${SEES})\\b`, "i").test(prose)) {
      out.push(`${p.name} is blind and sees nothing at all, so rather than looking at people or watching them or meeting anybody's eyes, she knows what's going on by touch and sound and smell.`);
    }
  }
  // Time in an arcology longer than it has stood: a guard with "eleven years on these decks" in
  // week five, a clerk "three months in this city" in week six.
  const weeks = Math.max(1, s.arcology.week);
  const PLACE = `(?:on these decks|on this deck|on this level|on this ring|here|in (?:this|the) (?:arcology|city|tower|place)|in ${esc(s.arcology.name)})`;
  const NUM = `(${AGE_NUM}|${ONES.slice(1, 10).join("|")}|a|an|a couple of|a few|several|many)`;
  const UNIT = `(years?|decades?|months?)`;
  const spans = [
    new RegExp(`\\b(?:been|lived|worked|served|spent)\\s+(?:here\\s+)?(?:for\\s+)?${NUM}\\s+${UNIT}\\s+${PLACE}`, "gi"),
    new RegExp(`\\b${NUM}\\s+${UNIT}\\s+${PLACE}`, "gi"),
    new RegExp(`\\b(?:been|lived|worked)\\s+${PLACE}\\s+(?:for\\s+)?${NUM}\\s+${UNIT}`, "gi"),
    new RegExp(`\\b(?:been|lived|worked)\\s+${PLACE}\\s+(?:for\\s+)?()(years)\\b`, "gi"),
  ];
  const howMany = (x: string) => { const w = x.toLowerCase(); if (!w) return 2; if (w === "a" || w === "an") return 1; if (w === "a couple of") return 2; if (w === "a few" || w === "several") return 3; if (w === "many") return 5; return ageOf(w) ?? 2; };
  const PER: Record<string, number> = { year: 52, decade: 520, month: 4.3 };
  const claimed = Math.max(0, ...spans.flatMap((re) => [...prose.matchAll(re)].map((m) => howMany(m[1]) * PER[m[2].toLowerCase().replace(/s$/, "")])));
  if (claimed > weeks + 2) out.push(`${s.arcology.name} is only ${weeks} week${weeks === 1 ? "" : "s"} old, so nobody in it has been here longer than that. Whoever said they had has been here ${weeks} week${weeks === 1 ? "" : "s"} at most and talks about it that way.`);
  // How long the owner has had her: a woman bought this week saying "twenty-five weeks". Only in a
  // scene with one of his own, where whatever "me" says is hers.
  const mine = people.filter((p) => p.status === "owned" || p.status === "indentured");
  if (solo && mine.length === 1) {
    const p = mine[0];
    const had = Math.max(0, s.arcology.week - (p.origin.acquired_week ?? s.arcology.week));
    // Limit this to the sole speaker's explicit shared-history claims. A
    // reference to an earlier owner, a question or a hope is not a recollection.
    if (!contactWeeks(s, p).length) {
      const claims = /\b(?:you always (?:ask me|tell me|bring me|call me)|you (?:usually|always) (?:like|take|want) (?:it|your)|like (?:you|we) always do|(?:we['’]ve|we have) (?:done this|known each other) for (?:years|ages)|the last time you (?:told|asked|took|brought|called) me)\b/i;
      if ([...prose.matchAll(/["“]([^"”]+)["”]/g)].some((m) => m[1].split(/[.!]/).some((line) => !line.includes("?") && claims.test(line)))) {
        out.push(`${p.name} has no prior conversation on record. Remove the invented shared routine. She can react to what the player just did or guess, without claiming experience.`);
      }
    }
    const OWNED = `(?:owned me|had me|kept me|bought me|been yours|been with you|been here|been in this house|been in your house)`;
    const U = `(weeks?|months?|years?)`;
    const said = (prose.match(/["“][^"”]*["”]/g) ?? []).join(" ");
    const res = [
      new RegExp(`\\b${OWNED}\\s+(?:for\\s+)?(?:about\\s+|nearly\\s+|almost\\s+)?${NUM}\\s+${U}`, "gi"),
      new RegExp(`\\b${NUM}\\s+${U}\\s+(?:now\\s+)?(?:since you bought me|with you|in this house|you've had me|you have had me|I've been yours|of being yours)`, "gi"),
    ];
    const PERW: Record<string, number> = { week: 1, month: 4.3, year: 52 };
    const said_ = Math.max(0, ...res.flatMap((re) => [...said.matchAll(re)].map((m) => howMany(m[1]) * PERW[m[2].toLowerCase().replace(/s$/, "")])));
    if (said_ > had + 1.5) out.push(`${p.name} has been the owner's since week ${p.origin.acquired_week}, which is ${had === 0 ? "this very week" : `${had} week${had === 1 ? "" : "s"}`}, so asked how long he's had her, that's the answer she gives${had === 0 ? ", and she's barely been here at all" : ""}.`);
  }
  for (const f of Object.values(s.faces ?? {})) {
    if (!f.fate && !f.banned) continue;
    const short = shortName(f.name);
    if (people.some((p) => p.name.split(" ")[0] === (short ?? f.name))) continue;
    // A description ("the laundry girl") is only ever matched whole.
    const name = esc(short ?? f.name);
    if (f.banned && new RegExp(`\\b${esc(f.name)}\\b|\\b${name}\\b`, "i").test(prose)) out.push(`${f.name} is out of the story for good. Don't mention them.`);
    else if (f.fate && (f.fate.fate === "dead" || f.fate.fate === "exiled") && new RegExp(`\\b${name}(?:\\s+\\w+)?\\s+(?:${ACTS})\\b`, "i").test(prose)) {
      out.push(`${f.name} is ${f.fate.fate === "dead" ? "dead" : "gone from the arcology"} and can't be in the scene.`);
    }
  }
  return out;
}
