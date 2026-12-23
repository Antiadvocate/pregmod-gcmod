/**
 * HER REIGN — what happens after a slave holds your collar.
 *
 * The ladder (engine/romance.ts) and the Supplicationist chain (engine/reversal.ts) both end with
 * her owning you. This is what comes after, and it is run off who she is and what you did to her:
 *
 *   style     from her conscience, her fetishes, her bond, and what she remembers of you. A kind
 *             woman who loves you dotes; a cold one with a sadist's streak enjoys it; a woman you
 *             hurt pays it back; a submissive never wanted it and keeps trying to hand it back.
 *   shown     from her gregariousness: an outgoing woman shows you off in the concourse and at her
 *             parties; a private one keeps you in the penthouse.
 *
 * She sets terms the first week (what you call her, what she calls you, what you wear, where you
 * sleep, your duties) and they go on her record as her rules for you, so every scene keeps them.
 * Then she gives you orders you can obey, plead with or defy; she reorganises the household in her
 * own way; she signs laws that suit her and rules on the court's cases; and at set points she decides
 * what you are to her: renamed, displayed, put under one of the others, and in the end kept for
 * good, married, freed, or something worse. You can take the arcology back at any of those points,
 * and it costs what it should.
 */
import type { Person, ReportLine, SaveState } from "./types";
import { clamp, shove } from "./psyche";
import { applyTreatment, memoryTilt } from "./obedience";
import { remember } from "./memory";
import { startRumor, moveEdge, addRole } from "./social";
import { romanceOf, theKeeper } from "./romance";
import { registerEvents, fireEvent, resolveEvent, type EventDef } from "./events";
import { agreementsOf, calledBy, keep } from "./agreements";
import { enact, lawsOf } from "./court";
import { LAWS, LAW_BY_ID, type LawDef } from "../data/laws";
import { pushNorm, cultureOf, type Norm } from "./culture";
import { hasWomb, tryConception } from "./pregnancy";
import { rng } from "./rng";
import { freshPick } from "./freshname";
import { settleHand, tickHand } from "./share";
import { tickKept, roomBrief, jobOf } from "./kept";
import { pickWant, wantsOf } from "./herwants";

/** She wants you, now: the "she wants you" event, with what she wants written on it. */
export function wantNow(s: SaveState, r: Reign, text: string, pub?: boolean): boolean {
  const h = s.people[r.keeper];
  if (!h || s.events.some((e) => e.kind === "reign_want")) return false;
  r.want = { week: s.arcology.week, text, public: pub };
  (r.wanted ??= []).push(text);
  if (r.wanted.length > 6) r.wanted.shift();
  return !!fireEvent(s, "reign_want", { person: h });
}
import { modelsAvailable } from "../config";

/** With a model, she decides her own week (engine/herwill); without one, the dice below do. */
export const herModelWeek = (s: SaveState) => modelsAvailable() && !s.models.lean_mode;

export type ReignStyle = "doting" | "stern" | "cruel" | "playful" | "vengeful" | "reluctant";

export interface Reign {
  keeper: string;
  since: number;
  style: ReignStyle;
  shown: "public" | "private" | "sometimes";
  her_title: string;
  your_name: string;
  dress: string;
  sleep: string;
  duties: string[];
  /** −100 … 100: how pleased she is with you. */
  favour: number;
  obeyed: number;
  defied: number;
  /** The one of the others she has put over you, if any. */
  deputy?: string;
  /** She made it permanent. */
  permanent?: boolean;
  married?: boolean;
  log: { week: number; text: string }[];
  laws: string[];
  beats: string[];
  last_order?: number;
  last_law?: number;
  ended?: string;
  /** She has a lover, and you are her cuckold. See the lover section below. */
  cuck?: Cuck;
  /** Your say in running things: a hand in it, which she can overrule, or none (engine/share). */
  hand?: "shared" | "locked";
  locked_since?: number;
  /** The last week you asked for a hand in it. */
  asked?: number;
  /** What she stopped you doing. */
  overruled?: { week: number; what: string; line: string }[];
  /** Your room, your job and this week's list (engine/kept). */
  room?: import("./kept").YourRoom;
  job?: string;
  tasks?: import("./kept").Task[];
  /** What she wants from you this time (engine/herwants), and the last few she's had. */
  want?: { week: number; text: string; public?: boolean };
  wanted?: string[];
  /** How she keeps you, read from everything between you by the model (engine/herwill). Wins over
   *  the style's stock note in every scene. */
  portrait?: string;
  /** When she was last read. */
  read_week?: number;
  /** What you've asked or advised her this week, and what she said back (engine/herwill). */
  advice?: { week: number; text: string; answer?: string; took?: boolean }[];
}

export interface Cuck {
  /** A slave's id, when the lover is one of the household. */
  id?: string;
  name: string;
  /** Who he or she is, in a few words. */
  who: string;
  /** Can the lover get her pregnant. */
  sires: boolean;
  stage: number;
  since: number;
  last: number;
  /** You asked for it. */
  asked?: boolean;
  public?: boolean;
  /** You're in the room. */
  watches?: boolean;
  child?: "theirs" | "yours";
}

export const STYLE_NOTE: Record<ReignStyle, string> = {
  doting: "She rules gently, because she owns you out of love and wants you near her, and in front of other people she's the one who protects you.",
  stern: "She rules firmly and fairly, and she expects obedience without argument, and in return she gives you order and a plain, steady sort of care.",
  cruel: "She enjoys it, because her power over you is there for her own pleasure, and she likes having an audience while she uses it.",
  playful: "Owning you is a game she's winning, full of teasing and dares and silly names, and she likes nothing better than showing you off.",
  vengeful: "She remembers what you did to her and she's paying it back, thoroughly, and she stays in control of herself the whole time she does it.",
  reluctant: "She never wanted this, and she holds your collar only because you gave it to her, so she keeps asking you what to do and lives in fear of getting it wrong.",
};

const fet = (p: Person, n: string) => p.persona.fetishes.find((f) => f.name === n)?.strength ?? 0;
const pname = (s: SaveState) => (s.player.name && s.player.name !== "you" ? s.player.name : "pet");

/**
 * Without a model, her style from the numbers. Loving you doesn't make her soft: a woman with a
 * dominant or sadistic streak keeps you the way that streak wants whatever she feels, and what has
 * already passed between you (her topping you, you deferring to her) counts. Doting is what's left
 * for a kind woman with no taste for it. With a model, engine/herwill reads her properly instead.
 */
export function styleOf(s: SaveState, her: Person): ReignStyle {
  const tilt = memoryTilt(s.memory[her.id]);
  const hurt = (s.deeds ?? []).filter((d) => d.person === her.id && d.tags.some((t) => ["cruelty", "humiliated_her", "punished", "threatened_sale", "promise_broken"].includes(t))).length;
  // How it has gone between you: her on top, you deferring to her.
  const topped = (s.deeds ?? []).filter((d) => d.person === her.id && d.tags.some((t) => ["bottomed", "owner_submitted", "feet_worship"].includes(t))).length;
  const dom = fet(her, "dom") + fet(her, "sadist") + fet(her, "humiliation") / 2 + topped * 8;
  if (her.bond.resentment > 45 || tilt < -0.1 || hurt >= 2) return "vengeful";
  if (fet(her, "submissive") >= 50 && dom < 30) return "reluctant";
  if ((her.persona.conscience < 0.35 && dom >= 40) || her.persona.conscience < 0.2) return "cruel";
  if (dom >= 55) return her.persona.conscience < 0.5 && fet(her, "sadist") >= 40 ? "cruel" : (her.persona.gregariousness ?? 0.5) > 0.65 || fet(her, "humiliation") >= 40 ? "playful" : "stern";
  if (her.persona.conscience > 0.6 && her.bond.bond > 50 && dom < 25) return "doting";
  if ((her.persona.gregariousness ?? 0.5) > 0.65 || fet(her, "humiliation") >= 40) return "playful";
  return "stern";
}

/** Her terms again, after she's been read properly in her first weeks: what you call each other,
 *  what you wear, where you sleep, your duties. */
export function reterm(s: SaveState, her: Person, r: Reign): void {
  Object.assign(r, terms(s, her, r.style));
  writeRules(s, her, r);
}

