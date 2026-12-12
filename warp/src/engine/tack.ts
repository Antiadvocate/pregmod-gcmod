/**
 * HOW SHE PLAYS IT — decided by the engine, on dice, before the narrator writes a word.
 *
 * A chat model left to itself writes every character as the same cooperative person: she answers
 * the question that was asked, fully and truthfully, she knows exactly what she thinks, and she
 * finishes on a neat line. Asked to write a liar it writes someone who lies and lets the reader
 * see it; asked to write someone unsure it writes a confident sentence with a stammer in it. It
 * will not choose, of its own accord, to have a woman lie smoothly, or leave half of it out, or use
 * the owner's attention to get something, or simply not know, or say something dull, and so
 * nobody in the house ever did, whatever their cards said about them.
 *
 * So the choice is taken away from it. Each woman has a nature, rolled once from her id and what
 * she already is: how readily she lies and works people (guile), how sure she is of what she knows
 * and thinks (sureness), the one rule of ordinary cooperative talk she habitually breaks (her
 * bent), and the two ways she goes about getting things out of people (her ploys). Then, for each
 * reply in a scene, the engine rolls which way she plays this one, weighted by that nature and by
 * how things stand between her and the owner today, and the narrator is told it as a fact about the
 * scene, the same way it's told what she's wearing.
 *
 * A lie she tells is kept (engine/agenda takes it off the plan), so she has to go on telling it
 * the same way, and it can come out later.
 */
import type { Person, SaveState } from "./types";
import { rng } from "./rng";
import { dialsOf, temperamentOf } from "./speech";
import { brief, cowed } from "./agreements";

/** The rule of cooperative talk she habitually breaks. */
export type Bent = "pours" | "spare" | "drifts" | "vague" | "shades";
/** A way of getting something out of someone. */
export type Ploy = "flattery" | "pity" | "useful" | "rival" | "sex" | "dumb" | "hurt" | "bargain";
export type TackKind = "plain" | "flat" | "lie" | "half" | "works" | "own" | "unsure";

export interface Dealing {
  /** 0 can't lie to save herself … 1 lies as easily as she breathes, and is usually after something. */
  guile: number;
  /** 0 isn't sure of anything, herself included … 1 certain of everything, including what she's wrong about. */
  sureness: number;
  bent: Bent;
  ploys: Ploy[];
  v: number;
}

export const DEALING_V = 1;

