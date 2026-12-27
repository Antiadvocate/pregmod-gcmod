import { preferenceRole } from "../data/intimacy";
import type { Person } from "./types";
import { latitudeOf } from "./voice";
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
  const { bond: b, psyche: mind, health: h } = p;
  const pressure = unit(Math.max(b.fear / 100, -mind.relaxation / 8,
    mind.state === "broken" ? 1 : mind.state === "fracturing" ? .55 : 0));
  const pain = Math.max(h.illness / 5, unit(-h.health / 100), h.recovery_weeks > 0 ? .4 : 0,
    ...(h.injuries ?? []).filter(i => i.healed_week == null).map(i => i.severity === "grave" ? .8 : i.severity === "notable" ? .4 : .1));
  const bandwidth = unit((.22 + .78 * unit(h.energy / 85)) * (1 - .65 * pain) * (1 - .35 * pressure));
  const safe = unit(.65 * ((b.read.trust + 100) / 200) + .35 * ((b.bond + 100) / 200)
    - pressure * .4 - b.resentment / 350);
  const latitude = ({ free: 1, latitude: .7, slave: .35 })[latitudeOf(p)];
  const authority = Math.max(latitude, unit(((p.romance?.dominion ?? -100) + 100) / 200));
  const leadership = p.age < 18 || p.pursuit?.stopped ? 0 : Math.min(.16,
    (a.fetishes ?? []).reduce((sum,f)=>sum+(preferenceRole(f.name)==="character" ? .06*unit(f.strength/100) : 0),0));
  const initiative = unit((leadership + .65 * social + .2 * t.extraversion + .1 * deal.sureness + .05 * authority)
    * (1 - .55 * pressure) * (.45 + .55 * bandwidth) * (mind.state === "broken" ? .15 : 1));
  const attachment = a.attachment?.style;
  const disclosure = unit(.6 * safe + .25 * d.feeling + .15 * social
    + (attachment === "avoidant" ? -.12 : attachment === "anxious" ? .08 : 0))
    * (1 - pressure * .45) * (1 - deal.guile * (1 - safe) * .35);
  const challenge = unit(.3 * (1 - t.agreeableness) + .24 * deal.sureness + .22 * d.directness
    + .15 * authority + .14 * b.resentment / 100 - pressure * .45);
  const tact = unit(.36 * t.agreeableness + .34 * (a.conscience ?? .5) + .2 * (1 - d.directness) + .1 * deal.guile);
  const persistence = unit(.5 * t.conscientiousness + .25 * b.hope / 100 + .15 * deal.sureness + .1 * bandwidth);
  const curiosity = unit((.55 * t.openness + .3 * d.asks + .15 * d.tangents) * (.6 + .4 * bandwidth));
  const expansive = bandwidth > .4 && !brief(p) && d.words >= 25 && (dialsOf(p).words >= 50 || d.tangents > .72);
  return { social, initiative, disclosure, challenge, expansive, pressure, bandwidth, tact, persistence, curiosity };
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
    band(x.challenge, "usually lets disagreements pass", "picks her battles",
      x.tact > .6 ? "looks for a compromise when she objects" : "pushes back when she disagrees"),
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
  const { initiative, disclosure, challenge, curiosity, persistence, tact, bandwidth } = disposition(p);
  // Keep every base weight below the conversation card's relevance threshold.
  // An unrelated concern shouldn't displace a direct question or revive a closed topic.
  const pool = [
    ...p.psyche.active_states.map(text => ({ kind: "current concern", text, weight: .25 + .6 * t.neuroticism + 1.3 * disclosure })),
    ...(a.goals ?? []).map(text => ({ kind: "goal", text, weight: .5 + 1.65 * persistence })),
    ...(a.interests ?? []).map(text => ({ kind: "interest", text, weight: .45 + 1.25 * curiosity + .5 * initiative })),
    ...(a.talents ?? []).map(text => ({ kind: "skill", text, weight: .5 + .8 * t.conscientiousness + .55 * bandwidth })),
    ...a.texture.map(text => ({ kind: "personal taste", text, weight: .5 + .55 * initiative + .55 * disclosure })),
    ...a.values.map(text => ({ kind: "value", text, weight: .35 + .7 * (a.conscience ?? .5) + .55 * challenge + .4 * tact })),
  ];
  return pool.filter(x => x.text).map(x => {
    let direct = 0, context = 0;
    for (const w of tokens(x.text)) {
      if (now.has(w)) direct++;
      else if (before.has(w)) context++;
    }
    // The longest item in the history used to win by matching incidental words.
    const score = x.weight + Math.min(3, direct) * 8 + Math.min(2, context) * 2.5;
    return { ...x, score, direct, context };
  }).sort((a,b) => b.score - a.score);
}

