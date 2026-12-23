import { setByYou } from "./locks";
/**
 * WHAT SHE'S INTO, AND WHY IT'S HER.
 *
 * Fetishes were a weighted die roll on a list, the same odds for a nun and a dominatrix, and the
 * common half of the list (submissive, cumslut) came up so often that most of the rest never
 * appeared in a run at all. Here a fetish is picked to fit the woman: her old job, the traits on her
 * card, her conscience and schooling, how she attaches, her sexual quirk and flaw. A dominatrix
 * leans to boots and discipline, a nurse to mothering and lactation, a neat freak away from scat, a
 * shamefast girl away from windows.
 *
 * And it isn't fixed at the door. A woman can find something in herself she didn't know was there,
 * from what's been done to her and what her life here is like, and the game leans toward the tastes
 * nobody else in the house has, so a household covers the list instead of repeating it.
 */
import type { Person, SaveState } from "./types";
import type { Rng } from "./rng";
import { rng } from "./rng";
import { clamp } from "./psyche";
import { FETISH_BY_ID, ACT_BY_ID, type FetishId } from "../data/intimacy";
import { read } from "./obedience";

/** The run's own seed, so the same game plays the same; the save id comes from the clock. */
const seedOf = (s: SaveState): string => s.story?.seed ?? s.id;

/** How common each is before she's taken into account. Flattened (square root) when rolled, so the
 *  trade's favourites stay favourites without crowding out everything else. */
export const FETISH_BASE: Record<string, number> = {
  submissive: 5, cumslut: 4, buttslut: 3, boobs: 3, humiliation: 2.5, masochist: 2, pregnancy: 1.5, dom: 1.2, sadist: 0.8,
  armpits: 0.7, musk: 0.6, facesitting: 0.8, assworship: 0.6, goddess: 0.7, pegging: 0.6, keyholder: 0.6, spit: 0.4,
  ballbusting: 0.35, findom: 0.4, sph: 0.5, cuckoldress: 0.5, petplay: 0.6, breathplay: 0.5, voyeur: 0.6, tickling: 0.5, furniture: 0.4,
  scat: 0.25, watersports: 0.6, trampling: 0.35, boots: 0.4, bondage: 1, rigger: 0.35, spanking: 1, disciplinarian: 0.4,
  exhibitionism: 1.2, freeuse: 0.9, sissy: 0.45, cei: 0.4, denial: 0.8, praise: 1.3, degradation: 1.3, ravishment: 0.7,
  lactation: 0.8, mommydom: 0.5, latex: 0.4, knifeplay: 0.25, wax: 0.4, gangbang: 0.7, footworship: 0.9, chastity: 0.4,
};

export interface KinkContext {
  career: string;
  traits: string[];
  conscience: number;
  education: number;
  intelligence: string;
  attachment: string;
  attracted_to: string;
  gregariousness: number;
  quirk?: string;
  flaw?: string;
  /** Her behavioural flaw or quirk, once she has one (engine/character). */
  behavior?: string;
}

type Rule = [(c: KinkContext) => boolean, number];
const job = (...xs: string[]) => (c: KinkContext) => xs.includes(c.career);
const trait = (re: RegExp) => (c: KinkContext) => c.traits.some((t) => re.test(t));
const quirk = (...xs: string[]) => (c: KinkContext) => !!c.quirk && xs.includes(c.quirk);
const flaw = (...xs: string[]) => (c: KinkContext) => !!c.flaw && xs.includes(c.flaw);
const beh = (...xs: string[]) => (c: KinkContext) => !!c.behavior && xs.includes(c.behavior);
const cold = (c: KinkContext) => c.conscience < 0.4;
const warm = (c: KinkContext) => c.conscience > 0.8;
const schooled = (c: KinkContext) => c.education > 60;
const social = (c: KinkContext) => c.gregariousness > 0.7;
const shy = (c: KinkContext) => c.gregariousness < 0.3 || c.traits.some((t) => /shy|self-conscious/.test(t));
const anxious = (c: KinkContext) => c.attachment === "anxious" || c.attachment === "disorganized";
const likesWomen = (c: KinkContext) => c.attracted_to === "women" || c.attracted_to === "anyone";