function terms(s: SaveState, her: Person, style: ReignStyle): Pick<Reign, "her_title" | "your_name" | "dress" | "sleep" | "duties"> {
  const t: Record<ReignStyle, Pick<Reign, "her_title" | "your_name" | "dress" | "sleep" | "duties">> = {
    doting: { her_title: her.name, your_name: pname(s) === "pet" ? "love" : pname(s), dress: "soft clothes she picks out for you each morning, and her collar", sleep: "in her bed, on her side of it", duties: ["bring her coffee when she wakes", "sit at her feet in the evenings while she reads the reports"] },
    stern: { her_title: "Mistress", your_name: pname(s), dress: "a plain dark tunic and her steel collar", sleep: "on a mat at the foot of her bed", duties: ["kneel when she enters a room", "serve at her table and eat after she has finished", "report to her on the household every evening"] },
    cruel: { her_title: "Owner", your_name: "slave", dress: "nothing but her collar, and a chain when she wants one", sleep: "on the floor, chained to the foot of her bed", duties: ["crawl in her presence", "clean the floors she walks on", "serve the other slaves when she tells you to"] },
    playful: { her_title: "Princess", your_name: "puppy", dress: "a maid's uniform she picked out, a size too small, with a bell on the collar", sleep: "in a basket at the foot of her bed", duties: ["fetch things when she snaps her fingers", "do tricks for her guests", "beg for your dinner"] },
    vengeful: { her_title: "Mistress", your_name: "slave", dress: "the grey smock she was given in her first week here", sleep: "in the cell she used to sleep in", duties: ["do the work she used to do", "thank her for every punishment", "tell her, every night, one thing you did to her"] },
    reluctant: { her_title: her.name, your_name: calledBy(s, her), dress: "whatever you choose, because she won't pick", sleep: "in your old bed, with her curled up against you", duties: ["tell her what to do when she asks you, which is often"] },
  };
  const out = { ...t[style], duties: [...t[style].duties] };
  if (style !== "reluctant") {
    if (fet(her, "feet") >= 40) out.duties.push("wash and kiss her feet every morning");
    if (fet(her, "pregnancy") >= 50 && hasWomb(her) && !her.womb.fetuses.length) out.duties.push("come to her bed every night until she's pregnant");
    if (style !== "doting" && fet(her, "dom") + fet(her, "sadist") >= 40) out.duties.push("take a punishment every Sunday, whether you earned one or not");
  }
  return out;
}

export function reignOf(s: SaveState): Reign | undefined {
  const r = s.reign;
  return r && !r.ended ? r : undefined;
}

function note(s: SaveState, text: string) {
  const r = s.reign!;
  r.log.push({ week: s.arcology.week, text });
  if (r.log.length > 40) r.log.shift();
}

/** Her rules for you, on her record, so every scene with her keeps them. */
function writeRules(s: SaveState, her: Person, r: Reign) {
  const list = agreementsOf(her);
  for (let i = list.length - 1; i >= 0; i--) if (list[i].by === "her") list.splice(i, 1);
  const week = s.arcology.week;
  keep(list, { rule: `you call her "${r.her_title}"`, week, by: "her" });
  keep(list, { rule: `she calls you "${r.your_name}"`, week, by: "her" });
  keep(list, { rule: `you wear ${r.dress}`, week, by: "her" });
  keep(list, { rule: `you sleep ${r.sleep}`, week, by: "her" });
  for (const d of r.duties) keep(list, { rule: `you ${d}`, week, by: "her" });
}

/** She doesn't work a job while she runs the place. */
function offDuty(s: SaveState, h: Person): void {
  if (h.assignment === "rest" && !h.facility) return;
  for (const f of Object.values(s.arcology.facilities)) { f.workers = f.workers.filter((w) => w !== h.id); if (f.manager === h.id) f.manager = undefined; }
  h.facility = undefined;
  h.assignment = "rest";
}

export function startReign(s: SaveState, her: Person): Reign {
  const style = styleOf(s, her);
  const g = her.persona.gregariousness ?? 0.5;
  const r: Reign = {
    keeper: her.id, since: s.arcology.week, style, shown: g >= 0.6 ? "public" : g <= 0.35 ? "private" : "sometimes",
    ...terms(s, her, style), favour: style === "vengeful" ? -30 : style === "doting" ? 30 : 0, obeyed: 0, defied: 0, log: [], laws: [], beats: [],
  };
  s.reign = r;
  offDuty(s, her);
  writeRules(s, her, r);
  fireEvent(s, "reign_terms", { person: her });
  return r;
}

/** Give it back, or take it back. */
export function endReign(s: SaveState, how: string, her?: Person): void {
  const r = s.reign;
  if (!r) return;
  r.ended = how;
  s.player.owned_by = undefined;
  if (her) {
    const rom = romanceOf(her);
    rom.standing = r.married || how === "equals" ? "wife" : "betrothed";
    rom.since_week = s.arcology.week;
    rom.dominion = Math.min(rom.dominion, how === "equals" ? 60 : 30);
    const list = agreementsOf(her);
    for (let i = list.length - 1; i >= 0; i--) if (list[i].by === "her") list.splice(i, 1);
  }
}

/* ── what she thinks of laws ─────────────────────────────────────────────────────────────── */

const STYLE_NORMS: Record<ReignStyle, Partial<Record<Norm, number>>> = {
  doting: { cruelty: -1, personhood: 1, reversal: 1, manumission: 0.5 },
  stern: { order: 1, reversal: 1, exposure: -0.5 },
  cruel: { cruelty: 1, personhood: -1, exposure: 0.5 },
  playful: { exposure: 1, order: -1, modification: 0.5 },
  vengeful: { personhood: 1, reversal: 1, manumission: 1 },
  reluctant: {},
};

export function lawScore(her: Person, style: ReignStyle, l: LawDef): number {
  const want = { ...STYLE_NORMS[style] } as Partial<Record<Norm, number>>;
  if (fet(her, "feet") >= 40) want.feet = (want.feet ?? 0) + 1;
  let n = 0;
  for (const [k, v] of Object.entries(l.pull) as [Norm, number][]) n += v * (want[k] ?? 0);
  return n;
}

/* ── the events ──────────────────────────────────────────────────────────────────────────── */

const her = (s: SaveState, p?: Person) => p ?? (s.reign ? s.people[s.reign.keeper] : undefined);
const fav = (s: SaveState, by: number) => { if (s.reign) s.reign.favour = clamp(s.reign.favour + by, -100, 100); };

const TERMS_VOICE: Record<ReignStyle, (h: Person, r: Reign) => string> = {
  doting: (h, r) => `${h.name} sits on the end of the bed with a list she has clearly rewritten several times, and before she reads any of it she says, "I want you close, and that's most of it, really." You'll call her ${r.her_title}, the way you always have, and you'll wear ${r.dress}, and you'll sleep ${r.sleep}, and she'd like you to ${r.duties.join(", and to ")}, and when she's finished she looks up from the page to see how you're taking it.`,
  stern: (h, r) => `${h.name} has you kneel on the rug in the office while she reads her terms off a single typed page, in the same even voice she'd use for a supply contract: you'll call her ${r.her_title}, and she'll call you ${r.your_name}, and you'll wear ${r.dress} and sleep ${r.sleep}, and your duties are to ${r.duties.join(", to ")}. "Questions?" she asks at the end, in a tone that makes it quite clear there aren't going to be any.`,
  cruel: (h, r) => `${h.name} calls you into the atrium with half the household watching and tells you what you are now, taking her time over it: you'll call her ${r.her_title}, and you're "${r.your_name}" from today, and you'll wear ${r.dress} and sleep ${r.sleep}, and you will ${r.duties.join(", ")}. She smiles the whole way through, because she's enjoying every word of it and wants the room to see that she is.`,
  playful: (h, r) => `${h.name} has made you a certificate with a gold seal, and she reads it out in a ridiculous voice: you'll call her ${r.her_title}, and your name is ${r.your_name} now, and you'll wear ${r.dress} and sleep ${r.sleep}, and you will ${r.duties.join(", ")}. Then she puts the collar with the bell on you with her own hands, and laughs out loud when it rings.`,
  vengeful: (h, r) => `${h.name} never raises her voice, because she's had a long time to think about this and she wants every word of it heard: you'll call her ${r.her_title}, the way she had to call you, and you're "${r.your_name}" now, and you'll wear ${r.dress} and sleep ${r.sleep}, and you'll ${r.duties.join(", and ")}. "It's only what I had," she says when she's done, "and you told me I'd get used to it, so I expect you will too."`,
  reluctant: (h, r) => `${h.name} holds your collar in both hands as if it might go off, and says, "I don't know what I'm supposed to do, so tell me what you want me to do and I'll do it, which is backwards, isn't it?" What she wants, when you can get her to say anything at all, is for you to sleep ${r.sleep}, and to ${r.duties.join(", ")}.`,
};

const ORDERS: Record<ReignStyle, { text: string; public?: boolean }[]> = {
  doting: [{ text: "She wants you to take the day off, and to let her run the morning meeting without you in the room." }, { text: "She asks you to dance with her at the Spring Ball, in front of everyone, wearing her collar.", public: true }],
  stern: [{ text: "She orders you to present the week's accounts to her on your knees, in front of her secretary." }, { text: "She orders you to stand behind her chair through a dinner with three arcology owners, and pour.", public: true }],
  cruel: [{ text: "She orders you to serve the household dinner on your knees and eat what they leave on their plates." }, { text: "She orders you to spend the night in the arcade, where citizens can use you, \"to learn what it's for.\"", public: true }],
  playful: [{ text: "She wants you on a leash at her party tonight, doing tricks for her friends.", public: true }, { text: "She dares you to walk across the concourse in the maid's uniform and buy her an ice cream.", public: true }],
  vengeful: [{ text: "She orders you to scrub the cellblock floor, the same floor she used to scrub." }, { text: "She has you read aloud, to the household, a list of what you did to her." }],
  reluctant: [{ text: "She asks you, quietly, to decide what happens to the newest girl, because she can't bear to decide it herself." }, { text: "She asks whether she's doing it right, and you can see she's been crying." }],
};
const FEET_ORDER = { text: "She sits on the edge of the fountain in the plaza and tells you to wash her feet, there, with people watching.", public: true };

