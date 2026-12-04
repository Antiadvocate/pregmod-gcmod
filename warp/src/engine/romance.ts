/**
 * THE LADDER, AND THE THING AT THE TOP OF IT.
 *
 * The genre has always let you marry a slave. It has never let the marriage mean anything, because
 * the marriage was a flag on a record: `relationship = 5`, a nicer title, a small weekly bonus, and
 * the same woman doing the same job under the same person.
 *
 * Here it is a road with seven rungs, each one gated on something you cannot buy, each one bought
 * with a RITE you actually play, and the road does not stop at the wedding. It goes one rung past
 * it, to the place where she is the one deciding — and the engine means that literally. Past the
 * top of this file the weekly report is addressed to her, the household is run off her personality,
 * her conscience decides how the others are treated, and the game asks you what you would like to
 * do about the things SHE has decided.
 *
 * ── WHY THE GATES ARE WHAT THEY ARE ─────────────────────────────────────────────────────────
 *
 * The gate that matters is `fragility` (engine/obedience.ts): what share of her compliance is bought
 * with fear rather than earned. You cannot court a woman who is obeying because the cellblock is
 * downstairs — not because the engine disapproves, but because there is nothing there to court. She
 * will say yes to everything and mean none of it, and the ladder checks. A household run on terror
 * can reach `kept` and stops dead, and the panel says exactly why.
 *
 * The second gate is TIME. Every rung has a minimum number of weeks at the rung below it. A road
 * that can be run in a fortnight is a road nobody remembers walking.
 *
 * The third is her own record: what she remembers about being here has to be net positive
 * (`memoryTilt`), which no amount of this week's kindness can fake, because the bank is the bank.
 */
import type { Person, ReportLine, SaveState } from "./types";
import { clamp, shove, addState } from "./psyche";
import { read, applyTreatment, memoryTilt } from "./obedience";
import { remember, ownerSide } from "./memory";
import { startRumor, moveEdge } from "./social";
import { DOCTRINE_BY_ID } from "../data/doctrines";
import { rng } from "./rng";

export type Standing = NonNullable<Person["romance"]>["standing"];

export const LADDER: Standing[] = ["property", "favourite", "kept", "courted", "betrothed", "wife", "keeper"];

export interface Rung {
  id: Standing;
  name: string;
  /** What it means, in the arcology's own terms. */
  what: string;
  /** The rite that has to be performed to get here, if any. */
  rite?: string;
  gate: {
    devotion?: number;
    trust?: number;
    /** Maximum share of her obedience that may be fear. The gate that actually bites. */
    fragility?: number;
    bond?: number;
    hope?: number;
    /** Weeks at the previous rung. */
    weeks?: number;
    /** What she remembers about being here, −1 … +1. */
    tilt?: number;
    /** Dominion, for the last rung only. */
    dominion?: number;
  };
  /** What it does once you are there. */
  effect: string;
}

export const RUNGS: Rung[] = [
  {
    id: "property", name: "Property", what: "She's your slave, and nothing more.",
    gate: {}, effect: "Every slave starts here.",
  },
  {
    id: "favourite", name: "Favourite", what: "You pay her more attention than the others, and everyone knows it.",
    rite: "notice",
    gate: { devotion: 25, weeks: 3 },
    effect: "A small bond gain every week you spend time with her, though some of the other slaves are going to be jealous of it.",
  },
  {
    id: "kept", name: "Kept", what: "She lives in your suite and doesn't work any more.",
    rite: "move_her_up",
    gate: { devotion: 45, trust: 20, fragility: 0.55, weeks: 6 },
    effect: "She no longer works. Her upkeep goes up, and she becomes much happier.",
  },
  {
    id: "courted", name: "Courted", what: "You're openly courting her, as if she were a free woman.",
    rite: "court",
    gate: { devotion: 60, trust: 45, fragility: 0.35, bond: 40, hope: 35, weeks: 8, tilt: 0.1 },
    effect: "Her hope rises every week, but future societies that see slaves as property will cost you reputation for it.",
  },
  {
    id: "betrothed", name: "Betrothed", what: "You've publicly promised to marry her, and it's on the registry.",
    rite: "promise",
    gate: { devotion: 75, trust: 65, fragility: 0.22, bond: 60, hope: 55, weeks: 8, tilt: 0.25 },
    effect: "Breaking the engagement will turn all your slaves against you.",
  },
  {
    id: "wife", name: "Wife", what: "You're married to her, and your citizens and your future societies all have their opinions about that.",
    rite: "wedding",
    gate: { devotion: 85, trust: 80, fragility: 0.15, bond: 75, hope: 65, weeks: 10, tilt: 0.35 },
    effect: "She's legally your wife now, not a slave, and she starts getting a say in how things are run.",
  },
  {
    id: "keeper", name: "She has the collar", what: "She owns you now, legally.",
    rite: "reversal",
    gate: { devotion: 90, trust: 85, fragility: 0.1, bond: 85, dominion: 85, weeks: 12, tilt: 0.4 },
    effect: "She runs the arcology, so the weekly report goes to her and she's the one who makes the decisions.",
  },
];