/** Who each fetish fits, and who it doesn't. Multipliers on the base odds. */
const FITS: Record<string, Rule[]> = {
  submissive: [[anxious, 1.6], [trait(/eager to please|careful to follow/), 1.8], [job("dominatrix", "mercenary", "soldier"), 0.3], [beh("bossy", "arrogant"), 0.4]],
  cumslut: [[job("dominatrix"), 0.3], [job("prostitute", "porn actress", "escort", "camgirl", "stripper"), 2], [flaw("hates oral"), 0.1], [quirk("gagfuck queen", "perverted"), 1.8]],
  buttslut: [[job("dominatrix", "nun"), 0.3], [job("porn actress", "prostitute"), 1.6], [flaw("hates anal"), 0.1], [quirk("painal queen", "size queen"), 1.8]],
  boobs: [[job("model", "influencer", "cheerleader", "stripper"), 1.5]],
  humiliation: [[anxious, 1.4], [trait(/self-conscious/), 1.5], [flaw("shamefast", "prissy"), 0.5]],
  masochist: [[job("athlete", "soldier", "mercenary"), 1.4], [quirk("painal queen", "strugglefuck queen"), 1.8]],
  pregnancy: [[job("housewife", "nurse", "social worker"), 1.8], [job("dominatrix", "mercenary"), 0.4]],
  dom: [[job("dominatrix", "police officer", "lawyer", "soldier", "teacher", "personal trainer"), 2], [beh("bossy", "arrogant", "confident"), 2], [quirk("mean girl"), 1.8], [anxious, 0.6]],
  sadist: [[cold, 1.8], [job("dominatrix", "gang member", "criminal", "mercenary"), 2], [quirk("mean girl"), 1.8], [warm, 0.3], [quirk("caring"), 0.3]],
  armpits: [[job("athlete", "personal trainer", "farmer"), 1.7], [flaw("fastidious"), 0.1], [quirk("scent proud"), 2.5]],
  musk: [[job("athlete", "farmer", "mechanic", "soldier", "cook"), 1.7], [flaw("fastidious"), 0.1], [quirk("scent proud"), 2.5], [beh("unwashed"), 2.5], [trait(/neat freak/), 0.2]],
  facesitting: [[quirk("throne queen"), 3], [flaw("prissy"), 0.2], [job("dominatrix", "athlete"), 1.5]],
  assworship: [[job("dancer", "stripper", "model", "personal trainer", "cheerleader"), 1.8], [beh("vain"), 2]],
  goddess: [[job("heiress", "model", "actress", "influencer"), 2.2], [beh("vain", "arrogant"), 2.2], [anxious, 0.6]],
  pegging: [[job("dominatrix"), 2.5], [beh("bossy", "confident"), 1.5], [likesWomen, 1.3]],
  keyholder: [[quirk("edge queen", "tease"), 2.5], [job("dominatrix", "lawyer", "heiress"), 1.6], [beh("possessive"), 2]],
  spit: [[quirk("mean girl"), 2.5], [job("gang member", "criminal", "bartender"), 1.5], [flaw("fastidious", "prissy"), 0.2]],
  ballbusting: [[job("athlete", "soldier", "police officer", "mercenary", "gang member"), 1.8], [quirk("mean girl"), 1.8], [beh("hates men", "spiteful"), 2.5]],
  findom: [[job("heiress", "escort", "lawyer", "influencer", "camgirl"), 2.2], [cold, 1.5], [beh("vain"), 1.5]],
  sph: [[quirk("mean girl", "size queen"), 2.5], [beh("hates men", "bitchy", "spiteful"), 2], [job("escort", "porn actress"), 1.4]],
  cuckoldress: [[job("escort", "stripper", "actress"), 1.5], [social, 1.4], [beh("liberated"), 1.8], [quirk("romantic"), 0.4]],
  petplay: [[quirk("good pet"), 3], [anxious, 1.5], [trait(/touchy-feely/), 1.6], [beh("bossy", "arrogant"), 0.3]],
  breathplay: [[quirk("strugglefuck queen", "gagfuck queen"), 1.8], [cold, 1.2]],
  voyeur: [[quirk("watcher"), 3], [shy, 1.6], [beh("gossip"), 2], [job("journalist", "programmer", "gamer"), 1.4]],
  tickling: [[trait(/giggles|jokes around/), 2.2], [job("student", "cheerleader"), 1.4]],
  furniture: [[job("heiress"), 2.5], [beh("arrogant", "vain"), 2], [cold, 1.5]],
  scat: [[quirk("perverted", "unflinching"), 3], [flaw("fastidious", "repressed", "idealistic", "prissy"), 0.05], [trait(/neat freak/), 0.05], [cold, 1.3], [beh("unwashed"), 2]],
  watersports: [[quirk("perverted", "unflinching"), 2.5], [flaw("fastidious", "repressed", "prissy"), 0.1], [trait(/neat freak/), 0.2], [job("porn actress", "camgirl"), 1.5]],
  trampling: [[job("dancer", "dominatrix", "model"), 2], [quirk("throne queen", "mean girl"), 1.6], [flaw("prissy"), 0.3]],
  boots: [[job("dominatrix", "soldier", "police officer", "model"), 2.2], [beh("vain"), 1.5]],
  bondage: [[anxious, 1.5], [trait(/careful to follow|neat freak/), 1.4], [quirk("strugglefuck queen"), 2], [job("dominatrix"), 0.5]],
  rigger: [[job("dominatrix", "engineer", "mechanic", "artist"), 2], [trait(/good with her hands/), 2], [beh("bossy", "possessive"), 1.6], [anxious, 0.6]],
  spanking: [[trait(/jokes around|says yes and then/), 1.8], [flaw("bratty"), 3], [job("student", "cheerleader"), 1.4]],
  disciplinarian: [[job("teacher", "police officer", "nun", "dominatrix", "lawyer", "soldier"), 2.5], [trait(/neat freak|careful to follow/), 1.6], [beh("bossy", "devout"), 1.8]],
  exhibitionism: [[job("stripper", "camgirl", "dancer", "model", "influencer", "actress", "porn actress"), 2.2], [social, 1.6], [beh("exhibitionist"), 3], [flaw("shamefast", "repressed"), 0.1], [shy, 0.4]],
  freeuse: [[job("prostitute", "maid", "servant"), 1.8], [flaw("apathetic"), 1.8], [quirk("unflinching", "caring"), 1.5]],
  sissy: [[job("hairdresser", "artist", "model", "influencer", "dominatrix"), 2], [likesWomen, 1.3], [beh("bossy"), 1.4]],
  cei: [[quirk("mean girl"), 2.2], [job("dominatrix", "camgirl"), 2]],
  denial: [[quirk("tease", "edge queen"), 1.8], [anxious, 1.4], [beh("devout"), 1.8], [trait(/careful to follow/), 1.4]],
  praise: [[anxious, 2], [trait(/eager to please/), 2.2], [quirk("romantic", "good pet"), 1.8], [job("student", "maid", "servant", "waitress"), 1.4]],
  degradation: [[trait(/self-conscious/), 1.6], [cold, 1.2], [quirk("unflinching", "perverted"), 1.6], [flaw("idealistic", "repressed", "prissy"), 0.2], [warm, 0.6]],
  ravishment: [[quirk("strugglefuck queen"), 3], [job("athlete", "soldier", "police officer"), 1.4], [shy, 1.3]],
  lactation: [[job("nurse", "housewife", "farmer", "social worker"), 2], [quirk("caring"), 2]],
  mommydom: [[job("nurse", "teacher", "social worker", "housewife", "nun"), 2.2], [quirk("caring"), 2.5], [warm, 1.4], [cold, 0.4]],
  latex: [[job("dominatrix", "model", "dancer", "nurse", "doctor"), 1.8], [trait(/neat freak/), 1.6], [flaw("fastidious"), 0.4]],
  knifeplay: [[job("cook", "gang member", "criminal", "mercenary", "soldier", "doctor"), 2.2], [cold, 1.5]],
  wax: [[job("masseuse", "artist"), 2], [trait(/always feels cold/), 1.6]],
  gangbang: [[job("prostitute", "porn actress", "stripper"), 2], [social, 1.5], [quirk("perverted", "size queen"), 2], [flaw("idealistic", "repressed", "shamefast"), 0.1]],
  footworship: [[job("dancer", "model", "athlete", "masseuse"), 2], [beh("vain"), 1.6]],
  chastity: [[beh("devout"), 2.5], [job("nun"), 3], [anxious, 1.3], [flaw("repressed"), 1.6]],
};

