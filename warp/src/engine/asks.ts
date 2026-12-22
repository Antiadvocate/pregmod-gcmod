import { preferencePair } from "./kinks";
/**
 * WHAT SHE WANTS, AND WHETHER YOU DO IT.
 *
 * This is the loop that moves dominion, and dominion is the road to the top of the ladder. It is
 * also, on its own, the thing the genre has never had: a woman in your household who wants
 * specific things, asks for them in her own voice, and remembers the answer.
 *
 * An ask is generated from what she actually is — her fetish, her quirk, her flaw, her drive, what
 * her body is doing, what she has not had in a while, and how much standing she has to ask with.
 * It carries a MECHANICAL PAYLOAD, so granting one does something real rather than printing a nice
 * line, and the payload is the same closed vocabulary the events use. A model, when one is
 * configured, rewrites the wording in her voice; it never invents the payload. That split is why a
 * local model can be pointed at this without it being able to break anything.
 *
 * At high dominion the grammar changes. She stops asking.
 *
 * SHE LIVES HERE. What she asks for is weighed against the arcology she is asking in: its laws
 * (yours as written, the court's, and your own custom laws by their words), its habits, its
 * doctrines and the dress code its slaves wear, and against who she is. A devoted girl under a
 * Nudity Ordinance does not ask to be dressed; a defiant one might, and knows what she is asking.
 * Granting that costs you standing, because your household broke your own law in front of people.
 */
import { powerBetween } from "./self";
import { mannerLines } from "./manner";
import type { Person, SaveState } from "./types";
import { ACT_BY_ID } from "../data/intimacy";
import { clamp, shove, addState } from "./psyche";
import { read, applyTreatment } from "./obedience";
import { remember } from "./memory";
import { romanceOf, shiftDominion, herReach } from "./romance";
import { rng } from "./rng";
import { registerOf, say } from "./voice";
import { canDo, resolveAct, matchesTaste } from "./intimacy";
import { call, parseJson } from "../llm";
import { modelsAvailable } from "../config";
import { lawsOf } from "./court";
import { cultureOf, normLine, NORMS, NORM_IDS, type Norm } from "./culture";
import { LAW_BY_ID } from "../data/laws";
import { DOCTRINE_BY_ID } from "../data/doctrines";
import { societies, household, lawDress } from "./compare";
import { WARDROBE } from "../data/wardrobe";
import { FLAW_BY_ID } from "../data/intimacy";
import { changeRoom, roomWish } from "./rooms";
import { chronicle, chronicleBrief } from "./chronicle";
import { HOUSE_STYLE } from "./prompts";
import { roomLine } from "./rooms";
import { FC_VOICE } from "./register";

export type AskKind = "intimate" | "comfort" | "household" | "personal" | "instruction";

export interface Ask {
  id: string;
  person: string;
  kind: AskKind;
  /** How she puts it. Rewritten in her voice by a model when one is configured. */
  text: string;
  /** What it costs you to say yes — money, standing, or nothing. */
  cash?: number;
  rep?: number;
  /** The closed-vocabulary payload. A model may rewrite `text`; it may never touch this. */
  payload: { kind: string; value?: string | number; target?: string };
  /** Dominion movement. Refusing an instruction costs far more than refusing a request. */
  gain: number;
  loss: number;
  week: number;
  /** Set once answered, for the record. */
  answered?: "granted" | "refused";
  /** Which request this is, for the cooldown. Separate from the payload because "take me off the
   *  pill" and "put me on it" are the same payload and different requests. */
  key?: string;
  /** The law or custom it goes against, when it does. She knows. */
  against?: string;
}

/** Everything an ask can actually DO. Closed on purpose: a generated ask is only ever a rewording
 *  of one of these, so nothing a model writes can reach past this list. */
const PAYLOADS: Record<string, (s: SaveState, p: Person, value?: string | number, target?: string) => string> = {
  act: (s, p, value) => {
    const act = ACT_BY_ID[String(value)];
    // Granting it means doing it: the act resolves for real, so it lands on her the way any other
    // time would, and she gets the extra for having asked and been heard.
    if (act && !canDo(p, act, s)) resolveAct(s, p, act.id);
    else p.psyche.arousal = clamp(p.psyche.arousal + 15, 0, 100);
    applyTreatment(p, { kind: "recognition", size: 4, why: `she asked for ${act?.name.toLowerCase() ?? "it"} and got it` }, s.arcology.week);
    return act ? `You did what she asked: ${act.what}.` : "You gave her what she asked for.";
  },
  rest: (s, p) => { p.assignment = "rest"; p.facility = undefined; applyTreatment(p, { kind: "kindness", size: 4, why: "a week off, because she asked" }, s.arcology.week); return "she has the week off"; },
  spa: (s, p) => { p.assignment = "rest in the spa"; p.facility = "spa"; applyTreatment(p, { kind: "kindness", size: 4, why: "sent to the spa on request" }, s.arcology.week); return "she is in the spa"; },
  clothes: (s, p, value) => { p.clothes = String(value); applyTreatment(p, { kind: "kindness", size: 2, why: "given something to wear that she picked" }, s.arcology.week); return `she is wearing ${value}`; },
  off_drugs: (s, p) => { p.health.aphrodisiacs = 0; applyTreatment(p, { kind: "kindness", size: 3, why: "taken off the aphrodisiacs" }, s.arcology.week); return "she is off the aphrodisiacs"; },
  contraceptives: (s, p, value) => { p.womb.contraceptives = value === "on"; applyTreatment(p, { kind: "recognition", size: 5, why: "given a say in whether she gets pregnant" }, s.arcology.week); return value === "on" ? "she is on contraceptives" : "she is off contraceptives, on purpose"; },
  unlock: (s, p) => { p.chastity = { vagina: false, anus: false, penis: false }; applyTreatment(p, { kind: "kindness", size: 3, why: "unlocked" }, s.arcology.week); return "she is unlocked"; },
  spare: (s, p, _v, target) => {
    const other = target ? s.people[target] : undefined;
    if (!other) return "nothing came of it";
    other.assignment = "rest";
    other.facility = undefined;
    applyTreatment(other, { kind: "kindness", size: 4, why: `${p.name} spoke for her` }, s.arcology.week);
    applyTreatment(p, { kind: "recognition", size: 5, why: "she asked for somebody else and was listened to" }, s.arcology.week);
    return `${other.name} is off the floors because ${p.name} asked`;
  },
  promote: (s, p, _v, target) => {
    const other = target ? s.people[target] : undefined;
    if (!other) return "nothing came of it";
    applyTreatment(other, { kind: "recognition", size: 4, why: `${p.name} put her name forward` }, s.arcology.week);
    return `${other.name} was moved up on ${p.name}'s say-so`;
  },
  exclusive: (s, p) => { romanceOf(p).exclusive = true; applyTreatment(p, { kind: "promise_kept", size: 8, why: "she asked to be the only one and you agreed" }, s.arcology.week); return "she is the only one you touch"; },
  name: (s, p, value) => { p.slave_name = String(value); applyTreatment(p, { kind: "recognition", size: 6, why: "she asked to be called by her own name again" }, s.arcology.week); return `she is ${value} again`; },
  answer: (s, p) => { applyTreatment(p, { kind: "recognition", size: 5, why: "she asked you something and you answered honestly" }, s.arcology.week); p.bond.hope = clamp(p.bond.hope + 8, 0, 100); return "you told her the truth"; },
  room: (s, p, value) => {
    const [kind, id, level] = String(value ?? "").split(":");
    const line = kind === "extra" ? changeRoom(s, p, { extra: id }) : kind === "axis" ? changeRoom(s, p, { axis: id as never, level: Number(level) }) : "";
    return line || "her room is as it was";
  },
  money: (s, p, value) => { const n = Number(value) || 2000; s.arcology.cash -= n; applyTreatment(p, { kind: "recognition", size: 4, why: "money spent on something that was only for her" }, s.arcology.week); return `you spent ¤${n} on something just for her`; },
};