export const RUNG_BY_ID: Record<string, Rung> = Object.fromEntries(RUNGS.map((r) => [r.id, r]));

export function romanceOf(p: Person): NonNullable<Person["romance"]> {
  if (!p.romance) {
    p.romance = { standing: "property", since_week: 0, dominion: -100, rites: [], granted: 0, refused: 0 };
  }
  return p.romance;
}

export function rungIndex(s: Standing): number { return LADDER.indexOf(s); }

/** Can she go up? Returns the next rung and every reason she cannot, so the panel can show the
 *  wall rather than a greyed-out button. */
export function nextRung(s: SaveState, p: Person): { rung: Rung; ready: boolean; blocked: string[] } | null {
  const rom = romanceOf(p);
  const idx = rungIndex(rom.standing);
  if (idx >= LADDER.length - 1) return null;
  const rung = RUNGS[idx + 1];
  const r = read(p, s.memory[p.id]);
  const weeks = s.arcology.week - rom.since_week;
  const tilt = memoryTilt(s.memory[p.id]);
  const blocked: string[] = [];

  const g = rung.gate;
  if (g.devotion !== undefined && r.devotion < g.devotion) blocked.push(`devotion ${r.devotion} of ${g.devotion}`);
  if (g.trust !== undefined && r.trust < g.trust) blocked.push(`trust ${r.trust} of ${g.trust}`);
  if (g.bond !== undefined && p.bond.bond < g.bond) blocked.push(`bond ${Math.round(p.bond.bond)} of ${g.bond}`);
  if (g.hope !== undefined && p.bond.hope < g.hope) blocked.push(`hope ${Math.round(p.bond.hope)} of ${g.hope}`);
  if (g.weeks !== undefined && weeks < g.weeks) blocked.push(`${weeks} of ${g.weeks} weeks at ${RUNG_BY_ID[rom.standing].name.toLowerCase()}`);
  if (g.dominion !== undefined && rom.dominion < g.dominion) blocked.push(`she decides ${Math.round(rom.dominion)} of ${g.dominion}`);
  if (g.tilt !== undefined && tilt < g.tilt) {
    blocked.push(tilt < 0
      ? `her memories of this place are mostly bad (${tilt.toFixed(2)}), and it'll take a long run of good weeks to change that`
      : `her memories of this place are only ${tilt.toFixed(2)} good, and this needs ${g.tilt}`);
  }
  if (g.fragility !== undefined && r.fragility > g.fragility) {
    blocked.push(`${Math.round(r.fragility * 100)}% of her obedience is fear, and this rung allows ${Math.round(g.fragility * 100)}%, so she'd say yes to anything right now, mostly because she's too afraid to say no.`);
  }
  if (p.age < 5) blocked.push("she is a child");
  if (p.status !== "owned" && p.status !== "indentured" && rom.standing === "property") blocked.push("she is not yours");

  return { rung, ready: blocked.length === 0, blocked };
}

/* ── THE RITES ────────────────────────────────────────────────────────────────────────────────
 * The theatrics. Each one is an event you actually play, it costs something real, and the whole
 * household and every doctrine you hold has an opinion about it. That is where the fun of getting
 * her here lives — not in the flag flipping, in the fortnight of everybody watching.
 */

export interface Rite {
  id: string;
  name: string;
  /** The seed handed to the narrator; the scene is played, not printed. */
  seed: (s: SaveState, p: Person) => string;
  cash: number;
  /** Reputation, before doctrine reactions. */
  rep: number;
  /** Applied when it goes through. */
  apply: (s: SaveState, p: Person) => ReportLine[];
}

const line = (text: string, tone: ReportLine["tone"], weight: number, person?: string): ReportLine => ({ text, tone, weight, person });

