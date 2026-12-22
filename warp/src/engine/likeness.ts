import { characterVoice } from "./dialogue";
import { acquaintance, contactWeeks } from "./acquaintance";
/**
 * HER CARD, WRITTEN IN HER OWN RHYTHM.
 *
 * The card is the biggest piece of text about her in any prompt, and a model continues the register
 * it's reading. Written as labelled fragments ("terse", "holds grudges and keeps score", "Short
 * declaratives."), it taught every woman to talk in fragments. The one woman in the save whose card
 * was a long, joined-up paragraph was the one woman who talked in long, joined-up sentences.
 *
 * So once she has a voice (engine/forge) and again each time she's re-read (engine/growth), one
 * call rewrites everything the game knows about her as two or three paragraphs of prose, at her
 * pace: a rambler's portrait rambles, a careful woman's is careful. Her numbers (engine/speech)
 * shape that prose instead of sitting in the scene prompt as targets, and are kept for measuring.
 *
 * Quoted sample lines were tried and turned into tics: women repeated them and fixated on whatever
 * they mentioned. The portrait quotes nothing. Where a side of her needs showing, it's an anecdote
 * told in reported speech, with nothing to lift; she has four, and a scene is shown two, rotating,
 * so no one story is always in front of the narrator.
 *
 * The same call writes her own wording for the written game's stock lines (engine/voice), so two
 * women in one register stop answering with the same canned sentence.
 */
import { setByYou } from "./locks";
import { fromLine } from "./origins";
import { seasonedLine } from "./seasoned";
import type { Person, SaveState } from "./types";
import { call, parseJson } from "../llm";
import { modelsAvailable } from "../config";
import { rng } from "./rng";
import { inBed } from "./sexlife";
import { characterLines } from "./character";
import { languageLine, measure, rhythmBrief, dialsOf } from "./speech";
import { registerOf, REGISTER_LABEL, latitudeOf, LATITUDE_LABEL } from "./voice";
import { read } from "./obedience";
import { coarsen, FC_VOICE } from "./register";

/** Version assigned to newly written portraits. */
export const PORTRAIT_V = 2;
// Keep existing portraits until their next normal refresh, without charging
// every old save for a household-wide rewrite. V1 anecdotes are withheld.
const MIN_PORTRAIT_V = 1;

/** The stock moments she gets her own lines for, with what's happening in each. */
export const OWN_SLOTS: Record<string, string> = {
  open: "she's been sent for and comes in",
  talk_open: "he wants to talk to her",
  tender: "he's been kind to her",
  praise: "he's told her she did well",
  hold: "he's holding her",
  mock: "he's mocking her",
  dismiss: "he's sending her away",
  thank: "he's just used her",
  pain: "something he's doing hurts",
  wanted: "after sex she enjoyed",
  endured: "after something she put up with",
  hated: "after something she hated",
};

export const PORTRAIT_SYSTEM = `You write a portrait of one woman in Free Cities, an adult text game about owning an arcology where slavery is legal and ordinary. The game's narrator reads it before every scene she's in. A writer picks up the rhythm of whatever it reads, so the portrait is written at the pace and in the manner she talks. Output one strict JSON object.

"portrait": two or three paragraphs, 160 to 280 words, in the third person and the present tense, about who she is now: what she's like to be around, what she wants and is after, what she cares about and what she can't stand, what she's good at, how her head works, how she is with the owner and with the other people in the house, what she's like about sex, and how she talks. Write it as continuous, joined-up prose, the way somebody who knows her well would describe her over a drink, and write its sentences at her length and her pace, as given under HER RHYTHM. Describe how she talks in your own words; quote nothing she says, and use no quotation marks at all. No headings, labels or lists.

"anecdotes": four brief, distinct examples of her character from BEFORE this household. Match her background. Never invent an encounter with the player, a local routine, a promise or a relationship here. This also applies to the portrait and lines.

"lines": for each moment listed under HER OWN LINES, two short things she would say to the owner, as she is now, with {you} wherever she uses his title or name. Make them hers: her length, her words, her manner with him. They're used when the game has no writer, so each has to stand on its own.

Everything given about her is fact. Keep to it, and invent nothing that contradicts it. Say it all in plain words about a person, never in the game's numbers or terms. Use everyday, crude words where she would.

{"portrait":"...","anecdotes":["...","...","...","..."],"lines":{"open":["...","..."]}}`;

