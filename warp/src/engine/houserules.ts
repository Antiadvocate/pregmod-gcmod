import { onHold } from "./pursuits";
import { preferenceLine } from "./kinks";
/**
 * THE HOUSE RULES — what your slaves may do with each other, and with themselves.
 *
 * The original kept these as rules you set for the whole house: whether a slave may get herself
 * off, whether she may fuck the other slaves, whether she needs the other girl's consent to do it,
 * and whether slaves may have relationships with each other. Warp had none of them: the household
 * ticked along with girls fucking in the showers, and the weekly events had them at each other
 * whether you wanted that in your game or not.
 *
 * Now they're yours to set, from the People screen. Out of the box nothing goes on between your
 * slaves that comes to you: no events between them, no release except with you, consent required,
 * friendships only. Everything that makes things happen between them reads these: the household's
 * weekly incidents and disputes (engine/household), the goings-on the model writes
 * (engine/goings), the stock events, and every scene prompt, which is told the rules so the
 * narrator doesn't have one girl take another when that isn't allowed.
 */
import { FETISH_BY_ID } from "../data/intimacy";
import type { Person, SaveState } from "./types";
import { getEdge } from "./social";
import { clamp } from "./psyche";

export interface SlaveRules {
  /** What goes on between your slaves that comes to you: nothing, things between them, or that and sex. */
  between: "none" | "social" | "sexual";
  /** Who she may get off with: only you, herself too, or the other slaves too. */
  release: "you" | "self" | "slaves";
  /** Whether a slave needs the other's consent. "not_required": your slaves may take each other. */
  consent: "required" | "not_required";
  /** What slaves may be to each other. */
  relationships: "forbidden" | "friends" | "allowed";
  /** What she may do with anyone outside the household: nothing (the default), talk, or be touched.
   *  Her job can go further than this: a whore is touched by customers whatever the rule says. */
  outsiders: "none" | "talk" | "touch";
  /** When she may speak to the owner: freely, only when spoken to, or not at all. */
  speech: "free" | "spoken_to" | "silent";
  /** Whether she goes where she likes in the house on her own time, or stays where she's put. */
  mobility: "free" | "kept";
}

/** One slave's own rules, where they differ from the house's. */
export type PersonRules = Partial<SlaveRules>;

export const DEFAULT_RULES: SlaveRules = { between: "none", release: "you", consent: "required", relationships: "friends", outsiders: "none", speech: "free", mobility: "free" };

export function rulesOf(s: SaveState): SlaveRules {
  const r = (s.slave_rules ??= { ...DEFAULT_RULES });
  for (const k of Object.keys(DEFAULT_RULES) as (keyof SlaveRules)[]) if (!r[k]) (r as unknown as Record<string, string>)[k] = DEFAULT_RULES[k];
  return r;
}

/** Things between your slaves can come to you at all. */
export const betweenEvents = (s: SaveState) => rulesOf(s).between !== "none";
/** Your slaves may fuck each other. */
export const slaveSex = (s: SaveState) => rulesOf(s).release === "slaves";
/** And it can be shown, in what comes to you. */
export const sexBetween = (s: SaveState) => rulesOf(s).between === "sexual" && slaveSex(s);
/** One of them may take another who doesn't want it. */
export const forcedAllowed = (s: SaveState) => slaveSex(s) && rulesOf(s).consent === "not_required";
/** She may get herself off without asking. */
export const selfRelease = (s: SaveState) => rulesOf(s).release !== "you";
/** Slaves may be lovers, not just friends. */
export const lovers = (s: SaveState) => rulesOf(s).relationships === "allowed" && slaveSex(s);
export const friendships = (s: SaveState) => rulesOf(s).relationships !== "forbidden";