function orderFor(s: SaveState, h: Person, r: Reign) {
  const pool = [...ORDERS[r.style]];
  if (fet(h, "feet") >= 40 && r.style !== "reluctant") pool.push(FEET_ORDER);
  // Half her orders are about her, not the house: what she wants done to her, or to you.
  if (r.style !== "reluctant") for (const w of wantsOf(s, h).slice(0, 4)) pool.push({ text: w.text.replace(/^\S+ wants /, "She wants ").replace(/^\S+ (bends|sits|puts|makes|ties)/, "She $1"), public: w.public });
  return rng(`reign-order:${s.arcology.week}:${h.id}`).pick(pool);
}

const DEFIED: Record<ReignStyle, (h: Person) => string> = {
  doting: (h) => `${h.name} doesn't punish you; she just goes quiet, and for the rest of the week she sleeps turned away from you, which is somehow worse.`,
  stern: (h) => `${h.name} sends you to sleep in the hall for three nights and doesn't discuss it.`,
  cruel: (h) => `${h.name} has two of the house slaves hold you down while she canes you, and she makes the others watch.`,
  playful: (h) => `${h.name} laughs, clips a leash to your collar and keeps you on it for the rest of the day, even in the office.`,
  vengeful: (h) => `${h.name} writes it down. She says she's keeping a list, the way you kept one on her.`,
  reluctant: (h) => `${h.name} looks relieved, which is worse than if she'd been angry.`,
};

const OVER = "It doesn't matter any more, because the collar is back in a drawer, and nobody in the penthouse is going to be the first to bring it up.";
function reignEvent(id: string, seed: EventDef["seed"], options: EventDef["options"]): EventDef {
  // Only live while she holds your collar; an answer that arrives after it ended changes nothing.
  return {
    id, severity: "major", endogenous: true, candidates: () => [], weight: () => 0,
    seed: (s, c) => (s.reign && !s.reign.ended && c.person ? seed(s, c) : OVER),
    options: options.map((o) => ({ ...o, resolve: (s, e, p) => (s.reign && !s.reign.ended && her(s, p) ? o.resolve(s, e, her(s, p)) : OVER) })),
  };
}

const back = (s: SaveState, p: Person | undefined, how: string): string => {
  const h = her(s, p);
  endReign(s, "taken back", h);
  if (h) {
    applyTreatment(h, { kind: "promise_broken", size: 9, why: "you took the arcology back from her" }, s.arcology.week);
    shove(h.psyche, -2, { hard: true });
    const m = s.memory[h.id];
    if (m) remember(m, { content: `the day you took back the collar: ${how}`, week: s.arcology.week, importance: 10, charge: "sharp", core: true });
  }
  for (const o of Object.values(s.people)) if (o.status === "owned") o.bond.hope = clamp(o.bond.hope - 10, 0, 100);
  startRumor(s, `the owner took the arcology back from ${h?.name ?? "her"}`, { salience: 9, about: h?.id });
  pushNorm(s, "reversal", -10, `you took your collar back from ${h?.name ?? "her"}`);
  return `${how}\n\nThe registry is changed back by the afternoon, and ${h?.name ?? "she"} doesn't fight it, but the household watched the whole thing, and none of them will ever be quite sure of anything you promise them again.`;
};