/** What she calls an act when she is the one asking for it. */
const IN_HER_WORDS: Record<string, string> = {
  oral: "me on my knees for you", throat: "you using my throat", vaginal: "you fucking me properly",
  anal: "you in my ass", painal: "you taking my ass rough", mammary: "you fucking my tits",
  facial: "you finishing on my face", swallow: "you finishing in my mouth", penetrative: "me fucking you",
  group: "you and me and one of the others", breeding: "you breeding me", teasing: "you teasing me for hours",
  getoff: "you getting me off", toys: "the drawer, and all of it", "public use": "you taking me out on the concourse",
  exposure: "you showing me off", degradation: "you putting me in my place in front of people",
  restraint: "you tying me down", discipline: "you punishing me", orders: "you giving me orders",
  "suck her": "you sucking my cock", "stroke her": "your hand on my cock", "ride her": "you riding me", "take charge": "you letting me take charge",
  "eat her": "you going down on me", "worship her": "you worshipping me", "worship feet": "you worshipping my feet",
  "breed her back": "me breeding you", kissing: "you kissing me", slow: "a whole night, slow",
  "sleeping together": "staying the night", milking: "you milking me", suckle: "you nursing from me",
  "belly worship": "you worshipping my belly", "nipple fuck": "you fucking my nipples", rimming: "my tongue on you",
};

const NAMED_CLOTHES = ["silks", "an evening gown", "work clothes", "a plain shift", "a kimono"];

/** How long a request stays off the table once you have answered it. A yes settles it for longer
 *  than a no: a woman who was told no will try again, and one who got it has no reason to. */
const COOLDOWN = { granted: 8, refused: 4 };

function recentlyAnswered(p: Person, kind: string, week: number): boolean {
  const g = p.counters[`ask_granted:${kind}`];
  const r = p.counters[`ask_refused:${kind}`];
  return (g !== undefined && week - g < COOLDOWN.granted) || (r !== undefined && week - r < COOLDOWN.refused);
}

/* ── the arcology she is asking in ──────────────────────────────────────────────────────────── */

export interface AskWorld {
  laws: { id: string; name: string; text: string; exempt: boolean }[];
  norms: Record<Norm, number>;
  doctrine: (id: string) => number;
  /** What the city's slaves wear, by its dress code and laws together. */
  slaveDress?: string;
  /** What the laws say about slaves' clothes, read from their words. */
  dressLaw?: "naked" | "covered";
}

export function askWorld(s: SaveState): AskWorld {
  const yours = societies(s).find((x) => x.kind === "yours");
  const laws = lawsOf(s).map((x) => ({ def: LAW_BY_ID[x.id], exempt: !!x.exempt })).filter((x) => x.def)
    .map((x) => ({ id: x.def.id, name: x.def.name, text: x.def.text, exempt: x.exempt }));
  return {
    laws,
    norms: cultureOf(s).norms,
    doctrine: (id) => s.arcology.doctrines[id]?.adoption ?? 0,
    slaveDress: yours ? household(yours).slave?.clothes : undefined,
    dressLaw: yours ? lawDress(yours).slave : undefined,
  };
}

/** A law by id, or the first law whose words match; custom laws are read by what they say. */
function lawSaying(w: AskWorld, id: string | null, words: RegExp): AskWorld["laws"][number] | undefined {
  return w.laws.find((l) => l.id === id) ?? w.laws.find((l) => words.test(l.text));
}

type Stance = { law?: AskWorld["laws"][number]; custom?: string; fits?: boolean; weight?: number };

const PUBLIC_ACTS = new Set(["public use", "exposure", "degradation"]);

/**
 * Where a request stands in this arcology: against a law, against the city's habits, in keeping
 * with them, or neither. Laws are matched by id for the built-in ones and by their words for the
 * ones you wrote yourself, so "all slaves shall be kept pregnant" is read as what it says.
 */