// A character can be bold yet considerate, or curious yet private. Apply the
// combination to a decision the player can observe instead of adding more tics.
function choices(p: Person, x: ReturnType<typeof disposition>) {
  const a = p.persona, deal = dealingOf(p);
  const reasoning = a.intelligence === "sharp" || a.intelligence === "brilliant";
  const learned = a.education >= 70;
  return [
    x.bandwidth < .4 && "Conserves effort, even on things she likes. She can defer a conversation.",
    x.pressure > .45 && a.attachment?.under_threat && "Under strain she " + a.attachment.under_threat,
    x.pressure > .45 && a.attachment?.soothed_by && "What helps her settle: " + a.attachment.soothed_by,
    x.social > .66 && x.disclosure < .4 && "Enjoys company while keeping the focus off her private life.",
    x.social < .34 && x.expansive && "Seldom seeks company but warms to a subject she knows well.",
    x.curiosity > .62 && x.bandwidth > .4 && (x.disclosure > .6
      ? "On a new idea she compares it with her own experience."
      : "When intrigued she probes the unfamiliar part without volunteering much about herself."),
    x.curiosity < .32 && "Prefers a practical answer to exploring possibilities.",
    x.persistence > .66 && "When something matters to her she thinks about how to get it done.",
    x.persistence < .32 && "When a plan gets difficult she is inclined to drop it.",
    x.tact > .66 && "Pays attention to who might be hurt by a decision.",
    x.tact < .34 && "May say an inconvenient thing without softening it.",
    reasoning && (learned ? "Can spot a flawed premise and explain the missing step in a field she knows."
      : "Spots inconsistencies and works things out from concrete details."),
    !reasoning && learned && "Comfortable with specialist language in subjects she actually knows.",
    deal.sureness < .3 && reasoning && "Can see a problem before she feels confident enough to point it out.",
    deal.sureness > .7 && !reasoning && "Can sound certain even when her information is incomplete.",
  ].filter(Boolean).join(" ");
}