const EVENTS: EventDef[] = [
  reignEvent("reign_terms", (s, c) => { const h = c.person!; return TERMS_VOICE[s.reign!.style](h, s.reign!); }, [
    { id: "accept", label: "Accept all of it",
      resolve: (s, _e, p) => { fav(s, 15); s.reign!.obeyed++; if (p) applyTreatment(p, { kind: "recognition", size: 4, why: "you accepted her terms" }, s.arcology.week); note(s, "You accepted her terms."); return `You accept all of it, and ${p?.name ?? "she"} lets out a breath she seems to have been holding since she sat down, and from that night on you ${s.reign!.sleep.replace(/^in /, "sleep in ").replace(/^on /, "sleep on ")}.`; } },
    { id: "bargain", label: "Accept, but ask for one thing back",
      resolve: (s, _e, p) => {
        const r = s.reign!;
        if (r.style === "doting" || r.style === "reluctant" || r.style === "playful") { fav(s, 5); r.obeyed++; note(s, "She gave you something back."); return `You ask to keep your own name in private, and ${p?.name ?? "she"} thinks about it and says yes, "when it's just us," though the rest of it stands exactly as she wrote it.`; }
        if (r.style === "stern") { r.obeyed++; note(s, "She heard you out and changed nothing."); return `You ask, and ${p?.name ?? "she"} hears you out properly, and then says no and explains exactly why, so the terms stand as written.`; }
        fav(s, -5); r.duties.push("ask permission before you speak"); writeRules(s, p!, r); note(s, "You bargained, and she added a rule."); return `You ask, and ${p?.name ?? "she"} adds a rule instead, so from now on you ask her permission before you speak.`;
      } },
    { id: "refuse", label: "Refuse her terms",
      resolve: (s, _e, p) => { const r = s.reign!; fav(s, -25); r.defied++; if (p) p.bond.resentment = clamp(p.bond.resentment + 10, 0, 100); note(s, "You refused her terms."); return `You refuse her terms, flatly and to her face. ${DEFIED[r.style](p!)}\n\nThe terms stand anyway, because she owns you on the registry, and she's already told the household as much.`; } },
    { id: "back", label: "Take the arcology back", note: "ends it",
      resolve: (s, _e, p) => back(s, p, `You take the collar off and put it on the desk between you.`) },
  ]),
  reignEvent("reign_order", (s, c) => { const o = orderFor(s, c.person!, s.reign!); return `${o.text}${o.public ? "\n\nIt will be in front of other people, and they'll remember it." : ""}`; }, [
    { id: "obey", label: "Do it",
      resolve: (s, _e, p) => { const r = s.reign!; const o = orderFor(s, p!, r); fav(s, 7); r.obeyed++; if (o.public) pushNorm(s, "reversal", 3, `${p!.name} put the owner to work where people could see`); note(s, `You did what she told you: ${o.text.replace(/^She /, "she ")}`); if (p) applyTreatment(p, { kind: "recognition", size: 2, why: "you did as she said" }, s.arcology.week); return `You do it, all of it. ${r.style === "cruel" ? `${p!.name} watches the whole time and doesn't say a word until it's over, and then she says "good."` : r.style === "doting" ? `${p!.name} holds your hand afterwards and doesn't let go for a long time.` : r.style === "vengeful" ? `${p!.name} watches, and when you're done she says, "Now you know."` : `${p!.name} is pleased, and lets you see it.`}${o.public ? " People saw, and by the evening the concourse is talking about it." : ""}`; } },
    { id: "plead", label: "Ask her to let you off",
      resolve: (s, _e, p) => { const r = s.reign!; note(s, "You asked her to let you off an order."); if (r.style === "doting" || r.style === "reluctant") { fav(s, 2); return `You ask, and ${p!.name} lets you off at once, and then spends the evening worrying that she asked too much of you.`; } if (r.style === "cruel") { fav(s, -4); return `You ask, and ${p!.name} says no, and tells you that asking has just doubled it.`; } fav(s, -2); return `You ask, and ${p!.name} thinks about it and lets you off this once, and makes very sure you understand that it was once.`; } },
    { id: "defy", label: "Refuse",
      resolve: (s, _e, p) => { const r = s.reign!; fav(s, -12); r.defied++; if (p) p.bond.resentment = clamp(p.bond.resentment + 4, 0, 100); note(s, "You refused an order."); return `You refuse. ${DEFIED[r.style](p!)}`; } },
  ]),
  reignEvent("reign_want", (s) => `${s.reign!.want?.text ?? "She wants you in her bed tonight."}${s.reign!.want?.public ? "\n\nIt will be in front of other people." : ""}`, [
    { id: "obey", label: "Go to her",
      resolve: (s, _e, p) => { const r = s.reign!; fav(s, 6); r.obeyed++; if (p) { p.psyche.arousal = clamp(p.psyche.arousal + 25, 0, 100); applyTreatment(p, { kind: "recognition", size: 2, why: "the owner came when she wanted him" }, s.arcology.week); } note(s, `She had you: ${(r.want?.text ?? "").replace(/^\S+ /, "she ")}`); if (r.want?.public && p) pushNorm(s, "reversal", 3, `${p.name} used the owner where people could see`); return `You go to her.`; } },
    { id: "beg", label: "Beg her for something else",
      resolve: (s, _e, p) => { const r = s.reign!; note(s, "You begged her for something else."); if (r.style === "doting" || r.style === "reluctant" || r.style === "playful") { fav(s, 1); return `You beg, and ${p!.name} listens, and asks what you'd like instead, and then decides for herself whether you get it.`; } fav(s, -3); return `You beg, and ${p!.name} lets you finish, and then has you anyway.`; } },
    { id: "defy", label: "Refuse her",
      resolve: (s, _e, p) => { const r = s.reign!; fav(s, -12); r.defied++; if (p) p.bond.resentment = clamp(p.bond.resentment + 4, 0, 100); note(s, "You refused her in bed."); return `You refuse. ${DEFIED[r.style](p!)}`; } },
  ]),
  reignEvent("reign_name", (s, c) => { const r = s.reign!; const nm = newName(r.style); return `${c.person!.name} has decided you need a new name, and she says "${nm}," and tries it out a few times while you stand there, rolling it round her mouth, until she nods and says, "Yes, that's you, I think."`; }, [
    { id: "accept", label: "Answer to it",
      resolve: (s, _e, p) => { const r = s.reign!; r.your_name = newName(r.style); writeRules(s, p!, r); fav(s, 6); r.obeyed++; note(s, `She renamed you ${r.your_name}.`); startRumor(s, `${p!.name} calls the owner "${r.your_name}" now`, { about: p!.id, salience: 6 }); return `You answer to it, and by the end of the week the household is using it too, and you find you've started turning your head when you hear it.`; } },
    { id: "keep", label: "Ask to keep your own name",
      resolve: (s, _e, p) => { const r = s.reign!; if (r.favour >= 20) { note(s, "She let you keep your name."); return `You ask, and ${p!.name} looks at you for a while and then says you can keep it, because you asked so nicely.`; } r.your_name = newName(r.style); writeRules(s, p!, r); fav(s, -3); note(s, `She renamed you ${r.your_name}, though you asked her not to.`); return `You ask, and ${p!.name} says no, and you're ${r.your_name} now.`; } },
    { id: "refuse", label: "Refuse it",
      resolve: (s, _e, p) => { const r = s.reign!; r.your_name = newName(r.style); writeRules(s, p!, r); fav(s, -10); r.defied++; note(s, "You refused the name she gave you."); return `You refuse it, and she uses it anyway, every single time, until the others start using it too. ${DEFIED[r.style](p!)}`; } },
  ]),
  reignEvent("reign_display", (s, c) => { const r = s.reign!; const h = c.person!; return r.shown === "private"
    ? `${h.name} has decided you don't leave the penthouse without her, and she's told security so, and when you try the lift you find it simply won't open for you any more.`
    : `${h.name} is throwing a party in the atrium for forty citizens, and you are the entertainment. ${r.style === "doting" ? "She wants them to see you with her, and happy in her collar, and she's told you as much." : r.style === "cruel" ? "She's told the guests they can do whatever they like with you, and some of them have already been asking what that means." : r.style === "playful" ? "There's a printed programme, and you're on it three times." : "You'll serve, and while you do, she'll tell them how she took the arcology from you."}`; }, [
    { id: "go", label: "Go along with it",
      resolve: (s, _e, p) => { const r = s.reign!; fav(s, 8); r.obeyed++; if (r.shown === "private") { note(s, "She keeps you in the penthouse now."); return `You stop trying the lift, and ${p!.name} takes you out herself, on her arm, once or twice a week, and the rest of the time the penthouse is the whole world.`; } pushNorm(s, "reversal", 6, `${p!.name} showed off the owner at a party`); pushNorm(s, "exposure", 2, `${p!.name}'s party`); s.arcology.rep -= 300; startRumor(s, `${p!.name} showed the owner off at a party in the atrium`, { about: p!.id, salience: 8 }); note(s, "She showed you off at a party."); return `You go along with it, and forty citizens see what the owner of ${s.arcology.name} is now, and go and tell everyone they know, so that the Owners' Association has heard all about it by the next day.`; } },
    { id: "ask", label: "Ask her not to",
      resolve: (s, _e, p) => { const r = s.reign!; if (r.style === "doting" || r.style === "reluctant" || r.favour >= 30) { note(s, "She called it off because you asked."); return `You ask, and ${p!.name} calls it off, and she doesn't hold it against you.`; } fav(s, -4); note(s, "You asked her not to, and she did it anyway."); return `You ask, and ${p!.name} goes ahead anyway.`; } },
    { id: "refuse", label: "Refuse",
      resolve: (s, _e, p) => { const r = s.reign!; fav(s, -12); r.defied++; note(s, "You refused to be shown off."); return `You refuse. ${DEFIED[r.style](p!)}`; } },
  ]),
  reignEvent("reign_deputy", (s, c) => { const d = s.reign?.deputy ? s.people[s.reign.deputy] : undefined; return `${c.person!.name} tells you that when she's out, ${d?.name ?? "one of the others"} is in charge of you, and ${d?.name ?? "she"} stands behind her the whole time she's saying it, and keeps her eyes on you, and never once looks away.`; }, [
    { id: "accept", label: "Accept it",
      resolve: (s, _e, p) => { const d = s.reign?.deputy ? s.people[s.reign.deputy] : undefined; fav(s, 5); s.reign!.obeyed++; if (d) { applyTreatment(d, { kind: "recognition", size: 5, why: "put in charge of the owner" }, s.arcology.week); moveEdge(s.edges, d.id, "owner", { power: 20 }); keep(agreementsOf(d), { rule: "is in charge of you when " + p!.name + " is out, and gives you orders", week: s.arcology.week, by: "her" }); } note(s, `She put ${d?.name ?? "one of the others"} in charge of you.`); return `You accept it, and the first time ${d?.name ?? "she"} gives you an order her voice shakes, but by the third time it's perfectly steady.`; } },
    { id: "refuse", label: "Refuse to take orders from her",
      resolve: (s, _e, p) => { fav(s, -10); s.reign!.defied++; s.reign!.deputy = undefined; note(s, "You refused to take orders from one of the others."); return `You refuse, and ${p!.name} says she'll think about it, which from her means she's angry.`; } },
  ]),
  reignEvent("reign_future", (s, c) => futureText(s, c.person!), [
    { id: "yes", label: "Say yes",
      resolve: (s, _e, p) => futureYes(s, p!) },
    { id: "counter", label: "Ask for something else",
      resolve: (s, _e, p) => futureCounter(s, p!) },
    { id: "back", label: "Take the arcology back", note: "ends it",
      resolve: (s, _e, p) => back(s, p, `You tell ${p!.name} it's over, and you call the registry yourself.`) },
  ]),
];

function newName(style: ReignStyle): string {
  return { doting: "love", stern: "pet", cruel: "thing", playful: "Biscuit", vengeful: "Four", reluctant: "you" }[style];
}

function futureKind(s: SaveState, h: Person): "marry" | "covenant" | "worse" | "return" {
  const r = s.reign!;
  if (r.style === "reluctant") return "return";
  if (r.style === "doting" || (r.favour >= 40 && r.style !== "cruel")) return "marry";
  if (r.style === "cruel" || (r.style === "vengeful" && r.favour < 20)) return "worse";
  return "covenant";
}

function futureText(s: SaveState, h: Person): string {
  const r = s.reign!;
  switch (futureKind(s, h)) {
    case "marry": return `${h.name} wants to marry you, "as mine," she says, "still in my collar, and on the registry," and then, after a moment, "or I give it back and we do it as equals. I'd rather the first one, if I'm honest, but I'd take the second."`;
    case "covenant": return `${h.name} has had the covenant drawn up, permanent, registered and witnessed, with no taking it back, and she puts the pen in your hand. "Six months," she says, "and I know what you are now, so the only question is whether you do."`;
    case "worse": return `${h.name} has been thinking about what you're for, and she could keep you just as you are, or she could give you to the household, to be all of theirs and not only hers. ${r.style === "vengeful" ? "Or she could do what you once did to someone else, and put you in the arcade for a season." : "Or she could put you in the arcade, where the citizens can have you, and keep the arcology for herself."} What she wants is to hear you ask for the first one.`;
    case "return": return `${h.name} gives you your collar back, holding it out to you with both hands, and says, "I can't, I tried, I really did, but I can't be the one."`;
  }
}