function stance(w: AskWorld, key: string, value?: string | number): Stance {
  const n = w.norms;
  switch (key) {
    case "clothes": case "clothes_code": {
      if (w.dressLaw === "naked") return { law: lawSaying(w, "nudity_ordinance", /naked|nude|unclothed|no cloth/i) ?? { id: "dress", name: "the law on slaves' clothes", text: "", exempt: false } };
      if (n.exposure >= 50) return { custom: "the city's habit of keeping slaves naked" };
      return { fits: w.dressLaw === "covered" || n.exposure <= -15 };
    }
    case "contraceptives_on": {
      const law = lawSaying(w, null, /(ban|forbid|prohibit|outlaw|illegal)[^.]{0,40}(contracept|pill)|(contracept|pill)[^.]{0,40}(banned|forbidden|illegal|not allowed)|kept pregnant|must be (bred|pregnant)|(breed|impregnate)[^.]{0,30}(every|all) slaves?/i);
      if (law) return { law };
      if (w.doctrine("repopulation") >= 40) return { custom: "the city's Repopulation Focus" };
      return { fits: w.doctrine("eugenics") >= 40 };
    }
    case "contraceptives_off": {
      const law = lawSaying(w, null, /(contracept|pill)[^.]{0,30}(mandatory|required|compulsory)|must (take|be on|use)[^.]{0,20}(contracept|pill)|(forbid|ban|prohibit)[^.]{0,30}(breeding|pregnan)/i);
      if (law) return { law };
      if (w.doctrine("eugenics") >= 40) return { custom: "the city's Eugenics, which decides who breeds" };
      return { fits: w.doctrine("repopulation") >= 40, weight: w.doctrine("repopulation") >= 40 ? 1.6 : 1 };
    }
    case "name": {
      const law = lawSaying(w, "chattel_act", /(no|never|forbid\w*|may not|shall not)[^.]{0,40}\b(own )?names?\b/i);
      if (law) return { law };
      if (n.personhood <= -45) return { custom: "a city that treats slaves as furniture" };
      return { fits: n.personhood >= 35 || w.laws.some((l) => l.id === "slave_testimony"), weight: n.personhood >= 35 ? 1.6 : 1 };
    }
    case "unlock": {
      const law = lawSaying(w, null, /(chastity|cage|belt)[^.]{0,40}(must|required|mandatory|at all times)|must[^.]{0,30}(chastity|caged|locked)/i);
      return law ? { law } : {};
    }
    case "off_drugs": {
      const law = lawSaying(w, null, /aphrodisiac[^.]{0,40}(must|required|mandatory)|must[^.]{0,30}aphrodisiac/i);
      return law ? { law } : {};
    }
    case "act": case "serve": {
      if (!PUBLIC_ACTS.has(String(value))) return {};
      const law = lawSaying(w, "decency_statute", /(sex|nudity)[^.]{0,30}(behind closed doors|in private|forbidden in public)/i);
      if (law) return { law };
      if (n.exposure <= -35) return { custom: "a city that keeps sex behind doors" };
      return { fits: n.exposure >= 45, weight: n.exposure >= 45 ? 1.5 : 1 };
    }
    case "exclusive": case "answer":
      return { weight: n.personhood >= 35 ? 1.4 : n.personhood <= -35 ? 0.5 : 1, fits: n.personhood >= 35 };
    case "spare":
      return { weight: w.laws.some((l) => l.id === "welfare_code") || n.cruelty <= -15 ? 1.5 : n.cruelty >= 50 ? 0.6 : 1 };
    case "rest": case "spa":
      return { weight: w.laws.some((l) => l.id === "welfare_code") ? 1.4 : 1 };
    default:
      return {};
  }
}

/**
 * Who she is, as a weight on what she asks. The fetish, quirk and arousal already decide the
 * intimate asks; this is the rest of her: how she attaches, how much other people register, and
 * the flaw that makes some requests urgent and others unthinkable.
 */
function temperament(p: Person, key: string): number {
  const style = p.persona.attachment?.style;
  const flaw = p.persona.flaw?.id, quirk = p.persona.quirk?.id;
  let w = 1;
  if (style === "anxious" && (key === "exclusive" || key === "stay" || key === "answer")) w *= 1.6;
  if (style === "avoidant" && (key === "exclusive" || key === "stay")) w *= 0.35;
  if (style === "avoidant" && (key === "rest" || key === "unlock")) w *= 1.3;
  if (style === "disorganized" && key === "answer") w *= 1.5;
  if (key === "spare") w *= 0.4 + (p.persona.conscience ?? 0.5) * 1.6;
  if (quirk === "caring" && key === "spare") w *= 1.6;
  if (quirk === "romantic" && key === "exclusive") w *= 1.6;
  if (quirk === "perverted" && key === "act") w *= 1.4;
  if ((flaw === "shamefast" || flaw === "repressed") && (key === "clothes" || key === "clothes_code")) w *= 2.2;
  if (flaw === "idealistic" && (key === "exclusive" || key === "name")) w *= 1.6;
  if (flaw === "apathetic" && (key === "act" || key === "getoff")) w *= 0.5;
  return w;
}

/** A garment the city's own culture would put her in: what its leading doctrine wants, and covers. */
function cultureGarment(s: SaveState, pick: <T>(xs: T[]) => T): string | undefined {
  const bare = new Set(["no clothing", "chains", "restrictive gear", "shibari ropes", "body oil", "slutty jewelry", "clubslut netting", "a heavy gold collar", "an ancient Egyptian collar"]);
  const lead = Object.entries(s.arcology.doctrines).filter(([, d]) => d.adoption >= 30).sort((a, b) => b[1].adoption - a[1].adoption).map(([id]) => id);
  for (const id of lead) {
    const fits = WARDROBE.filter((g) => g.wants?.includes(id) && !bare.has(g.name));
    if (fits.length) return pick(fits).name;
  }
  return undefined;
}

