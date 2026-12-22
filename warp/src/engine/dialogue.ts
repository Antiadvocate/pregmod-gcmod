import type { Person } from "./types";
import { dialsOf, liveDials, temperamentOf } from "./speech";
import { dealingOf } from "./tack";
import { silenced, brief } from "./agreements";

// Keep stable habits on the save. Recompute social decisions from live values every
// time, including after a cheat, a bad week, a change of trust or an injury.
const unit = (x: number) => Math.min(1, Math.max(0, x));
const band = (x: number, low: string, middle: string, high: string) => x < .34 ? low : x > .66 ? high : middle;

export function disposition(p: Person) {
  const a = p.persona, t = temperamentOf(p), d = liveDials(p), deal = dealingOf(p);
  const social = unit(a.gregariousness ?? .5);
  const pressure = unit(Math.max(p.bond.fear / 100, -p.psyche.relaxation / 8));
  const tired = unit(1 - p.health.energy / 35);
  const safe = unit((p.bond.read.trust + 100) / 200 - pressure * .45);
  const initiative = unit((.7 * social + .2 * t.extraversion + .1 * deal.sureness)
    * (1 - .65 * pressure) * (1 - .5 * tired) * (p.psyche.state === "broken" ? .15 : 1));
  const disclosure = unit(.5 * safe + .25 * d.feeling + .25 * social
    + (a.attachment?.style === "avoidant" ? -.2 : a.attachment?.style === "anxious" ? .1 : 0));
  const challenge = unit(.4 * (1 - t.agreeableness) + .3 * deal.sureness + .3 * d.directness - pressure * .45);
  // Preserve differences beyond the legacy 45-word cap. No word target is sent.
  const expansive = !brief(p) && d.words >= 25 && (dialsOf(p).words >= 50 || d.tangents > .72);
  return { social, initiative, disclosure, challenge, expansive, pressure };
}

// Only reweight existing candidates. A social personality cannot create an incident.
export function approachWeight(p: Person) {
  return .65 + .8 * disposition(p).initiative;
}

export function socialRead(p: Person) {
  const x = disposition(p);
  return [
    band(x.social, "Prefers her own company", "Enjoys company selectively", "Seeks company and likes including people"),
    band(x.initiative, "waits for an opening", "joins in when interested", "readily starts conversations and volunteers ideas"),
    band(x.disclosure, "keeps private matters back", "shares selectively", "speaks openly about herself"),
    band(x.challenge, "lets disagreements pass", "picks her battles", "pushes back when she disagrees"),
  ].join(", ") + ".";
}

// Rank actual subjects instead of rolling a new agenda every turn. A match in
// the player's words beats a match in recent dialogue. Never promote a subject
// into an event, an acquaintance or a fact about the player's knowledge.
export function subjects(p: Person, query: string, recent = "") {
  const a = p.persona, t = temperamentOf(p);
  const ignore = new Set("the for and that this her she you your how why what when where about has did was are with what from tell would have him".split(" "));
  const tokens = (s: string) => new Set(s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2 && !ignore.has(w)));
  const now = tokens(query), before = tokens(recent);
  const { initiative, disclosure } = disposition(p);
  const pool = [
    ...p.psyche.active_states.map(text => ({ kind: "current concern", text, weight: .6 + t.neuroticism + disclosure })),
    ...(a.goals ?? []).map(text => ({ kind: "goal", text, weight: 1 + t.conscientiousness })),
    ...(a.interests ?? []).map(text => ({ kind: "interest", text, weight: .75 + t.openness + initiative })),
    ...(a.talents ?? []).map(text => ({ kind: "skill", text, weight: .8 + t.conscientiousness })),
    ...a.texture.map(text => ({ kind: "personal taste", text, weight: .7 + initiative })),
    ...a.values.map(text => ({ kind: "value", text, weight: .6 })),
  ];
  return pool.filter(x => x.text).map(x => {
    let score = x.weight;
    for (const w of tokens(x.text)) score += now.has(w) ? 8 : before.has(w) ? 2 : 0;
    return { ...x, score };
  }).sort((a,b) => b.score - a.score);
}

