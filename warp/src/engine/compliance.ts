/**
 * WHETHER SHE DOES WHAT SHE'S TOLD.
 *
 * In the original a slave's devotion and trust decided how she took an order, every time: a devoted
 * one did it gladly, an accepting one did it, an ambivalent one did it grudgingly, a resistant one
 * did it only if she was afraid enough and otherwise fought, and a terrified one did anything at
 * all, crying. In Warp, with a model writing the scene, every slave did what she was told and liked
 * it: a resentful woman thanked you, a frightened one smiled. Nothing ever needed punishing.
 *
 * Now the game decides her stance, the narrator is told it as fact, and she doesn't come round on
 * her own: what she won't do happens only if you make it happen, with your hands, the guards or a
 * punishment. Trust and fear both buy obedience: a woman who trusts you does what you ask, and so
 * does one who's terrified of you; the ones in between are where the friction is. Her behavioural
 * flaw (data/behavior) adds its own, and so does being spoiled: a slave indulged for weeks and never
 * disciplined starts pushing her luck.
 *
 * Each week a slave whose stance is friction may misbehave: shirk her work, talk back, steal, preach.
 * It costs you something, it goes in the report, and it can come to you as something to punish.
 */
import type { Person, SaveState } from "./types";
import { experienced, SEX_TRADES } from "./character";
export { experienced };
import { daunted, read } from "./obedience";
import { latitudeOf } from "./voice";
import { clamp } from "./psyche";
import { rng } from "./rng";
import { BEHAVIOR_FLAW_BY_ID } from "../data/behavior";

export type Stance = "hollow" | "eager" | "obedient" | "reluctant" | "terrified" | "resists" | "fights" | "free";

export interface Obeys {
  stance: Stance;
  /** Spoiled: indulged for weeks with no discipline, and testing how far that goes. */
  pushes: boolean;
  /** The words for the narrator. */
  line: string;
  /** A few words for the screen. */
  label: string;
}

const LINE: Record<Stance, string> = {
  hollow: "She's mindbroken, so she does whatever she's told without a flicker, and there's nobody left behind her eyes to mind it.",
  eager: "She wants to please, so she does what she's told quickly and well, and she likes being told, and it shows in how she does it.",
  obedient: "She obeys, and does what she's told properly without needing to be told twice, but whatever she doesn't like still shows on her face while she does it.",
  reluctant: "She obeys, but slowly and grudgingly, stalling and needing to be told twice and doing it badly or with a sullen face, and she tries to wriggle out of whatever she hates.",
  terrified: "She obeys because she's terrified of the owner, so she does it at once, shaking and sometimes crying, apologising and begging not to be hurt, and anyone watching can see it's fear that moves her rather than any willingness.",
  resists: "She doesn't want to obey, and it shows. She stalls, makes excuses, begs to be let off and pulls away, and she does what she hates only when she's made to, by being held, threatened or punished into it.",
  fights: "She refuses, and says no and argues and pulls away, and she may try to run or hit out, so whatever she hates only happens if the owner forces it, with his own hands, restraints or the guards, or punishes her into it, and she hates him for it.",
  free: "She isn't bound to obey, so she does what the owner asks if she wants to, and says no if she'd rather not.",
};

const LABEL: Record<Stance, string> = {
  hollow: "does anything", eager: "eager to obey", obedient: "obeys", reluctant: "obeys grudgingly",
  terrified: "obeys out of terror", resists: "resists you", fights: "will fight you", free: "free to say no",
};