/** The wording, by how she talks. `ask` is a request, `tell` is what she says once she has the
 *  standing not to ask. */
const WORDING: Record<string, { ask: string[]; tell: string[]; timid?: string[]; sullen?: string[] }> = {
  act: {
    ask: ["She catches your sleeve as you go past and hangs on to it for a second longer than she needs to. \"Tonight, I want {act}, and I've been thinking about it all day, so if you're going to say no, say it now, before I think about it any more.\"", "\"Can I ask you for something? I want {act}, that's all it is, and I've wanted it for a while now, so I thought I'd better just come out and say so.\"", "She tells you what she wants, going a little red in the face as she gets it out, as though saying it out loud is worse than wanting it. \"{Act}, please, if you'll let me have it,\" she says, and then she waits."],
    tell: ["\"Tonight it's {act},\" she tells you, in the tone of someone reading out a schedule. \"I've decided, so you can stop looking at me like that.\"", "She tells you what's happening tonight, which is {act}, and she says it the way you'd mention the weather, because it isn't a question and you both know it.", "\"It's {act} tonight,\" she says over her shoulder on her way out, \"so don't be late, because I'm not going to wait around for you.\""],
    timid: ["She starts to ask you for something twice and stops both times, and it's only on the third go that she gets it out at all. \"{Act}, if that's all right,\" she says, and then, before you've even answered, she's apologising for having asked."],
  },
  getoff: {
    ask: ["She's been restless for days, fidgeting and pressing her thighs together whenever she thinks nobody's looking, and in the end she just asks. \"Please, I need you to get me off, that's all, nothing else, just that.\"", "\"I'm going out of my mind here,\" she says, and she sounds like she means it. \"Will you, please, before I start climbing the walls?\""],
    tell: ["\"I've been wound up for three days straight,\" she says, \"and you're the one who did it, so you can fix it.\"", "She takes your hand, pulls it down between her legs and holds it there against her so you can feel how ready she is, and all she says is \"Now,\" as though there's nothing else to discuss."],
  },
  serve: {
    ask: [],
    tell: ["She sits back, spreads her knees, and looks pointedly at the floor in front of her, so you know exactly where she wants you before she says a word. \"{Act}, and you can do it on your knees.\"", "\"You're going to {act},\" she says, settling in as though she's got all evening, \"and you're going to take your time about it, because I'll know if you don't.\"", "She points at the floor in front of her without bothering to look up, and tells you it's {act}, and that she meant now rather than whenever you get round to it."],
  },
  stay: {
    ask: ["\"Can I stay tonight?\" she asks, and then, quickly, in case you've got the wrong idea, \"Not for anything, I mean, just to stay, if that's all right.\"", "She asks whether she can sleep in your bed tonight, and promises, rather earnestly, that she won't take up much room at all."],
    tell: ["\"I'm sleeping in your bed tonight,\" she tells you, and from the way she says it she's already decided which side is hers."],
  },
  rest: {
    ask: ["She asks you for a week off, and she's very careful about how she puts it, picking her way round the words as though one wrong one might get her a no.", "\"I'm running on nothing at this point,\" she says, and she looks it. \"Could I have a few days, do you think, just to get myself back?\""],
    tell: ["\"I'm taking the week off,\" she says, \"and I'm telling you myself so that you don't have to hear it from someone else and get the wrong idea about it.\""],
    sullen: ["\"I'm dead on my feet,\" she says, without much grace, \"so give me a week, or I'll be no use to you anyway and you'll just have to put up with that instead.\""],
  },
  spa: {
    ask: ["\"I'm not well,\" she says, and you can hear it in her voice. \"Could I go to the spa for a bit, just until I'm better, and then I'll come straight back?\""],
    tell: ["\"I'm going to the spa,\" she tells you, \"and I'll be back when I'm back, so don't send anyone after me before then.\""],
  },
  off_drugs: {
    ask: ["\"Take me off the aphrodisiacs, please,\" she says, and her voice isn't quite steady, \"because I can't tell any more which parts of me are me and which parts are the drugs.\"", "She asks you to take her off the drugs, and she's shaking a little as she asks, though whether that's the drugs or the asking is hard to say."],
    tell: ["\"I'm stopping the aphrodisiacs,\" she says, \"and I'd rather you didn't argue with me about it, because I've already made my mind up.\""],
  },
  contraceptives_on: {
    ask: ["She asks you, nervously and not quite meeting your eye, whether she could be put on contraceptives.", "\"Could I, um, I'd like to be on the pill,\" she says, and then adds, in a smaller voice, \"if that's allowed, I mean, I don't know if it is.\""],
    tell: ["\"I'm going on contraceptives,\" she says, \"because I'm not having your child, not yet anyway, and I'd like that to be my choice for once.\""],
    sullen: ["\"Put me on the pill,\" she says flatly, \"because I'm not carrying anything of yours around inside me if I can help it.\""],
  },
  contraceptives_off: {
    ask: ["\"Take me off the contraceptives,\" she says, and she isn't being remotely coy about why she wants it, either.", "\"I want to be bred,\" she tells you, quite plainly, \"so take me off the pills and let's get on with it.\""],
    tell: ["\"I've stopped taking the pills,\" she says, watching your face, \"and you know perfectly well what that means, so you might as well start acting like it.\""],
  },
  unlock: {
    ask: ["\"Could you unlock me, please?\" she asks. \"Just for a while, I mean, I'm not asking for it to come off for good.\"", "She asks, very politely and with a great deal of care over the wording, whether she might be let out of the chastity for a while."],
    tell: ["She holds her hand out for the key, palm up, and waits there with it held out as though there's no question at all of you not handing it over."],
    sullen: ["\"Get this thing off me,\" she says, plucking at it with obvious disgust, and she doesn't bother to dress the request up as anything nicer than that."],
  },
  clothes: {
    ask: ["She asks you for something to wear, and it turns out she has something particular in mind, which is {value}, and she's clearly been thinking about it.", "\"Could I have {value}?\" she asks. \"Only I'm tired of being cold all the time, and I think it would suit me, too.\""],
    tell: ["\"Order me {value},\" she says, \"in my size, and this week rather than whenever you remember, please.\""],
    timid: ["She asks, so quietly you have to lean in to hear it, whether she could have something to cover herself with, and says that {value} would do, if it's not too much to ask for."],
  },
  clothes_code: {
    ask: ["\"Every slave on the concourse is in {value},\" she says, \"and I'm the odd one out, so could I have the same, please, because people stare at me and I can feel them doing it.\"", "She asks to be dressed the way the other girls in the city are dressed, which these days is {value}, so that she stops standing out quite so much."],
    tell: ["\"Get me {value},\" she says, \"because I'm not going to be the only one on the floor who's dressed wrong, not when everyone can see it.\""],
    timid: ["She mentions, looking at the floor rather than at you, that the other slaves all seem to wear {value}, and leaves it there, hoping you'll take the hint."],
  },
  spare: {
    ask: ["She comes to you about {target}, and it isn't for herself at all this time but for {target}, whom she wants taken off whatever she's on now, and she's plainly been working up to asking for a while.", "\"{Target} isn't going to last where she is,\" she says, \"and I know it's not my place, but please, could you move her somewhere else before it's too late?\""],
    tell: ["\"I'm taking {target} off that rota,\" she tells you, \"and I'm only telling you as a courtesy, so that you know where she's gone.\""],
  },
  name: {
    ask: ["\"Could you call me {value} again?\" she asks. \"It's my name, you see, and I'd like to hear it,\" and it's the first thing she's ever asked you for in all the time she's been here."],
    tell: ["\"My name is {value},\" she says, \"so use it, please, because I'm done answering to anything else.\""],
  },
  exclusive: {
    ask: ["She asks whether she could be the only one you sleep with, and then looks as though she's half afraid of the answer.", "\"Could it just be me?\" she asks. \"Only me, I mean, and nobody else, if you'd want that.\""],
    tell: ["\"I'm the only one you touch now,\" she says, \"and I'm not asking you, I'm telling you, so you'd best get used to the idea.\""],
  },
  answer: {
    ask: ["She asks you what's going to happen to her in the long run, which is something she's clearly been turning over for some time.", "\"What are you going to do with me?\" she asks. \"Long term, I mean, not this week, because I need to know, and not knowing is worse than anything you could tell me.\""],
    tell: ["\"Tell me the plan,\" she says, \"all of it, the whole thing, because I'm not going to keep guessing.\""],
  },
  room: {
    ask: ["She asks whether she could have {value} in her room, and it's clear she's already thought about exactly where it would go and how it would look there.", "\"Could I have {value}?\" she asks. \"For my room, I mean, and I'd look after it properly, I promise I would.\""],
    tell: ["\"I want {value} in my room,\" she says, \"and I want it this week, so if you could see to it I'd be grateful.\""],
    timid: ["She asks, so quietly that you very nearly miss it, whether she might have {value}, and then adds that it's only if it isn't any trouble, as though she's already expecting it to be."],
  },
  money: {
    ask: ["She wants ¤{value} spent on something that's only for her, and she isn't going to justify it to you, either, which is rather the point of asking."],
    tell: ["\"I spent ¤{value},\" she says. \"It's on the account, and it was for me, so there's nothing more to say about it.\"", "She hands you a receipt for ¤{value} and says \"That's what that is,\" as though it explains itself, and from her point of view it does."],
  },
};