export const RULE_LABEL = {
  between: { none: "Nothing between them comes to you", social: "Things between them, but no sex", sexual: "Things between them, sex included" },
  release: { you: "Only with you", self: "With you, and by herself", slaves: "With you, herself, and each other" },
  consent: { required: "She needs the other girl's consent", not_required: "Your slaves may take each other" },
  relationships: { forbidden: "Forbidden", friends: "Friends only", allowed: "Lovers allowed" },
  outsiders: { none: "Nobody else talks to or touches them", talk: "They may talk to people, nobody touches them", touch: "Others may touch and use them" },
  speech: { free: "They speak freely", spoken_to: "Only when spoken to", silent: "They don't speak" },
  mobility: { free: "They go where they like on their own time", kept: "They stay where they're put" },
} as const;

type Contact = SlaveRules["outsiders"];
const RANK: Record<Contact, number> = { none: 0, talk: 1, touch: 2 };
/** Work that is other people using her. */
const SEX_WORK = new Set(["whore", "public servant", "work in the brothel", "serve in the club", "be confined in the arcade"]);
/** Work that has her dealing with people all day. */
const PEOPLE_WORK = new Set(["be an idol", "work in an office", "recruit girls", "be your agent", "be your Head Girl", "be your secretary", "guard you", "classes"]);

/** What she may do with people outside the household this week: the house rule, or further if her job takes her there. */
/** Her rules: the house's, with hers on top. */
export function rulesFor(s: SaveState, p: Person): SlaveRules {
  return { ...rulesOf(s), ...(p.rules ?? {}) };
}

/** Frightened enough of the owner that she starts nothing herself. */
export function scared(p: Person): boolean {
  return p.psyche.relaxation <= -3 || p.psyche.state !== "intact" || p.psyche.active_states.some((x) => /fear|dread|terror|afraid|scared|panic/i.test(x));
}

/** New to the house: her first two weeks. */
export function settlingIn(s: SaveState, p: Person): boolean {
  const w = p.origin.acquired_week;
  return typeof w === "number" && s.arcology.week - w < 2;
}

export function contactOf(s: SaveState, p: Person): Contact {
  const rule = rulesFor(s, p).outsiders;
  const job: Contact = SEX_WORK.has(p.assignment) ? "touch" : PEOPLE_WORK.has(p.assignment) ? "talk" : "none";
  return RANK[job] > RANK[rule] ? job : rule;
}

/** For her events and her card: who she may talk to and touch, and so what can happen around her. */
export function contactLine(s: SaveState, p: Person): string {
  const c = contactOf(s, p);
  const r = rulesFor(s, p);
  const first = p.name.split(" ")[0];
  const sexWith = ["the owner", r.release !== "you" ? "herself" : "", r.release === "slaves" ? "the other slaves" : "", c === "touch" ? (SEX_WORK.has(p.assignment) ? "the customers her work puts her with" : "people outside the household") : ""].filter(Boolean);
  const reach = c === "none"
    ? `${first} isn't allowed to talk to or touch anyone outside the owner's household, and everyone in the arcology who deals with the household knows it, so nobody speaks to her or lays a hand on her, and someone who tries is breaking the owner's rule and she would answer for it too if she went along with it.`
    : c === "talk"
      ? `${first} may talk to people outside the household${r.outsiders === "none" ? " as far as her work needs" : ""}, but nobody outside it touches her, and everyone who deals with her knows whose she is.`
      : SEX_WORK.has(p.assignment) && r.outsiders !== "touch"
        ? `${first}'s work is being used by the people it puts her with, so those people touch her, and nobody else outside the household does.`
        : `${first} may talk to people outside the household, and the owner lets others touch and use her.`;
  const speech = r.speech === "silent" ? ` She doesn't speak to the owner at all unless he tells her to, so she answers with her body, a nod, her eyes, and says nothing.` : r.speech === "spoken_to" ? ` She speaks to the owner only when he speaks to her or asks her something, so she never starts a conversation, raises a problem or asks for anything unprompted.` : "";
  const moves = r.mobility === "kept" ? ` On her own time she stays in her room or at her work, wherever she's been put, and doesn't wander the house.` : "";
  const fear = scared(p) ? ` She's frightened of the owner right now, so she's slower to start anything with him, though when she's wound up and he's the only one she's allowed, she still tries, hesitantly.` : "";
  return `${reach}${speech}${moves} So anything sexual in her week is with ${sexWith.length > 1 ? `${sexWith.slice(0, -1).join(", ")} or ${sexWith.at(-1)}` : sexWith[0]}, and nobody else.${fear}`;
}

