/**
 * STANDING ORDERS — what you told her about how you're to be treated, kept.
 *
 * "Call me Rabi." She says yes, and the next scene she says Master again, because the scene that
 * heard it is gone and nothing wrote it down. Here it is written down: your own words are read for
 * the shapes an instruction takes (call me, address me as, from now on, always, never, every
 * morning), and the bookkeeper can add the ones it sees her accept. They sit on her record, or on the
 * household's if you said it to everyone, and every prompt that has her in it carries them as a
 * rule she keeps unless she is openly defying you.
 *
 * The same record holds the other direction. When she owns you (engine/reign.ts), her rules for
 * you are kept here too, marked as hers.
 */
import type { Person, SaveState } from "./types";
import { sentences } from "./style";

export interface Agreement {
  /** The rule, written as what she does: `calls you "Rabi"`, `kneels when you come in`. */
  rule: string;
  week: number;
  /** "you": you told her. "her": she set it for you, when she holds your collar. */
  by: "you" | "her";
  /** The name, when the rule is what she calls you. */
  calls?: string;
}

const HOUSEHOLD = /\b(all of you|every one of you|everyone|everybody|you all|y'all|the (?:whole )?household|every slave|all (?:the|my) slaves|the rest of you|you girls)\b/i;

const clean = (x: string) => x.trim().replace(/^["'“‘]+|["'”’.,!?;:]+$/g, "").replace(/\s+/g, " ").trim();

/** Turn "you'll kneel when I come in" into "kneels when you come in", near enough. */
function asHers(raw: string): string {
  let t = clean(raw)
    .replace(/^(?:you(?:'ll| will| are to| must| should| have to| need to|'re to)?|i want you to|i need you to)\s+/i, "")
    .replace(/\byour\b/gi, "her").replace(/\byourself\b/gi, "herself").replace(/\byou\b/gi, "she")
    .replace(/\bmy\b/gi, "your").replace(/\bme\b/gi, "you").replace(/\bI(?:'m| am)\b/g, "you are").replace(/\bI\b/g, "you");
  if (!t) return "";
  return t.charAt(0).toLowerCase() + t.slice(1);
}

/** Read your own words for instructions. Returns what was found; `keep` stores them. */
/** Text that isn't an order: it crosses a quotation mark, or it's the player narrating himself. */
export function strayed(rule: string): boolean {
  return /["“”]/.test(rule) || /(^|\s)i (smile|walk|turn|look|grin|laugh|nod|shrug|leave|go|continue|contin)/i.test(rule);
}

export function readInstructions(text: string): { calls?: string; rules: string[]; household: boolean } {
  const rules: string[] = [];
  let calls: string | undefined;
  const t = text.replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
  const name = t.match(/\b(?:call me|address me as|refer to me as|you(?:'ll| will| are to| must)? call me|my name (?:is|to you is)|i'm to be called|i am to be called)\s+["']?([^"'.,!?;\n]{1,32})/i);
  if (name) {
    const n = clean(name[1]).replace(/\s+(?:from now on|now|instead|always|please|from here on)$/i, "").trim();
    if (n && !/^(that|this|it|anything|whatever)$/i.test(n)) calls = n.replace(/\b\w/g, (c) => c.toUpperCase());
  }
  const forms = [
    /\bfrom (?:now on|today|here on|this day)\b,?\s*([^.!?\n]{4,140})/gi,
    /\b(?:i want you to|you(?:'ll| will| are to| must))\s+(always|never)\s+([^.!?\n]{3,120})/gi,
    /(?:^|[.!?]\s+)(always|never)\s+([^.!?\n]{3,120})/gi,
    /\b(every (?:morning|night|evening|day|time)[^.!?\n]{0,20}),?\s*(?:you(?:'ll| will| are to| must)?\s+)?([^.!?\n]{3,120})/gi,
    /\bdon'?t (?:you )?ever\s+([^.!?\n]{3,120})/gi,
  ];
  for (const re of forms) {
    for (const m of t.matchAll(re)) {
      let rule = "";
      if (m.length === 2) rule = re.source.startsWith("\\bdon") ? `never ${asHers(m[1])}` : asHers(m[1]);
      else rule = `${m[1].toLowerCase().startsWith("every") ? `${m[1].toLowerCase()}, ` : `${m[1].toLowerCase()} `}${asHers(m[2])}`;
      rule = rule.replace(/^(always|never) (always|never) /, "$2 ");
      // A rule that runs across a quotation mark has run out of the order and into the player's own
      // narration: "every morning" i smile and continue on with your day "oh but let her finish…
      if (rule.length >= 6 && !/call(?:s)? you\b/i.test(rule) && !strayed(rule) && !rules.includes(rule)) rules.push(clipRule(rule));
    }
  }
  // A threat over running away: "if I catch you trying to escape you'll die", "run and I'll shoot you".
  const threat = t.match(/\b(?:if (?:i (?:ever )?catch )?(?:you|any of you|anyone|one of you)[^.!?\n]{0,40}\b(?:run|escape|flee|try(?:ing)? to (?:run|escape|leave)|leave)\b[^.!?\n]{0,80}\b(?:die|dead|kill|shoot|bullet|hang)\w*[^.!?\n]{0,40}|\b(?:run|try to escape)[^.!?\n]{0,20}\b(?:and|,) (?:i'?ll|you'?ll|you will|i will)\b[^.!?\n]{0,60}\b(?:die|dead|kill|shoot|bullet|hang)\w*[^.!?\n]{0,30})/i);
  if (threat && !strayed(threat[0])) {
    const rule = `she knows that if she tries to run, she dies, because the owner said so: ${clean(threat[0])}`;
    if (!rules.includes(rule)) rules.unshift(clipRule(rule));
  }
  // He hates long talk: "I hate talking endlessly", "talk less", "stop rambling", "keep it short".
  if (BRIEF_ASK.test(t) && !strayed(t.match(BRIEF_ASK)![0])) {
    const rule = "she keeps it short when she talks to the owner, a line or two and no more, because he told her he hates endless talking";
    if (!rules.includes(rule)) rules.unshift(rule);
  }
  return { calls, rules: rules.slice(0, 3), household: HOUSEHOLD.test(t) };
}

export function agreementsOf(p: Person): Agreement[] { return (p.agreements ??= []); }

const BRIEF_ASK = /\b(?:i (?:hate|can'?t stand|don'?t like|despise) (?:(?:all )?(?:the |this |your )?(?:endless |constant |non-?stop )?(?:talking|chatter|rambling|babbling|yapping)|(?:people |you |women )?talking (?:endlessly|so much|too much|non-?stop))|(?:talk|speak) less|(?:stop|quit) (?:rambling|babbling|yapping|chattering|talking so much)|keep it short|less talking|fewer words|you talk too much|shut (?:the fuck )?up)\b/i;
const BRIEF = /\bkeeps? it short\b|\bhates? endless talking\b/i;
/** An order that she keep her talk short. */
export function brief(p: Person): boolean { return (p.agreements ?? []).some((a) => a.by === "you" && BRIEF.test(a.rule)); }

/** An order that she keep quiet: "says only yes and stays silent until spoken to", "no talking". */
const SILENCE = /\b(silent|silence|quiet|mute|no talking|not (to )?(speak|talk)|never speaks?|only (says?|answers?)|until (she'?s |she is )?(spoken|talked) to|speaks? only when)\b/i;
export function silenced(p: Person): string | undefined {
  return (p.agreements ?? []).find((a) => a.by === "you" && SILENCE.test(a.rule))?.rule;
}

/** Too frightened of the owner to go after anything in words: deep clench, terror, broken, or ordered silent. */
export function cowed(p: Person): boolean {
  return p.psyche.state === "broken" || p.psyche.relaxation <= -4 || p.bond.fear >= 70 || !!silenced(p);
}
export function houseRules(s: SaveState): Agreement[] { return (s.house_rules ??= []); }

/** Store a rule, replacing an older one that says the same kind of thing. */
export function keep(list: Agreement[], a: Agreement): void {
  if (a.calls) for (let i = list.length - 1; i >= 0; i--) if (list[i].calls && list[i].by === a.by) list.splice(i, 1);
  const i = list.findIndex((x) => x.rule.toLowerCase() === a.rule.toLowerCase() && x.by === a.by);
  if (i >= 0) list.splice(i, 1);
  list.push(a);
  if (list.length > 12) list.splice(0, list.length - 12);
}

/** Your words, said to these people. Stores what they amount to and returns a note per rule. */
export function captureInstructions(s: SaveState, text: string, to: Person[]): string[] {
  const found = readInstructions(text);
  if (!found.calls && !found.rules.length) return [];
  const week = s.arcology.week;
  const notes: string[] = [];
  const everyone = found.household || to.length === 0;
  const add = (a: Agreement) => {
    if (everyone) {
      keep(houseRules(s), a);
      if (a.calls) s.player.address = a.calls;
    } else for (const p of to) keep(agreementsOf(p), a);
  };
  if (found.calls) { add({ rule: `calls you "${found.calls}"`, week, by: "you", calls: found.calls }); notes.push(`${everyone ? "The household" : to.map((p) => p.name).join(" and ")} will call you ${found.calls}.`); }
  for (const r of found.rules) {
    // A death threat over running is carried by each of them, so it holds her even when it was said
    // to the whole house (engine/obedience, daunted).
    if (r.startsWith("she knows that if she tries to run") && everyone)
      for (const p of Object.values(s.people)) { if (p.status === "owned" || p.status === "indentured") keep(agreementsOf(p), { rule: r, week, by: "you" }); }
    else add({ rule: r, week, by: "you" }); notes.push(`Standing order for ${everyone ? "the household" : to.map((p) => p.name).join(" and ")}: ${r}.`); }
  return notes;
}

/** What she calls you, all rules considered. */
/** An order kept whole: long enough for the player's own sentence, and if it must be cut, cut at a
 *  word with no "and" or "while" left hanging. One was kept as "…and only cuckolds him, while". */
export function clipRule(rule: string, max = 320): string {
  const t = rule.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t.replace(/[,;]?\s+(and|but|while|or|then|so|because|when)$/i, "");
  return t.slice(0, max).replace(/\s+\S*$/, "").replace(/[,;]?\s+(and|but|while|or|then|so|because|when|the|a|an|to|of|with)$/i, "").replace(/[,;]$/, "");
}

export function calledBy(s: SaveState, p?: Person): string {
  const own = p ? [...agreementsOf(p)].reverse().find((a) => a.calls && a.by === "you") : undefined;
  return own?.calls ?? s.player.address ?? "Master";
}

/** For her card: every standing order she lives under. */
export function agreementsBrief(s: SaveState, p: Person): string {
  const mine = agreementsOf(p).filter((a) => a.by === "you");
  const house = houseRules(s).filter((a) => !a.calls || !mine.some((m) => m.calls));
  const all = [...house, ...mine];
  if (!all.length) return "";
  const hush = silenced(p);
  const quiet = hush ? ` More than any of that, though, she's been told to keep her mouth shut (${hush.replace(/[.!]+$/, "")}), and she believes you mean it. So she doesn't say a thing unless you actually turn to her wanting an answer, and even then she gives you exactly what she was allowed and not a word on top of it. A question you didn't really want answered, or an order to go and do something, isn't you inviting her to talk, and she knows the difference, because right now it feels like her life might depend on knowing it. However chatty she normally is, and whatever her usual habits are, they've been put away for the time being; what she's feeling still comes out, but it comes out in her face and her hands and the way she holds herself, not in words.` : "";
  return `STANDING ORDERS. She agreed to these, and she keeps to them in every scene from now on without being reminded, every part of each, unless she's openly defying you, in which case the defiance is the point of the scene. They come before any habit listed under HOW YOU TWO DO THINGS. ${sentences(all.map((a) => (/^(you|she|her|the|no|every|all|a|an|if|when|only|never|always)\b/i.test(a.rule) ? a.rule : `she ${a.rule}`) + (a.week > 0 ? " (since week " + a.week + ")" : "")))}${quiet}`;
}