const CAREER_DISCOUNT = new Set(["submissive", "masochist", "humiliation", "bondage", "spanking", "denial", "praise", "petplay", "degradation", "freeuse", "ravishment", "chastity", "gangbang", "breathplay", "tickling"]);

/** How well a fetish fits her: 1 is no opinion, more fits, less doesn't. */
export function fit(id: string, c: KinkContext): number {
  let m = 1;
  for (const [when, by] of FITS[id] ?? []) if (when(c)) m *= by;
  // Preserve the career distribution for existing seeds. Scene roles use preferenceRole separately.
  if (c.career === "dominatrix" && CAREER_DISCOUNT.has(id)) m *= 0.3;
  // Schooling and brains lean a little away from the bluntest end and toward the elaborate one.
  if (schooled(c) && ["rigger", "latex", "keyholder", "findom", "disciplinarian", "goddess"].includes(id)) m *= 1.3;
  return m;
}

const weightOf = (id: string, c: KinkContext, house?: Map<string, number>) =>
  Math.sqrt(FETISH_BASE[id] ?? 0.5) * Math.pow(fit(id, c), 1.7) / (1 + 1.5 * (house?.get(id) ?? 0));

/** What she's into, rolled to fit her. Most people have one thing, plenty have two, a few three, and
 *  about a fifth have nothing in particular, which is a real answer. */