export function characterVoice(p: Person) {
  const a = p.persona, t = temperamentOf(p), d = liveDials(p), deal = dealingOf(p);
  const x = disposition(p), v = a.voice;
  const own = a.speech_own || a.set_by_you?.includes("speech_pattern");
  const silent = p.body.voice === 0 || silenced(p);
  const style = [
    band(d.sentence / 25, "short clauses", "conversational sentences", "links thoughts in longer sentences"),
    band(d.formality, "casual", "ordinary register", "formal"),
    band(d.directness, "hints", "tactful", "blunt"),
    band(d.vocabulary, "everyday words", "", "precise vocabulary"),
    d.spread > .65 && "uneven rhythm", d.fumble > .24 && "sometimes loses her thread",
    d.humour > .65 && "finds the funny side", d.humour < .25 && "earnest",
    d.asks > .65 && "curious about others", d.asks < .25 && "rarely asks back",
    d.swearing > 2 ? "swears easily" : d.swearing === 0 && "avoids swearing",
    d.second && d.second.language + " first language, English fluency " + Math.round(d.second.fluency * 100) + "%",
    d.tangents > .65 && "follows associations within a subject",
    x.pressure > .45 && (d.stress === "clams" ? "shuts down under pressure" : "talks through nerves"),
  ].filter(Boolean);
  const habits = [...(v?.tics ?? []), ...(d.fillers ?? []), d.opener].filter(Boolean);
  const example = a.set_by_you?.includes("exchanges") ? a.exchanges?.[0]?.her :
    a.set_by_you?.includes("voice") ? v?.example_lines?.[0] : "";
  return [
    socialRead(p),
    x.social > .66 && x.disclosure < .34 && "She likes company but keeps attention off her own private life.",
    x.social < .34 && x.expansive && "She seldom seeks company but warms to a subject she knows well.",
    [
      band(t.openness, "prefers familiar things", "", "explores unfamiliar ideas"),
      band(t.conscientiousness, "improvises", "", "plans and follows through"),
      band(t.extraversion, "needs time alone", "", "energized by company"),
      band(t.agreeableness, "competitive", "", "looks for common ground"),
      band(t.neuroticism, "steady under stress", "", "anticipates trouble"),
      band(a.conscience, "little concern for others", "", "weighs harm to others"),
      band(deal.sureness, "self-doubting", "", "confident"),
      band(deal.guile, "transparent", "", "strategic about what she reveals"),
      ({ pours: "offers details freely", spare: "holds details back", drifts: "follows associations", vague: "leaves things unsaid", shades: "puts her own spin on things" })[deal.bent],
      deal.guile > .5 && deal.ploys.length && "when bargaining may use " + deal.ploys.join(" or "),
    ].filter(Boolean).join(", "),
    silent ? "She communicates without speaking." : own ? "SPEECH STYLE: " + a.speech_pattern + ". The player set this, so it wins." :
      [a.speech_pattern, v?.diction, v?.syntax, v?.rhythm, style.join(", "),
        x.expansive ? "On a subject she cares about she can hold the floor. Develop her own opinion with specifics, each adding something."
          : d.words < 18 ? "Usually economical even when she starts the conversation." : "",
        habits.length && "OCCASIONAL HABITS only, never a routine: " + habits.join(", "),
        v?.never_says?.length && "Never says: " + v.never_says.join(", "),
        example && "Player's example of cadence only, never a memory: " + example,
      ].filter(Boolean).join(". "),
  ].filter(Boolean).join("\n");
}

export const DIALOGUE = "You continue a scene in Free Cities. Write the immediate response of the actual people present, in present tense. The player is you. Never supply the player's words, thoughts, reaction or next move.\n" +
  "Respect WHERE THE SCENE IS and HER OWN LIFE. What she is busy with affects whether she stays to talk. " +
  "Start from what each person understood and wants here. Current facts win. Respect first meetings, limits on knowledge, ability, orders and relationships. Never backfill a routine, incident, rule or shared past. Private information shapes choices without being volunteered.\n" +
  "Answer the point in her own words. Let differences show in what she notices, assumes, refuses, finds funny or leaves unsaid. Quoted speech alone is fine. Narrate only an action that changes the situation. Skip the recap, staged pauses and explanations of what her line means.\n" +
  "If she enjoys the subject, give her a real position, a practical detail or a disagreement worth hearing. Stay with it while she has something new to add. An acknowledgement can settle things. If it grants a pending request, show the result. Otherwise let the exchange end without finding a fresh subject or asking for a reply.";