function futureYes(s: SaveState, h: Person): string {
  const r = s.reign!;
  const kind = futureKind(s, h);
  r.beats.push(`future:${kind}`);
  if (kind === "marry") {
    r.married = true; r.permanent = true; fav(s, 20);
    s.canon.push(`${h.name} married the former owner of ${s.arcology.name}, who remains hers on the registry.`);
    startRumor(s, `${h.name} married the owner, and kept the collar on`, { about: h.id, salience: 10 });
    pushNorm(s, "reversal", 12, `${h.name} married the owner and kept the collar on`);
    note(s, "She married you, and you're still hers.");
    return `The wedding is held in the concourse, and ${h.name} leads you up the aisle on a silver chain, and the registry clerk writes "spouse, and property" in the one box.`;
  }
  if (kind === "covenant") {
    r.permanent = true; fav(s, 15);
    const l = LAW_BY_ID["collar_covenant"];
    if (l && !lawsOf(s).some((x) => x.id === l.id)) { enact(s, l, "keeper"); r.laws.push(l.id); }
    s.canon.push(`The former owner of ${s.arcology.name} signed a permanent covenant making them ${h.name}'s for life.`);
    pushNorm(s, "reversal", 10, `the owner signed a permanent covenant to ${h.name}`);
    note(s, "You signed the covenant. It's permanent.");
    return `You sign it, and ${h.name} signs under you, and the clerk stamps it, and since it's the first covenant ever made under the Collar Covenant, the clerk frames a copy for the civic hall.`;
  }
  if (kind === "worse") {
    fav(s, 10); r.duties.push("serve every slave in the household as you serve her"); writeRules(s, h, r);
    for (const o of Object.values(s.people)) if (o.status === "owned" && o.id !== h.id) keep(agreementsOf(o), { rule: "can give you orders, because you belong to the whole household now", week: s.arcology.week, by: "her" });
    pushNorm(s, "cruelty", 4, `${h.name} gave the owner to the household`); pushNorm(s, "personhood", 3, `${h.name} gave the owner to the household`);
    note(s, "She gave you to the whole household.");
    return `You ask to stay hers, and she decides you've asked well enough to be spared the arcade, and gives you to the household instead, so that you belong to all of them, and to her above them, and that night ${Object.values(s.people).filter((o) => o.status === "owned" && o.id !== h.id).length} slaves learn they can give you orders.`;
  }
  // return: you take the collar back
  endReign(s, "given back", h);
  h.bond.hope = clamp(h.bond.hope + 10, 0, 100); shove(h.psyche, 1.5);
  return `You take it, and ${h.name} cries, and then laughs, and then sleeps for eleven hours straight, and when she wakes up she brings you coffee, the way she used to.`;
}

function futureCounter(s: SaveState, h: Person): string {
  const r = s.reign!;
  const kind = futureKind(s, h);
  r.beats.push(`future:counter`);
  if (kind === "marry") { endReign(s, "equals", h); s.canon.push(`${h.name} and the owner of ${s.arcology.name} married as equals, after she held the collar.`); pushNorm(s, "manumission", 5, `${h.name} gave the owner their freedom and married them`); return `You ask for the second one, and ${h.name} takes the collar off you herself and puts it in a drawer rather than the bin, and you marry as equals a month later, with her keeping a say in everything.`; }
  if (kind === "covenant") { fav(s, -5); note(s, "You asked for a year instead of forever."); return `You ask for a year rather than forever, and ${h.name} agrees to a year, "and then we'll see," she says, and writes the date down in her diary.`; }
  if (kind === "worse") { fav(s, -15); r.defied++; note(s, "You asked for something else, and she was not pleased."); pushNorm(s, "cruelty", 3, `${h.name} put the owner in the arcade for a week`); return `You ask for something else, and ${h.name} puts you in the arcade for a week "to think about it", and has the citizens' comments read to you when you come out.`; }
  // return: you make her keep it
  r.style = "stern"; r.favour = 20; Object.assign(r, terms(s, h, "stern")); writeRules(s, h, r);
  note(s, "You made her keep the collar, and she's growing into it.");
  return `You won't take it, and you tell her she can do this, and she stands there holding it for a long time before she puts it back on you, carefully, and the next morning she has a list of terms typed out on a single page.`;
}

registerEvents(EVENTS);

/* ── her lover ───────────────────────────────────────────────────────────────────────────────
 * A woman who owns you can take a lover, and you get to be her cuckold. She does it when it suits
 * her style and her appetites, or when you ask her to. It comes in stages, each one an event you can
 * go along with, ask her to soften, refuse, or end by taking the arcology back: she tells you; then
 * you're in the room; then the lover has your place in her bed; then the city knows; and if the
 * lover can, she may carry the lover's child and decide who raises it.
 */

const MEN = ["Marcus Hale, a security contractor from the upper floors", "Tomas Reyes, the club owner in the pleasure quarter", "Idris Okafor, a dock foreman with shoulders like a doorway", "Luca Bellandi, a young surgeon from the academy ring", "Viktor Sand, a mercenary captain between contracts"];
const WOMEN = ["Sofia Marchetti, a jeweller on the commercial row", "Ines Varga, the pit's best fighter", "Mei Tanaka, an arcology owner's daughter from up the coast", "Dana Kross, a security captain", "Leila Haddad, the madam of the best house in the quarter"];

function pickLover(s: SaveState, h: Person): Cuck {
  const house = Object.values(s.people).filter((p) => p.status === "owned" && p.id !== h.id && p.age >= 18);
  const e = (p: Person) => s.edges.find((x) => x.from === h.id && x.to === p.id)?.attraction ?? 0;
  const slave = house.filter((p) => e(p) > 35).sort((a, b) => e(b) - e(a))[0];
  const week = s.arcology.week;
  if (slave) return { id: slave.id, name: slave.name, who: `one of your own slaves`, sires: !!slave.body.dick && slave.body.dick > 0 && !!slave.body.balls && slave.body.balls > 0, stage: 0, since: week, last: week };
  const want = h.persona.attracted_to === "women" ? WOMEN : h.persona.attracted_to === "men" ? MEN : [...MEN, ...WOMEN];
  const r = rng(`lover:${h.id}:${week}`);
  const man = want === MEN || (want !== WOMEN && r.chance(MEN.length / want.length));
  const pick = freshPick(s, r, man ? MEN : WOMEN, man ? "man" : "woman");
  const [name, who] = pick.split(", ");
  return { name, who, sires: man, stage: 0, since: week, last: week };
}

/** You ask her to take a lover. */
export function askForLover(s: SaveState): string {
  const r = reignOf(s);
  const h = r ? s.people[r.keeper] : undefined;
  if (!r || !h || r.cuck) return "";
  r.cuck = { ...pickLover(s, h), asked: true };
  fav(s, r.style === "reluctant" ? -2 : 6);
  note(s, "You asked her to take a lover.");
  fireEvent(s, "cuck_lover", { person: h });
  return r.style === "reluctant" ? `You ask ${h.name} to take a lover, and she goes red and says she'll think about it, and a week later she comes and tells you, not quite meeting your eye, that she has.` : `You ask ${h.name} to take a lover, and she looks at you for a long moment, and then she smiles.`;
}

const loverName = (s: SaveState) => s.reign?.cuck?.name ?? "her lover";