export function rollFetishes(r: Rng, c: KinkContext): Person["persona"]["fetishes"] {
  if (r() < 0.2) return [{ name: "none", strength: 0, known: false }];
  const ids = Object.keys(FETISH_BASE).filter((id) => FETISH_BY_ID[id]);
  const out: Person["persona"]["fetishes"] = [];
  const take = (lo: number, mean: number, sd: number) => {
    const left = ids.filter((id) => !out.some((f) => f.name === id));
    const id = r.weighted(left, (x) => weightOf(x, c));
    out.push({ name: id, strength: Math.round(clamp(r.normal(mean, sd), lo, 100)), known: false });
  };
  take(35, 60, 20);
  if (r.chance(0.38)) take(30, 48, 16);
  if (out.length > 1 && r.chance(0.22)) take(25, 40, 14);
  return out;
}

export function kinkContext(p: Person): KinkContext {
  const per = p.persona;
  return {
    career: p.origin.career, traits: per.core_traits ?? [], conscience: per.conscience, education: per.education,
    intelligence: per.intelligence, attachment: per.attachment.style, attracted_to: per.attracted_to,
    gregariousness: per.gregariousness, quirk: per.quirk?.id, flaw: per.flaw?.id, behavior: per.behavior?.flaw ?? per.behavior?.quirk,
  };
}

/* ── finding something new ──────────────────────────────────────────────────────────────────── */

/** How often what's been done to her has touched each fetish. */
function exposure(p: Person, id: string): number {
  const def = FETISH_BY_ID[id];
  if (!def) return 0;
  let n = 0;
  for (const [act, times] of Object.entries(p.acts ?? {})) {
    const a = ACT_BY_ID[act];
    if (a && (def.acts.includes(a.id) || a.tags.some((t) => def.acts.includes(t)))) n += times;
  }
  return n;
}

/** Weekly. Now and then a woman finds a taste she didn't know she had: from what's been done to her,
 *  fitted to who she is, and leaning toward what nobody else in the house is into. Returns a line
 *  for the report, which never says what it is (she doesn't know it's a thing yet either). */