export const RITES: Record<string, Rite> = {
  notice: {
    id: "notice", name: "Single her out", cash: 0, rep: 0,
    seed: (_s, p) => `You send for ${p.name} for the third time this week, and the other slaves are starting to notice, and to wonder what it means for them.`,
    apply: (s, p) => {
      applyTreatment(p, { kind: "recognition", size: 4, why: "singled out in front of the household" }, s.arcology.week);
      startRumor(s, `${p.name} is the owner's favorite`, { about: p.id, salience: 5 });
      return [line(`${p.name} is your favorite now, and all your slaves know it.`, "good", 6, p.id)];
    },
  },
  move_her_up: {
    id: "move_her_up", name: "Move her into the suite", cash: 4000, rep: 60,
    seed: (_s, p) => `You have ${p.name}'s few belongings moved up to your suite.`,
    apply: (s, p) => {
      applyTreatment(p, { kind: "recognition", size: 7, why: "taken off the floors and moved upstairs" }, s.arcology.week);
      p.assignment = "please you";
      p.facility = "master_suite";
      shove(p.psyche, 1.5, { hard: true });
      const mem = s.memory[p.id];
      if (mem) remember(mem, { content: "the day she stopped working the floors and was given a room upstairs", week: s.arcology.week, importance: 9, charge: "bright", core: true });
      startRumor(s, `${p.name} lives upstairs now`, { about: p.id, salience: 6 });
      return [line(`${p.name} lives in your suite now. By lunchtime every slave in the arcology knows.`, "good", 8, p.id)];
    },
  },
  court: {
    id: "court", name: "Court her, publicly", cash: 9000, rep: 200,
    seed: (_s, p) => `You've started courting ${p.name} in public, and people have begun stopping you on the concourse to ask whether it's really true.`,
    apply: (s, p) => {
      applyTreatment(p, { kind: "promise_kept", size: 6, why: "courted in public like a free woman" }, s.arcology.week);
      p.bond.hope = clamp(p.bond.hope + 25, 0, 100);
      shove(p.psyche, 2, { hard: true });
      const mem = s.memory[p.id];
      if (mem) remember(mem, { content: "you courted her in front of the whole arcology, like a free woman", week: s.arcology.week, importance: 10, charge: "bright", core: true });
      startRumor(s, `the owner is courting ${p.name} in public`, { about: p.id, salience: 8 });
      return [line(`You are courting ${p.name} in public. The concourse is talking about nothing else.`, "good", 9, p.id)];
    },
  },
  promise: {
    id: "promise", name: "Promise yourself to her", cash: 6000, rep: 300,
    seed: (_s, p) => `You file an intent to marry ${p.name} with the registry. The clerk can't believe it.`,
    apply: (s, p) => {
      applyTreatment(p, { kind: "promise_kept", size: 9, why: "betrothed, on the registry, in writing" }, s.arcology.week);
      p.bond.hope = clamp(p.bond.hope + 30, 0, 100);
      addState(p.psyche, "afraid you'll break off the engagement", s.arcology.week);
      const mem = s.memory[p.id];
      if (mem) remember(mem, { content: "you made your engagement official on the registry", week: s.arcology.week, importance: 10, charge: "bright", core: true });
      return [line(`${p.name} is engaged to you, officially. She's afraid you'll change your mind.`, "good", 9, p.id)];
    },
  },
  wedding: {
    id: "wedding", name: "Marry her", cash: 25000, rep: 900,
    seed: (s, p) => `The concourse is packed, and ${p.name} stands at the front in a wedding dress that cost more than she did, and half of ${s.arcology.name} has come to watch an owner marry a slave.`,
    apply: (s, p) => {
      const rom = romanceOf(p);
      applyTreatment(p, { kind: "promise_kept", size: 10, why: "married, witnessed, on the registry" }, s.arcology.week);
      p.bond.hope = clamp(p.bond.hope + 40, 0, 100);
      p.bond.fear = clamp(p.bond.fear * 0.4, 0, 100);
      p.status = "indentured";       // on the registry she stops being chattel
      p.indenture_weeks = undefined;
      rom.dominion = clamp(rom.dominion + 25, -100, 100);
      shove(p.psyche, 3, { hard: true });
      p.psyche.capacity_born = +clamp(p.psyche.capacity_born + 0.4, -6, 6).toFixed(2);
      const mem = s.memory[p.id];
      if (mem) remember(mem, { content: "the wedding, with the concourse full, and the registry changed afterwards", week: s.arcology.week, importance: 10, charge: "bright", core: true });
      startRumor(s, `the owner married ${p.name}`, { about: p.id, salience: 10 });
      s.canon.push(`${p.name} is married to the owner of ${s.arcology.name}, witnessed, on the registry.`);
      // The rest of the household is not neutral about this.
      const out = [line(`You married ${p.name}.`, "good", 10, p.id)];
      for (const other of Object.values(s.people)) {
        if (other.id === p.id || other.status !== "owned") continue;
        other.bond.hope = clamp(other.bond.hope + 12, 0, 100);
        const jealous = (s.edges.find((e) => e.from === other.id && e.to === "owner")?.attraction ?? 0) > 50;
        if (jealous) {
          addState(other.psyche, `watching the owner marry ${p.name}`, s.arcology.week);
          shove(other.psyche, -1.2);
          moveEdge(s.edges, other.id, p.id, { warmth: -20 });
        }
      }
      out.push(line(`All your slaves watched you marry one of them, and they're more hopeful now for having seen it, though a couple of them are jealous.`, "neutral", 8));
      return out;
    },
  },
  reversal: {
    id: "reversal", name: "Give her the collar", cash: 0, rep: -1200,
    seed: (_s, p) => `${p.name} is holding a collar, and waiting for you to kneel so she can put it on you.`,
    apply: (s, p) => {
      const rom = romanceOf(p);
      rom.dominion = 100;
      rom.standing = "keeper";
      p.status = "free";
      s.player.owned_by = p.id;
      s.canon.push(`${p.name} runs ${s.arcology.name}. The registry says the arcology's former owner belongs to her.`);
      startRumor(s, `the owner is ${p.name}'s slave now`, { about: p.id, salience: 10 });
      const mem = s.memory[p.id];
      if (mem) remember(mem, { content: "the night you handed her the collar and put your own neck in it", week: s.arcology.week, importance: 10, charge: "bright", core: true });
      shove(p.psyche, 3, { hard: true });
      return [
        line(`${p.name} owns the arcology now, and you.`, "good", 10, p.id),
        line(`The weekly report goes to her from now on, so she'll be the one telling you what she wants, and it's for you to decide whether to obey.`, "warning", 10, p.id),
      ];
    },
  },
};