/** How she takes an order right now. */
export function obeys(s: SaveState, p: Person): Obeys {
  const r = read(p, s.memory[p.id]);
  const lat = latitudeOf(p);
  let stance: Stance;
  // Leave to say no is something he gave her. With a gun to her head it's gone: a woman held by
  // terror obeys like it, whatever latitude or say she had before.
  // Hatred isn't something holding her in place, so a woman who hates him and is terrified of him
  // is held by the terror alone.
  const terror = p.bond.fear >= 60 && (r.fragility >= 0.5 || p.bond.bond <= 0);
  if (p.psyche.state === "broken") stance = "hollow";
  else if (lat === "free" && !terror) stance = "free";
  else {
    const fear = p.bond.fear;
    // Fear raises the devotion reading (it buys compliance), so terror is read first: a woman whose
    // obedience is mostly fear obeys like it, however devoted the number looks. (Warp's trust falls
    // with resentment, not only with fear, so it's fear itself that's read here.)
    const terrified = terror || (fear >= 60 && r.fragility >= 0.5);
    const dev = r.devotion;
    if (terrified) stance = "terrified";
    else if (dev >= 50) stance = "eager";
    else if (dev >= 20) stance = "obedient";
    else if (dev > -20) stance = "reluctant";
    else if (dev <= -50 && fear < 35) stance = "fights";
    else stance = "resists";
  }
  const flaw = p.persona.behavior?.flaw ? BEHAVIOR_FLAW_BY_ID[p.persona.behavior.flaw] : undefined;
  const assertive = !!flaw && ["arrogant", "bitchy", "liberated", "bossy", "spiteful"].includes(flaw.id);
  const pushes = ["eager", "obedient", "reluctant", "free"].includes(stance) && (p.bond.indulged ?? 0) >= 45 && p.bond.weeks_since_cruelty >= 6
    && (assertive || p.persona.conscience < 0.45 || lat !== "slave" || p.bond.resentment > 25);
  const parts = [LINE[stance]];
  const pro = experienced(p) && ["obedient", "reluctant", "resists", "terrified"].includes(stance);
  if (flaw && stance !== "hollow" && !(pro && flaw.id === "devout")) parts.push(`Because of her flaw, ${flaw.friction}.`);
  else if (p.persona.behavior?.flaw && stance !== "hollow" && !(pro && p.persona.behavior.flaw === "devout")) parts.push(`Her flaw (${p.persona.behavior.flaw}) gets in the way of doing what she's told.`);
  if (pushes) parts.push("She's been indulged for weeks and never disciplined, and she's started pushing her luck. She bargains, sulks, drags her feet and ignores small orders to see what she can get away with.");
  if (pro) parts.push(professional(p, stance, flaw));
  if (!["hollow", "eager", "free"].includes(stance) && !pro) parts.push("This is where she stands however the scene goes, and a kindness or a gift or a nice word in the moment leaves it where it is, because she stays as unwilling as she was and takes no pleasure in what she never wanted. What happens then is up to the owner, who can force it, call the guards or punish her.");
  return { stance, pushes, line: parts.join(" "), label: pushes ? `${LABEL[stance]}, pushing her luck` : LABEL[stance] };
}

/**
 * THE PROFESSIONAL. Two of a house's whores, a porn actress and a girl who'd done full service since
 * she was sixteen, were written as church girls who had to be held down for a blowjob, because how
 * she takes orders was read from devotion and nothing else, and "she takes no pleasure in what she
 * never wanted" was said of anyone who didn't love the owner. A woman whose trade was sex doesn't
 * keep her resentment in her cunt. She keeps it in her face and her mouth and the way she talks
 * about you afterwards, and in bed she does it the way she's always done it.
 */
function professional(p: Person, stance: Stance, flaw?: { id: string }): string {
  const trade = SEX_TRADES.test(p.origin.career ?? "") ? `she was a ${p.origin.career} before this, and sex was her living` : "she's had more sex than most people ever will, and it shows";
  const lead = stance === "terrified"
    ? `Sex is the one thing her fear doesn't make clumsy, though, because ${trade}, so when it comes to it she falls back on what her body already knows how to do, and does it well, shaking or not.`
    : `Sex itself isn't the thing she holds back, though, because ${trade}, so whatever she thinks of the owner, when it comes to it she gets on with it like the professional she is, gets herself wet or gets him hard, knows exactly what to do with her mouth and her hips and her hands, and puts on the show she was trained to put on, moaning in the right places and looking up at the right moments.`;
  const body = " Her body's done this so often that it often enjoys it whether her head wants it to or not, and she can come and hate him in the same breath, so the sulking and the slowness and the resentment show around the sex, in her face and her silences and how she talks about him to the other girls, rather than turning her into a girl who's never been touched.";
  const pious = flaw?.id === "devout" ? " Her religion doesn't hold her back from any of it, because in her the faith and the appetite long since became the same thing, so she's as likely to thank God for the cock as to pray for more of it." : "";
  return lead + body + pious;
}