/** What she has on, said so an event can't dress her. */
export function wearingLine(p: Person): string {
  const c = (p.clothes ?? "").toLowerCase();
  if (!c || /^no clothing|naked|nude|nothing/.test(c)) return `${p.name.split(" ")[0]} is naked right now, so there's no shirt or dress or towel on her in it.`;
  return `What ${p.name.split(" ")[0]} has on: ${p.clothes}.`;
}

/** For every scene and every model-written event: what's allowed between your slaves. */
export function rulesLine(s: SaveState): string {
  const r = rulesOf(s);
  const bits = [
    r.release === "you" ? "a slave gets off only with the owner, not by herself and not with another slave"
      : r.release === "self" ? "a slave may get herself off, but not with another slave"
      : "slaves may fuck each other",
    slaveSex(s) ? (r.consent === "required" ? "sex between slaves needs the other girl's consent, and no slave forces another" : "a slave may take another who doesn't want it, and the house allows it") : "",
    r.relationships === "forbidden" ? "there are no relationships between slaves, not even close friendships" : r.relationships === "friends" ? "slaves can be friends, but not lovers" : "slaves may be lovers",
    r.outsiders === "none" ? "a slave doesn't talk to or touch anyone outside the household unless her work needs it, and nobody outside it touches her unless her work is being used" : r.outsiders === "talk" ? "a slave may talk to people outside the household, and nobody outside it touches her unless her work is being used" : "people outside the household may touch and use the owner's slaves",
    r.speech === "silent" ? "a slave doesn't speak to the owner unless he tells her to" : r.speech === "spoken_to" ? "a slave speaks to the owner only when he speaks to her, and never starts a conversation or asks for anything unprompted" : "",
    r.mobility === "kept" ? "on her own time a slave stays in her room or at her work and doesn't wander the house" : "",
  ].filter(Boolean);
  return `HOUSE RULES BETWEEN SLAVES. These are the owner's own rules, and the slaves keep them, because breaking one is a real offence with real consequences, and what they say is that ${bits.join(", that ")}.`;
}

/** Weekly: what the release rule does. A slave allowed to see to herself, or to the other girls,
 *  isn't left wound up all week waiting on you. */
export function weeklyRelease(s: SaveState, p: Person): void {
  const r = rulesOf(s);
  if (r.release === "you") return;
  const drive = clamp((p.psyche.libido ?? 50) / 60, 0.4, 1.6);
  let off = 12 * drive;
  if (r.release === "slaves") {
    const someone = Object.values(s.people).some((o) => o.id !== p.id && (o.status === "owned" || o.status === "indentured") && ((getEdge(s.edges, p.id, o.id)?.attraction ?? 0) > 25 || r.consent === "not_required"));
    if (someone) off += 10 * drive;
  }
  p.psyche.arousal = clamp(p.psyche.arousal - off, 0, 100);
}

/** Her strongest fetish at 50 or over, and how hard it pulls: 0 at 50, 1 at 100, more past it. */
export function fetishPull(p: Person): { name: string; note: string; strength: number; pull: number } | undefined {
  const top = [...(p.persona.fetishes ?? [])].filter((f) => f.name !== "none" && f.strength >= 50).sort((a, b) => b.strength - a.strength)[0];
  if (!top) return undefined;
  const def = FETISH_BY_ID[top.name];
  return { name: def?.name ?? top.name, note: def?.note ?? "", strength: top.strength, pull: clamp((top.strength - 50) / 50, 0, 1.4) };
}