/** Perform the next rite. Everything is checked here rather than in the view. */
export function ascend(s: SaveState, p: Person): { ok: boolean; why?: string; lines: ReportLine[]; seed?: string } {
  const next = nextRung(s, p);
  if (!next) return { ok: false, why: "there is nowhere further to go", lines: [] };
  if (!next.ready) return { ok: false, why: next.blocked[0], lines: [] };
  const rite = next.rung.rite ? RITES[next.rung.rite] : undefined;
  if (rite && s.arcology.cash < rite.cash) return { ok: false, why: `it costs ¤${rite.cash.toLocaleString()}, which you don't have`, lines: [] };

  const rom = romanceOf(p);
  const lines: ReportLine[] = [];
  let seed: string | undefined;

  if (rite) {
    s.arcology.cash -= rite.cash;
    s.arcology.rep += rite.rep;
    seed = rite.seed(s, p);
    lines.push(...rite.apply(s, p));
    rom.rites.push(rite.id);
  }

  rom.standing = next.rung.id;
  rom.since_week = s.arcology.week;

  // The doctrines have opinions, and the loud ones cost real standing.
  for (const [id, st] of Object.entries(s.arcology.doctrines)) {
    if (st.adoption < 35) continue;
    const d = DOCTRINE_BY_ID[id];
    if (!d) continue;
    const hostile = ["degradationist", "eugenics", "dependency", "subjugationist"].includes(id);
    const pleased = ["paternalist", "chattel_religion", "repopulation", "arabian", "antebellum"].includes(id);
    if (hostile && rungIndex(rom.standing) >= 3) {
      const cost = Math.round(st.adoption * 6);
      s.arcology.rep -= cost;
      lines.push(line(`${d.noun} disapproves. −${cost} standing.`, "bad", 7));
    } else if (pleased && rungIndex(rom.standing) >= 4) {
      const gain = Math.round(st.adoption * 4);
      s.arcology.rep += gain;
      lines.push(line(`${d.noun} approves. +${gain} standing.`, "good", 5));
    }
  }

  return { ok: true, lines, seed };
}

/** Down the ladder, which is the other thing that can happen. Breaking a promise at betrothed or
 *  wife is the most expensive act in the game and it is supposed to be. */