/** For her card. */
export function obeysLine(s: SaveState, p: Person): string {
  if (s.player.owned_by === p.id) return "";
  return `HOW SHE TAKES ORDERS. The game decides this, so write her this way. ${obeys(s, p).line} Whether she obeys is decided here, but how it sounds is up to her, in her own words and voice and the habits from the rest of her card rather than a stock slave's lines, so two slaves who both resist will sound nothing like each other.`;
}

/** Whether an act she's made to do is forced on her. */
export function forced(stance: Stance, p?: Person): boolean {
  // A professional who resists you still does the sex herself; only one fighting you has it forced.
  if (p && experienced(p) && stance === "resists") return false;
  return stance === "resists" || stance === "fights";
}

/* ── the week ─────────────────────────────────────────────────────────────────────────────── */

const BASE: Record<Stance, number> = { hollow: 0, eager: 0.02, obedient: 0.06, reluctant: 0.2, terrified: 0.03, resists: 0.32, fights: 0.5, free: 0 };

export interface Misdeed { what: string; kind: "shirked" | "refused" | "flaw" | "mouthed" | "drank" | "snuck out" | "fucked" | "bullied" | "fought" | "snooped" | "stole" | "jealous"; cut: number }

const strength = (p: Person, ...ids: string[]) => Math.max(0, ...p.persona.fetishes.filter((f) => ids.includes(f.name)).map((f) => f.strength));
const housemates = (s: SaveState, p: Person) => Object.values(s.people).filter((o) => o.id !== p.id && (o.status === "owned" || o.status === "indentured") && o.age >= 18 && s.player.owned_by !== o.id);
const firstName = (p: Person) => p.name.split(" ")[0];

/** What in her makes trouble even when she likes you: a bossy streak, jealousy, a sex drive the
 *  house doesn't feed, a thief's fingers, a nose in other people's business. A devoted woman isn't
 *  a good one; she just misbehaves for different reasons from a resentful one. Each with what she
 *  did, how much of her week's work it cost, and how much it adds to her chance. */