export function tickAwakening(s: SaveState): { person: string; text: string }[] {
  const house = Object.values(s.people).filter((p) => (p.status === "owned" || p.status === "indentured") && p.age >= 18 && s.player.owned_by !== p.id);
  const counts = new Map<string, number>();
  for (const p of house) for (const f of p.persona.fetishes) if (f.name !== "none") counts.set(f.name, (counts.get(f.name) ?? 0) + 1);
  const out: { person: string; text: string }[] = [];
  for (const [i, p] of house.entries()) {
    if (p.psyche.state === "broken" || setByYou(p,"fetishes")) continue;
    const have = p.persona.fetishes.filter((f) => f.name !== "none");
    if (have.length >= 3) continue;
    // Keyed on the save and her place in the house, not her id, so the same save plays the same.
    const r = rng(`awaken:${seedOf(s)}:${s.arcology.week}:${i}`);
    // A woman at ease, or one with nothing yet, is likelier to find something.
    const ease = clamp(0.5 + p.psyche.relaxation / 10, 0.2, 1);
    const odds = (have.length === 0 ? 0.035 : have.length === 1 ? 0.025 : 0.012) * ease + Math.min(0.03, p.economics.weeks_owned / 2000);
    if (!r.chance(odds)) continue;
    const c = kinkContext(p);
    const left = Object.keys(FETISH_BASE).filter((id) => FETISH_BY_ID[id] && !have.some((f) => f.name === id));
    // What's been done to her counts most, then what fits her, then what the house hasn't got.
    const id = r.weighted(left, (x) => weightOf(x, c, counts) * (1 + Math.min(4, exposure(p, x) / 4)));
    if (!id || fit(id, c) < 0.3) continue;
    p.persona.fetishes = [...have, { name: id as FetishId, strength: Math.round(clamp(r.normal(32, 8), 22, 50)), known: false }];
    counts.set(id, (counts.get(id) ?? 0) + 1);
    const known = read(p, s.memory[p.id]).trust > 40;
    out.push({ person: p.id, text: known ? `${p.name} has been different in bed lately, as if she's found something in herself she didn't know was there.` : `${p.name} has something on her mind she isn't telling anyone.` });
  }
  return out;
}

/** One preference can motivate a choice while another shapes how she goes about it.
 * Keep a strong anchor, rotate its partner, and let the current subject take priority.
 * Ties resolve by id so reordering an editor list does not change the character. */
export function preferencePair(p: Person, step = 0, subject = "", minimum = 20) {
  step = Math.max(0, Math.floor(step));
  const unique = new Map<string, Person["persona"]["fetishes"][number]>();
  for (const f of p.persona.fetishes) {
    if (f.name === "none" || !FETISH_BY_ID[f.name] || f.strength < minimum) continue;
    if ((unique.get(f.name)?.strength ?? -1) < f.strength) unique.set(f.name, f);
  }
  const all = [...unique.values()].sort((a, b) => b.strength - a.strength || a.name.localeCompare(b.name));
  if (all.length < 2 || p.age < 18) return all.slice(0, 1);
  const words = " " + subject.toLowerCase().replace(/[^a-z0-9]+/g, " ") + " ";
  const mentioned = all.filter((f) => [f.name, FETISH_BY_ID[f.name].name].some((n) => words.includes(" " + n.toLowerCase() + " ")));
  const action = ACT_BY_ID[subject] ?? Object.values(ACT_BY_ID).find(a => a.name === subject);
  if (action) for (const f of all) {
    const cues = FETISH_BY_ID[f.name].acts;
    if (!mentioned.includes(f) && (cues.includes(action.id) || action.tags.some(tag => cues.includes(tag)))) mentioned.push(f);
  }
  if (mentioned.length >= 2) return mentioned.slice(0, 2);
  const anchor = mentioned[0] ?? all[0];
  const rest = all.filter((f) => f !== anchor).map((f) => ({ f, count: exposure(p, f.name) }))
    .sort((a, b) => a.count - b.count || b.f.strength - a.f.strength);
  const partner = rest[step % rest.length].f;
  const lead = !mentioned.length && step % 3 !== 2 && (exposure(p, partner.name) < exposure(p, anchor.name) || step % 2 === 1);
  return lead ? [partner, anchor] : [anchor, partner];
}

export function leaningOf(p: Person, turn = 0): string | undefined {
  const pair = preferencePair(p, turn);
  return pair.length === 2 ? pair[0].name : undefined;
}

export function preferenceLine(p: Person, step = 0, subject = ""): string {
  if (p.pursuit?.focus || p.pursuit?.stopped) return "";
  const pair = preferencePair(p, step, subject);
  if (pair.length !== 2 || p.psyche.state === "broken") return "";
  const [a, b] = pair.map((f) => FETISH_BY_ID[f.name].name);
  return `MORE THAN ONE THING matters to ${p.name}. Where relevant, let ${a} shape what she wants and ${b} shape the way she goes about it. One choice can express both. If they conflict, let the situation decide. Keep undiscovered tastes implicit. Skip the list and leave unrelated scenes alone.`;
}