export function renounce(s: SaveState, p: Person, why: string): ReportLine[] {
  const rom = romanceOf(p);
  const was = rom.standing;
  const idx = rungIndex(was);
  if (idx <= 0) return [];
  const size = idx >= 4 ? 10 : idx >= 3 ? 7 : 4;
  applyTreatment(p, { kind: "promise_broken", size, why }, s.arcology.week);
  const mem = s.memory[p.id];
  if (mem) remember(mem, { content: `you took it back, because ${why}`, week: s.arcology.week, importance: 10, charge: "sharp", core: true });
  addState(p.psyche, "what he took back", s.arcology.week);
  shove(p.psyche, -3, { hard: true });
  rom.standing = "property";
  rom.since_week = s.arcology.week;
  rom.dominion = clamp(rom.dominion - 40, -100, 100);
  if (idx >= 4) {
    startRumor(s, `the owner took it back from ${p.name} after promising in public`, { salience: 10, about: p.id });
    s.arcology.rep -= 1500;
    for (const other of Object.values(s.people)) {
      if (other.status !== "owned" || other.id === p.id) continue;
      other.bond.hope = clamp(other.bond.hope - 20, 0, 100);
      other.bond.fear = clamp(other.bond.fear + 8, 0, 100);
    }
    return [
      line(`You broke a public promise to ${p.name}.`, "bad", 10, p.id),
      line(`All your slaves saw you break a promise, and they won't forget it.`, "bad", 9),
    ];
  }
  return [line(`${p.name} is just a slave again, and she's crushed.`, "bad", 8, p.id)];
}

/* ── DOMINION ─────────────────────────────────────────────────────────────────────────────────
 * Who is deciding. This is the axis that makes the top of the ladder mean something, and it moves
 * only by what you actually DO when she asks for something — not by affection, not by numbers, and
 * not by anything you can buy.
 */

export function shiftDominion(s: SaveState, p: Person, amount: number, why: string): void {
  const rom = romanceOf(p);
  const before = rom.dominion;
  // She cannot take ground she has not been given the standing to hold. Below `wife` the ceiling
  // is low, because a favourite with opinions is still a favourite.
  const ceiling = { property: -40, favourite: -20, kept: 0, courted: 25, betrothed: 50, wife: 100, keeper: 100 }[rom.standing];
  rom.dominion = clamp(rom.dominion + amount, -100, ceiling);
  if (amount > 0 && rom.dominion > before) {
    p.bond.hope = clamp(p.bond.hope + amount * 0.3, 0, 100);
    shove(p.psyche, amount * 0.05);
  }
  if (amount < 0) {
    p.bond.resentment = clamp(p.bond.resentment + Math.abs(amount) * 0.2, 0, 100);
  }
  const mem = s.memory[p.id];
  if (mem && Math.abs(amount) >= 8) {
    const what = ownerSide(why, s.player.pronouns);
    remember(mem, { content: amount > 0 ? `${p.name.split(" ")[0]} asked, and the owner gave it to her: ${what}` : `${p.name.split(" ")[0]} asked, and the owner said no: ${what}`, week: s.arcology.week, importance: 6, charge: amount > 0 ? "warm" : "cold" });
  }
}

/** Who, if anyone, is currently running this arcology instead of you. */
export function theKeeper(s: SaveState): Person | null {
  if (!s.player.owned_by) return null;
  const p = s.people[s.player.owned_by];
  return p && p.romance?.standing === "keeper" ? p : null;
}

/** Everyone who lives in the penthouse: your slaves, and the free woman who holds your collar. */
export function inHousehold(s: SaveState, p: Person): boolean {
  return p.status === "owned" || p.status === "indentured" || (p.status === "free" && !!s.player.owned_by && s.player.owned_by === p.id);
}

/** Free, and with you by choice: a woman you freed and are courting, engaged to or married to. She
 *  is not household property (no upkeep, no assignment), but she is in your life and on your roster. */
export function isPartner(s: SaveState, p: Person): boolean {
  return p.status === "free" && !isKeeper(s, p) && ["courted", "betrothed", "wife"].includes(p.romance?.standing ?? "property") && !/^taken by /.test(p.exit_note ?? "");
}

/** Anyone who was yours and is free now: freed, escaped, taken or gone home. */
export function wasYours(p: Person): boolean {
  return p.status === "free" && p.exit_week !== undefined;
}

/** She owns you: you can be with her, but you don't assign, sell, dress or operate on her. */
export function isKeeper(s: SaveState, p: Person): boolean {
  return !!s.player.owned_by && s.player.owned_by === p.id;
}

/** How much of the household she is already deciding, at the current dominion. Drives what the UI
 *  hands over and what the week does on her say-so rather than yours. */