function word(kind: string, instruction: boolean, reg: string, r: ReturnType<typeof rng>, vars: Record<string, string>): string {
  const w = WORDING[kind];
  if (!w) return "She asks you for something.";
  const pool = instruction && w.tell.length ? w.tell : (reg === "timid" && w.timid) || (reg === "sullen" && w.sullen) || w.ask;
  const t = r.pick(pool.length ? pool : w.tell);
  return t.replace(/\{(\w+)\}/g, (_, k: string) => {
    const v = vars[k.toLowerCase()] ?? "";
    return k[0] === k[0].toUpperCase() ? v.charAt(0).toUpperCase() + v.slice(1) : v;
  });
}

/** Build one ask out of who she actually is. The model may reword it; it never changes what it is. */
export function generateAsk(s: SaveState, p: Person, world: AskWorld = askWorld(s)): Ask | null {
  const rom = romanceOf(p);
  const r = read(p, s.memory[p.id]);
  const week = s.arcology.week;
  // The count moves the stream on, so asking her twice in one week can turn up something else
  // rather than the same request forever.
  const nth = p.counters.asks_generated ?? 0;
  const rng_ = rng(`ask:${p.id}:${week}:${nth}`);
  const reach = herReach(p);
  const reg = registerOf(p);

  // She has to have enough standing to open her mouth at all.
  if (r.trust < 10 && r.devotion < 30) return null;
  if (p.psyche.state === "broken") return null;

  type Cand = { kind: AskKind; key: string; payload: Ask["payload"]; vars?: Record<string, string>; cash?: number; gain: number; loss: number; weight: number; against?: Stance };
  const c: Cand[] = [];
  const instruction = rom.dominion >= 60;
  // Who asks for what the law forbids: a girl who trusts you more than she loves you, a sullen or
  // bratty one, or one with the standing to tell you. A devoted or frightened girl keeps her head down.
  const bold = (r.trust > 35 && r.devotion < 35) || reg === "sullen" || reg === "bratty" || reg === "crude" || rom.dominion >= 40;
  const push = (x: Cand) => {
    if (recentlyAnswered(p, x.key, week)) return;
    const st = stance(world, x.key, x.payload.value);
    const shame = (x.key === "clothes" || x.key === "clothes_code") && (p.persona.flaw?.id === "shamefast" || p.persona.flaw?.id === "repressed");
    let weight = x.weight * temperament(p, x.key) * (st.weight ?? 1) * (st.fits ? 1.3 : 1);
    if (st.law || st.custom) {
      if (!bold && !shame) return;
      weight *= 0.6;
    }
    c.push({ ...x, weight, against: st.law || st.custom ? st : undefined });
  };

  // ── what her body wants ──────────────────────────────────────────────────────────────────
  const pair = preferencePair(p, s.arcology.week, "", 40);
  if (pair.length && r.trust > 30) {
    const hates = new Set(FLAW_BY_ID[p.persona.flaw?.id ?? ""]?.hates ?? []);
    const acts = Object.values(ACT_BY_ID).filter((a) => pair.some(f => matchesTaste(f.name, a))
      && !hates.has(a.id) && !a.tags.some(tag => hates.has(tag)) && !canDo(p, a, s));
    const shared = acts.filter(a => pair.every(f => matchesTaste(f.name, a)));
    const options = shared.length ? shared : acts;
    if (options.length) {
      const actId = rng_.pick(options).id;
      push({ kind: "intimate", key: "act", payload: { kind: "act", value: actId }, vars: { act: IN_HER_WORDS[actId] ?? "that" }, gain: 6, loss: 5, weight: 3 });
    }
  }
  if (p.psyche.arousal > 70 && r.trust > 25) {
    push({ kind: "intimate", key: "getoff", payload: { kind: "act", value: "getoff" }, gain: 5, loss: 6, weight: 3 });
  }
  if (p.persona.quirk?.id === "romantic" && r.devotion > 40) {
    push({ kind: "intimate", key: "stay", payload: { kind: "act", value: "sleeping together" }, gain: 8, loss: 8, weight: 2 });
  }
  // Past forty she stops asking to be used and starts telling you to serve her.
  if (rom.dominion >= 40) {
    const serve = ["worship her", "eat her", "suck her", "worship feet"].filter((a) => ACT_BY_ID[a] && !canDo(p, ACT_BY_ID[a], s));
    if (serve.length) {
      const actId = rng_.pick(serve);
      push({ kind: "instruction", key: "serve", payload: { kind: "act", value: actId }, vars: { act: { "worship her": "worship me", "eat her": "go down on me", "suck her": "suck my cock", "worship feet": "worship my feet" }[actId] ?? "serve me" }, gain: 7, loss: 7, weight: 4 });
    }
  }

  // ── what her week wants ──────────────────────────────────────────────────────────────────
  const resting = p.assignment === "rest" || p.assignment === "rest in the spa";
  if ((p.health.energy < 30 || p.health.health < -20) && !resting) {
    push({ kind: "comfort", key: p.health.health < -30 ? "spa" : "rest", payload: { kind: p.health.health < -30 ? "spa" : "rest" }, gain: 5, loss: 7, weight: 4 });
  }
  if (p.health.aphrodisiacs > 0 && p.health.addiction > 25) {
    push({ kind: "comfort", key: "off_drugs", payload: { kind: "off_drugs" }, gain: 7, loss: 9, weight: 3 });
  }
  if (p.chastity.vagina || p.chastity.anus || p.chastity.penis) {
    push({ kind: "comfort", key: "unlock", payload: { kind: "unlock" }, gain: 5, loss: 5, weight: 2 });
  }
  // Clothes: what the city's slaves wear if that is clothing, else what its culture would dress
  // her in, else something plain. A girl dressed differently from every other slave in the city
  // may want to fit in, which is its own request.
  const code = world.slaveDress && world.slaveDress !== "no clothing" ? world.slaveDress : undefined;
  if (p.clothes === "no clothing" && r.trust > 20) {
    const want = code ?? cultureGarment(s, (xs) => rng_.pick(xs)) ?? rng_.pick(NAMED_CLOTHES);
    push({ kind: "comfort", key: code ? "clothes_code" : "clothes", payload: { kind: "clothes", value: want }, vars: { value: want }, cash: 1200, gain: 4, loss: 4, weight: 2 });
  } else if (code && p.clothes !== code && r.trust > 20 && r.devotion > 20) {
    push({ kind: "comfort", key: "clothes_code", payload: { kind: "clothes", value: code }, vars: { value: code }, cash: 1200, gain: 4, loss: 4, weight: 1.2 });
  }
  // Contraception: only when what she wants is not already what she has. The old version asked
  // for the pill every week whether or not she was on it.
  if (p.womb.fertility > 40 && !p.womb.sterile && !p.womb.fetuses.length && p.body.vagina !== null) {
    const wantsIt = p.persona.fetishes.some((f) => f.name === "pregnancy" && f.strength > 50) || p.persona.paraphilia === "breeder";
    if (wantsIt && p.womb.contraceptives) {
      push({ kind: "personal", key: "contraceptives_off", payload: { kind: "contraceptives", value: "off" }, gain: 9, loss: 9, weight: 3 });
    } else if (!wantsIt && !p.womb.contraceptives && r.trust > 15) {
      push({ kind: "personal", key: "contraceptives_on", payload: { kind: "contraceptives", value: "on" }, gain: 8, loss: 9, weight: 2 });
    }
  }

  // ── what she wants for somebody else ─────────────────────────────────────────────────────
  const friend = s.edges
    .filter((e) => e.from === p.id && e.warmth > 45 && s.people[e.to]?.status === "owned")
    .map((e) => s.people[e.to])
    .find((o) => o && o.assignment !== "rest" && (o.health.health < -20 || o.psyche.state !== "intact" || o.assignment === "be confined in the arcade"));
  if (friend && r.trust > 35) {
    push({ kind: "household", key: "spare", payload: { kind: "spare", target: friend.id }, vars: { target: friend.name }, gain: 10, loss: 8, weight: 4 });
  }

  // ── what she wants from you ──────────────────────────────────────────────────────────────
  if (p.slave_name && p.slave_name !== p.name) {
    push({ kind: "personal", key: "name", payload: { kind: "name", value: p.name }, vars: { value: p.name }, gain: 9, loss: 10, weight: 3 });
  }
  if (r.devotion > 55 && rom.standing !== "property" && !rom.exclusive) {
    push({ kind: "personal", key: "exclusive", payload: { kind: "exclusive" }, gain: 12, loss: 12, weight: 1.5 });
  }
  if (p.bond.hope < 25 && r.trust > 20) {
    push({ kind: "personal", key: "answer", payload: { kind: "answer" }, gain: 8, loss: 10, weight: 2 });
  }
  // Where she sleeps. Something for her room that would mean more to her than its price.
  const wish = r.trust > 15 ? roomWish(s, p) : null;
  if (wish && wish.cost <= 9000) {
    const value = wish.extra ? `extra:${wish.extra}` : `axis:${wish.axis}:${wish.level}`;
    push({ kind: "comfort", key: `room:${wish.extra ?? wish.axis}`, payload: { kind: "room", value }, vars: { value: wish.name }, cash: wish.cost, gain: 5, loss: 4, weight: 2.2 });
  }
  if (reach.purchases) {
    push({ kind: "instruction", key: "money", payload: { kind: "money", value: 3000 }, vars: { value: "3,000" }, cash: 3000, gain: 5, loss: 8, weight: 1 });
  }

  if (!c.length) return null;
  p.counters.asks_generated = nth + 1;
  const pick = rng_.weighted(c, (x) => x.weight);
  const tells = instruction || pick.key === "serve";
  const law = pick.against?.law;
  const against = law ? (law.name.startsWith("the ") ? law.name : `the ${law.name}`) : pick.against?.custom;
  const knows = against ? (tells ? ` ${cap(against)} doesn't come into it.` : ` She knows it goes against ${against}, and asks anyway.`) : "";
  return {
    id: `ask-${p.id}-${week}-${pick.key}-${nth}`,
    person: p.id,
    kind: tells && pick.kind !== "household" ? "instruction" : pick.kind,
    text: word(pick.key, tells, reg, rng_, pick.vars ?? {}) + knows,
    payload: pick.payload,
    cash: pick.cash,
    // Breaking your own law in your own house is seen. An exempt household breaks nothing.
    rep: law && !law.exempt ? 12 : undefined,
    against,
    gain: pick.gain,
    // An instruction refused costs far more than a request refused. That asymmetry IS the top of
    // the ladder: past a point, saying no to her is a thing you do at a price.
    loss: tells ? pick.loss * 2 : pick.loss,
    week,
    key: pick.key,
  };
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export interface AskReply { what: string; said: string }

export function grantAsk(s: SaveState, ask: Ask): AskReply {
  const p = s.people[ask.person];
  if (!p) return { what: "", said: "" };
  // A room item is paid for when it goes in, by engine/rooms.
  if (ask.cash && ask.payload.kind !== "room") s.arcology.cash -= ask.cash;
  if (ask.rep) s.arcology.rep -= ask.rep;
  const fn = PAYLOADS[ask.payload.kind];
  const what = fn ? fn(s, p, ask.payload.value, ask.payload.target) : "it was done";
  romanceOf(p).granted++;
  shiftDominion(s, p, ask.gain, ask.text.slice(0, 90));
  p.bond.hope = clamp(p.bond.hope + ask.gain * 0.6, 0, 100);
  p.counters[`ask_granted:${ask.key ?? ask.payload.kind}`] = s.arcology.week;
  ask.answered = "granted";
  s.asks = (s.asks ?? []).filter((a) => a.id !== ask.id);
  chronicle(s, { keys: [p.id], title: "her request", text: `${p.name} asked: ${ask.text.slice(0, 200)} You said yes. ${what}.` });
  const r = rng(`reply:${ask.id}`);
  return { what, said: say(s, p, ask.kind === "instruction" ? "praise" : "thank", r) };
}

export function refuseAsk(s: SaveState, ask: Ask, harshly = false): AskReply {
  const p = s.people[ask.person];
  if (!p) return { what: "", said: "" };
  romanceOf(p).refused++;
  shiftDominion(s, p, -ask.loss, ask.text.slice(0, 90));
  p.bond.hope = clamp(p.bond.hope - ask.loss * 0.8, 0, 100);
  if (harshly) {
    applyTreatment(p, { kind: "cruelty", size: 4, why: "she asked for something and was put in her place for asking" }, s.arcology.week);
    addState(p.psyche, "afraid to ask for anything", s.arcology.week);
    shove(p.psyche, -1.2);
  } else {
    applyTreatment(p, { kind: "neglect", size: 2, why: "she asked and was told no" }, s.arcology.week);
  }
  const mem = s.memory[p.id];
  if (mem && ask.gain >= 8) {
    remember(mem, { content: `she asked for something that mattered and was told no`, week: s.arcology.week, importance: 7, charge: "cold" });
  }
  p.counters[`ask_refused:${ask.key ?? ask.payload.kind}`] = s.arcology.week;
  ask.answered = "refused";
  s.asks = (s.asks ?? []).filter((a) => a.id !== ask.id);
  chronicle(s, { keys: [p.id], title: "her request", text: `${p.name} asked: ${ask.text.slice(0, 200)} You ${harshly ? "put her in her place for asking" : "said no"}.`, hook: ask.gain >= 8 ? `${p.name} hasn't forgotten being refused` : undefined });
  const r = rng(`reply:${ask.id}`);
  return {
    what: harshly ? "She's been put in her place. She won't ask again for a long time." : "You said no.",
    said: say(s, p, harshly ? "mock" : ask.kind === "instruction" ? "mock" : "dismiss", r),
  };
}

/** Weekly: the people with standing to ask, ask. Two a week, most standing first. */
export function collectAsks(s: SaveState): Ask[] {
  const out: Ask[] = [];
  const people = Object.values(s.people)
    // A free woman asks only if she is still here: the keeper, not somebody who went home.
    .filter((p) => (p.status === "owned" || p.status === "indentured" || (p.status === "free" && (p.exit_week === undefined || s.player.owned_by === p.id))) && p.age >= 5 && !p.governs)
    .sort((a, b) => (b.romance?.dominion ?? -100) - (a.romance?.dominion ?? -100));
  const world = askWorld(s);
  for (const p of people) {
    if (out.length >= 2) break;
    const ask = generateAsk(s, p, world);
    if (ask) out.push(ask);
  }
  return out;
}

/** IN HER VOICE. The payload is fixed before this runs and is not passed to the model — it gets the
 *  gist and her card, and hands back one or two sentences. A failure leaves the deterministic
 *  wording, which is always already a complete ask. */
export async function voiceAsk(s: SaveState, ask: Ask): Promise<string> {
  if (!modelsAvailable()) return ask.text;
  const p = s.people[ask.person];
  if (!p) return ask.text;
  const rom = romanceOf(p);
  const r = read(p, s.memory[p.id]);
  const w = askWorld(s);
  const habits = NORM_IDS.filter((k) => Math.abs(w.norms[k]) >= 25).map((k) => `${NORMS[k].name}: ${normLine(k, w.norms[k])}`);
  const doctrines = Object.entries(s.arcology.doctrines).filter(([, d]) => d.adoption >= 30).map(([id, d]) => `${DOCTRINE_BY_ID[id]?.noun ?? id} (${Math.round(d.adoption)}%)`);
  const flaw = p.persona.flaw ? FLAW_BY_ID[p.persona.flaw.id]?.note : undefined;
  const res = await call({ narration: true, tag: "ask",
    system: `You write one short scene for Free Cities, an adult text game about owning an arcology where slavery is legal. One of the owner's slaves wants something from them, and you're writing the moment she finally asks: where she catches the owner, why it's now that she's asking, which comes out of her record and what has already happened between them, and what she says in her own words, the way this particular person would say it, so that she's crude if she's crude and frightened if she's frightened and cold if she's cold. She lives in this arcology and knows its laws and its customs and how its slaves dress, so if what she wants goes against a law or a custom she knows that perfectly well, and it shows in how she asks. What she's asking for stays exactly what it is. Write three to six sentences in the second person and the present tense, with her line in quotes.

${HOUSE_STYLE}

Output JSON only: {"says":"the scene"}\n\n${FC_VOICE}`,
    user: [
      `HER: ${p.name}, ${p.age}. ${p.persona.speech_pattern}`,
      p.persona.portrait ? `WHO SHE IS, written at the pace she talks:\n${p.persona.portrait}` : p.persona.exchanges?.length ? `HOW SHE TALKS, from an ordinary exchange that's here for her voice rather than for its words: You: "${p.persona.exchanges[0].you}" / ${p.name}: "${p.persona.exchanges[0].her}"` : p.persona.voice?.example_lines?.length ? `SHE SOUNDS LIKE THIS: "${p.persona.voice.example_lines[0]}"` : "",
      p.persona.voice?.never_says?.length ? `THINGS SHE NEVER SAYS: ${p.persona.voice.never_says.join(", ")}.` : "",
      `HER TRAITS: ${p.persona.core_traits.map((t) => t.replace(/[.;]\s*$/, "")).join(", ")}.`,
      p.persona.values?.length ? `WHAT SHE VALUES: ${p.persona.values.join(", ")}.` : "",
      `WHAT SHE'S LIKE UNDER PRESSURE: ${p.persona.attachment.under_threat}`,
      flaw ? `HER FLAW: ${flaw}` : "",
      `HOW SHE FEELS ABOUT HER OWNER: her devotion is ${Math.round(r.devotion)} and her trust is ${Math.round(r.trust)}, on a scale from −100 to 100, and ${Math.round(r.fragility * 100)}% of her obedience is fear.`,
      `HER STANDING WITH HER OWNER: ${rom.standing}, with ${Math.round(rom.dominion)} out of 100 say in the household.`,
      powerBetween(s, p),
      `HOW SHE IS: she's ${p.bond.read.label}, her mood is ${p.psyche.mood}, and she's wearing ${p.clothes}.`,
      mannerLines(p).length ? `HOW SHE IS WITH PARTICULAR PEOPLE, which shows if what she's asking touches any of them: ${mannerLines(p).join(", and ")}.` : "",
      w.laws.length ? `LAWS OF THE ARCOLOGY: ${w.laws.map((l) => `the ${l.name} says "${l.text.replace(/\.$/, "")}"${l.exempt ? " (the owner's household is exempt)" : ""}`).join(". ")}.` : "",
      habits.length ? `HOW THE CITY BEHAVES: ${habits.join(" ")}` : "",
      doctrines.length ? `WHAT THE CITY BELIEVES: ${doctrines.join(", ")}` : "",
      w.slaveDress ? `WHAT SLAVES IN THE CITY WEAR: ${w.slaveDress}` : "",
      roomLine(p),
      chronicleBrief(s, [p.id], 6),
      `WHAT SHE IS ASKING FOR: ${ask.text}`,
      ask.against ? `IT GOES AGAINST ${ask.against}, and she knows it.` : "",
      ask.kind === "instruction" ? `She isn't really asking, because she has enough standing in the household by now to tell her owner what's going to happen, and that's what she does.` : "",
    ].filter(Boolean).join("\n"),
    model: s.models.narrator_model,
    fallback: s.models.fallback_model,
    json: true,
    maxTokens: 500,
  });
  if (!res.ok) return ask.text;
  const out = parseJson<{ says?: string }>(res.text);
  return out?.says ? String(out.says).slice(0, 1200) : ask.text;
}