/** Schooling in words: a number in the material came back as a number in her portrait. */
function schooling(ed: number): string {
  return ed < 20 ? "next to none" : ed < 45 ? "some, and she left early" : ed < 70 ? "she finished school" : ed < 85 ? "university" : "a lot, and it shows";
}

function material(s: SaveState, p: Person): string {
  const v = p.persona.voice;
  const r = read(p, s.memory[p.id]);
  const bed = inBed(p);
  const c = p.persona.conscience ?? 0.5;
  return [
    `## HER\n${p.name}, ${p.age}, from ${fromLine(undefined, p)}. Before she was a slave she was a ${p.origin.career}. ${p.origin.background} ${p.persona.background ?? ""}`.trim(),
    seasonedLine(s, p),
    acquaintance(s, p),
    p.persona.life_history ? `## WHO SHE HAS BECOME HERE\n${p.persona.life_history}` : "",
    p.persona.signature ? `## THE ONE THING ABOUT HER NOBODY ELSE HAS\n${p.persona.signature}` : "",
    `## WHAT SHE'S LIKE${setByYou(p, "core_traits") ? "\nThe player wrote these traits themselves, so the portrait is built on them exactly as they are and says nothing that goes against any of them." : ""}\n${[...p.persona.core_traits, ...p.persona.texture].map((x) => `· ${x}`).join("\n")}`,
    p.persona.values?.length ? `What she values: ${p.persona.values.join(", ")}.` : "",
    p.persona.interests?.length ? `What she does with her own time: ${p.persona.interests.join(", ")}.` : "",
    p.persona.goals?.length ? `What she wants in the long run: ${p.persona.goals.join(", ")}.` : "",
    v?.agenda ? `What she usually wants out of a conversation: ${v.agenda}.` : "",
    `Under threat she ${p.persona.attachment.under_threat}. What settles her is ${p.persona.attachment.soothed_by}.`,
    `Her head: ${{ impaired: "she struggles to follow things", slow: "slow", average: "ordinary", sharp: "sharp", brilliant: "brilliant" }[p.persona.intelligence] ?? "ordinary"}. Her schooling: ${schooling(p.persona.education ?? 50)}.`,
    c <= 0.3 ? "Other people's feelings barely register with her; she's selfish and careless with people." : c >= 0.8 ? "Other people's suffering weighs on her." : "",
    ...characterLines(p),
    bed ? `## IN BED (fact)\n${bed}` : "",
    `## WITH THE OWNER\nShe's ${r.label} toward him, ${r.trust_label}. Right now she talks to him in a ${REGISTER_LABEL[registerOf(p)]} way, ${LATITUDE_LABEL[latitudeOf(p)]}. She calls him by his title.`,
    `## HOW SHE TALKS\n${p.persona.speech_pattern}.${p.persona.speech_own ? " The player wrote this, so it is exactly how she talks; build everything about her voice on it." : ""}${v?.diction ? ` ${v.diction}` : ""}${v?.syntax ? ` ${v.syntax}` : ""}${v?.rhythm ? ` ${v.rhythm}` : ""}${v?.tics?.length ? ` Now and then: ${v.tics.join("; ")}.` : ""}`,
    characterVoice(p),
    `## HER RHYTHM (write the portrait at this pace)\n${rhythmBrief(p)}.`,
    `## HER OWN LINES\n${Object.entries(OWN_SLOTS).map(([k, w]) => `· ${k}: ${w}`).join("\n")}`,
  ].filter(Boolean).join("\n\n");
}

interface PortraitOut { portrait?: string; anecdotes?: string[]; lines?: Record<string, unknown> }