/** Something she told the owner that isn't so. */
export interface Lie {
  week: number;
  /** What she told him. */
  said: string;
  /** What's actually so. */
  truth: string;
  /** The week it came out, once it has. */
  out?: number;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const round = (x: number) => Math.round(x * 100) / 100;
const IQ = { impaired: 0, slow: 0.25, average: 0.5, sharp: 0.75, brilliant: 1 } as const;

function weighted<T extends string>(r: () => number, w: Record<T, number>): T {
  const keys = Object.keys(w) as T[];
  const total = keys.reduce((a, k) => a + Math.max(0, w[k]), 0);
  let x = r() * total;
  for (const k of keys) { x -= Math.max(0, w[k]); if (x <= 0) return k; }
  return keys[keys.length - 1];
}

/** Her nature, rolled once from her id and who she already is, and kept. */
export function dealingOf(p: Person): Dealing {
  const have = p.persona.dealing;
  if (have && have.v === DEALING_V) return have;
  const t = temperamentOf(p), d = dialsOf(p);
  const r = rng(`${p.id}:dealing`);
  const iq = IQ[p.persona.intelligence] ?? 0.5;
  // Stretched at the ends, like her talkativeness, so a household has one who can't lie at all and
  // one who does little else.
  const stretch = (x: number) => clamp01(0.5 + 1.4 * (x - 0.5));
  const guile = round(stretch(0.25 * (1 - (p.persona.conscience ?? 0.5)) + 0.15 * (1 - t.agreeableness) + 0.1 * iq + 0.5 * r()));
  const sureness = round(stretch(0.3 * (1 - t.neuroticism) + 0.1 * t.extraversion + 0.6 * r()));
  const bent = weighted<Bent>(r, {
    pours: 0.3 + 1.2 * (d.words / 110),
    spare: 0.3 + 1.2 * (1 - d.words / 110),
    drifts: 0.3 + 1.2 * d.tangents,
    vague: 0.3 + 1.2 * (1 - d.directness),
    shades: 0.3 + 1.2 * guile,
  });
  const pool: Record<Ploy, number> = {
    flattery: 0.4 + t.agreeableness, pity: 0.4 + t.neuroticism, useful: 0.4 + t.conscientiousness,
    rival: 0.4 + (1 - t.agreeableness), sex: p.age >= 18 ? 0.3 + (p.psyche.libido ?? 50) / 100 : 0, dumb: 0.3 + (1 - iq) * 0.5 + guile * 0.5,
    hurt: 0.4 + t.neuroticism * 0.6, bargain: 0.3 + (1 - t.agreeableness) * 0.5 + iq * 0.5,
  };
  const first = weighted<Ploy>(r, pool);
  const second = weighted<Ploy>(r, { ...pool, [first]: 0 });
  const n: Dealing = { guile, sureness, bent, ploys: [first, second], v: DEALING_V };
  p.persona.dealing = n;
  return n;
}

const band = <T,>(x: number, xs: T[]): T => xs[Math.min(xs.length - 1, Math.floor(x * xs.length))];

const BENT: Record<Bent, string> = {
  pours: "She gives people more than they asked for, every time, so the answer is in there near the front but she carries on past it into who else was there and what they said and what she made of that, and she'll keep going until somebody stops her or she runs out of things.",
  spare: "She gives people exactly as much as they asked for and then stops, and if he wanted the rest of it he could have asked for the rest of it, which is less sulking than that she's never seen the point of handing anybody more than they came for.",
  drifts: "Whatever she's asked about, she ends up back on whatever she's been turning over that day, because other people's questions only hold her for a moment and her own business holds her all the time.",
  vague: "She's loose about particulars wherever she can get away with it, so it's a while ago and one of the girls and something like that, and the name or the number or the day only comes out of her when somebody asks for it a second time.",
  shades: "What comes out of her is nearly always the version that suits her, a bit rounder and a bit kinder to herself than what happened, and she tends to tell a person what they'd like to hear before she gets round to what she thinks.",
};

const GUILE = [
  "She's a hopeless liar and mostly doesn't try it, and on the rare occasions she does it's written all over her and she usually takes it back before anyone has even asked.",
  "She lies only when she's cornered, and not well, so it tends to come out in a rush with too much detail in it and her eyes going somewhere else.",
  "She lies about small things the way most people do, how she is and whether she minds and what she thought of it, and she gets away with it about as often as most people do.",
  "She lies easily and her face stays put while she does it, and when she's being nice to somebody who owns her there's generally something she's working round to.",
  "She lies as smoothly as she tells the truth and nobody could tell the two apart by looking at her, and nearly everything she says to someone with power over her has been picked for what it'll get her.",
];

const SURENESS = [
  "She isn't sure of much, what she thinks herself included, so a good deal of what she says is a guess and sounds like one, and when she's asked what she wants or what she makes of something she often really doesn't know, and says so, or says one thing and then isn't sure that was it.",
  "She's sure of what she's seen with her own eyes and not a great deal else, so about anything past that she says she thinks so, or doesn't know, and leaves it there without dressing it up.",
  "She's about as sure of things as anyone is, which means sure enough until somebody pushes, and then she'll allow she might have it wrong.",
  "She's certain of things, including a fair few she's wrong about, and once she's said a thing she doesn't go back over it or soften it, even when she maybe should.",
];

const PLOY: Record<Ploy, string> = {
  flattery: "telling him the thing he'd like to hear about himself",
  pity: "letting him see how hard things are for her, a shade harder than they really are",
  useful: "making herself out to be the one who noticed and dealt with it, the one he'd miss if she weren't there",
  rival: "letting something slip about one of the other women that leaves her looking the better of the two",
  sex: "offering her body before he's asked for it, since that's the one coin she's certain he takes",
  dumb: "playing a little slower than she is, so that what she's angling for couldn't possibly look like a scheme",
  hurt: "going quiet and wounded about it until he asks her what's wrong",
  bargain: "offering him something for it outright, a trade, put as respectfully as someone in her place can put one",
};

/** For her card: what she's like with the truth and with people, as prose. */
export function dealingLine(p: Person): string {
  const n = dealingOf(p);
  return `HOW SHE IS WITH THE TRUTH, AND WITH PEOPLE: ${BENT[n.bent]} ${band(n.guile, GUILE)} ${band(n.sureness, SURENESS)} When she wants something out of somebody she goes about it by ${PLOY[n.ploys[0]]}, or else by ${PLOY[n.ploys[1]]}, and she'd never say out loud that that's what she was doing.`;
}

/** What she's told the owner that isn't so and hasn't come out, for her card. */
export function liesLine(p: Person): string {
  const live = (p.lies ?? []).filter((l) => !l.out).slice(-4);
  const known = (p.lies ?? []).filter((l) => l.out).slice(-2);
  const out: string[] = [];
  if (live.length) out.push(`THINGS SHE'S TOLD THE OWNER THAT AREN'T SO (he doesn't know, and she remembers what she said and tells it the same way if it comes up again, because a story that changes is how people get caught): ${live.map((l) => `in week ${l.week} she told him ${l.said}, when the truth is ${l.truth}`).join("; ")}.`);
  if (known.length) out.push(`LIES OF HERS THE OWNER HAS FOUND OUT ABOUT (she doesn't know that he knows, unless he's told her): ${known.map((l) => `that she told him ${l.said}, when the truth was ${l.truth}`).join("; ")}.`);
  return out.join("\n");
}

/** Which way she plays this reply. Seeded, so the same turn rolls the same way twice. */
export function rollTack(p: Person, seed: string, last?: TackKind): TackKind {
  if (cowed(p)) return "plain";
  const n = dealingOf(p), d = dialsOf(p);
  const r = rng(`${seed}:tack`);
  const devoted = clamp01(p.bond.bond / 100), afraid = clamp01(p.bond.fear / 100), sour = clamp01(p.bond.resentment / 100);
  const talky = clamp01(d.words / 110);
  const w: Record<TackKind, number> = {
    plain: 1.3 + 0.5 * devoted,
    flat: 0.25 + 0.8 * (1 - talky) + 0.3 * sour + (n.bent === "spare" ? 0.5 : 0),
    // Frightened people and resentful ones lie more; a devoted one who's no good at it hardly does.
    lie: Math.max(0.05, 0.1 + 1.3 * n.guile * (0.6 + 0.7 * sour + 0.6 * afraid) - 0.5 * devoted * (1 - n.guile) + (n.bent === "shades" ? 0.3 : 0)),
    half: 0.2 + 0.8 * n.guile + 0.4 * afraid + (n.bent === "shades" ? 0.3 : 0),
    works: 0.15 + 1.0 * n.guile + 0.3 * devoted,
    own: 0.2 + 0.8 * d.tangents + (n.bent === "drifts" ? 0.6 : 0),
    unsure: 0.1 + 1.2 * (1 - n.sureness) + (n.bent === "vague" ? 0.2 : 0),
  };
  // Never the same turn twice running, except plain: a woman who lies in every reply is a tic.
  if (last && last !== "plain") w[last] = 0;
  if (brief(p)) { w.own *= 0.3; w.works *= 0.5; }
  return weighted<TackKind>(r, w);
}

/** The roll, said to the narrator as a fact about this reply. */
export function tackLine(p: Person, kind: TackKind, seed: string): string {
  const n = dealingOf(p);
  const r = rng(`${seed}:ploy`);
  const good = n.guile >= 0.55;
  switch (kind) {
    case "plain":
      return "This time she simply answers him, the true thing, at her own ordinary length, and once she's said it she's done, so the reply doesn't go looking for one more line to round it off with.";
    case "flat":
      return "This time she hasn't got much for him, and what she gives is true and short and a bit dull, the kind of answer a person gives when her head is somewhere else or there really is nothing more to it than that, and it's left as dull as it came out, without a look or a gesture brought in to make it mean more.";
    case "lie":
      return `This time she lies to him. It comes out as a straight answer, just as quick and just as definite as the truth would have been, only it isn't so, and it's about herself (how she is, what she did or didn't do, what she thinks of something, what she wants) or about one of the other women, rather than about money or numbers or anything else the house keeps count of. ${good
        ? "She's good at it, so nothing in the narration gives her away, with no flicker and no pause and no glance at the floor, and the player has only her word to go on exactly as the owner does."
        : "She isn't good at it, so although the words hold up, something small about her doesn't quite go along with them, and the narration lets that be seen once without ever saying what it means."} What she told him and what's really so go on her LIE line in the plan, and nowhere else.`;
    case "half":
      return "This time she tells him part of it, and the part she tells is true as far as it goes, but she stops short of the bit that would cost her something, and she stops the way a person stops when that's all there is, rather than hanging there looking as though there's more to come. The bit she left out goes under KEEPING BACK in the plan.";
    case "works":
      return `This time she answers him and then makes use of having his attention, because she's after whatever is under WANTS in her plan, and the way she goes about getting it is by ${PLOY[r.pick(n.ploys)]}. She doesn't announce it or ask for it straight out first, and the narration doesn't point at what she's up to, so it's there for the player to notice or to miss.`;
    case "own":
      return "This time his question only gets the top of her attention, so she answers it quickly and without much interest, and then she's back on whatever was on her mind before he spoke, which is the thing that's real to her today, and she talks about that as though it were the more natural subject of the two.";
    case "unsure":
      return "This time she really is unsure of the answer, or of what she thinks, and that's what comes out of her: she says as much, or she guesses and it's plain that it's a guess, or she starts on one answer and then isn't certain it was the right one, and it's left exactly as unfinished as it is in her head, the way it is when somebody is asked a thing they haven't got a ready answer to.";
  }
}

/** A lie taken off the plan goes on her record, so she has to keep telling it the same way. */
export function recordLie(s: SaveState, p: Person, said: string, truth: string): void {
  const clean = (x: string) => x.trim().replace(/^["“']|["”'.]+$/g, "").replace(/^that\s+/i, "").slice(0, 160);
  const a = clean(said), b = clean(truth);
  if (a.length < 6 || b.length < 6) return;
  const list = (p.lies ??= []);
  if (list.some((l) => l.said.toLowerCase() === a.toLowerCase())) return;
  list.push({ week: s.arcology.week, said: a, truth: b });
  // A dozen is plenty to keep straight; the oldest ones that never came out are forgotten.
  if (list.length > 12) list.splice(0, list.length - 12);
}

/**
 * Weekly: what she's lied about may come out. A poor liar's stories fall apart in a week or two; a
 * good one's can stand for months. Returns a line for the week's report for each one that did. The
 * owner finds out; she isn't told that he has.
 */
export function liesOut(s: SaveState): { person: string; text: string }[] {
  const week = s.arcology.week;
  const out: { person: string; text: string }[] = [];
  for (const p of Object.values(s.people)) {
    if (!p.lies?.length || (p.status !== "owned" && p.status !== "indentured")) continue;
    const n = dealingOf(p);
    for (const l of p.lies) {
      if (l.out || l.week >= week) continue;
      const r = rng(`${p.id}:lie:${l.week}:${l.said.length}:${week}`);
      if (r() < 0.05 + 0.3 * (1 - n.guile)) {
        l.out = week;
        const first = p.name.split(" ")[0];
        out.push({ person: p.id, text: `Something ${first} told you in week ${l.week} turns out not to have been true, because she said ${l.said}, and what you've now heard from someone with no reason to make it up is that ${l.truth}, and as far as you can tell she has no idea you've found out.` });
        break; // one a week from any one woman is enough to be going on with
      }
    }
  }
  return out;
}

/* ── the neat last line, taken off in code ─────────────────────────────────────────────────── */

const wordsIn = (t: string) => t.split(/\s+/).filter((w) => /[a-z]/i.test(w)).length;
/** A quote's sentences, each with the punctuation and space that followed it. */
const cut = (q: string) => q.match(/[^.!?…]+(?:[.!?…]+["'’)]*\s*|$)/g)?.filter((x) => x.trim()) ?? [q];
/** Lines that are the point of the reply however short they are: an answer, a plea, a title. */
const KEEP = /\b(master|mistress|sir|ma'am|owner|please|sorry|yes|no|okay|thank|know|sure|maybe|you|fuck\w*)\b|\?/i;

/**
 * A character summing up her own speech, or describing herself to the person she's talking to:
 * "That's the whole day." "I'm not complicated." "That's all I'm asking." "Nothing to tell." "You
 * asked straight, so I'm telling you straight." No person says these. They are the model closing
 * a paragraph, put inside her quotation marks, and they come off every time, wherever in the line
 * they fall, as long as something of what she said is left.
 */
const TITLE = `(?:,? (?:master|mistress|sir|ma'am))?`;
const CODA: RegExp[] = [
  new RegExp(`^(?:so,? |and |but |i mean,? |anyway,? |really,? |honestly,? )?(?:that's|that is|it's|it is|this is) (?:it|all|that|everything|(?:just |about )?(?:the|my) (?:whole|entire|only) [\\w' ]{2,24}|the (?:thing|story|truth|answer|point|long and short of it)|all (?:i|there|it|of it)\\b[^.!?]{0,40}|what i (?:want|wanted|think|know|do|did|am|mean|have|got)\\b[^.!?]{0,30}|how (?:i|it) (?:do|am|is|was|works|goes)\\b[^.!?]{0,20}|who i am|why|just how it is)${TITLE}[.!…]*$`, "i"),
  new RegExp(`^(?:so,? |and |i mean,? |honestly,? )?i'?m (?:not (?:complicated|difficult|asking (?:for )?(?:much|a lot|anything)|hard to (?:please|understand|read))|(?:just )?(?:a )?(?:simple|easy)(?: girl| woman| person)?|not (?:a |that )?(?:complicated|difficult) (?:girl|woman|person))${TITLE}[.!…]*$`, "i"),
  new RegExp(`^(?:there'?s |there is )?(?:nothing|not much|nothing much)(?: more| else)? to (?:tell|say|it|add)${TITLE}[.!…]*$`, "i"),
  /^(?:is )?that what you want(?:ed)? to (?:hear|know)[^.!?]{0,12}\??$/i,
  /^you asked\b[^.!?]{0,60}\b(?:so i'?m telling|so i told|so i'?m saying|so i said|so i answered|so that'?s)\b[^.!?]{0,40}[.!…]*$/i,
  new RegExp(`^(?:so|and),? (?:yeah|yes|there|that's that|there it is|there you (?:go|are|have it))${TITLE}[.!…]*$`, "i"),
  new RegExp(`^that'?s (?:who|why|where|when|what|how)${TITLE}[.!…]*$`, "i"),
  // "That's the short version." "That was the week." "That's who I miss." "That's today."
  new RegExp(`^(?:so,? |and |but |honestly,? )?that(?:'s| is| was) (?:(?:the|my)(?: [\\w']+){1,4}(?:, [\\w' ]{2,14})?|today|me|us|(?:who|what|where|why|how) (?:i|you)(?:'d)? (?:want|wanted|miss|grew up|mean|meant|do|did|said|think|thought|am|asked|know|got|have)\\b[^.!?]{0,14})${TITLE}[.!…]*$`, "i"),
  new RegExp(`^(?:it's |it is )?just (?:the |a |one )?[\\w']+${TITLE}[.!…]*$`, "i"),
  /^nothing (?:clever|fancy|special|big|much)\b[^.!?]{0,15}[.!…]*$/i,
  /^so,? now you know\b[^.!?]{0,20}[.!…]*$/i,
  /^so[.…]+$/i,
  /^is that (?:all|what) you want(?:ed)?\b[^?]{0,20}\?$/i,
  new RegExp(`^(?:no bullshit|simple as that|nothing more|nothing else|end of story|that'?s the lot|that'?s me)${TITLE}[.!…]*$`, "i"),
];
const coda = (x: string) => { const t = x.trim().replace(/["”]+$/, ""); return CODA.some((re) => re.test(t)); };

/**
 * WHAT A MODEL DOES AT THE END OF A LINE. It says the thing, and then it says a short second thing
 * that sums the first one up or turns it over: "It's a ride." "That's all it ever was." Every
 * character does it, because it's the model's own sense of a line being finished, and no
 * instruction moves it; the lines come out sounding like beats in a script. A person stops when
 * she's said the thing. So the short closing sentence is taken off here, half the time (the ones that are plainly her summing herself up go every time, above), and a
 * run of clipped fragments in the mouth of a woman who doesn't talk that way is joined back up
 * into the one sentence it would have been. Only quoted speech is touched, an answer or a plea or
 * a question is never cut, and what's left always still says what she said.
 */
export function unbutton(prose: string, p: Person | undefined, seed: string): string {
  const at = prose.search(/\n\s*OPTIONS\s*:/i);
  const body = at < 0 ? prose : prose.slice(0, at), rest = at < 0 ? "" : prose.slice(at);
  // A word seen capitalised in the middle of a sentence is a name, and keeps its capital when joined.
  const proper = new Set([...body.matchAll(/[a-z,;]\s+([A-Z][a-z']+)/g)].map((x) => x[1]));
  const long = p ? dialsOf(p).sentence >= 9 : false;
  let i = 0;
  const done = body.replace(/(["“])([^"”]{1,800})(["”])/g, (all: string, open: string, q: string, close: string, offset: number, whole: string) => {
    const r = rng(`${seed}:button:${i++}`);
    let parts = cut(q);
    // Her own summing-up of what she just said, wherever it falls. Never the whole of a line.
    // A whole quote that's nothing else, after she's already spoken, goes altogether, unless a
    // "she says" hangs off it.
    if (i > 1 && parts.every(coda) && /[.!?…]\s*$/.test(q) && !/^\s*,?\s*(?:she|he|they|[A-Z][a-z]+) (?:says|adds|mutters|murmurs|whispers|tells|finishes|goes on)\b/.test(whole.slice(offset + all.length, offset + all.length + 40))) return "\u0000";
    if (parts.length >= 2) {
      const kept = parts.filter((x, k) => k === 0 || !coda(x));
      if (kept.length && kept.length < parts.length) {
        const comma = /,\s*$/.test(parts[parts.length - 1]) && !/,\s*$/.test(kept[kept.length - 1]);
        kept[kept.length - 1] = kept[kept.length - 1].trimEnd();
        if (comma && /\.$/.test(kept[kept.length - 1])) kept[kept.length - 1] = kept[kept.length - 1].slice(0, -1) + ",";
        parts = kept;
      }
    }
    // The button: two or more sentences, the last one short and a good deal shorter than the one before.
    if (parts.length >= 2) {
      const last = parts[parts.length - 1], prev = parts[parts.length - 2];
      const n = wordsIn(last), before = wordsIn(prev);
      if (n >= 1 && n <= 6 && before >= n + 3 && wordsIn(q) >= 12 && !KEEP.test(last) && r() < 0.5) {
        const tail = /,\s*$/.test(last) ? "," : "";
        parts = parts.slice(0, -1);
        const end = parts.length - 1;
        parts[end] = parts[end].trimEnd();
        if (tail && /\.$/.test(parts[end])) parts[end] = parts[end].slice(0, -1) + ",";
      }
    }
    // The staccato run: three or more fragments of four words or fewer, one after another.
    if (long && parts.length >= 3) {
      const out: string[] = [];
      let run: string[] = [];
      const flush = () => {
        if (run.length >= 3) {
          const joined = run.map((x, k) => {
            let y = x.trim();
            if (k < run.length - 1) y = y.replace(/[.…]+$/, ",");
            if (k > 0) { const w = /^[A-Z][a-z']*/.exec(y)?.[0]; if (w && w !== "I" && !w.startsWith("I'") && !proper.has(w)) y = y[0].toLowerCase() + y.slice(1); }
            return y;
          }).join(" ");
          out.push(joined + (/\s$/.test(run[run.length - 1]) ? " " : ""));
        } else out.push(...run);
        run = [];
      };
      for (const x of parts) {
        if (wordsIn(x) <= 4 && /\.\s*$/.test(x) && !KEEP.test(x)) run.push(x);
        else if (wordsIn(x) <= 4 && /[.…]\s*$/.test(x) === false && run.length >= 2 && !KEEP.test(x) && !/[!?]/.test(x)) { run.push(x); flush(); }
        else { flush(); out.push(x); }
      }
      flush();
      parts = out;
    }
    return open + parts.join("") + close;
  });
  // Where a quote was dropped: close the gap, and lose a paragraph that held nothing else.
  const tidy = done.split(/\n\s*\n/).map((x) => x.replace(/\s*\u0000\s*/g, " ").trim()).filter(Boolean).join("\n\n");
  return tidy + (rest && !rest.startsWith("\n") ? "\n\n" : "") + rest;
}

/* ── the film cut, taken out in code ───────────────────────────────────────────────────────── */

/** A sentence that is nothing but a pause: the stage direction a script puts between two lines. */
const BEAT = /^(?:then,? )?(?:a|another|one|half a)\s+(?:\w+\s+)?(?:beat|pause|breath|silence|second|moment)\b[^.!?"]{0,45}[.…]+$|^(?:she|he)(?:'s| is| goes| stays| falls)? (?:quiet|silent)\b[^.!?"]{0,30}[.…]+$|^(?:she|he) (?:stops|waits|pauses)(?: there)?[.…]+$|^that'?s (?:it|all)[.…]+$/i;
/** The narrator stepping in to tell the player what's going on behind her face. */
const TELL = /\byou can (?:see|tell|hear|watch) (?:her|that|she|it|how|the|what)\b|\byou(?: can)? both (?:know|tell)\b|\b(?:she|and) knows? (?:that )?you know\b|\b(?:it|which|that)(?:'s| is|'s not| isn't| is not) (?:a lie|not true|untrue|true enough)\b|\bnot going to pretend\b|\bbefore she(?:'s| has) (?:thought|decided)\b|\bcosts her something\b|\bthat's not all of it\b|\bthe lie (?:comes|sits|lands|is)\b|\bshe(?:'s| is) lying\b|\b(?:first|only) honest thing\b/i;

/**
 * HOW A MODEL STAGES A CONVERSATION. It cuts it like a film: a line, a beat, a look at the corner
 * of the desk, another line, a pause, a third line, and between the lines it tells the audience
 * what the look meant. That's why everyone sounds like an extra, because it's the editing that's
 * the same and not the words, and it's also why nobody in the house could ever lie, since the
 * narration tips the player off every time. So the pure pauses are taken out, speech that was
 * only chopped up by a pause is put back together into the one run of talk it was, and where the
 * narration starts explaining her to the player, that sentence and whatever narration follows it
 * in the paragraph goes. What she does and what she says are never touched. With more than one
 * person talking, pass join = false: the pauses and the explaining still go, but quotes are left
 * where they are, since two that sit side by side may be two people.
 */
export function unbeat(prose: string, join = true): string {
  const at = prose.search(/\n\s*OPTIONS\s*:/i);
  const body = at < 0 ? prose : prose.slice(0, at), rest = at < 0 ? "" : prose.slice(at);
  const paras = body.split(/\n\s*\n/).map((para) => {
    // Speech and narration, in order.
    const segs = para.split(/(["“][^"”]*["”])/).filter((x) => x !== "");
    let dropping = false;
    const out = segs.map((seg, k) => {
      if (/^["“]/.test(seg)) { dropping = false; return seg; }
      const sents = seg.split(/(?<=[.!?…])\s+/);
      const kept = sents.filter((x) => {
        const t = x.trim();
        if (!t) return true;
        if (dropping) return false;
        if (BEAT.test(t)) return false;
        // Only where no more speech follows in this paragraph, so an attribution is never orphaned.
        if (TELL.test(t)) { if (!segs.slice(k + 1).some((y) => /^["“]/.test(y))) dropping = true; return false; }
        return true;
      });
      const joined = kept.join(" ");
      return (/^\s/.test(seg) && !/^\s/.test(joined) ? " " : "") + joined + (/\s$/.test(seg) && !/\s$/.test(joined) ? " " : "");
    }).join("");
    return out.replace(/\s{2,}/g, " ").trim();
  }).filter((x) => x && x !== ",");
  // Two paragraphs that are each nothing but her talking were one run of talk before it was cut up.
  const merged: string[] = [];
  const pure = (x: string) => /^["“][^"”]*["”]$/.test(x);
  for (const para of paras) {
    const prev = merged[merged.length - 1];
    if (join && prev && pure(prev) && pure(para)) merged[merged.length - 1] = `${prev} ${para}`;
    else merged.push(para);
  }
  // And two quotes left back to back are one.
  const whole = merged.map((x) => !join ? x : x.replace(/([.!?…])["”]\s+["“](?=[A-Z¿¡'‘])/g, "$1 ")).join("\n\n");
  return whole + (rest ? (rest.startsWith("\n") ? rest : `\n\n${rest}`) : "");
}

/** Both, for any narrator prose where it isn't known who's speaking: nothing is joined up. */
export function plainer(prose: string, seed: string): string {
  return unbutton(unbeat(prose, false), undefined, seed);
}