const CUCK_EVENTS: EventDef[] = [
  reignEvent("cuck_lover", (s, c) => { const r = s.reign!; const k = r.cuck!; const h = c.person!; return k.asked
    ? `${h.name} tells you she's chosen someone, ${k.name}, ${k.who}, and then she adds, "You asked for this, so you'll be grateful for it, and I'll expect to see that you are."`
    : { doting: `${h.name} sits you down, and she's nervous, because there's someone else, ${k.name}, ${k.who}, and she wants to keep seeing them, and she wants you to be all right with it, because she's not giving you up either.`, stern: `${h.name} informs you that she has taken a lover, ${k.name}, ${k.who}, and she isn't asking your opinion; she's telling you so that you'll know how to behave when they're here.`, cruel: `${h.name} tells you about ${k.name}, ${k.who}, with the door open so the household can hear, and she describes what they did last night in some detail, and watches your face the whole time she's doing it.`, playful: `${h.name} bounces into the room with a love bite on her neck and says "Guess who," and it turns out to be ${k.name}, ${k.who}, and she wants you to meet them.`, vengeful: `${h.name} says you had your pick of the household for years, and now she has hers, ${k.name}, ${k.who}. "You can watch," she says, "the way we had to."`, reluctant: `${h.name} confesses she's been seeing ${k.name}, ${k.who}, and she's frightened you'll be angry, and she keeps saying she's sorry over and over.` }[r.style]; }, [
    { id: "accept", label: "Accept it", resolve: (s, _e, p) => { const k = s.reign!.cuck!; k.stage = 1; k.last = s.arcology.week; fav(s, 8); s.reign!.obeyed++; note(s, `She took a lover: ${k.name}.`); if (k.id && s.people[k.id]) { addRole(s.edges, p!.id, k.id, "her lover"); addRole(s.edges, k.id, p!.id, "her lover"); keep(agreementsOf(s.people[k.id]), { rule: `is ${p!.name}'s lover, and you serve them both`, week: s.arcology.week, by: "her" }); } return `You tell her it's all right, and ${k.name} is at dinner that Friday, sitting in your old seat, and ${p!.name} holds their hand on the table where you can see it.`; } },
    { id: "watch", label: "Ask to be there", resolve: (s, _e, p) => { const k = s.reign!.cuck!; k.stage = 1; k.watches = true; k.last = s.arcology.week; fav(s, 12); s.reign!.obeyed++; note(s, "You asked to be in the room."); return `You ask if you can be there, and ${p!.name} laughs, surprised, and then says yes, "in the chair in the corner, and you keep your hands to yourself unless I say otherwise."`; } },
    { id: "beg", label: "Beg her not to", resolve: (s, _e, p) => { const r = s.reign!; if (r.style === "doting" || r.style === "reluctant" || r.favour >= 50) { r.cuck = undefined; note(s, "You begged her not to, and she gave them up."); return `You beg her, and ${p!.name} is quiet for a long time, and then she says she'll stop seeing them, and as far as you ever find out, she does.`; } r.cuck!.stage = 1; r.cuck!.last = s.arcology.week; fav(s, -8); note(s, "You begged, and she did it anyway."); return `You beg her. ${DEFIED[r.style](p!)} She keeps seeing ${loverName(s)} anyway.`; } },
    { id: "back", label: "Take the arcology back", note: "ends it", resolve: (s, _e, p) => back(s, p, `You tell ${p!.name} that if she's taking a lover, she's giving back the collar.`) },
  ]),
  reignEvent("cuck_room", (s, c) => { const k = s.reign!.cuck!; return `${c.person!.name} has ${k.name} in her bed tonight, and she wants you in the room with them${s.reign!.style === "cruel" || s.reign!.style === "vengeful" ? ", kneeling at the foot of it where you can't miss anything." : s.reign!.style === "playful" ? ", and she's put a cushion on the floor for you, with your name stitched on it." : ", in the chair by the window, where she can see you."}`; }, [
    { id: "watch", label: "Watch", resolve: (s, _e, p) => { const k = s.reign!.cuck!; k.stage = 2; k.watches = true; k.last = s.arcology.week; fav(s, 8); s.reign!.obeyed++; pushNorm(s, "reversal", 2, `${p!.name} made the owner watch her with her lover`); note(s, `You watched her with ${k.name}.`); return `You watch, and ${p!.name} keeps her eyes on you most of the time, even when ${k.name} is making her cry out, and afterwards she tells you to come and kiss her.`; } },
    { id: "serve", label: "Serve them", resolve: (s, _e, p) => { const k = s.reign!.cuck!; k.stage = 2; k.watches = true; k.last = s.arcology.week; fav(s, 14); s.reign!.obeyed++; if (!s.reign!.duties.some((d) => /lover/.test(d))) s.reign!.duties.push(`serve her and ${k.name} in bed, undressing them, fetching what they want and cleaning up after`); writeRules(s, p!, s.reign!); note(s, `You served her and ${k.name} in bed.`); return `You undress her for ${k.name}, and fetch what they ask for, and afterwards you clean her up with a warm cloth while ${k.name} watches and ${p!.name} strokes your hair, and from that night on it's one of your duties.`; } },
    { id: "outside", label: "Wait outside the door", resolve: (s, _e, p) => { const k = s.reign!.cuck!; k.stage = 2; k.last = s.arcology.week; fav(s, 2); note(s, "You waited outside the door."); return `You wait outside the door, where you can hear all of it, and when ${k.name} leaves in the morning they give you a nod on the way past, as if you were the doorman.`; } },
    { id: "refuse", label: "Refuse", resolve: (s, _e, p) => { const r = s.reign!; r.cuck!.stage = 2; r.cuck!.last = s.arcology.week; fav(s, -12); r.defied++; note(s, "You refused to be in the room."); return `You refuse. ${DEFIED[r.style](p!)}`; } },
  ]),
  reignEvent("cuck_bed", (s, c) => `${c.person!.name} tells you ${loverName(s)} is staying the nights from now on, and there's only room for two in her bed, and the second one isn't going to be you.`, [
    { id: "accept", label: "Take the floor", resolve: (s, _e, p) => { const r = s.reign!; r.cuck!.stage = 3; r.cuck!.last = s.arcology.week; r.sleep = `at the foot of her bed while ${loverName(s)} sleeps in it with her`; writeRules(s, p!, r); fav(s, 8); r.obeyed++; note(s, `${loverName(s)} has your place in her bed.`); return `You sleep at the foot of the bed that night, and every night after it, and some nights they're quiet up there, though most nights they aren't.`; } },
    { id: "ask", label: "Ask for one night a week", resolve: (s, _e, p) => { const r = s.reign!; r.cuck!.stage = 3; r.cuck!.last = s.arcology.week; if (r.favour >= 25 || r.style === "doting") { r.sleep = `at the foot of her bed, except Sundays, when she has you in it`; writeRules(s, p!, r); note(s, "She gave you Sundays."); return `You ask for one night, and ${p!.name} gives you Sundays, and tells ${loverName(s)} so in front of you.`; } r.sleep = `at the foot of her bed while ${loverName(s)} sleeps in it with her`; writeRules(s, p!, r); fav(s, -3); return `You ask, and ${p!.name} says no, and pats the floor.`; } },
    { id: "refuse", label: "Refuse", resolve: (s, _e, p) => { const r = s.reign!; r.cuck!.stage = 3; r.cuck!.last = s.arcology.week; r.sleep = "in the hall outside her room"; writeRules(s, p!, r); fav(s, -12); r.defied++; return `You refuse, so she has you sleep in the hall instead. ${DEFIED[r.style](p!)}`; } },
  ]),
  reignEvent("cuck_public", (s, c) => `At her party tonight ${c.person!.name} introduces ${loverName(s)} as her lover, and you as her cuckold, to forty citizens and three arcology owners, and then she turns to you and waits, along with everyone else, for you to say something.`, [
    { id: "own", label: "Own it", resolve: (s, _e, p) => { const r = s.reign!; r.cuck!.stage = 4; r.cuck!.public = true; r.cuck!.last = s.arcology.week; fav(s, 12); r.obeyed++; pushNorm(s, "reversal", 8, `the owner stood up at a party as ${p!.name}'s cuckold`); pushNorm(s, "exposure", 3, `${p!.name}'s party`); s.arcology.rep -= 400; startRumor(s, `the owner is ${p!.name}'s cuckold, and said so at her party`, { about: p!.id, salience: 9 }); note(s, "She made you her cuckold in public."); return `You say it yourself, that you're hers, and ${loverName(s)} is hers too, and you're grateful for it, and the room goes quiet until somebody starts clapping, and the Association has heard all about it before breakfast.`; } },
    { id: "private", label: "Ask her to keep it private", resolve: (s, _e, p) => { const r = s.reign!; r.cuck!.stage = 4; r.cuck!.last = s.arcology.week; if (r.style === "doting" || r.favour >= 30) { note(s, "She kept it private because you asked."); return `You ask her quietly, and she changes the subject and introduces you as her husband instead, which nobody in the room believes for a moment, though they're all too polite to say so.`; } r.cuck!.public = true; fav(s, -4); startRumor(s, `the owner is ${p!.name}'s cuckold`, { about: p!.id, salience: 8 }); return `You ask, and ${p!.name} says it again, louder.`; } },
  ]),
  reignEvent("cuck_child", (s, c) => `${c.person!.name} is pregnant, and it's ${loverName(s)}'s, and she wants to talk about who's going to raise it.`, [
    { id: "theirs", label: "Let her and her lover raise it", resolve: (s, _e, p) => { const r = s.reign!; r.cuck!.child = "theirs"; r.cuck!.stage = 5; fav(s, 6); note(s, `She's carrying ${loverName(s)}'s child, and they'll raise it.`); return `You tell her it's theirs, and ${p!.name} kisses you on the forehead, the way you would a child who'd done something sweet.`; } },
    { id: "yours", label: "Offer to raise it as yours", resolve: (s, _e, p) => { const r = s.reign!; r.cuck!.child = "yours"; r.cuck!.stage = 5; fav(s, 14); r.duties.push(`raise ${loverName(s)}'s child as your own`); writeRules(s, p!, r); startRumor(s, `the owner is raising ${loverName(s)}'s child for ${p!.name}`, { about: p!.id, salience: 8 }); note(s, `You'll raise ${loverName(s)}'s child as yours.`); return `You offer, and ${p!.name} cries, which she hasn't done in front of you since the day she took the collar, and when the child comes the registry will say it's yours.`; } },
    { id: "refuse", label: "Refuse to have anything to do with it", resolve: (s, _e, p) => { const r = s.reign!; r.cuck!.stage = 5; fav(s, -15); r.defied++; return `You refuse. ${DEFIED[r.style](p!)}`; } },
  ]),
];
registerEvents(CUCK_EVENTS);