/** Quotation marks out: the portrait describes her talk, it never hands the narrator a line. */
const unquote = (t: string) => t.replace(/["“”]/g, "").replace(/\s+/g, " ").trim();
const paragraphs = (t: string) => String(t ?? "").split(/\n\s*\n/).map(unquote).filter(Boolean).join("\n\n");

/** Mean words a sentence in a piece of prose. */
export function proseSentence(t: string): number {
  return measure([t.replace(/\n+/g, " ")]).sentence;
}

/** Who's due a portrait: anyone with a voice but no portrait, one written by an older version, or
 *  one written before she was last re-read. */
export function dueForPortrait(s: SaveState): Person[] {
  return Object.values(s.people)
    .filter((p) => p.age >= 18 && p.persona.voice && (p.status === "owned" || p.status === "indentured" || s.player.owned_by === p.id || (!!p.romance && p.status === "free")))
    .filter((p) => !setByYou(p,"portrait"))
    .filter((p) => !p.persona.portrait || (p.persona.portrait_v ?? 0) < MIN_PORTRAIT_V || (p.persona.grown_week ?? -1) > (p.persona.portrait_week ?? -1))
    .sort((a, b) => Number(!b.persona.portrait) - Number(!a.persona.portrait) || b.economics.weeks_owned - a.economics.weeks_owned);
}

/** Write her portrait. One call, and one more if the prose came out far off her pace. */
export async function writePortrait(s: SaveState, p: Person, signal?: AbortSignal): Promise<boolean> {
  if (!modelsAvailable() || setByYou(p,"portrait")) return false;
  const user = material(s, p);
  const target = dialsOf(p).sentence;
  const ask = (note = "") => call({
    system: `${PORTRAIT_SYSTEM}\n\n${FC_VOICE}`,
    user: note ? `${user}\n\n## LAST TIME\n${note}` : user,
    model: s.models.forge_model, fallback: s.models.fallback_model,
    json: true, maxTokens: 1800, temperature: 0.85, signal,
  });
  const take = (text: string) => {
    const out = parseJson<PortraitOut>(coarsen(text));
    const portrait = paragraphs(out?.portrait ?? "");
    return portrait.length >= 300 ? { out: out!, portrait, pace: proseSentence(portrait) } : null;
  };
  const off = (pace: number) => pace < target * 0.6 || pace > target * 1.7;
  const res = await ask();
  let got = res.ok ? take(res.text) : null;
  if (got && off(got.pace)) {
    const again = await ask(`The portrait came out in sentences of about ${got.pace} words, but she talks in sentences of about ${target}, so write it again at her pace this time, the way she'd tell it herself.`);
    const next = again.ok ? take(again.text) : null;
    if (next && Math.abs(Math.log(next.pace / target)) < Math.abs(Math.log(got.pace / target))) got = next;
  }
  if (!got) return false;
  const live = s.people[p.id];
  if (!live || setByYou(live,"portrait")) return false;
  live.persona.portrait = got.portrait.slice(0, 2400);
  const tales = (Array.isArray(got.out.anecdotes) ? got.out.anecdotes : []).map((x) => unquote(String(x ?? ""))).filter((x) => x.length > 40).slice(0, 4).map((x) => x.slice(0, 500));
  if (!setByYou(live,"anecdotes")) live.persona.anecdotes = tales;
  const lines: Record<string, string[]> = {};
  const title = /\b(Master|Mistress|Sir|Ma'am)\b/g;
  for (const k of Object.keys(OWN_SLOTS)) {
    const xs = got.out.lines?.[k];
    const said = (Array.isArray(xs) ? xs : []).map((x) => String(x ?? "").replace(/^["“]|["”]$/g, "").replace(title, "{you}").trim()).filter((x) => x && x.length <= 200).slice(0, 2);
    if (said.length) lines[k] = said;
  }
  if (!setByYou(live,"own_lines") && Object.keys(lines).length >= 4) live.persona.own_lines = { reg: registerOf(live), lines };
  live.persona.portrait_week = s.arcology.week;
  live.persona.portrait_v = PORTRAIT_V;
  return true;
}

/**
 * For her card: the portrait, and two of her anecdotes. Which two turns over from scene to scene
 * (seeded by the week and the count of scenes) and holds still within one, so a scene reads the
 * same card each turn and the next scene reads a different two.
 */
export function portraitLines(s: SaveState, p: Person): string[] {
  const text = p.persona.portrait;
  if (!text) return [];
  const out = [`WHO SHE IS (this is her, and the pace it's written at is the pace she talks at):\n${text}`];
  // Legacy portraits were explicitly asked to invent a story set here.
  const tales = (p.persona.portrait_v ?? 0) >= 2 && contactWeeks(s, p).length ? p.persona.anecdotes ?? [] : [];
  if (tales.length) {
    const r = rng(`${p.id}:tales:${s.arcology.week}:${(s.moments ?? []).length}`);
    const two = r.shuffle([...tales]).slice(0, 2);
    out.push(`THINGS SHE HAS DONE (what she's like, shown; over and done with): ${two.join(" Another time, ")}`);
  }
  return out;
}