/**
 * HER BODY. How likely she is to make a move on the owner this time, 0–1. Arousal and appetite push
 * it, and a fetish of 50 or more pushes it whatever her arousal, harder the stronger it is, because
 * she needs it and has nobody else to get it from. Being allowed nobody but the owner pushes it
 * harder still, and so does being kept in her room; trusting him makes her bolder; fear holds it back
 * but doesn't stop it when she's wound up enough. Rolled by the engine per reply, so it happens
 * without anyone asking for it.
 */
export function urgeOf(s: SaveState, p: Person): number {
  if (onHold(s,p)) return 0;
  const r = rulesFor(s, p);
  const arousal = clamp((p.psyche.arousal ?? 0) / 100, 0, 1);
  const appetite = clamp((p.psyche.libido ?? 50) / 100, 0, 1);
  const kink = fetishPull(p)?.pull ?? 0;
  let u = Math.max(0, arousal - 0.3) * 1.1 + appetite * 0.15 + kink * 0.4;
  if (r.release === "you") u *= 1.3;
  if (contactOf(s, p) === "none") u *= 1.25;
  if (r.mobility === "kept") u *= 1.15;
  const trust = p.bond?.read?.trust ?? 0;
  if (scared(p)) u *= arousal >= 0.7 || kink >= 0.9 ? 0.6 : 0.25;
  else u *= trust >= 40 ? 1.2 : trust <= -20 ? 0.7 : 1;
  if (r.speech === "silent") u *= 0.8;
  return clamp(u, 0, 0.85);
}

/** Told to the narrator when the roll comes up. */
export function urgeLine(s: SaveState, p: Person, step = s.turn, subject = ""): string {
  if (onHold(s,p)) return "";
  const first = p.name.split(" ")[0];
  const r = rulesFor(s, p);
  const only = contactOf(s, p) === "none" && r.release === "you";
  const close = r.speech !== "free"
    ? "Her rule about speaking still holds, so all of it is in what she does and how she does it rather than in anything she says out loud."
    : "None of it is said outright, because she'd far rather he took the hint than make her come out and ask for it.";
  const k = fetishPull(p);
  if (k) {
    const blend = preferenceLine(p, step, subject);
    if (blend) return [blend, "She hints at it in her own way.", close].join(" ");
    const how = k.strength >= 95
      ? "She can hardly leave it alone, and she pushes it about as far as she dares while still making it look as if she isn't pushing at all, coming back to it, setting it up, leaving him every chance to take her up on it."
      : k.strength >= 70
        ? "She keeps circling back to it, finding a reason to bring it near him, a question or a little arrangement of things that points at it, without ever quite asking."
        : "It's one sideways move, a question about it asked a bit strangely, or a hint she could pass off as nothing if he doesn't pick it up.";
    return `${first} wants what her fetish is for, ${k.name} (${k.strength}): ${k.note} ${only ? "The owner is the only one she's allowed to get it from, so somewhere in this reply she angles for it with him" : "Somewhere in this reply she angles for it with the owner"}, subtly and without seeming too eager or too direct, the way someone fishes for a thing she's a little embarrassed to want, ${scared(p) ? "nervously, because she's frightened of him, but she still does it" : "in her own manner"}. ${how} ${close}`;
  }
  const how = scared(p)
    ? "It's a nervous, careful move because she's frightened of him, a hand that stops halfway, her body pressed against him a moment too long, a whispered question, but she makes it."
    : "She makes it the way she does everything, as boldly or as shyly as she is: a hand where it shouldn't be, her body against his, asking for it straight out, getting down on her knees.";
  return `${first} is turned on right now${only ? ", and the owner is the only one she's allowed to do anything about it with" : ""}, so somewhere in this reply she makes a move on the owner herself, without being told to. ${how} ${r.speech !== "free" ? close : "Nobody asked her to, and she does it anyway, because she wants to and he's the one she wants it from."}`;
}