/** Weekly, while she has a lover: the stages, the nights, and sometimes a child. */
function tickLover(s: SaveState, h: Person, r: Reign, rnd: ReturnType<typeof rng>): ReportLine[] {
  const out: ReportLine[] = [];
  const week = s.arcology.week;
  const since = week - r.since;
  const busy = s.events.some((e) => e.kind.startsWith("reign_") || e.kind.startsWith("cuck_"));
  const f = (n: string) => h.persona.fetishes.find((x) => x.name === n)?.strength ?? 0;
  if (!r.cuck) {
    const appetite = (["cruel", "playful", "vengeful"].includes(r.style) ? 0.12 : 0.04) + (f("dom") + f("sadist") + f("humiliation")) / 800;
    if (s.story?.presets && since >= 6 && !busy && r.style !== "reluctant" && rnd.chance(appetite)) {
      r.cuck = pickLover(s, h);
      fireEvent(s, "cuck_lover", { person: h });
      out.push(line(`${h.name} has something to tell you about someone else.`, "warning", 9, h.id));
    }
    return out;
  }
  const k = r.cuck;
  if (k.id && s.people[k.id]?.status !== "owned") { note(s, `${k.name} is gone, and so is her lover.`); r.cuck = undefined; return out; }
  if (k.stage === 0) return out;
  const nights = 2 + rnd.int(0, 4);
  out.push(line(`${k.name} spent ${nights} nights in ${h.name}'s bed this week${k.watches ? ", and you were in the room for most of them" : ""}.`, "neutral", 3, h.id));
  if (k.sires && hasWomb(h) && !h.womb.fetuses.length) {
    if (f("pregnancy") >= 40) h.womb.contraceptives = false;
    tryConception(s, h, k.id ?? null, nights);
  }
  const gap = week - k.last;
  const next = s.story?.presets && !busy && (
    (k.stage === 1 && gap >= 2 && fireEvent(s, "cuck_room", { person: h })) ||
    (k.stage === 2 && gap >= 3 && fireEvent(s, "cuck_bed", { person: h })) ||
    (k.stage === 3 && gap >= 4 && r.shown !== "private" && fireEvent(s, "cuck_public", { person: h })) ||
    (k.stage >= 3 && k.stage < 5 && h.womb.fetuses.length > 0 && fireEvent(s, "cuck_child", { person: h })));
  if (next) out.push(line(`${h.name} wants you, about ${k.name}.`, "warning", 8, h.id));
  return out;
}

/* ── the week under her ─────────────────────────────────────────────────────────────────── */

const line = (text: string, tone: ReportLine["tone"] = "neutral", weight = 6, person?: string): ReportLine => ({ text, tone, weight, person } as ReportLine);

export function tickReign(s: SaveState): ReportLine[] {
  const h = theKeeper(s);
  const out: ReportLine[] = [];
  if (!h) { if (s.reign && !s.reign.ended) s.reign.ended = "over"; return out; }
  let r = reignOf(s);
  if (!r || r.keeper !== h.id) {
    r = startReign(s, h);
    out.push(line(`${h.name} has written down her terms for you.`, "warning", 10, h.id));
    const said = settleHand(s, h, r);
    if (said) { note(s, said); out.push(line(said, r.hand === "shared" ? "good" : "warning", 9, h.id)); }
    // Where you sleep, what you do, and this week's list start with her terms.
    out.push(...tickKept(s, h, r, false));
    return out;
  }
  offDuty(s, h);
  const week = s.arcology.week;
  const since = week - r.since;
  if (!r.hand) { const said = settleHand(s, h, r); if (said) { note(s, said); out.push(line(said, r.hand === "shared" ? "good" : "warning", 9, h.id)); } }
  else { const said = tickHand(s, h, r); if (said) { note(s, said); out.push(line(said, r.hand === "shared" ? "good" : "warning", 9, h.id)); } }
  const rnd = rng(`reign:${week}:${h.id}`);
  const house = Object.values(s.people).filter((p) => p.status === "owned" && p.id !== h.id && p.age >= 18);
  r.favour = clamp(r.favour * 0.97 + (r.style === "doting" ? 0.5 : 0), -100, 100);

  // The set points.
  const beat = (id: string, at: number, ok = true) => {
    if (!s.story?.presets || !ok || since < at || r!.beats.includes(id) || s.events.some((e) => e.kind.startsWith("reign_"))) return false;
    r!.beats.push(id);
    return !!fireEvent(s, id, { person: h });
  };
  if (beat("reign_name", 3, r.style !== "doting" && r.style !== "reluctant")) out.push(line(`${h.name} has a new name for you.`, "warning", 8, h.id));
  else if (beat("reign_display", 8)) out.push(line(r.shown === "private" ? `${h.name} has decided you stay in the penthouse.` : `${h.name} is throwing a party, and you're the entertainment.`, "warning", 8, h.id));
  else if (house.length && beat("reign_deputy", 14, r.style !== "reluctant")) {
    const d = [...house].sort((a, b) => (s.edges.find((e) => e.from === h.id && e.to === b.id)?.warmth ?? 0) - (s.edges.find((e) => e.from === h.id && e.to === a.id)?.warmth ?? 0))[0];
    r.deputy = d.id;
    out.push(line(`${h.name} is putting ${d.name} in charge of you when she's out.`, "warning", 8, h.id));
  } else if (beat("reign_future", r.style === "reluctant" ? 6 : 26)) out.push(line(`${h.name} has decided what you are to her.`, "warning", 10, h.id));
  else if (since >= 1 && !s.events.some((e) => e.kind.startsWith("reign_")) && (r.want?.week ?? -9) < week && rnd.chance(r.style === "reluctant" ? 0.35 : 0.75)) {
    // She has a body and she owns you: most weeks she wants you for it.
    const w = pickWant(s, h);
    wantNow(s, r, w.text, w.public);
    out.push(line(`${h.name} wants you.`, "warning", 8, h.id));
  } else if (s.story?.presets && since >= 2 && week - (r.last_order ?? -9) >= 2 && !s.events.some((e) => e.kind.startsWith("reign_")) && rnd.chance(0.7)) {
    r.last_order = week;
    fireEvent(s, "reign_order", { person: h });
    out.push(line(`${h.name} has an order for you.`, "warning", 7, h.id));
  }

  // Her lover, if she has one, or the week she decides to.
  out.push(...tickLover(s, h, r, rnd));

  // Seen in public.
  const g = h.persona.gregariousness ?? 0.5;
  if (r.shown !== "private" && rnd.chance(g * 0.45)) {
    const where = rnd.pick(["across the concourse", "through the market", "to a café in the plaza", "to the fights in the pit", "to the civic hall"]);
    const how = { doting: "holding your hand", stern: "a step behind her, eyes down", cruel: "on a short chain", playful: "on a leash with a bell", vengeful: "carrying her bags", reluctant: "beside her, where she can see you" }[r.style];
    pushNorm(s, "reversal", 1.5, `${h.name} walks the owner in public`);
    note(s, `She took you ${where}, ${how}.`);
    out.push(line(`${h.name} took you ${where}, ${how}, and people looked.`, "neutral", 4, h.id));
  } else pushNorm(s, "reversal", 0.3, `${h.name} holds the owner's collar`);

  // Your room, your job, and this week's list.
  out.push(...tickKept(s, h, r, !herModelWeek(s)));

  // What she does with the household.
  if (!herModelWeek(s) && house.length && rnd.chance(0.35)) {
    const warm = (p: Person) => s.edges.find((e) => e.from === h.id && e.to === p.id)?.warmth ?? 0;
    const text = decide(s, h, r, house, warm, rnd);
    if (text) { note(s, text); out.push(line(text, "neutral", 7, h.id)); }
  }

  // The court's cases are hers to decide now.
  for (const e of s.events.filter((x) => x.kind.startsWith("court_"))) {
    const id = e.kind.replace(/^court_(enact|repeal)_/, "");
    const l = LAW_BY_ID[id];
    if (!l) continue;
    const sc = lawScore(h, r.style, l);
    const repeal = e.kind.startsWith("court_repeal_");
    const choice = r.style === "reluctant" ? "court" : repeal ? (sc < -10 ? "repeal" : sc > 10 ? "keep" : "court") : (sc > 10 ? "sign" : sc < -10 ? "veto" : "court");
    resolveEvent(s, e, choice);
    const said = repeal ? { repeal: "struck it", keep: "kept it by decree", court: "left it to the court" }[choice as "repeal" | "keep" | "court"] : { sign: "signed it", veto: "vetoed it", court: "left it to the court", exempt: "" }[choice as "sign" | "veto" | "court"];
    const msg = `${h.name} ruled on the ${l.name}: she ${said}.`;
    note(s, msg); out.push(line(msg, "neutral", 7, h.id));
  }

  // And the laws she wants, which she signs herself.
  if (!herModelWeek(s) && r.style !== "reluctant" && since >= 4 && week - (r.last_law ?? -99) >= 6) {
    const best = LAWS.filter((l) => !lawsOf(s).some((x) => x.id === l.id)).map((l) => ({ l, sc: lawScore(h, r!.style, l) })).sort((a, b) => b.sc - a.sc)[0];
    if (best && best.sc > 15) {
      r.last_law = week;
      const extra = enact(s, best.l, "keeper");
      r.laws.push(best.l.id);
      pushNorm(s, best.l.norm, best.l.dir * 5, `${h.name} signed the ${best.l.name}`);
      const against = (cultureOf(s).norms[best.l.norm] - best.l.at) * best.l.dir < -40;
      if (against) s.arcology.public_standing = clamp(s.arcology.public_standing - 1, -10, 10);
      const msg = `${h.name} signed the ${best.l.name} into law: "${best.l.text}"${extra}${against ? " The city didn't ask for it, and it's saying so, loudly." : ""}`;
      note(s, `She signed the ${best.l.name}.`);
      out.push(line(msg, "warning", 8, h.id));
    }
  }
  return out;
}