function temptations(s: SaveState, p: Person, sells: boolean): { d: Misdeed; w: number; add: number }[] {
  const out: { d: Misdeed; w: number; add: number }[] = [];
  const mates = housemates(s, p);
  const r = read(p, s.memory[p.id]);
  const quirk = p.persona.quirk?.id;
  const sflaw = p.persona.flaw?.id;
  const bossy = Math.max(strength(p, "dom", "sadist", "disciplinarian", "rigger"), quirk === "mean girl" ? 60 : 0);
  if (bossy >= 40 && mates.length) {
    const v = mates.sort((a, b) => a.bond.fear - b.bond.fear || a.id.localeCompare(b.id))[0];
    out.push({ d: { what: `bullied ${firstName(v)} all week, made her do her chores and slapped her when she argued`, kind: "bullied", cut: 0.95 }, w: bossy / 30, add: bossy / 900 });
  }
  const enemy = s.edges.filter((e) => e.from === p.id && e.warmth < -25 && s.people[e.to] && mates.some((m) => m.id === e.to)).sort((a, b) => a.warmth - b.warmth)[0];
  if (enemy) out.push({ d: { what: `picked a fight with ${firstName(s.people[enemy.to])} in the dormitory, and it took two guards to pull them apart`, kind: "fought", cut: 0.85 }, w: 2 - enemy.warmth / 40, add: -enemy.warmth / 900 });
  // Someone else is the favourite, and she isn't.
  const fav = mates.find((m) => m.romance && m.romance.standing !== "property");
  if (fav && r.devotion >= 30 && (!p.romance || p.romance.standing === "property")) out.push({ d: { what: `cut up the dress ${firstName(fav)} was going to wear up to your suite, and put it back on the hanger`, kind: "jealous", cut: 1 }, w: 1.5 + r.devotion / 50, add: 0.05 });
  const horny = Math.max(strength(p, "cumslut", "buttslut", "freeuse", "gangbang", "exhibitionism"), quirk === "perverted" ? 60 : 0, p.persona.paraphilia ? 70 : 0);
  if (horny >= 45 && !/please you|Concubine/.test(p.assignment)) out.push({ d: { what: "was caught in a supply closet with one of the guards on his shift, and wasn't sorry", kind: "fucked", cut: 0.9 }, w: horny / 30, add: horny / 1000 });
  if (r.flight_risk > 0.15 || (p.bond.hope > 60 && daunted(p, s.memory[p.id]) < 0.4)) out.push({ d: { what: "slipped out past the service desk, spent the night down in the city and came back at dawn smelling of someone's bar", kind: "snuck out", cut: 0.8 }, w: 1 + r.flight_risk * 4, add: r.flight_risk * 0.12 });
  if (strength(p, "voyeur") >= 40 || p.persona.gregariousness > 0.75) out.push({ d: { what: "was found going through the papers on your desk", kind: "snooped", cut: 1 }, w: 1, add: 0.02 });
  if (sells || strength(p, "findom") >= 40) out.push({ d: { what: "skimmed her clients' tips and hid the money in her mattress", kind: "stole", cut: 0.9 }, w: 1.2, add: 0.03 });
  if (p.persona.conscience < 0.4 || sflaw === "crude") out.push({ d: { what: "stole a bottle from your bar and got drunk in the laundry with two of the kitchen staff", kind: "drank", cut: 0.7 }, w: 1, add: 0.03 });
  if (sflaw === "bratty") out.push({ d: { what: "argued with every order the staff gave her this week and did each one as slowly as she could", kind: "mouthed", cut: 0.8 }, w: 2.5, add: 0.08 });
  return out;
}

/** Did she misbehave this week, and what did it cost. Mutates her record when she did. */
export function misbehave(s: SaveState, p: Person): Misdeed | null {
  if (p.age < 18 || s.player.owned_by === p.id) return null;
  const o = obeys(s, p);
  const flaw = p.persona.behavior?.flaw ? BEHAVIOR_FLAW_BY_ID[p.persona.behavior.flaw] : undefined;
  const sells = /whore|public servant/.test(p.assignment) || ["brothel", "arcade", "club"].includes(p.facility ?? "");
  const tempt = o.stance === "hollow" || o.stance === "free" ? [] : temptations(s, p, sells);
  const chance = clamp(BASE[o.stance] + (o.pushes ? 0.2 : 0) + (flaw && o.stance !== "hollow" && o.stance !== "free" ? 0.08 : 0)
    + Math.min(0.14, tempt.reduce((n, x) => n + x.add, 0)), 0, 0.7);
  const r = rng(`misbehave:${p.id}:${s.arcology.week}`);
  // Spoiling drifts down on its own, slowly.
  p.bond.indulged = Math.max(0, (p.bond.indulged ?? 0) * 0.96);
  if (!r.chance(chance)) return null;
  let d: Misdeed;
  // What she does comes from who she is first; a woman who simply won't do as she's told does the
  // old things, shirking, mouthing off and turning clients away.
  const defiant = ["reluctant", "resists", "fights"].includes(o.stance);
  if (flaw && r.chance(0.35)) d = { what: flaw.misdeed, kind: "flaw", cut: 0.85 };
  else if (tempt.length && r.chance(defiant ? 0.45 : 0.85)) d = r.weighted(tempt, (x) => x.w).d;
  else if (sells && r.chance(0.6)) d = { what: "turned clients away and wouldn't do what they paid for", kind: "refused", cut: 0.6 };
  else if (o.pushes || r.chance(0.4)) d = { what: "talked back to the staff in front of the others, and made a point of it", kind: "mouthed", cut: 0.9 };
  else d = { what: "did half her work and hid the rest", kind: "shirked", cut: 0.55 };
  p.misbehaved = { week: s.arcology.week, what: d.what, kind: d.kind };
  return d;
}
