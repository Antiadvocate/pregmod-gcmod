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
}

export const DEFAULT_RULES: SlaveRules = { between: "none", release: "you", consent: "required", relationships: "friends", outsiders: "none" };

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
} as const;

type Contact = SlaveRules["outsiders"];
const RANK: Record<Contact, number> = { none: 0, talk: 1, touch: 2 };
/** Work that is other people using her. */
const SEX_WORK = new Set(["whore", "public servant", "work in the brothel", "serve in the club", "be confined in the arcade"]);
/** Work that has her dealing with people all day. */
const PEOPLE_WORK = new Set(["be an idol", "work in an office", "recruit girls", "be your agent", "be your Head Girl", "be your secretary", "guard you", "classes"]);

/** What she may do with people outside the household this week: the house rule, or further if her job takes her there. */
export function contactOf(s: SaveState, p: Person): Contact {
  const rule = rulesOf(s).outsiders;
  const job: Contact = SEX_WORK.has(p.assignment) ? "touch" : PEOPLE_WORK.has(p.assignment) ? "talk" : "none";
  return RANK[job] > RANK[rule] ? job : rule;
}

/** For her events and her card: who she may talk to and touch, and so what can happen around her. */
export function contactLine(s: SaveState, p: Person): string {
  const c = contactOf(s, p);
  const r = rulesOf(s);
  const first = p.name.split(" ")[0];
  const sexWith = ["the owner", selfRelease(s) ? "herself" : "", slaveSex(s) ? "the other slaves" : "", c === "touch" ? (SEX_WORK.has(p.assignment) ? "the customers her work puts her with" : "people outside the household") : ""].filter(Boolean);
  const reach = c === "none"
    ? `${first} isn't allowed to talk to or touch anyone outside the owner's household, and everyone in the arcology who deals with the household knows it, so nobody speaks to her or lays a hand on her, and someone who tries is breaking the owner's rule and she would answer for it too if she went along with it.`
    : c === "talk"
      ? `${first} may talk to people outside the household${r.outsiders === "none" ? " as far as her work needs" : ""}, but nobody outside it touches her, and everyone who deals with her knows whose she is.`
      : SEX_WORK.has(p.assignment) && r.outsiders !== "touch"
        ? `${first}'s work is being used by the people it puts her with, so those people touch her, and nobody else outside the household does.`
        : `${first} may talk to people outside the household, and the owner lets others touch and use her.`;
  return `${reach} So anything sexual in her week is with ${sexWith.length > 1 ? `${sexWith.slice(0, -1).join(", ")} or ${sexWith.at(-1)}` : sexWith[0]}, and nobody else.`;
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
