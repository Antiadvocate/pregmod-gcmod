/**
 * FRONTS — the story, grown out of what you've made of the place.
 *
 * The hand-written arcs (data/story) were the same in every run: the same woman said the same
 * thing in week twelve whoever she was and whatever you'd done. A front is a threat the game finds
 * in your own state: a power that wants what you have, a city with nothing left to lose, crime that
 * has organised itself, a woman in your house who hates you and has found friends. Nothing is fixed
 * to a week and nothing is written in advance.
 *
 * Each front has a CLOCK, 0 to 6, and the clock moves by what produced it: the power's motive, the
 * city's unrest and poverty, the crime rate, how much she hates you and how many share it. Fix the
 * cause and the clock runs down on its own and the front lapses, usually before it says anything.
 * Let it run and it escalates: a sign (1.5), a move against you (3), a blow (4.5), and the crisis
 * (6). Every choice at every stage moves the clock, and what you chose is kept on the front, so
 * the next stage knows whether you paid, fought, bargained or looked away.
 *
 * Alongside them, the WATCH: your guards are out among the citizens every day, and every other week
 * or so they bring you someone. A thief, a debtor, a drunk who said what he thought of you, a man
 * who put his hands on one of your women, or the guards themselves, when they've gone too far.
 * How you answer moves the watch's temper, and the temper moves the city: a brutal watch keeps
 * crime down and the city afraid; a soft one is liked, and bought.
 *
 * The engine writes each situation as plain fact. With a model on, the narrator writes the scene
 * around the real people (engine/living); without one, these words stand.
 */
import type { Person, SaveState } from "./types";
import { registerEvents, fireEvent, type EventDef } from "./events";
import { applyTreatment, read, refresh } from "./obedience";
import { clamp, shove } from "./psyche";
import { rng } from "./rng";
import { freshPick } from "./freshname";
import { startRumor } from "./social";
import { unrest, control, heldDown } from "./security";
import { poverty } from "./citizens";
import { powers, powerById, shift, forces, startWarLine } from "./power";
import { rulerOf } from "./diplomacy";
import { generatePerson } from "./generate";
import { newMemory, remember } from "./memory";
import { valuePerson } from "./economy";
import { lockUp } from "./governor";
import { obeys } from "./compliance";

export type FrontKind = "power" | "insurgency" | "syndicate" | "ringleader";

export interface Front {
  id: string;
  kind: FrontKind;
  /** The power or the person it's about. */
  target?: string;
  /** What it's called on the screen: a power's name, a cell's, a family's, a woman's. */
  name: string;
  clock: number;
  /** The last stage that has happened: 0 nothing yet, 1 the sign, 2 the move, 3 the blow, 4 the crisis. */
  stage: number;
  opened: number;
  /** Weeks in a row the cause hasn't been there. */
  quiet: number;
  /** What it was about, in the engine's words, for the screen and the narrator. */
  why: string;
  /** What you chose at each stage, and anything a later stage needs to know. */
  marks: Record<string, string | number | boolean>;
  log: { week: number; text: string }[];
  ended?: { week: number; how: string };
}

export interface WatchCase {
  kind: string;
  /** A citizen in the case, as the guards have them. */
  who: string;
  sex: "woman" | "man";
  /** One of yours the case is about, if any. */
  person?: string;
}

export interface FrontsState {
  list: Front[];
  watch: { temper: number; last_case: number; case?: WatchCase; cases: number };
  /** What paying a power off taught it, by power id. */
  paid: Record<string, number>;
}

export function frontsOf(s: SaveState): FrontsState {
  const f = (s.fronts ??= { list: [], watch: { temper: 0, last_case: -99, cases: 0 }, paid: {} });
  f.list ??= []; f.watch ??= { temper: 0, last_case: -99, cases: 0 }; f.paid ??= {};
  return f;
}

export const openFronts = (s: SaveState): Front[] => frontsOf(s).list.filter((f) => !f.ended);
export const frontOf = (s: SaveState, kind: FrontKind): Front | undefined => openFronts(s).find((f) => f.kind === kind);

/** The run's own seed, so the same game plays the same; the save id comes from the clock. */
const seedOf = (s: SaveState): string => s.story?.seed ?? s.id;

const STAGES = [1.5, 3, 4.5, 6];
const RATE = 0.6;

const owned = (s: SaveState) => Object.values(s.people).filter((p) => (p.status === "owned" || p.status === "indentured") && p.age >= 18 && s.player.owned_by !== p.id);
const first = (p: Person) => p.name.split(" ")[0];
const sk = (s: SaveState, id: string) => s.player.skills[id] ?? 0;
const money = (n: number) => `¤${Math.round(n).toLocaleString()}`;
const std = (s: SaveState, by: number) => { s.arcology.public_standing = clamp(s.arcology.public_standing + by, -10, 10); };
const rep = (s: SaveState, by: number) => { s.arcology.rep = Math.max(0, s.arcology.rep + by); };
const sec = (s: SaveState, by: number) => { s.arcology.security = clamp(s.arcology.security + by, 0, 100); };
const crime = (s: SaveState, by: number) => { s.arcology.crime = clamp(s.arcology.crime + by, 0, 100); };
const prosper = (s: SaveState, by: number) => { s.arcology.prosperity = clamp(s.arcology.prosperity + by, 0, 200); };
const temper = (s: SaveState, by: number) => { const w = frontsOf(s).watch; w.temper = clamp(w.temper + by, -1, 1); };

function mark(f: Front, s: SaveState, key: string, v: string | number | boolean, text?: string) {
  f.marks[key] = v;
  if (text) { f.log.push({ week: s.arcology.week, text }); if (f.log.length > 20) f.log.shift(); }
}

function bump(s: SaveState, kind: FrontKind, by: number): void {
  const f = frontOf(s, kind);
  if (f) f.clock = clamp(f.clock + by, 0, 6.5);
}

/** The open front of this kind, or a stand-in when an event is resolved with none open (an old save,
 *  a test), so a choice always says something and never breaks the week. Nothing is stored. */
function standIn(s: SaveState, kind: FrontKind): Front {
  const f = frontOf(s, kind);
  if (f) return f;
  const target = kind === "power" ? powers(s)[0]?.id : kind === "ringleader" ? owned(s)[0]?.id : undefined;
  const name = kind === "power" ? powerById(s, target ?? "")?.name ?? "a neighbouring power" : kind === "insurgency" ? insurgencyPull(s).name : kind === "syndicate" ? syndicatePull(s).name : s.people[target ?? ""]?.name ?? "she";
  return { id: `${kind}-none`, kind, target, name, clock: 0, stage: 0, opened: s.arcology.week, quiet: 0, why: "", marks: {}, log: [] };
}

function end(s: SaveState, kind: FrontKind, how: string): void {
  const f = frontOf(s, kind);
  if (!f) return;
  f.ended = { week: s.arcology.week, how };
  f.log.push({ week: s.arcology.week, text: how });
}

/** Take someone out of the household for good. */
function gone(s: SaveState, p: Person, status: "sold" | "free" | "dead", why: string): void {
  p.status = status;
  p.exit_week = s.arcology.week;
  p.exit_note = why;
  p.assignment = "rest";
  delete p.facility;
  for (const fac of Object.values(s.arcology.facilities)) { fac.workers = fac.workers.filter((w) => w !== p.id); if (fac.manager === p.id) fac.manager = undefined; }
  s.events = s.events.filter((e) => e.person !== p.id);
}

/** Someone the watch hands you, made one of yours. */
function enslave(s: SaveState, c: WatchCase, how: string): Person {
  const p = generatePerson({ seed: `watch:${seedOf(s)}:${s.arcology.week}:${c.who}`, week: s.arcology.week, quality: 0, sex: c.sex === "man" ? "male" : "female" });
  const [fn, ...rest] = c.who.split(" ");
  p.name = fn; if (rest.length) p.surname = rest.join(" ");
  p.origin.acquired_how = how;
  p.origin.acquired_week = s.arcology.week;
  p.economics.price_paid = 0;
  p.bond = { ...p.bond, bond: -25, fear: 35, resentment: 45, hope: 20 };
  p.psyche.relaxation = -3;
  s.people[p.id] = p;
  s.memory[p.id] = newMemory();
  remember(s.memory[p.id], { content: how, week: s.arcology.week, importance: 9, charge: "sharp", core: true });
  refresh(p, s.memory[p.id]);
  return p;
}

/* ── what makes each one ─────────────────────────────────────────────────────────────────────── */

interface Pull { target?: string; name: string; push: number; why: string }

/** Which power wants something from you most, and why. A ruler wants what their nature wants; a
 *  strong one eyes a weak rich neighbour; one who was paid off once comes back for more. */