export function herReach(p: Person): { assignments: boolean; purchases: boolean; policy: boolean; everything: boolean } {
  const d = p.romance?.dominion ?? -100;
  return {
    assignments: d >= 40,
    purchases: d >= 55,
    policy: d >= 70,
    everything: d >= 85,
  };
}

/* ── WHAT SHE DOES WITH IT ────────────────────────────────────────────────────────────────────
 * Once she is running things, the arcology is run off HER — her conscience, her doctrine
 * preferences, her fetishes, her attachment style. Two different women take the same household in
 * opposite directions, and that is the entire point of handing it over.
 */

export interface KeeperWeek { lines: ReportLine[] }

export function keeperRunsTheWeek(s: SaveState): KeeperWeek {
  const her = theKeeper(s);
  const lines: ReportLine[] = [];
  if (!her) return { lines };
  const r = rng(`keeper:${s.arcology.week}`);
  const reach = herReach(her);
  const household = Object.values(s.people).filter((p) => p.status === "owned" && p.id !== her.id);

  // HER CONSCIENCE DECIDES HOW THE HOUSEHOLD IS TREATED. This is the one number that changes what
  // kind of arcology she runs, and it was set at her forge, long before any of this.
  const cold = her.persona.conscience < 0.35;
  const warm = her.persona.conscience > 0.65;

  if (reach.assignments && household.length) {
    const target = r.pick(household);
    if (warm) {
      if (target.health.health < 0 || target.psyche.state !== "intact") {
        target.assignment = "rest in the spa";
        target.facility = "spa";
        applyTreatment(target, { kind: "kindness", size: 3, why: `${her.name} pulled her out` }, s.arcology.week);
        lines.push(line(`${her.name} took ${target.name} off work without asking you.`, "good", 6, target.id));
      }
    } else if (cold) {
      const worst = household.sort((a, b) => a.bond.read.devotion - b.bond.read.devotion)[0];
      if (worst && s.arcology.facilities["cellblock"]?.level) {
        worst.assignment = "be confined in the cellblock";
        worst.facility = "cellblock";
        applyTreatment(worst, { kind: "coercion", size: 5, why: `${her.name} put her there` }, s.arcology.week);
        lines.push(line(`${her.name} put ${worst.name} in the cellblock without consulting you.`, "warning", 7, worst.id));
      }
    }
  }

  if (reach.policy && r.chance(0.25)) {
    // She pushes the doctrine she actually believes in, which comes off her own record.
    const wants = cold ? "degradationist" : warm ? "paternalist" : her.persona.fetishes.some((f) => f.name === "pregnancy") ? "repopulation" : "professionalism";
    const st = s.arcology.doctrines[wants];
    if (st) {
      st.adoption = clamp(st.adoption + 4, 0, 100);
      lines.push(line(`${her.name} has been pushing ${DOCTRINE_BY_ID[wants]?.noun ?? wants} all week, and it's gaining ground.`, "neutral", 5, her.id));
    }
  }

  if (reach.everything) {
    // The report is hers now, and so is the money.
    lines.push(line(`${her.name} did the week's accounts herself. You only saw the numbers once she was done.`, "neutral", 4, her.id));
  }

  return { lines };
}

/** The weekly romance pass: standing decays if you ignore her, and rises quietly if you do not. */
export function tickRomance(s: SaveState, p: Person): ReportLine[] {
  const rom = p.romance;
  if (!rom || rom.standing === "property") return [];
  const lines: ReportLine[] = [];
  const idx = rungIndex(rom.standing);

  // Being kept and then ignored is its own injury, and the higher the rung the worse it reads.
  if (p.bond.weeks_since_kindness > 4) {
    const bite = idx * 0.6;
    p.bond.hope = clamp(p.bond.hope - bite, 0, 100);
    shiftDominion(s, p, -1, "you haven't been near her in a month");
    if (p.bond.weeks_since_kindness === 8) {
      lines.push(line(`${p.name} is your ${RUNG_BY_ID[rom.standing].name.toLowerCase()} and you haven't been near her in two months, so she's begun to think you've lost interest in her.`, "warning", 7, p.id));
    }
  } else if (idx >= 3) {
    p.bond.hope = clamp(p.bond.hope + 1.5, 0, 100);
    shove(p.psyche, 0.15);
  }

  // A wife earns dominion simply by being one — the standing is real and it accumulates.
  if (idx >= 5) shiftDominion(s, p, 0.8, "being your wife");

  return lines;
}