export function characterVoice(p: Person) {
  const a = p.persona, t = temperamentOf(p), d = liveDials(p), deal = dealingOf(p);
  const x = disposition(p), v = a.voice;
  const own = a.speech_own || a.set_by_you?.includes("speech_pattern");
  const editedVoice = a.set_by_you?.includes("voice");
  const editedSpeech = a.set_by_you?.includes("speech");
  const silent = p.body.voice === 0 || silenced(p);
  const style = [
    band(d.sentence / 25, "short clauses", "conversational sentences", "links thoughts in longer sentences"),
    band(d.formality, "casual", "ordinary register", "formal"),
    band(d.directness, "hints", "tactful", "blunt"),
    band(d.vocabulary, "everyday words", "", "precise vocabulary"),
    band(d.feeling, "keeps feelings private", "", "says how she feels readily"),
    band(d.spread, "even cadence", "", "varies sentence length sharply"), d.fumble > .24 ? "sometimes loses her thread" : d.fumble < .10 && "speaks fluently",
    d.humour > .65 && "finds the funny side", d.humour < .25 && "earnest",
    d.asks > .65 && "curious about others", d.asks < .25 && "rarely asks back",
    d.swearing > 2 ? "swears easily" : d.swearing === 0 && "avoids swearing",
    d.second && d.second.language + " first language, English fluency " + Math.round(d.second.fluency * 100) + "%",
    band(d.tangents, "stays on the exact point", "", "follows associations within a subject"),
    x.pressure > .45 && (d.stress === "clams" ? "shuts down under pressure" : "talks through nerves"),
  ].filter(Boolean);
  const habits = [...(v?.tics ?? []), ...(d.fillers ?? []), d.opener].filter(Boolean);
  const examples = [
    ...(a.set_by_you?.includes("exchanges") ? (a.exchanges ?? []).map(e => e.you ? "Cue " + e.you + " → reply " + e.her : e.her) : []),
    ...(a.set_by_you?.includes("voice") ? v?.example_lines ?? [] : []),
  ].filter(Boolean).slice(0, 4);
  return [
    socialRead(p),
    choices(p, x),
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
      (deal.guile > .5 || a.set_by_you?.includes("dealing")) && deal.ploys.length && "when bargaining may use " + deal.ploys.join(" or "),
    ].filter(Boolean).join(", "),
    silent ? "She communicates without speaking." : own ? "SPEECH STYLE: " + a.speech_pattern + ". The player set this, so it wins." :
      [a.speech_pattern, v?.diction, v?.syntax, v?.rhythm, style.join(", "),
        x.expansive ? "On a subject she cares about she can hold the floor. Develop her own opinion with specifics, each adding something."
          : d.words < 18 ? "Usually economical even when she starts the conversation." : "",
        habits.length && "OCCASIONAL HABITS only, never a routine: " + habits.join(", "),
        v?.never_says?.length && "Never says: " + v.never_says.join(", "),
      ].filter(Boolean).join(". "),
    !silent && own && editedVoice && [v?.diction, v?.syntax, v?.rhythm,
      v?.tics?.length && "Occasional habits " + v.tics.join(", "),
      v?.never_says?.length && "Never says " + v.never_says.join(", ")].filter(Boolean).join(". "),
    !silent && own && editedSpeech && "Player's additional speech settings where compatible: " + style.join(", "),
    !silent && examples.length && "Player examples for cadence only. Never memories or lines to repeat: " + examples.join(" / "),
  ].filter(Boolean).join("\n");
}

export const REPLY_LENGTH = `For open questions and personal answers, aim for two short paragraphs of speech. Answer directly, then give her own reason, a relevant detail or what she wants. A story or a request for more detail can take a third paragraph if she has more to say. Keep her natural voice. Greetings, simple facts, guarded answers and requests for brevity can take a line or less. Respect any limits on speech.`;

export const NARRATION = `${REPLY_LENGTH} A short player message does not imply a short response. Give unfolding actions the space to develop.
Write in connected sentences and give ordinary details ordinary weight. Name a simple feeling plainly when it is apparent. Let a difficult admission take as long as the relationship warrants. An object belongs here when someone uses or notices it. Leave out symbolic reminders, automatic gestures and dramatic cutaways.
As narrator, show what the player can see, hear or feel. Establish where the people are relative to each other when it matters. Follow the movement of the character's body, what she handles or touches, and the visible result. Draw relevant details from her actual appearance, clothing, physical abilities and surroundings. Respect what is already in place. During physical activity always narrate the action clearly, even when nobody speaks. Follow it through to a meaningful change or the next genuine player decision. Skip repeated gestures, appearance inventories, recaps and explanations of dialogue.`;

export const DIALOGUE = "You continue a scene in Free Cities. Write the immediate response of the actual people present, in present tense. The player is you. Never supply the player's words, thoughts, reaction or next move.\n" +
  "Respect WHERE THE SCENE IS and HER OWN LIFE. What she is busy with affects whether she stays to talk. " +
  "Start from what each person understood and wants here. Current facts win. Respect first meetings, limits on knowledge, ability, orders and relationships. Never backfill a routine, incident, rule or shared past. Private information shapes choices without being volunteered.\n" +
  "Only the record can establish a prior promise, order, offscreen encounter or conversation. A location sets the scene. It never implies a workplace incident. Let new developments happen in front of the player.\n" +
  "Answer the point in her own words. Let differences show in what she notices, assumes, refuses, finds funny or leaves unsaid. " + NARRATION + "\n" +
  "If she enjoys the subject, give her a real position, a practical detail or a disagreement worth hearing. Stay with it while she has something new to add. An acknowledgement can settle things. If it grants a pending request, show the result. Otherwise let the exchange end without finding a fresh subject or asking for a reply.";