function powerPull(s: SaveState): Pull | undefined {
  const week = s.arcology.week;
  const mine = Math.max(1, forces(s).total);
  const paid = frontsOf(s).paid;
  let best: Pull | undefined;
  for (const p of powers(s)) {
    const rec = p.rec;
    if (rec.status !== "free" || p.atWar || (rec.known ?? 0) < 15 || rec.governor) continue;
    const ruler = rulerOf(s, p);
    const why: string[] = [];
    let m = 0;
    if (p.attitude < 0) { m += -p.attitude / 80; why.push(`${p.name} doesn't like you`); }
    if (rec.grudge > 0) { m += rec.grudge / 50; if (rec.grudge > 15) why.push("it holds a grudge"); }
    const rich = s.arcology.cash > 80_000 || s.arcology.rep > 4000;
    if (/money|your best slaves|trade through your docks/.test(ruler.wants) && rich) { m += 0.35 + Math.min(0.4, s.arcology.cash / 600_000); why.push(`${ruler.name} wants ${ruler.wants}, and you have it`); }
    if (/to see your laws fail|revenge/.test(ruler.wants)) { m += 0.25; why.push(`${ruler.name} wants ${ruler.wants}`); }
    if (/can't resist a challenge|holds grudges/.test(ruler.vice)) m += 0.15;
    const ratio = p.strength / mine;
    if (ratio > 1.2) { m += Math.min(0.8, (ratio - 1.2) * 0.4); why.push(`they're ${ratio > 2.5 ? "far " : ""}stronger than you and know it`); }
    if (paid[p.id]) { m += 0.3 * paid[p.id]; why.push("you paid them off before, and they remember how easy it was"); }
    const near = p.kind === "neighbour" ? 1.4 : p.kind === "freecity" ? 1 / (1 + p.km / 4000) : 0.6;
    // A new owner gets a season before anyone big comes for them.
    m *= near * (week < 8 ? 0.2 : week < 20 ? 0.55 : 1);
    if (!best || m > best.push) best = { target: p.id, name: p.name, push: m, why: why.join("; ") || `${p.name} has its eye on you` };
  }
  return best;
}

function insurgencyPull(s: SaveState): Pull {
  const u = unrest(s);
  const pop = Math.max(1, s.arcology.population);
  const pov = poverty(s) / pop;
  const harsh = s.menials?.treatment === "harsh" && (s.menials?.owned ?? 0) >= 50;
  const why: string[] = [];
  let m = 0;
  if (u > 35) { m += (u - 35) / 50; why.push("your own slaves are carrying more than they can"); }
  if (s.arcology.public_standing < 0) { m += -s.arcology.public_standing / 8; why.push("the city thinks badly of you"); }
  if (pov > 0.2) { m += (pov - 0.2) * 2; why.push(`${Math.round(pov * 100)}% of the city is poor`); }
  if (harsh) { m += 0.3; why.push("the menials are worked to death"); }
  m -= heldDown(s) * 0.25;
  const r = rng(`${seedOf(s)}:cell-name`);
  return { name: r.pick(["the Daughters of Liberty", "the Unbought", "the Lower Deck Committee", "the Free Hands", "the Open Door"]), push: Math.max(0, m) * (s.arcology.week < 6 ? 0.3 : 1), why: why.join("; ") };
}

function syndicatePull(s: SaveState): Pull {
  const pop = Math.max(1, s.arcology.population);
  const pov = poverty(s) / pop;
  const why: string[] = [];
  let m = 0;
  if (s.arcology.crime > 30) { m += (s.arcology.crime - 30) / 40; why.push(`crime is at ${Math.round(s.arcology.crime)}`); }
  if (pov > 0.25) { m += (pov - 0.25) * 1.5; why.push("the poor have nothing better to do"); }
  if (s.citizens?.border === "open") { m += 0.2; why.push("the border is open"); }
  if (frontsOf(s).watch.temper < -0.3) { m += 0.25; why.push("the watch is soft"); }
  m -= s.arcology.security / 200;
  const r = rng(`${seedOf(s)}:family-name`);
  return { name: r.pick(["the Marr family", "the Dock Brotherhood", "the Okafor crew", "the Night Market men", "the Castellan family"]), push: Math.max(0, m) * (s.arcology.week < 6 ? 0.3 : 1), why: why.join("; ") };
}

/** The woman in the house who hates you most and has found others who do. */
function ringPull(s: SaveState): Pull | undefined {
  const house = owned(s);
  if (house.length < 2) return undefined;
  const held = heldDown(s);
  let best: Pull | undefined;
  for (const p of house) {
    if (p.psyche.state === "broken" || p.bond.resentment < 40) continue;
    const st = obeys(s, p).stance;
    if (!["reluctant", "resists", "fights"].includes(st)) continue;
    const friends = house.filter((o) => o.id !== p.id && o.bond.resentment >= 30 && s.edges.some((e) => e.from === p.id && e.to === o.id && e.warmth > 15));
    const m = p.bond.resentment / 50 + friends.length * 0.4 + p.persona.gregariousness * 0.3 - held * 0.5 - 0.8;
    if (!best || m > best.push) best = { target: p.id, name: p.name, push: m, why: `${first(p)} hates you${friends.length ? `, and ${friends.map(first).slice(0, 2).join(" and ")} ${friends.length > 1 ? "feel" : "feels"} the same` : ""}` };
  }
  return best;
}

/* ── the week ───────────────────────────────────────────────────────────────────────────────── */

const OPEN_AT: Record<FrontKind, number> = { power: 0.55, insurgency: 0.5, syndicate: 0.5, ringleader: 0.35 };

/** Weekly. Opens fronts where the causes are, moves every clock, and sets off whatever stage has
 *  come due, one event a week at most so a bad week is still a week you can play. */
export function tickFronts(s: SaveState): string[] {
  const fs = frontsOf(s);
  const week = s.arcology.week;
  const lines: string[] = [];
  const pulls: Record<FrontKind, Pull | undefined> = {
    power: powerPull(s), insurgency: insurgencyPull(s), syndicate: syndicatePull(s), ringleader: ringPull(s),
  };
  for (const kind of Object.keys(pulls) as FrontKind[]) {
    const pull = pulls[kind];
    let f = frontOf(s, kind);
    // A front about someone who's gone, or a power you're now at war with or own, is over.
    if (f && kind === "ringleader" && !owned(s).some((p) => p.id === f!.target)) { end(s, kind, `${f.name} is no longer in the house.`); f = undefined; }
    if (f && kind === "power") { const p = powerById(s, f.target ?? ""); if (!p || p.atWar || p.rec.status !== "free") { end(s, kind, p?.atWar ? `at war with ${f.name}` : `${f.name} is no longer a threat`); f = undefined; } }
    if (!f) {
      // Ended fronts rest a while before the same thing can open again.
      const last = fs.list.filter((x) => x.kind === kind && x.ended).sort((a, b) => b.ended!.week - a.ended!.week)[0];
      if (last && week - last.ended!.week < 6) continue;
      if (pull && pull.push >= OPEN_AT[kind]) {
        fs.list.push({ id: `${kind}-${week}`, kind, target: pull.target, name: pull.name, clock: Math.min(1, pull.push), stage: 0, opened: week, quiet: 0, why: pull.why, marks: {}, log: [{ week, text: pull.why }] });
      }
      continue;
    }
    // The pull follows its own target: a different power or woman pulling harder doesn't move this one.
    const here = pull && (!f.target || pull.target === f.target) ? pull.push : 0;
    if (pull && here) f.why = pull.why;
    f.quiet = here < 0.15 ? f.quiet + 1 : 0;
    f.clock = clamp(f.clock + here * RATE - (here < 0.15 ? 0.5 : 0), 0, 6.5);
    // A power working against you is also a power that likes you less.
    if (kind === "power" && f.target && here) { const p = powerById(s, f.target); if (p) { p.rec.grudge = clamp(p.rec.grudge + here * 0.6, 0, 100); shift(s, p.id, -here * 0.5); } }
    if (f.clock <= 0 && f.quiet >= 3) {
      end(s, kind, "it went quiet");
      if (s.story?.presets && f.stage >= 1) lines.push(LAPSE[kind](f));
    }
  }
  fs.list = fs.list.filter((f) => !f.ended || week - f.ended.week < 52);

  // Clocks still track the causes. Only the optional deck converts them to a fixed plot.
  if (!s.story?.presets) return tickWatch(s);

  // Stages. Signs are free; one move, blow or crisis reaches your desk a week, the most urgent first.
  let fired = false;
  for (const f of openFronts(s).sort((a, b) => b.clock - a.clock)) {
    // Through the crisis and still standing: it regroups, and comes again if the cause is still there.
    if (f.stage >= 4 && !s.events.some((e) => e.kind.startsWith(`front_${f.kind}`))) {
      f.stage = 2; f.clock = Math.min(f.clock, 3.2);
      f.log.push({ week, text: `${f.name} is still there, and regrouping` });
      continue;
    }
    if (f.stage >= 4 || f.clock < STAGES[f.stage]) continue;
    if (f.stage === 0) { f.stage = 1; const l = SIGN[f.kind](s, f); f.log.push({ week, text: l }); lines.push(l); continue; }
    if (fired) continue;
    if (s.events.some((e) => e.kind.startsWith(`front_${f.kind}`))) continue;
    if (f.kind === "power" && f.stage === 3) {
      // The crisis is the war itself, and engine/war runs it from here.
      f.stage = 4;
      const l = startWarLine(s, f.target!, "them");
      lines.push(`${f.name} has run out of patience. ${l}`);
      end(s, "power", "it came to war");
      fired = true;
      continue;
    }
    const id = `front_${f.kind}_${f.stage + 1}`;
    const person = f.kind === "ringleader" ? s.people[f.target ?? ""] : f.kind === "insurgency" && f.stage === 1 ? courier(s) : f.kind === "syndicate" && f.stage === 3 ? errand(s) : f.kind === "power" && f.stage === 2 && demandOf(s, f).slave ? s.people[demandOf(s, f).slave!] : undefined;
    // Set the blow down first, so the event is about what actually happened.
    if (f.kind === "insurgency" && f.stage === 2) strikeLands(s, f);
    if (f.kind === "ringleader" && f.stage === 2) nightOutcome(s, f);
    const ev = fireEvent(s, id, person ? { person } : {});
    if (ev) { f.stage++; fired = true; ev.cause = f.why; }
  }

  lines.push(...tickWatch(s));
  return lines;
}

const SIGN: Record<FrontKind, (s: SaveState, f: Front) => string> = {
  power: (s, f) => {
    const p = powerById(s, f.target ?? "");
    return p?.kind === "region"
      ? `${f.name}'s state television has started running pieces about you: your slaves, your money, and what a man like you might do to his neighbours.`
      : `${f.name}'s patrol boats have started shadowing your freighters out past the breakwater, close enough to read the hull numbers.`;
  },
  insurgency: (_s, f) => `Someone has been painting a sign on the walls of the service corridors under the residential decks, an open hand with a broken chain drawn across it, and it's ${f.name}'s mark, which the people down there seem to know a good deal better than you do. The cleaners paint over it every time, and every time it's back again a couple of nights later, as though whoever's doing it rather enjoys the work.`,
  syndicate: (_s, f) => `The shopkeepers on the commercial deck have started paying someone every Friday, and none of them will tell you who, though the man who comes round to collect it is happy enough to call it ${f.name}'s money where anyone can hear him.`,
  ringleader: (s, f) => {
    const p = s.people[f.target ?? ""];
    const pal = p && owned(s).find((o) => o.id !== p.id && s.edges.some((e) => e.from === p.id && e.to === o.id && e.warmth > 15));
    return p ? `${first(p)}${pal ? ` and ${first(pal)}` : ""} go quiet whenever one of the staff walks into the dormitory, and start talking again when they leave.` : `Something is being planned in the dormitory.`;
  },
};

const LAPSE: Record<FrontKind, (f: Front) => string> = {
  power: (f) => `${f.name}'s boats have stopped following your freighters.`,
  insurgency: (f) => `Nobody has painted ${f.name}'s hand on a wall for a month.`,
  syndicate: (f) => `${f.name}'s collector hasn't been seen on the commercial deck for weeks.`,
  ringleader: (f) => `Whatever ${f.name} was planning, she's let it go.`,
};

/* ── the power ──────────────────────────────────────────────────────────────────────────────── */

function demandOf(s: SaveState, f: Front): { text: string; cash?: number; slave?: string } {
  const p = powerById(s, f.target ?? "");
  const ruler = p ? rulerOf(s, p) : undefined;
  if (f.marks.demand_text) return { text: String(f.marks.demand_text), cash: Number(f.marks.demand_cash ?? 0) || undefined, slave: f.marks.demand_slave ? String(f.marks.demand_slave) : undefined };
  const best = owned(s).sort((a, b) => valuePerson(s, b) - valuePerson(s, a))[0];
  const cash = Math.round(Math.max(20_000, Math.min(s.arcology.cash * 0.3, 400_000), (p?.strength ?? 60) * 250) / 1000) * 1000;
  const d = ruler && /your best slaves/.test(ruler.wants) && best
    ? { text: `${best.name}, delivered to ${p!.name}`, slave: best.id }
    : { text: `${money(cash)}`, cash };
  f.marks.demand_text = d.text; if ("cash" in d && d.cash) f.marks.demand_cash = d.cash; if ("slave" in d && d.slave) f.marks.demand_slave = d.slave;
  return d;
}

const theirs = (s: SaveState, f: Front) => powerById(s, f.target ?? "");
const pf = (s: SaveState) => standIn(s, "power");

const POWER_STAGES: EventDef[] = [
  {
    id: "front_power_2", severity: "major", endogenous: false, candidates: () => [], weight: () => 0,
    seed: (s) => {
      const f = pf(s); const p = theirs(s, f); const ruler = p ? rulerOf(s, p) : undefined;
      return `A ${f.name} patrol boat stopped one of your freighters nine miles out, put men aboard, held the crew on deck for six hours and let the ship go with a third of its cargo missing. ${ruler ? `${ruler.name}, ${ruler.title} ${f.name}, calls it a customs inspection.` : "They call it a customs inspection."} Your harbourmaster says it's the first time, and it won't be the last.`;
    },
    options: [
      { id: "protest", label: "Lodge a protest and let it go", note: "they'll take it as weakness",
        resolve: (s) => { const f = pf(s); bump(s, "power", 0.6); mark(f, s, "probe", "protest", "you protested and let it go"); rep(s, -120); return `Your office sends a letter, and ${f.name} replies very politely that it will look into the matter, and two weeks later another one of your freighters is stopped in the same water by the same kind of boat, which tells you about how far the looking went (−120 reputation).`; } },
      { id: "seize", label: "Seize one of their ships in your waters",
        resolve: (s) => {
          const f = pf(s); const p = theirs(s, f);
          const strong = p ? forces(s).total >= p.strength * 0.8 : false;
          if (p) { shift(s, p.id, -8); p.rec.grudge = clamp(p.rec.grudge + 8, 0, 100); }
          rep(s, 200);
          bump(s, "power", strong ? -1.2 : 0.8);
          mark(f, s, "probe", "seized", strong ? "you seized one of their ships, and they backed off" : "you seized one of their ships, and they took it as a challenge");
          return strong
            ? `Your security boards a ${f.name} trawler in your own waters and tows it into your docks, and its crew is sent home on a ferry with nothing but what they're wearing. ${f.name} complains very loudly about it, but its patrol boats stay on their own side of the line afterwards, which is the part that matters (+200 reputation).`
            : `Your security boards a ${f.name} trawler and tows it in, and ${f.name}'s answer is three more patrol boats on the line by morning and a long statement about piracy. You've told them you'll fight, which was the point, but they've looked at what you'd be fighting with and they plainly don't believe you can (+200 reputation).`;
        } },
      { id: "fortify", label: "Put guns on the freighters and patrols on the lanes",
        note: "costs money every week of it",
        resolve: (s) => { const f = pf(s); const p = theirs(s, f); const cost = 8000 + (p?.strength ?? 60) * 60; s.arcology.cash -= cost; sec(s, 4); bump(s, "power", -1.5); mark(f, s, "probe", "fortified", "you armed the freighters"); return `You put armed crews on every freighter and two patrol boats out on the shipping lane, and it costs you ${money(cost)}, but the next ${f.name} boat that comes alongside finds a rail full of men with rifles looking down at it, and it thinks better of things and turns away.`; } },
      { id: "talk", label: "Call their ruler and settle it",
        resolve: (s) => {
          const f = pf(s); const p = theirs(s, f); const ruler = p ? rulerOf(s, p) : undefined;
          const odds = clamp(0.25 + sk(s, "charisma") / 150 + (p ? (p.attitude + 30) / 200 : 0), 0.05, 0.9);
          const ok = rng(`${seedOf(s)}:probe-talk:${s.arcology.week}`).chance(odds);
          if (ok) { if (p) shift(s, p.id, 15); bump(s, "power", -2); mark(f, s, "probe", "talked", "you talked them down"); return `You get ${ruler?.name ?? "their ruler"} on a secure line and the two of you talk for an hour${ruler?.manner ? `, and they're ${ruler.manner} the whole way through` : ""}, and by the end of it the cargo is coming back and the inspection has become "a misunderstanding", though you both know perfectly well it wasn't one.`; }
          bump(s, "power", 0.5); rep(s, -80); mark(f, s, "probe", "talked_failed", "you tried to talk and were laughed at");
          return `You get ${ruler?.name ?? "their ruler"} on the line, and they let you talk for as long as you like, and ask after your health, and then tell you the inspections will continue for everyone's safety, and it turns out afterwards that someone on their side was recording the whole conversation for anyone who'd like to hear it (−80 reputation).`;
        } },
    ],
  },
  {
    id: "front_power_3", severity: "major", endogenous: false, candidates: () => [], weight: () => 0,
    seed: (s) => {
      const f = pf(s); const p = theirs(s, f); const ruler = p ? rulerOf(s, p) : undefined; const d = demandOf(s, f);
      const before = f.marks.probe === "seized" ? " Your seizing their trawler is in the first paragraph." : f.marks.probe === "protest" ? " It mentions your letter of protest, and says it was noted." : "";
      return `An envoy from ${f.name} came up in your private lift this morning and wouldn't sit down. He handed your steward a letter from ${ruler?.name ?? "his ruler"}: ${f.name} wants ${d.text} by the end of the month, or it will come and take it.${before} A copy has already gone to the other arcologies, so everyone knows what you've been asked for.`;
    },
    options: [
      { id: "pay", label: "Give them what they ask", note: "they'll go away, for now",
        resolve: (s, _e, sl) => {
          const f = pf(s); const p = theirs(s, f); const d = demandOf(s, f); const fs = frontsOf(s);
          if (d.slave && sl) { gone(s, sl, "sold", `handed over to ${f.name}`); startRumor(s, `the owner gave ${sl.name} to ${f.name} because they asked`, { about: sl.id, salience: 9 }); for (const o of owned(s)) { o.bond.hope = clamp(o.bond.hope - 8, 0, 100); applyTreatment(o, { kind: "cruelty", size: 2, why: `the owner handed ${sl.name} over to ${f.name}` }, s.arcology.week); } }
          else s.arcology.cash -= d.cash ?? 0;
          if (p) { shift(s, p.id, 25); p.rec.grudge = 0; }
          fs.paid[f.target!] = (fs.paid[f.target!] ?? 0) + 1;
          rep(s, -400); std(s, -1);
          end(s, "power", "you paid them");
          return d.slave && sl
            ? `${sl.name} is taken down to the docks on Friday with a bag of her things and put on a ${f.name} boat, and she looks back once on the way up the gangway, while the other girls watch the whole thing from the windows and draw their own conclusions about what any of them is worth to you (−400 reputation).`
            : `You pay, and ${f.name}'s ruler sends you a very gracious note to say thank you, but the other arcologies read the letter too, and now they've learned exactly what you do when somebody pushes you hard enough (−${money(d.cash ?? 0)}, −400 reputation).`;
        } },
      { id: "bargain", label: "Bargain it down",
        resolve: (s) => {
          const f = pf(s); const d = demandOf(s, f); const p = theirs(s, f);
          const odds = clamp(0.2 + (sk(s, "trading") + sk(s, "charisma")) / 220, 0.05, 0.85);
          if (rng(`${seedOf(s)}:bargain:${s.arcology.week}`).chance(odds)) {
            const half = Math.round((d.cash ?? 30_000) / 2000) * 1000;
            s.arcology.cash -= half; if (p) shift(s, p.id, 12); frontsOf(s).paid[f.target!] = (frontsOf(s).paid[f.target!] ?? 0) + 0.5; rep(s, -150);
            end(s, "power", "you bargained them down");
            return `It takes three meetings and a good deal of brandy, but you get it down to ${money(half)}${d.slave ? " in place of the girl" : ""}, along with an agreement that in public everyone will call it a trade settlement and nobody will use the other word (−${money(half)}, −150 reputation).`;
          }
          bump(s, "power", 0.8); rep(s, -100);
          return `Their envoy listens to your offer all the way through, and then folds it in half and puts it in his pocket and tells you, "I'll tell them you said no," as though that settles it, which from where he's standing it probably does (−100 reputation).`;
        } },
      { id: "refuse", label: "Refuse, and publish the letter with your answer on it",
        resolve: (s) => { const f = pf(s); const p = theirs(s, f); f.clock = Math.max(f.clock, 5.6); if (p) p.rec.grudge = clamp(p.rec.grudge + 15, 0, 100); rep(s, 300); mark(f, s, "ultimatum", "refused", "you refused and published it"); return `You write your answer across the bottom of their letter in two words and send it to every arcology that got a copy, and half the Free Cities has a good laugh about it, though ${f.name} very noticeably isn't one of the ones laughing (+300 reputation).`; } },
      { id: "allies", label: "Call on your allies",
        resolve: (s) => {
          const f = pf(s); const p = theirs(s, f);
          const friends = powers(s).filter((x) => x.rec.status === "allied" || x.rec.status === "vassal");
          const weight = friends.reduce((n, x) => n + x.strength, 0);
          if (p && weight >= p.strength * 0.5) { bump(s, "power", -3.5); mark(f, s, "ultimatum", "allies", "your allies stood with you"); return `${friends.map((x) => x.name).slice(0, 3).join(", ")} ${friends.length > 1 ? "say" : "says"} publicly that an attack on you is an attack on ${friends.length > 1 ? "them" : "it"}, and ${f.name}, which can count ships as well as anyone, lets the deadline come and go without saying another word about it.`; }
          bump(s, "power", 0.8);
          return friends.length ? `You call your allies one after another and every one of them expresses a great deal of concern, but when it comes down to it nobody sends a ship.` : `You go down your list of friends and find there's nobody on it with a navy, and ${f.name} knows that as well as you do, and so does everyone else who read the letter.`;
        } },
      { id: "strike", label: "Strike first", note: "war, on your terms",
        resolve: (s) => { const f = pf(s); const id = f.target!; end(s, "power", "you struck first"); return `You don't wait for the end of the month. ${startWarLine(s, id, "you")}`; } },
    ],
  },
];

/* ── the insurgency ─────────────────────────────────────────────────────────────────────────── */

const insf = (s: SaveState) => standIn(s, "insurgency");

/** The one of yours they'd use to carry messages: the angriest, with somewhere to go. */
function courier(s: SaveState): Person | undefined {
  return owned(s).filter((p) => p.bond.resentment >= 25 && p.psyche.state !== "broken").sort((a, b) => b.bond.resentment - a.bond.resentment)[0];
}

function strikeLands(s: SaveState, f: Front): void {
  const r = rng(`${seedOf(s)}:strike:${s.arcology.week}`);
  const kind = r.pick(["bomb", "pens", "power", "guard"]);
  f.marks.strike = kind;
  if (kind === "bomb") { prosper(s, -6); s.arcology.cash -= 9000; }
  if (kind === "pens") { s.arcology.cash -= 6000; std(s, -1); }
  if (kind === "power") { prosper(s, -4); s.arcology.cash -= 5000; }
  if (kind === "guard") { sec(s, -6); }
  startRumor(s, `${f.name} hit the arcology`, { salience: 8 });
}

const INSURGENCY_STAGES: EventDef[] = [
  {
    id: "front_insurgency_2", severity: "notable", endogenous: true, candidates: () => [], weight: () => 0,
    seed: (s, c) => {
      const f = insf(s);
      return c.person
        ? `Your guards stopped ${c.person.name} in the laundry with a folded note in her shoe. It's a list of the guard rotations on the slave decks, in handwriting nobody recognises, with ${f.name}'s open hand drawn at the bottom. She says a woman in the market paid her to carry it and she doesn't know who to.`
        : `Your guards stopped a dock worker at the freight lift with a folded note in his boot. It's a list of the guard rotations on the slave decks, with ${f.name}'s open hand drawn at the bottom. He says he was paid to carry it and doesn't know who to.`;
    },
    options: [
      { id: "break", label: "Have it beaten out of them",
        resolve: (s, _e, p) => {
          const f = insf(s); const good = sk(s, "intimidation") >= 30 || sk(s, "insight") >= 30;
          if (p) { applyTreatment(p, { kind: "coercion", size: 7, why: "beaten for the names" }, s.arcology.week); p.bond.fear = clamp(p.bond.fear + 15, 0, 100); shove(p.psyche, -1.5, { hard: true }); }
          bump(s, "insurgency", good ? -2 : -0.5); temper(s, 0.1);
          mark(f, s, "courier", "broke", good ? "you got two names out of the courier" : "you beat the courier and got nothing worth having");
          return good ? `It takes most of the night, but by the morning you have two names and the number of a room on the lower residential deck, and your guards go in at six and come out again with a printing press and a woman who won't stop screaming however often they tell her to.` : `It takes most of the night, and all that comes out of it in the end is a description of a woman in a grey coat, which would fit about half the women in the market on any given day.`;
        } },
      { id: "turn", label: "Make them carry your messages back",
        resolve: (s, _e, p) => {
          const f = insf(s);
          const holds = p ? (read(p, s.memory[p.id]).trust > 15 || p.bond.fear > 55) : sk(s, "insight") >= 25;
          if (holds) { bump(s, "insurgency", -2.5); mark(f, s, "informant", p?.id ?? "worker", "you turned the courier"); if (p) applyTreatment(p, { kind: "recognition", size: 3, why: "trusted with something that matters" }, s.arcology.week); return `${p ? first(p) : "He"} goes back to the market with the note as though nothing had happened, and from then on everything ${f.name} tells ${p ? "her" : "him"} comes straight up to your office before it goes anywhere else.`; }
          bump(s, "insurgency", 1); mark(f, s, "informant", "warned", "the courier warned them");
          return `${p ? first(p) : "He"} goes back with the note and warns them the moment there's nobody watching, so the woman in the grey coat is never seen in the market again, and the next note goes some other way you haven't thought of.`;
        } },
      { id: "example", label: "Flog them in front of the slave decks",
        resolve: (s, _e, p) => {
          const f = insf(s);
          if (p) { applyTreatment(p, { kind: "coercion", size: 8, why: "flogged in front of the slave decks" }, s.arcology.week); shove(p.psyche, -2, { hard: true }); }
          for (const o of owned(s)) if (o.id !== p?.id) { o.bond.fear = clamp(o.bond.fear + 5, 0, 100); o.bond.resentment = clamp(o.bond.resentment + 3, 0, 100); }
          bump(s, "insurgency", -1); temper(s, 0.15); mark(f, s, "courier", "flogged");
          return `${p ? first(p) : "He"} is tied to the rail at the end of the slave deck and flogged while every slave on the floor is made to stand and watch, and for a good while afterwards nobody is willing to carry a note for ${f.name}, though nobody who was there forgets it either, and some of them remember it with more hate than fear.`;
        } },
      { id: "follow", label: "Let them go, and have them followed",
        resolve: (s) => {
          const f = insf(s); const good = sk(s, "insight") >= 25 || sk(s, "hacking") >= 30;
          bump(s, "insurgency", good ? -3 : 0.5); mark(f, s, "courier", good ? "followed" : "lost");
          return good ? `The note goes where it was meant to, which turns out to be a back room over a noodle stall on the lower deck, and your people sit on that room for four days and photograph everyone who goes in or out, and then you take the whole lot of them on the same night.` : `The note goes where it was meant to, presumably, but your people lose the courier in the crowd at the night market and never find out where that was.`;
        } },
    ],
  },
  {
    id: "front_insurgency_3", severity: "major", endogenous: false, candidates: () => [], weight: () => 0,
    seed: (s) => {
      const f = insf(s); const k = f.marks.strike;
      const what = k === "bomb" ? `A bomb went off in a delivery cart outside the shops on the commercial deck at the lunch hour, and four people are dead and every shopfront along that stretch is lying on the floor in pieces (−¤9,000 and prosperity).`
        : k === "pens" ? `Someone cut the locks on the holding pens behind the slave market in the night, and eleven slaves who were waiting to be sold are gone, and the traders have decided it's your money they want back (−¤6,000).`
        : k === "power" ? `Someone got into the substation under the residential decks and cut it, and six floors were dark for two days in the worst of the heat, with no air moving and nobody very happy about whose city they were sweating in (−¤5,000 and prosperity).`
        : `One of your guards was found in a service stairwell with his throat cut and his rifle gone, and ${f.name}'s open hand painted on the wall above him, so there's no mystery at all about who did it.`;
      return `${what} ${f.name} has put out a statement saying it was them, and promising that it won't be the last time either.${f.marks.informant && f.marks.informant !== "warned" ? " Your informant had warned you that something was coming, but not what, which is a good deal less use than it sounded at the time." : ""}`;
    },
    options: [
      { id: "sweep", label: "Send the watch through the lower decks", note: "door by door",
        resolve: (s) => { s.arcology.cash -= 6000; crime(s, -10); std(s, -2); temper(s, 0.25); bump(s, "insurgency", -3); startRumor(s, "the watch went door to door on the lower decks", { salience: 8 }); return `The watch goes through the lower decks door by door for three days, kicking in four hundred doors and arresting ninety people, some of whom presumably had something to do with it, and the lower decks are very quiet afterwards, the way a place goes quiet when it's afraid of you (−¤6,000).`; } },
      { id: "hunt", label: "Hire men to hunt them down", note: "costs ¤15,000",
        resolve: (s) => { s.arcology.cash -= 15_000; const good = control(s) > 1 || s.arcology.security > 45; bump(s, "insurgency", good ? -3.5 : -2); return good ? `The men you hire are quiet and very good at what they do, and within a fortnight three of ${insf(s).name}'s leaders are dead in their beds and a fourth is sitting in your cellblock wondering how they found him.` : `The men you hire kill two people who may have been involved and one who certainly wasn't, which slows them down a little, if not quite as much as you were paying for.`; } },
      { id: "concede", label: "Give the lower decks something", note: "cheaper rents and a clinic",
        resolve: (s) => { s.arcology.cash -= 8000; std(s, 2); rep(s, -200); bump(s, "insurgency", -2.5); return `You announce rent relief on the lower decks and a free clinic, and the people who were angry are a little less angry than they were, but the other owners call it weakness and are happy to say so to anyone who'll listen (−¤8,000, −200 reputation).`; } },
      { id: "hang", label: "Hang the suspects on the concourse",
        resolve: (s) => { std(s, -3); temper(s, 0.3); bump(s, "insurgency", -2); for (const o of owned(s)) o.bond.fear = clamp(o.bond.fear + 4, 0, 100); startRumor(s, "the owner hanged six people on the concourse", { salience: 9 }); return `Six people the watch picked up are hanged from the concourse balcony at noon and left there until evening, and whether or not they actually did it doesn't matter very much any more, because the whole city has seen them, and the whole city goes very quiet.`; } },
    ],
  },
  {
    id: "front_insurgency_4", severity: "major", endogenous: false, candidates: () => [], weight: () => 0,
    seed: (s) => { const f = insf(s); return `The lower decks have risen, and several hundred citizens and slaves from the market pens have barricaded the residential levels below the concourse with furniture and burning cars, with ${f.name}'s hand painted across the barricades and two of your guards held somewhere behind them. Your security chief has the lifts held for now and wants to know what you want done about it.`; },
    options: [
      { id: "storm", label: "Storm the barricades",
        resolve: (s) => {
          const strong = control(s) + (s.arcology.defenses?.drones ?? 0) * 0.3 + (s.arcology.mercenaries.hired ? 0.5 : 0);
          end(s, "insurgency", "the rising was put down");
          if (strong >= 1.2) { std(s, -3); temper(s, 0.3); prosper(s, -6); return `Your guards go in at dawn with the drones overhead, and by noon the barricades are down and the dead are being counted in the dozens, and the lower decks are yours again, which nobody living down there is going to forget in a hurry.`; }
          prosper(s, -15); std(s, -4); sec(s, -15);
          const run = owned(s).filter((p) => read(p, s.memory[p.id]).flight_risk > 0.3).slice(0, 2);
          for (const p of run) gone(s, p, "free", "escaped in the rising");
          return `Your guards go in and are pushed back twice before the barricades finally break, and the whole thing takes four days and leaves whole floors burnt out${run.length ? `, and somewhere in the confusion ${run.map(first).join(" and ")} got out of the house and haven't been found since` : ""}.`;
        } },
      { id: "amnesty", label: "Offer an amnesty, and talk",
        resolve: (s) => { end(s, "insurgency", "you made terms with the rising"); std(s, 3); rep(s, -600); for (const o of owned(s)) o.bond.hope = clamp(o.bond.hope + 8, 0, 100); return `You go down to the barricade yourself with a microphone and offer an amnesty and a hearing, and it takes a day of shouting back and forth, but they come out, and you keep your word, mostly. Every owner in the Free Cities thinks you've gone soft, and every slave in your house has heard all about it by evening and is thinking about what it means (−600 reputation).`; } },
      { id: "seal", label: "Seal the lower decks and let them burn",
        resolve: (s) => { end(s, "insurgency", "you let the lower decks burn"); prosper(s, -25); std(s, -5); s.arcology.population = Math.max(0, Math.round(s.arcology.population * 0.9)); return `You have the lifts and the stairwells welded shut and the air and water cut off, and it's over inside a week, though nobody ever does count the dead, and when the doors are cut open again a tenth of your city simply isn't there any more.`; } },
    ],
  },
];

/* ── the syndicate ──────────────────────────────────────────────────────────────────────────── */

const synf = (s: SaveState) => standIn(s, "syndicate");

/** The one of yours who's out in the city most, sent on errands. */
function errand(s: SaveState): Person | undefined {
  return owned(s).filter((p) => p.facility !== "cellblock").sort((a, b) => valuePerson(s, b) - valuePerson(s, a))[0];
}

/** Weekly cut, while you're taking their money. */
export function syndicateCut(s: SaveState): number {
  const f = frontOf(s, "syndicate");
  return f && f.marks.cut ? Number(f.marks.cut) : 0;
}

const SYNDICATE_STAGES: EventDef[] = [
  {
    id: "front_syndicate_2", severity: "notable", endogenous: false, candidates: () => [], weight: () => 0,
    seed: (s) => { const f = synf(s); const cut = Math.round((1500 + s.arcology.crime * 60) / 100) * 100; f.marks.offer = cut; return `A man in a good suit sat in your outer office for two hours until your steward gave up and let him in, and it turns out he speaks for ${f.name}, and he's offering you ${money(cut)} a week in cash if the watch stays off the docks between midnight and four, which he's careful to say isn't really a question.`; },
    options: [
      { id: "take", label: "Take the money", note: "a cut every week, and crime with it",
        resolve: (s) => { const f = synf(s); mark(f, s, "cut", Number(f.marks.offer ?? 2000), "you took their money"); bump(s, "syndicate", -1); crime(s, 4); return `You take the envelope, and the docks go dark between midnight and four, and the envelope comes every Friday after that, and so, now and then, do the bodies in the harbour.`; } },
      { id: "refuse", label: "Show him out",
        resolve: (s) => { const f = synf(s); bump(s, "syndicate", 0.5); mark(f, s, "offer_answer", "refused"); return `You tell him no and your steward shows him out, and on the way to the lift he mentions to your steward, quite pleasantly, that ${f.name} is very patient.`; } },
      { id: "arrest", label: "Have him arrested on the spot",
        resolve: (s) => { const f = synf(s); bump(s, "syndicate", -1.2); temper(s, 0.1); mark(f, s, "offer_answer", "arrested"); return `Your guards take him in your outer office in front of three other visitors, and he's out again within the week because someone pays his fine and a judge's mortgage, but ${f.name} has been told what you think of its offer.`; } },
      { id: "vanish", label: "Have him disappear",
        resolve: (s) => { const f = synf(s); const hard = sk(s, "intimidation") >= 30; bump(s, "syndicate", hard ? -2 : -0.5); temper(s, 0.2); rep(s, 100); mark(f, s, "offer_answer", "killed"); return hard ? `His suit turns up on a hook at the fish market a week later with nothing in it, and after that ${f.name} stops sending men in suits up to your office.` : `He disappears, as you asked, but ${f.name} simply sends another one, and this one brings friends with him.`; } },
    ],
  },
  {
    id: "front_syndicate_3", severity: "notable", endogenous: false, candidates: () => [], weight: () => 0,
    seed: (s) => { const f = synf(s); return `A sergeant of the watch was caught taking an envelope from ${f.name}'s collector behind the fish market, and when your security chief went through his phone there were eleven other names in it, every one of them one of your guards.${f.marks.cut ? " Your own envelope still comes every Friday, of course, so they know perfectly well you're in no position to complain." : ""}`; },
    options: [
      { id: "purge", label: "Throw all twelve out", note: "the watch will be short for weeks",
        resolve: (s) => { sec(s, -10); s.arcology.cash -= 5000; bump(s, "syndicate", -2); temper(s, -0.1); return `All twelve are stripped of their badges in the barracks yard in front of the rest and put on a boat, and the watch is short-handed for a month while it costs you ${money(5000)} to hire replacements, who turn out to be worse (−${money(5000)}).`; } },
      { id: "double", label: "Leave them in place and feed them lies",
        resolve: (s) => { const good = sk(s, "insight") >= 30; bump(s, "syndicate", good ? -3 : -0.5); return good ? `You leave all twelve in place and tell them, one at a time, things that aren't true, and three weeks later ${synf(s).name} send a crew to rob a warehouse that turns out to be full of your guards waiting for them.` : `You leave them in place and feed them lies, but they work out what you're doing a good deal faster than you'd hoped, and after that the lies stop being any use at all.`; } },
      { id: "hang", label: "Hang the sergeant in the barracks yard",
        resolve: (s) => { sec(s, 5); temper(s, 0.3); bump(s, "syndicate", -1.5); std(s, -1); return `The sergeant is hanged in the barracks yard at roll call with the other eleven made to stand in the front row and watch, and for quite a while after that nobody in the watch will take an envelope from anyone.`; } },
      { id: "cut", label: "Take a share of what they're paying the guards",
        resolve: (s) => { const f = synf(s); mark(f, s, "cut", Number(f.marks.cut ?? 0) + 1500, "you took a share of the guards' bribes"); crime(s, 6); temper(s, -0.3); return `You call ${f.name}'s collector in and explain that from now on your share comes off the top, and he laughs and agrees, because your watch belongs to them now and they're happy enough to pay you rent on it.`; } },
    ],
  },
  {
    id: "front_syndicate_4", severity: "major", endogenous: false, candidates: () => [], weight: () => 0,
    seed: (s, c) => {
      const f = synf(s); const ransom = Math.round((c.person ? valuePerson(s, c.person) * 0.6 : 30_000) / 1000) * 1000; f.marks.ransom = ransom;
      return c.person
        ? `${c.person.name} didn't come back from the market on Tuesday, and an hour later a boy brought a phone to the front desk, and the man on it says ${f.name} has her and she's fine for now, and the price is ${money(ransom)} by Thursday. He put her on to say so herself, and she did, crying the whole way through it.`
        : `${f.name} burned the club on the commercial deck to the ground on Tuesday night with the doors chained shut, and the man on the phone says the next one will be your penthouse unless you pay ${money(ransom)} and give them the docks.`;
    },
    options: [
      { id: "pay", label: "Pay them",
        resolve: (s, _e, p) => { const f = synf(s); s.arcology.cash -= Number(f.marks.ransom ?? 30_000); bump(s, "syndicate", -1.5); if (p) { applyTreatment(p, { kind: "kindness", size: 4, why: "the owner paid to get her back" }, s.arcology.week); p.bond.fear = clamp(p.bond.fear + 10, 0, 100); shove(p.psyche, -2, { hard: true }); } return `You pay, ${p ? `and ${first(p)} is left on the steps of the clinic on Thursday night with a bag over her head, alive, though she won't say what they did to her while they had her,` : "and the fires stop,"} and ${f.name} has learned exactly what you're worth to them (−${money(Number(f.marks.ransom ?? 0))}).`; } },
      { id: "raid", label: "Send the watch into their warehouses",
        resolve: (s, _e, p) => {
          const f = synf(s); const win = control(s) + s.arcology.security / 100 + (frontsOf(s).watch.temper > 0.3 ? 0.3 : 0) >= 1.3;
          if (win) { end(s, "syndicate", "you broke them"); crime(s, -20); temper(s, 0.2); rep(s, 300); if (p) applyTreatment(p, { kind: "recognition", size: 5, why: "the owner sent the guards in to get her back" }, s.arcology.week); return `The watch goes into the fish-market warehouses at three in the morning${p ? `, and they find ${first(p)} in a back room, bruised and alive,` : ""} and by dawn ${f.name} is nothing but a list of names with half of them dead, and crime in the city falls off a cliff (+300 reputation).`; }
          if (p) gone(s, p, "dead", `killed by ${f.name} when the watch raided them`);
          std(s, -2); sec(s, -10); bump(s, "syndicate", 0.5);
          return `The watch goes in and it all goes wrong, ${p ? `and they find ${first(p)} too late, in the harbour,` : "and three guards die in the fire,"} and when the smoke clears ${f.name} is still there and still doing business.`;
        } },
      { id: "docks", label: "Give them the docks",
        resolve: (s, _e, p) => { const f = synf(s); end(s, "syndicate", "you gave them the docks"); crime(s, 15); prosper(s, -5); mark(f, s, "cut", Number(f.marks.cut ?? 0) + 2500); if (p) p.bond.fear = clamp(p.bond.fear + 8, 0, 100); return `You give them the docks, the night shift and the customs desk and the harbourmaster along with them${p ? `, and ${first(p)} is home by evening` : ""}, and ${f.name} runs half your city now and pays you handsomely for the privilege.`; } },
      { id: "abandon", label: "Let them keep her",
        resolve: (s, _e, p) => { bump(s, "syndicate", 1); if (p) { gone(s, p, "sold", `taken by ${f_name(s)} and never ransomed`); for (const o of owned(s)) { o.bond.hope = clamp(o.bond.hope - 10, 0, 100); applyTreatment(o, { kind: "cruelty", size: 3, why: `the owner left ${p.name} with the men who took her` }, s.arcology.week); } } return p ? `You don't pay, and ${first(p)} is never seen again, and the girls who share her room know perfectly well that you didn't pay and what that means about each of them.` : `You don't pay, and another club burns the next week, and a warehouse on the docks goes the same way the week after that.`; } },
    ],
  },
];
const f_name = (s: SaveState) => synf(s).name;

/* ── the ringleader ─────────────────────────────────────────────────────────────────────────── */

const ringf = (s: SaveState) => standIn(s, "ringleader");
const friendsOf = (s: SaveState, p: Person) => owned(s).filter((o) => o.id !== p.id && o.bond.resentment >= 25 && s.edges.some((e) => e.from === p.id && e.to === o.id && e.warmth > 15));

function nightOutcome(s: SaveState, f: Front): void {
  const p = s.people[f.target ?? ""];
  if (!p) return;
  const r = rng(`${seedOf(s)}:night:${s.arcology.week}`);
  const watched = f.marks.watched === true;
  const st = obeys(s, p).stance;
  f.marks.plan = st === "fights" && p.bond.resentment >= 70 ? "you" : r.chance(0.6) ? "out" : "overseer";
  const odds = watched ? 0 : clamp(0.5 - heldDown(s) * 0.45 - control(s) * 0.12, 0.05, 0.65);
  f.marks.made_it = f.marks.plan === "out" && r.chance(odds);
}

const RING_STAGES: EventDef[] = [
  {
    id: "front_ringleader_2", severity: "notable", endogenous: true, candidates: () => [], weight: () => 0,
    seed: (s, c) => { const p = c.person!; const pals = friendsOf(s, p); return `The guards turned the dormitory over this morning, and under ${p.name}'s mattress they found a keycard cloned from one of the kitchen staff's, a boning knife, three days of bread wrapped in a pillowcase and a map of the freight level drawn on the back of a laundry list.${pals.length ? ` ${pals.map(first).slice(0, 2).join(" and ")} sleep${pals.length > 1 ? "" : "s"} in the beds either side.` : ""}`; },
    options: [
      { id: "cells", label: "A week in the cells", resolve: (s, _e, p) => { const line = lockUp(s, p!, "caught with a knife and a map"); p!.bond.fear = clamp(p!.bond.fear + 15, 0, 100); bump(s, "ringleader", -2); return `${first(p!)} goes to the cells. ${line}`; } },
      { id: "all", label: "Punish her and everyone she talks to",
        resolve: (s, _e, p) => { const pals = friendsOf(s, p!); for (const o of [p!, ...pals]) { applyTreatment(o, { kind: "coercion", size: 6, why: `punished for ${first(p!)}'s knife` }, s.arcology.week); o.bond.fear = clamp(o.bond.fear + 10, 0, 100); } bump(s, "ringleader", -2.8); return `${[p!, ...pals].map(first).join(", ")} are punished together in the same room, one after another, so that each of them has to listen to the others, and whatever they'd been planning, they're all too frightened of each other now to go on planning it.`; } },
      { id: "search", label: "Turn the whole house over", note: "everyone's things, every day this week",
        resolve: (s) => { for (const o of owned(s)) o.bond.resentment = clamp(o.bond.resentment + 3, 0, 100); bump(s, "ringleader", -1.5); return `The guards go through every bed and every locker and every girl, every day for a week, and they find two more knives and a lot of other things the girls would much rather they hadn't, and the whole house resents it, which is the price of knowing where the knives are.`; } },
      { id: "watch", label: "Put it all back and watch her",
        resolve: (s, _e, p) => { const f = ringf(s); const good = sk(s, "insight") >= 25 || (s.arcology.facilities["surveillance"]?.level ?? 0) > 0 || s.arcology.security >= 55; mark(f, s, "watched", good, good ? "you put it back and watched her" : "you tried to watch her, and she noticed"); if (!good) bump(s, "ringleader", 0.6); return good ? `The knife and the bread and the keycard go back under the mattress exactly where they were, and ${first(p!)} checks on them that night and doesn't notice anything amiss, and from then on you know where she is every minute of the day.` : `The guards put it all back, but not quite where it was, and ${first(p!)} notices, so whatever she was planning, she'll be planning it a good deal more carefully from now on.`; } },
      { id: "talk", label: "Sit her down and ask her what she wants",
        resolve: (s, _e, p) => { const r = read(p!, s.memory[p!.id]); applyTreatment(p!, { kind: "recognition", size: 4, why: "asked instead of punished" }, s.arcology.week); if (p!.bond.bond > -20 || r.trust > 0) { p!.bond.resentment = clamp(p!.bond.resentment - 12, 0, 100); bump(s, "ringleader", -2.5); return `You put the knife on the table between you and ask her what she wants, and she doesn't answer for a long time, but then she tells you, and some of it, as it happens, is the kind of thing you could give her if you felt like it.`; } bump(s, "ringleader", 0.5); return `You put the knife on the table between you and ask her what she wants, and she looks at the knife for a while and then at you, and says she'd like to go back to work now, if that's all.`; } },
    ],
  },
  {
    id: "front_ringleader_3", severity: "major", endogenous: true, candidates: () => [], weight: () => 0,
    seed: (s, c) => {
      const f = ringf(s); const p = c.person!; const pals = friendsOf(s, p);
      const who = pals.length ? `${first(p)} and ${pals.map(first).slice(0, 2).join(" and ")}` : first(p);
      if (f.marks.watched) return `${who} went for the freight level at three in the morning, and your guards were waiting for them at the bottom of the stairs, because you'd been watching for a month, and now they're on the floor of the freight bay in cuffs and the guards want to know what you'd like done with them.`;
      if (f.marks.plan === "you") return `At three in the morning ${first(p)} came into your bedroom with the boning knife, and your bodyguard caught her wrist a foot from your bed, and now she's on the floor with his knee in her back, and in all that time she hasn't once stopped looking at you.`;
      if (f.marks.plan === "overseer") return `${who} caught the night overseer in the laundry at three in the morning and beat him with an iron until the guards got there, and he'll live, but they're in cuffs in the security office now and not one of them is pretending to be sorry about it.`;
      if (f.marks.made_it) return `${who} went out through the freight level at three in the morning on a cloned keycard and were on a fishing boat before the alarm went, though your security chief thinks he knows which boat it was and where it's heading.`;
      return `${who} went for the freight level at three in the morning, but a guard heard the door and they were caught on the loading ramp a hundred yards from the water, and they're sitting in the security office now waiting to find out what you'll do.`;
    },
    options: [
      { id: "cells", label: "The cellblock, for a long time",
        resolve: (s, _e, p) => { const f = ringf(s); if (f.marks.made_it) return chase(s, p!); end(s, "ringleader", "she went to the cells"); const line = lockUp(s, p!, "caught at three in the morning"); applyTreatment(p!, { kind: "coercion", size: 8, why: "caught at three in the morning" }, s.arcology.week); for (const o of friendsOf(s, p!)) applyTreatment(o, { kind: "coercion", size: 5, why: "caught with her" }, s.arcology.week); return `${line} ${first(p!)} doesn't come out of the cells for a long time, and when she finally does she's very quiet, and stays that way.`; } },
      { id: "sell", label: "Sell her before she tries again",
        resolve: (s, _e, p) => { const f = ringf(s); if (f.marks.made_it) return chase(s, p!); end(s, "ringleader", "you sold her"); const price = Math.round(valuePerson(s, p!) * 0.5); s.arcology.cash += price; gone(s, p!, "sold", "sold after she was caught trying to run"); startRumor(s, `${p!.name} was sold the morning after`, { salience: 8 }); return `${first(p!)} is on a broker's boat by noon with "dangerous" written across her papers, sold for ${money(price)}, which is about half what she's worth, while the rest of the house watches her go and takes the lesson (+${money(price)}).`; } },
      { id: "kill", label: "Kill her in front of the household",
        resolve: (s, _e, p) => { const f = ringf(s); if (f.marks.made_it) return chase(s, p!); end(s, "ringleader", "you killed her"); gone(s, p!, "dead", "executed in front of the household after she was caught"); for (const o of owned(s)) { o.bond.fear = clamp(o.bond.fear + 18, 0, 100); o.bond.hope = clamp(o.bond.hope - 10, 0, 100); shove(o.psyche, -1.4, { hard: true }); applyTreatment(o, { kind: "coercion", size: 4, why: `made to watch ${p!.name} die` }, s.arcology.week); } startRumor(s, `the owner executed ${p!.name} in front of the household`, { about: p!.id, salience: 9 }); return `You have the household brought down to the freight bay and lined up, and you kill ${first(p!)} in front of them, and for a long time afterwards nobody in your house plans anything at all.`; } },
      { id: "mercy", label: "Ask her why, and let her stay",
        resolve: (s, _e, p) => { const f = ringf(s); if (f.marks.made_it) { end(s, "ringleader", "you let her go"); gone(s, p!, "free", "escaped, and you let her go"); for (const o of owned(s)) o.bond.hope = clamp(o.bond.hope + 6, 0, 100); return `You tell your security chief to let the boat go, so ${first(p!)} is out, and every girl in your house knows that you knew exactly which boat it was and let it sail.`; } end(s, "ringleader", "you let her stay"); applyTreatment(p!, { kind: "kindness", size: 6, why: "caught, and forgiven" }, s.arcology.week); p!.bond.resentment = clamp(p!.bond.resentment - 15, 0, 100); p!.bond.indulged = clamp((p!.bond.indulged ?? 0) + 20, 0, 100); return `You have the cuffs taken off and ask ${first(p!)} why, and she tells you at length while you listen, and then you send her back to bed, and she doesn't know what to make of that at all, and neither does anyone else in the house.`; } },
    ],
  },
];

/** She got out. Whether you get her back depends on your watch and your money. */
function chase(s: SaveState, p: Person): string {
  const odds = clamp(0.35 + control(s) * 0.2 + s.arcology.security / 300, 0.1, 0.9);
  s.arcology.cash -= 6000;
  end(s, "ringleader", "you went after her");
  if (rng(`${seedOf(s)}:chase:${p.id}`).chance(odds)) {
    applyTreatment(p, { kind: "coercion", size: 8, why: "run down and brought back" }, s.arcology.week);
    p.bond.fear = clamp(p.bond.fear + 25, 0, 100);
    shove(p.psyche, -3, { hard: true });
    lockUp(s, p, "brought back from the boat");
    return `Your boat catches theirs forty miles out, and ${first(p)} is brought back in chains and put in the cells, while the fishermen who carried her are left on a sandbar to think about their choice of passengers (−${money(6000)}).`;
  }
  gone(s, p, "free", "escaped by sea");
  for (const o of owned(s)) o.bond.hope = clamp(o.bond.hope + 8, 0, 100);
  return `Your boat searches for two days and finds nothing, and ${first(p)} is gone for good, and the girls who shared her room are trying very hard not to let you see them smile (−${money(6000)}).`;
}

/* ── the watch ──────────────────────────────────────────────────────────────────────────────── */

const MEN = ["Tomas Ruiz", "Dmitri Szabo", "Kwame Sarr", "Henrik Brandt", "Idris Okafor", "Callum Whitlock", "Yusuf Marr", "Lionel Bellamy", "Oren Kade", "Silas Novak"];
const WOMEN = ["Marta Ruiz", "Ilse Brandt", "Adaeze Okafor", "Sabine Moreau", "Yara Sarr", "Renata Ferreira", "Petra Novak", "Oona Lindqvist", "Leonie Haldane", "Soraya Kade"];

/** What the watch brings in this time, from what the city is like. */
function rollCase(s: SaveState): WatchCase {
  const r = rng(`${seedOf(s)}:case:${s.arcology.week}`);
  const pov = poverty(s) / Math.max(1, s.arcology.population);
  const t = frontsOf(s).watch.temper;
  const mine = owned(s).filter((p) => !["please you", "be your Concubine"].includes(p.assignment));
  const pool: { kind: string; w: number }[] = [
    { kind: "thief", w: 1 + s.arcology.crime / 25 },
    { kind: "debtor", w: 0.5 + pov * 5 },
    { kind: "insult", w: 0.8 + Math.max(0, -s.arcology.public_standing) / 3 },
    { kind: "runaway", w: 0.6 },
    { kind: "brutality", w: Math.max(0, t) * 3 },
    { kind: "bribes", w: Math.max(0, -t) * 3 + (frontOf(s, "syndicate") ? 1 : 0) },
  ];
  if (mine.length) pool.push({ kind: "grope", w: 1.4 });
  if (frontOf(s, "power")) pool.push({ kind: "spy", w: 1.5 });
  const kind = r.weighted(pool, (x) => x.w).kind;
  const sex: "woman" | "man" = kind === "debtor" || kind === "runaway" ? (r.chance(0.8) ? "woman" : "man") : kind === "grope" || kind === "spy" || kind === "insult" ? "man" : r.chance(0.5) ? "woman" : "man";
  return { kind, sex, who: freshPick(s, r, sex === "woman" ? WOMEN : MEN, sex), person: kind === "grope" ? r.pick(mine).id : undefined };
}

function caseSeed(s: SaveState, c: WatchCase): string {
  const p = c.person ? s.people[c.person] : undefined;
  const she = c.sex === "woman" ? "she" : "he";
  const her = c.sex === "woman" ? "her" : "his";
  switch (c.kind) {
    case "thief": return `The watch brought ${c.who} up from the commercial deck in cuffs, caught with a bag of watches from a jeweller's on the concourse, and the jeweller wants an example made, and it doesn't help that this is ${her} second time.`;
    case "debtor": return `${c.who} is four months behind on the rent for a flat on the lower decks and has nothing left to sell, so the watch brought ${c.sex === "woman" ? "her" : "him"} up from the housing office this morning, because under your laws a debt that can't be paid in money can be paid in person.`;
    case "insult": return `${c.who}, a dock foreman, stood on a table in a bar on the lower deck last night and told forty people what he thought of you, in detail, including what you do with your slaves and what you're like in bed. The watch has him in the cells with a split lip, and three witnesses.`;
    case "runaway": return `The watch found ${c.who} hiding in a shipping container on the docks after two days without water, a slave who ran from one of the neighbouring arcologies, and ${her} owner's people have already been in touch asking for ${c.sex === "woman" ? "her" : "him"} back.`;
    case "brutality": return `Three of your guards beat ${c.who} to death in a stairwell on the lower deck on Saturday night for talking back when they asked for ${her} papers, and forty people saw it from their windows, and now the family is sitting outside your office with a lawyer and a photograph.`;
    case "bribes": return `${c.who}, who runs a card room on the commercial deck, has come up to your office with a ledger. In it is every payment ${she}'s made to your watch this year, by name and by date, and ${she} wants you to know ${she}'s stopped paying.`;
    case "grope": return `${c.who} grabbed ${p?.name ?? "one of your girls"} in the market while she was out on an errand, pulled her into a doorway and had his hands all over her before a guard got there. The watch has him in cuffs downstairs, and she's waiting in the corridor to see what you do.`;
    case "spy": { const f = frontOf(s, "power"); return `The watch picked up ${c.who} on the breakwater with a long lens, photographing your docks and the guns on your freighters, and his papers say he's a birdwatcher, though his phone tells a rather different story and says he works for ${f?.name ?? "someone abroad"}.`; }
  }
  return `The watch has brought ${c.who} up.`;
}

/** The case in front of you, or a fresh one when there isn't (an old save, a test). */
const theCase = (s: SaveState): WatchCase => (frontsOf(s).watch.case ??= rollCase(s));

const WATCH_EVENT: EventDef = {
  id: "watch_case", severity: "minor", endogenous: true, candidates: () => [], weight: () => 0,
  seed: (s) => caseSeed(s, theCase(s)),
  options: [
    { id: "flog", label: "Flog them on the concourse", note: "the watch will take the hint",
      resolve: (s) => { const c = theCase(s); temper(s, 0.12); crime(s, -2); if (c.kind === "brutality") { std(s, -2); return `You have the dead man's family thrown out and the three guards back on duty by Monday, and the whole watch hears what you did and understands that you'll stand behind them whatever they do (the watch gets harder).`; } if (c.kind === "bribes") { temper(s, -0.2); return `You have the card-room owner flogged on the concourse for slandering your watch, and the payments start up again the next week, only higher than they were before.`; } if (c.kind === "spy") { const f = frontOf(s, "power"); const p = f ? powerById(s, f.target!) : undefined; if (p) { p.rec.grudge = clamp(p.rec.grudge + 5, 0, 100); } bump(s, "power", -0.3); return `The birdwatcher is flogged on the breakwater in front of his own lens and put on a boat home with his pictures, and whoever sent him will just have to send someone better next time.`; } std(s, c.kind === "insult" ? 0 : -0.5); return `${c.who} is tied to the post at the end of the concourse at noon and flogged in front of the lunch crowd, ${c.kind === "insult" ? "and for a good while after that nobody in the city stands on a table to talk about you." : "and the crowd watches it all the way through and then goes back to its lunch."}`; } },
    { id: "enslave", label: "Make them yours", note: "the debt is paid in person",
      resolve: (s) => {
        const c = theCase(s);
        if (c.kind === "brutality" || c.kind === "bribes" || c.kind === "grope") return WATCH_EVENT.options[0].resolve(s, undefined as never);
        const p = enslave(s, c, c.kind === "debtor" ? "enslaved for a debt she couldn't pay" : c.kind === "runaway" ? "a runaway from another arcology, kept instead of returned" : c.kind === "thief" ? "enslaved for theft" : c.kind === "spy" ? "caught spying, and kept" : "enslaved for what she said about the owner");
        if (c.kind === "runaway") { const n = s.arcology.neighbours[0]; if (n) n.attitude = clamp(n.attitude - 8, -100, 100); }
        if (c.kind === "spy") { bump(s, "power", -0.6); const f = frontOf(s, "power"); const pw = f ? powerById(s, f.target!) : undefined; if (pw) pw.rec.grudge = clamp(pw.rec.grudge + 6, 0, 100); }
        temper(s, 0.05); std(s, c.kind === "debtor" ? -1 : 0);
        return `${p.name} ${c.kind === "debtor" ? "signs the papers in the housing office, because there's nothing else to sign, and is brought up to the house in what" : "is collared in the security office and brought up to the house in what"} ${p.pronouns === "he/him" ? "he" : "she"} was wearing. ${c.kind === "runaway" ? "The neighbouring arcology's people are told the runaway drowned, which they don't believe for a moment, but there's not much they can do about it." : ""}`.trim();
      } },
    { id: "fine", label: "Fine them and let them go",
      resolve: (s) => { const c = theCase(s); if (c.kind === "brutality") { s.arcology.cash -= 4000; std(s, 1); return `You pay the family ${money(4000)} and the guards lose a month's wages, and the family takes the money, though they don't take back the photograph and they don't stop showing it to people (−${money(4000)}).`; } if (c.kind === "bribes") { temper(s, 0.15); sec(s, -3); s.arcology.cash += 2000; return `You fine every guard in the ledger a month's pay and give the card-room owner a receipt, and the watch is angry about it, but a little more honest than it was (+${money(2000)}).`; } s.arcology.cash += 600; temper(s, -0.05); return `${c.who} pays ${money(600)} and goes home, and the watch decides between themselves that you're soft (+${money(600)}).`; } },
    { id: "give", label: "Hand him to the woman he grabbed",
      resolve: (s) => {
        const c = theCase(s); const p = c.person ? s.people[c.person] : undefined;
        if (!p) return WATCH_EVENT.options[2].resolve(s, undefined as never);
        const cruel = p.persona.fetishes.some((f) => ["sadist", "dom", "ballbusting", "disciplinarian", "trampling"].includes(f.name) && f.strength >= 40) || p.persona.paraphilia === "malicious";
        applyTreatment(p, { kind: "recognition", size: cruel ? 7 : 4, why: "the owner let her decide what happened to the man who grabbed her" }, s.arcology.week);
        const m = s.memory[p.id]; if (m) remember(m, { content: `the owner handed me the man who grabbed me in the market and let me decide`, week: s.arcology.week, importance: 7, charge: "warm" });
        return cruel
          ? `You have ${c.who} brought up and put on his knees in front of ${first(p)}, and tell her he's hers for an hour, and she takes every minute of it, and the guards who were in the room don't talk about it afterwards, and ${c.who} doesn't walk properly for a month.`
          : `You have ${c.who} brought up and put on his knees in front of ${first(p)}, and tell her to decide, and she looks at him for a long time before she asks you to have him flogged, so you do, and she watches the whole thing from start to finish.`;
      } },
    { id: "release", label: "Let them go",
      resolve: (s) => { const c = theCase(s); const p = c.person ? s.people[c.person] : undefined; temper(s, -0.12); std(s, c.kind === "brutality" ? -1 : 0.5); if (p) applyTreatment(p, { kind: "neglect", size: 4, why: "the owner let the man who grabbed her go" }, s.arcology.week); if (c.kind === "brutality") return `You do nothing about it, and the guards are back on the lower deck the same night, and the family takes the photograph to every newspaper in the Free Cities that will look at it.`; if (c.kind === "runaway") { const n = s.arcology.neighbours[0]; if (n) n.attitude = clamp(n.attitude + 6, -100, 100); s.arcology.cash += 1500; return `${c.who} is handed back to the neighbouring arcology's people at the border, and they pay you ${money(1500)} for your trouble (+${money(1500)}).`; } return `${c.who} is let out of the cells with a warning${p ? `, and ${first(p)} has to watch him walk past her on his way out` : ""}, and the watch decides among themselves that you've gone soft.`; } },
  ],
};

/** The watch, weekly: its temper moves the city, and every other week or so it brings you someone. */
function tickWatch(s: SaveState): string[] {
  const w = frontsOf(s).watch;
  const week = s.arcology.week;
  const lines: string[] = [];
  // A hard watch keeps crime down and the city afraid; a soft one is liked, and bought.
  if (w.temper > 0.3) { crime(s, -w.temper); if (rng(`${seedOf(s)}:temper:${week}`).chance(w.temper * 0.3)) std(s, -0.5); }
  if (w.temper < -0.3) { crime(s, -w.temper * 1.2); if (rng(`${seedOf(s)}:temper:${week}`).chance(-w.temper * 0.3)) std(s, 0.5); }
  w.temper *= 0.97;
  if (!s.story?.presets || week < 2 || s.events.some((e) => e.kind === "watch_case")) return lines;
  const due = week - w.last_case >= 2 && rng(`${seedOf(s)}:watch:${week}`).chance(0.55 + Math.min(0.3, s.arcology.crime / 200));
  if (!due) return lines;
  w.case = rollCase(s);
  const p = w.case.person ? s.people[w.case.person] : undefined;
  const ev = fireEvent(s, "watch_case", p ? { person: p } : {});
  if (ev) {
    w.last_case = week; w.cases++;
    // Only the choices that fit the case are offered.
    const fits: Record<string, string[]> = {
      thief: ["flog", "enslave", "fine", "release"], debtor: ["enslave", "flog", "release"], insult: ["flog", "enslave", "fine", "release"],
      runaway: ["enslave", "release", "flog"], brutality: ["flog", "fine", "release"], bribes: ["flog", "fine", "release"],
      grope: ["give", "flog", "fine", "release"], spy: ["flog", "enslave", "release"],
    };
    const keep = fits[w.case.kind] ?? ev.options.map((o) => o.id);
    ev.options = keep.map((id) => ev.options.find((o) => o.id === id)!).filter(Boolean).map((o) => relabel(w.case!, o));
  }
  return lines;
}

/** Choice labels that fit the case in front of you. */
function relabel(c: WatchCase, o: { id: string; label: string; note?: string }): { id: string; label: string; note?: string } {
  if (c.kind === "brutality") return { id: o.id, label: o.id === "flog" ? "Back your guards" : o.id === "fine" ? "Pay the family and dock the guards' wages" : "Do nothing", note: o.id === "flog" ? "the watch gets harder" : undefined };
  if (c.kind === "bribes") return { id: o.id, label: o.id === "flog" ? "Have the card-room owner flogged for lying" : o.id === "fine" ? "Fine every guard in the ledger" : "Thank her and do nothing", note: undefined };
  if (c.kind === "runaway" && o.id === "release") return { id: o.id, label: "Send her back to her owner", note: "they'll pay for her" };
  if (c.kind === "debtor" && o.id === "release") return { id: o.id, label: "Forgive the debt", note: undefined };
  if (c.kind === "spy" && o.id === "release") return { id: o.id, label: "Put him on a boat home", note: undefined };
  return o;
}

registerEvents([...POWER_STAGES, ...INSURGENCY_STAGES, ...SYNDICATE_STAGES, ...RING_STAGES, WATCH_EVENT]);

/* ── for the screen and the narrator ────────────────────────────────────────────────────────── */

const STAGE_WORD = ["brewing", "showing itself", "moving against you", "has struck", "at crisis"];

export function frontsBrief(s: SaveState): string {
  if (!s.story?.presets) {
    const risks = openFronts(s).filter(f => f.clock >= STAGES[0] && !f.quiet).map(f => f.why);
    return risks.length ? "Current pressures only. No incident is established. " + risks.join(" / ") : "";
  }
  const open = openFronts(s).filter((f) => f.stage >= 1);
  if (!open.length) return "";
  return `THREATS TO THE OWNER RIGHT NOW (the game's, so keep to them): ${open.map((f) => `${f.name} (${f.kind === "ringleader" ? "a slave plotting against the owner" : f.kind === "syndicate" ? "organised crime" : f.kind === "insurgency" ? "an insurgency in the city" : "a hostile power"}), ${STAGE_WORD[f.stage]}, because ${f.why}`).join(" | ")}.`;
}

export function frontsView(s: SaveState): { name: string; kind: FrontKind; stage: string; clock: number; why: string; log: { week: number; text: string }[]; ended?: string }[] {
  return frontsOf(s).list.filter((f) => f.stage >= 1 || f.ended).slice(-12).reverse().map((f) => ({ name: f.name, kind: f.kind, stage: f.ended ? "over" : STAGE_WORD[f.stage], clock: f.clock, why: f.why, log: f.log, ended: f.ended?.how }));
}