export function decide(s: SaveState, h: Person, r: Reign, house: Person[], warm: (p: Person) => number, rnd: ReturnType<typeof rng>): string {
  const week = s.arcology.week;
  switch (r.style) {
    case "doting": {
      const friend = house.filter((p) => warm(p) > 45).sort((a, b) => warm(b) - warm(a))[0];
      if (friend && rnd.chance(0.3)) { friend.status = "free"; friend.exit_week = week; friend.exit_note = `freed by ${h.name}`; pushNorm(s, "manumission", 3, `${h.name} freed ${friend.name}`); return `${h.name} freed ${friend.name}, and only told you afterwards.`; }
      s.arcology.cash -= 1500; for (const p of house) p.bond.hope = clamp(p.bond.hope + 3, 0, 100);
      return `${h.name} gave the whole household a day off and paid for a dinner out of the arcology's accounts.`;
    }
    case "stern": {
      const lazy = [...house].sort((a, b) => a.bond.read.devotion - b.bond.read.devotion)[0];
      if (lazy.assignment !== "work as a servant" && !lazy.facility) { lazy.assignment = "house servant"; applyTreatment(lazy, { kind: "coercion", size: 2, why: `${h.name} reassigned her` }, week); }
      s.arcology.cash += 800;
      return `${h.name} went through the household and the accounts with a fine comb, so ${lazy.name} is scrubbing floors now, and the arcology spent ¤800 less this week.`;
    }
    case "cruel": {
      const hated = house.filter((p) => warm(p) < -20).sort((a, b) => warm(a) - warm(b))[0];
      if (hated && rnd.chance(0.35)) {
        hated.status = "sold"; hated.exit_week = week; hated.exit_note = `sold by ${h.name}`;
        for (const f of Object.values(s.arcology.facilities)) { f.workers = f.workers.filter((w) => w !== hated.id); if (f.manager === hated.id) f.manager = undefined; }
        hated.facility = undefined; s.arcology.cash += 8000;
        return `${h.name} sold ${hated.name} for ¤8,000, and you only found out when you passed her room and it was empty.`;
      }
      const t = rnd.pick(house); applyTreatment(t, { kind: "cruelty", size: 5, why: `${h.name} had her whipped` }, week); pushNorm(s, "cruelty", 1, `${h.name}'s household`);
      return `${h.name} had ${t.name} whipped in the atrium, for something nobody could name afterwards.`;
    }
    case "playful": {
      s.arcology.cash -= 3000; s.arcology.rep += 200; for (const p of house) p.bond.hope = clamp(p.bond.hope + 2, 0, 100);
      return `${h.name} threw a party on the terrace and invited half the upper floors, and it cost ¤3,000, and people are still talking about it.`;
    }
    case "vengeful": {
      const hurt = house.filter((p) => p.bond.resentment > 35).sort((a, b) => b.bond.resentment - a.bond.resentment)[0];
      if (hurt && rnd.chance(0.4)) { hurt.status = "free"; hurt.exit_week = week; hurt.exit_note = `freed by ${h.name}, because of what you did to her`; pushNorm(s, "manumission", 3, `${h.name} freed a slave the owner had mistreated`); return `${h.name} freed ${hurt.name}. "Because of what you did to her," she told you, "and because I could."`; }
      const fave = house.filter((p) => (p.romance?.standing ?? "property") !== "property")[0];
      if (fave) { fave.assignment = "house servant"; return `${h.name} took ${fave.name} out of your old rooms and put her to scrubbing floors, and when you looked at her she only said, "You don't get favourites any more."`; }
      return "";
    }
    case "reluctant":
      return `${h.name} asked you what to do about ${rnd.pick(house).name} again, and did exactly what you said.`;
  }
}

/* ── what the narrator is told ──────────────────────────────────────────────────────────── */

function favourWord(f: number): string {
  return f >= 50 ? "delighted with you" : f >= 20 ? "pleased with you" : f > -20 ? "watching how you do" : f > -50 ? "displeased with you" : "angry with you";
}

/** For her card. */
export function reignCard(s: SaveState, h: Person): string {
  const r = reignOf(s);
  if (!r || r.keeper !== h.id) return "";
  return [
    `SHE OWNS YOU. She holds your collar and runs ${s.arcology.name}, and every scene with her is written knowing that. ${r.portrait ? `HOW SHE KEEPS YOU. This was read from everything that's passed between you, so it wins over anything else on her card, even over how she feels about you. ${r.portrait}` : STYLE_NOTE[r.style]}`,
    `HER RULES FOR YOU, which she enforces and notices the moment they slip: you call her "${r.her_title}" and she calls you "${r.your_name}", you wear ${r.dress}, and you sleep ${r.sleep}, and your duties are to ${r.duties.join(", to ")}.`,
    r.cuck && r.cuck.stage > 0 ? `SHE HAS A LOVER, ${r.cuck.name} (${r.cuck.who}), and you are her cuckold${r.cuck.public ? ", and the whole city knows it" : ""}, which is something she rarely lets you forget for long. ${r.cuck.watches ? "She makes you watch the two of them together, and serve them both when they want something. " : ""}${r.cuck.stage >= 3 ? `${r.cuck.name} sleeps in her bed now, and you sleep wherever she's put you instead. ` : ""}${r.cuck.child ? `She's carrying ${r.cuck.name}'s child${r.cuck.child === "yours" ? ", which you will raise as yours" : ""}. ` : ""}` : "",
    roomBrief(s),
    jobOf(s) ? `YOUR JOB, WHICH SHE GAVE YOU: ${jobOf(s)!.name}.${(r.tasks ?? []).length ? ` This week she wants you to do these things: ${(r.tasks ?? []).map((x) => `${x.text}${x.state === "open" ? "" : ` (${x.state})`}`).join(", and ")}.` : ""}` : "",
    r.hand === "shared" ? `YOU STILL HAVE A HAND IN RUNNING THINGS, because she lets you, so you give orders and make decisions much as you always did, and she overrules you whenever she doesn't like them.${(r.overruled ?? []).length ? ` Among the things she's stopped you doing lately are these, and you remember every one of them: ${(r.overruled ?? []).slice(-3).map((x) => `"${x.what}"`).join(", ")}.` : ""}` : `YOU HAVE NO SAY IN RUNNING ${s.arcology.name.toUpperCase()}, because she decides everything now, and while you can ask her, advise her or beg her, whether she listens is entirely up to her.`,
    `She is ${favourWord(r.favour)} (you've obeyed ${r.obeyed} times and defied her ${r.defied}), and ${r.shown === "public" ? "she likes to show you off in public whenever she gets the chance" : r.shown === "private" ? "she keeps you to herself, up in the penthouse, where nobody else gets to look at you" : "sometimes she takes you out with her, and sometimes she leaves you behind"}.${r.married ? " She married you, and you are still hers, on the registry and everywhere else." : ""}${r.permanent && !r.married ? " She made it permanent, so there's no taking it back." : ""}`,
  ].filter(Boolean).join("\n");
}

/** For everyone else in the household. */
export function householdUnderHer(s: SaveState, p: Person): string {
  const r = reignOf(s);
  const h = r ? s.people[r.keeper] : undefined;
  if (!r || !h) return "";
  const tone = { doting: "The household treats you gently now, if a bit awkwardly, as though nobody's quite sure what to do with their hands around you.", stern: "The household treats you as her property, politely and correctly, the way they'd treat anything else of hers.", cruel: "Some of the household enjoy seeing you brought low, and she lets them enjoy it as much as they like.", playful: "The household finds the whole thing funny, and so do you, on some days more than others.", vengeful: "The household has watched her pay you back, and some of them have scores of their own they'd like to settle while they can.", reluctant: "The household is confused about who is actually in charge, and so, a good deal of the time, is she." }[r.style];
  return `THE OWNER BELONGS TO ${h.name.toUpperCase()} NOW, and she calls you "${r.your_name}" and has you wear ${r.dress}. ${tone}${r.deputy === p.id ? ` ${p.name} is in charge of you whenever ${h.name} is out, and gives you orders.` : ""}`;
}

/** For the scene digest, next to the player. */
export function reignBrief(s: SaveState): string {
  const r = reignOf(s);
  const h = r ? s.people[r.keeper] : undefined;
  if (!r || !h) return "";
  return `THE PLAYER BELONGS TO ${h.name}, and wears ${r.dress}, sleeps ${r.sleep}, calls her "${r.her_title}", and answers to "${r.your_name}". ${STYLE_NOTE[r.style]}`;
}
