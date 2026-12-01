/**
 * WHAT HER MONEY DOES.
 *
 * An allowance used to be a number going in and a line going out: she "spent ¤12,000 on jewellery",
 * the jewellery never existed, and she was the same woman the week after. Now what she buys stays:
 * it's on her page, on her card for every scene, and the things for her room are in her room. What
 * she buys is hers: a foot-proud girl gets a pedicure and an anklet, a rigger buys rope, a devout
 * one candles for a shrine, a slow one sweets and a fortune-teller who takes her for half her purse.
 *
 * And money in a slave's hand makes things happen. She buys you something, and what it is says what
 * she wants from you, as directly as she dares (engine/nature). She buys a friend a present, or a
 * round for the whole house. One who doesn't trust you puts it aside, careful nobody sees how much,
 * and one day a guard takes some of it to look the other way. The women who aren't paid notice who
 * is. And week after week of her own money changes her: more hope, a little spoiled, a woman who
 * carries herself like she has choices.
 */
import type { Person, SaveState } from "./types";
import type { Rng } from "./rng";
import { read, applyTreatment } from "./obedience";
import { remember } from "./memory";
import { moveEdge, getEdge, startRumor } from "./social";
import { roomOf } from "./rooms";
import { reachOf, dimOf } from "./nature";
import { clamp } from "./psyche";
import { INVERTED } from "../data/inverted";

export type BelongingKind = "wear" | "room" | "body" | "toy" | "keepsake" | "treat" | "gift";
export interface Belonging { what: string; kind: BelongingKind; week: number; cost: number; for?: string }
export type Line = { text: string; tone: "good" | "neutral" | "bad" };

const fet = (p: Person, ...ids: string[]) => Math.max(0, ...p.persona.fetishes.filter((f) => ids.includes(f.name) && !f.inverted).map((f) => f.strength)) / 50;
const beh = (p: Person, ...ids: string[]) => (ids.includes(p.persona.behavior?.flaw ?? p.persona.behavior?.quirk ?? "") ? 2.5 : 0);
const job = (p: Person, re: RegExp) => (re.test(p.origin.career ?? "") ? 2 : 0);

interface Item { what: string; kind: BelongingKind; tier: 1 | 2 | 3; w: (p: Person) => number }

/** What she might buy herself, and who buys it. tier: 1 small, 2 a real purchase, 3 a big one. */
const ITEMS: Item[] = [
  // anyone
  { what: "a dress she had made to measure", kind: "wear", tier: 3, w: () => 1 },
  { what: "lingerie she picked herself", kind: "wear", tier: 2, w: () => 1 },
  { what: "perfume", kind: "body", tier: 1, w: () => 0.8 },
  { what: "a pair of earrings", kind: "wear", tier: 2, w: () => 0.8 },
  { what: "something soft to sleep in", kind: "wear", tier: 1, w: () => 0.8 },
  { what: "flowers for her room, every week now", kind: "room", tier: 1, w: () => 0.6 },
  { what: "good chocolate, which she doesn't share", kind: "treat", tier: 1, w: () => 0.6 },
  { what: "a framed photograph from home", kind: "room", tier: 1, w: (p) => (p.age < 30 ? 0.8 : 0.5) },
  { what: "a rug for the floor by her bed", kind: "room", tier: 2, w: () => 0.5 },
  // her kinks
  { what: "a pedicure, and polish for her toes", kind: "body", tier: 1, w: (p) => 3 * fet(p, "footworship") },
  { what: "a gold anklet", kind: "wear", tier: 2, w: (p) => 3 * fet(p, "footworship") },
  { what: "toe rings", kind: "wear", tier: 1, w: (p) => 2 * fet(p, "footworship") },
  { what: "a pair of thigh boots", kind: "wear", tier: 3, w: (p) => 3 * fet(p, "boots") },
  { what: "boot polish and a horsehair brush", kind: "keepsake", tier: 1, w: (p) => 2 * fet(p, "boots") },
  { what: "a latex dress", kind: "wear", tier: 3, w: (p) => 3 * fet(p, "latex") },
  { what: "coils of jute rope, kept on her shelf", kind: "toy", tier: 1, w: (p) => 3 * fet(p, "rigger", "bondage") },
  { what: "a small padlock on a chain for her neck", kind: "wear", tier: 1, w: (p) => 3 * fet(p, "keyholder", "chastity") },
  { what: "a ledger, for every coin anyone's spent on her", kind: "keepsake", tier: 1, w: (p) => 3 * fet(p, "findom") },
  { what: "baby clothes, folded in a drawer", kind: "room", tier: 1, w: (p) => 3 * fet(p, "pregnancy") },
  { what: "a dress you can see through", kind: "wear", tier: 2, w: (p) => 3 * fet(p, "exhibitionism") + beh(p, "exhibitionist") },
  { what: "a teapot and good tea, for whoever comes to her room", kind: "room", tier: 1, w: (p) => 2.5 * fet(p, "mommydom", "lactation") },
  { what: "a collar with a bell she picked herself", kind: "wear", tier: 1, w: (p) => 3 * fet(p, "petplay") },
  { what: "a hairbrush with a hard wooden back", kind: "toy", tier: 1, w: (p) => 2.5 * fet(p, "masochist", "spanking") },
  { what: "a riding crop", kind: "toy", tier: 1, w: (p) => 3 * fet(p, "sadist", "disciplinarian") },
  { what: "a pair of opera glasses", kind: "keepsake", tier: 2, w: (p) => 3 * fet(p, "voyeur") },
  { what: "a silk robe and a cushion for her feet", kind: "wear", tier: 2, w: (p) => 3 * fet(p, "goddess", "furniture") },
  { what: "a good knife, which she keeps sharp", kind: "keepsake", tier: 2, w: (p) => 3 * fet(p, "knifeplay") },
  { what: "candles, a great many candles", kind: "room", tier: 1, w: (p) => 3 * fet(p, "wax") },
  { what: "a push-up bra a size too small, on purpose", kind: "wear", tier: 1, w: (p) => 2.5 * fet(p, "boobs") },
  { what: "a strap-on, in a box under the bed", kind: "toy", tier: 2, w: (p) => 3 * fet(p, "pegging") },
  { what: "a makeup case far bigger than her own face needs", kind: "keepsake", tier: 2, w: (p) => 3 * fet(p, "sissy") },
  { what: "a toy she uses when nobody's looking", kind: "toy", tier: 1, w: (p) => 1.5 * fet(p, "buttslut", "cumslut", "denial") },
  // her ways
  { what: "a long mirror for her room", kind: "room", tier: 2, w: (p) => beh(p, "vain", "radiant") },
  { what: "a day at the salon", kind: "body", tier: 2, w: (p) => beh(p, "vain", "radiant") + 0.4 },
  { what: "sweets, a lot of sweets", kind: "treat", tier: 1, w: (p) => beh(p, "gluttonous") + (dimOf(p) ? 1.5 : 0) },
  { what: "charms, and a deck of cards she reads every morning", kind: "keepsake", tier: 1, w: (p) => beh(p, "superstitious", "intuitive") },
  { what: "candles and a little shrine in the corner of her room", kind: "room", tier: 1, w: (p) => beh(p, "devout") },
  { what: "a deep chair she sleeps in through half her shifts", kind: "room", tier: 2, w: (p) => beh(p, "lazy", "serene") },
  { what: "books the owner might not like her reading", kind: "keepsake", tier: 1, w: (p) => beh(p, "liberated", "advocate") },
  { what: "a planner, with everyone's week in it", kind: "keepsake", tier: 1, w: (p) => beh(p, "bossy", "commanding") },
  { what: "running shoes and a set of weights", kind: "wear", tier: 2, w: (p) => beh(p, "fitness") + job(p, /athlete|trainer|soldier/) },
  // who she was
  { what: "books, and a lamp to read them by", kind: "room", tier: 1, w: (p) => (p.persona.education > 60 ? 1.5 : 0) + job(p, /student|teacher|librarian|journalist|lawyer/) },
  { what: "paints and a canvas", kind: "room", tier: 2, w: (p) => job(p, /artist|painter|designer/) },
  { what: "dance shoes", kind: "wear", tier: 2, w: (p) => job(p, /dancer|stripper|cheerleader/) },
  { what: "spices and a good pan", kind: "keepsake", tier: 1, w: (p) => job(p, /cook|chef|housewife/) },
  { what: "a tablet", kind: "keepsake", tier: 2, w: (p) => job(p, /programmer|gamer|camgirl|influencer/) },
  { what: "a stethoscope, for reasons she keeps to herself", kind: "keepsake", tier: 1, w: (p) => job(p, /nurse|doctor/) },
];

/** What she gives the owner, when she's of a mind to. Her kink aimed at you, as far as she dares. */
const GIFTS: Record<string, string> = {
  sissy: "a pair of satin panties and a lipstick, in your size",
  footworship: "a pot of foot cream, on your pillow: her feet, your hands, is the idea",
  boots: "a tin of boot polish and a brush, set beside your chair",
  keyholder: "a lock for you, a cage or a belt, whichever fits your body, in a box with a ribbon",
  chastity: "a little lock, and its key, for you to keep",
  petplay: "a leash with a tag on it that matches her collar",
  submissive: "a cushion to kneel on, put down beside your chair",
  mommydom: "a warm scarf, and she watched you put it on",
  lactation: "a warm scarf, and she watched you put it on",
  findom: "an itemised bill, for her time this week",
  rigger: "a coil of soft rope, tied in a bow",
  bondage: "a pair of padded cuffs",
  dom: "a wooden paddle with your name burned into it",
  disciplinarian: "a wooden paddle with your name burned into it",
  sadist: "a pair of clamps, gift-wrapped",
  goddess: "a portrait of herself, framed, for your wall",
  praise: "something she made herself, held out for you to say it's good",
  pregnancy: "a pair of tiny knitted socks",
  latex: "a pair of latex gloves, in your size",
  masochist: "a cane, laid across your desk",
  spanking: "a hairbrush with a hard back, laid across your desk",
  facesitting: "a cushion for your head, so you'll be comfortable lying down",
  furniture: "a little footstool, and she sat with her feet on you anyway",
  boobs: "a bra she wants your opinion on, while she's wearing it",
  exhibitionism: "photographs of herself, the kind you'd keep in a drawer",
};
const PLAIN_GIFTS = ["a good bottle of something old", "a book she thought you'd like", "cufflinks", "a fountain pen", "a silk tie", "a watch strap, hand-stitched"];

export function belongingsOf(p: Person): Belonging[] { return (p.belongings ??= []); }

function own(p: Person, b: Belonging): void {
  const list = belongingsOf(p);
  list.push(b);
  if (list.length > 30) list.splice(0, list.length - 30);
}

const owned = (s: SaveState, p: Person) => Object.values(s.people).filter((x) => x.id !== p.id && x.age >= 18 && (x.status === "owned" || x.status === "indentured"));
const firstName = (p: Person) => p.name.split(" ")[0];
const money = (n: number) => `¤${n.toLocaleString()}`;

/** Why she's saving, if she is. */
export function savingMotive(s: SaveState, p: Person): "a way out" | "something big" | undefined {
  const r = read(p, s.memory[p.id]);
  if (r.trust < -10 && (p.bond.resentment > 30 || p.persona.behavior?.flaw === "liberated")) return "a way out";
  if (p.saving_for === "something big") return "something big";
  return undefined;
}

/** Weekly, after she's been paid: what she does with it. */
export function spendWeek(s: SaveState, p: Person, r: Rng): Line[] {
  const out: Line[] = [];
  const week = s.arcology.week;
  const allowance = Math.max(1, p.allowance ?? 0);
  const purse = () => Math.max(0, Math.round(p.purse ?? 0));
  const take = (share: number) => { const n = Math.round((purse() * share) / 100) * 100; p.purse = purse() - n; return n; };
  const mem = s.memory[p.id];
  const rd = read(p, mem);
  p.allowance_weeks = (p.allowance_weeks ?? 0) + 1;

  // What it does to her, week after week: something to hope with, and a little spoiling.
  p.bond.hope = clamp(p.bond.hope + 0.8, 0, 100);
  p.bond.indulged = clamp((p.bond.indulged ?? 0) + Math.min(1.5, Math.max(0, Math.log10(allowance / 500))), 0, 100);

  // Saving, and what she's saving for.
  const motive = savingMotive(s, p);
  const was = p.saving_for;
  p.saving_for = motive;
  if (was === "a way out" && !motive) {
    out.push({ text: `${p.name} has stopped putting her allowance aside. Whatever she was saving for, she doesn't need it any more.`, tone: "good" });
    if (mem) remember(mem, { content: "I stopped saving to get away from the owner. I don't need to.", week, importance: 6, charge: "warm" });
  } else if (motive === "a way out" && was !== motive) {
    out.push({ text: `${p.name} has started keeping her allowance instead of spending it, and she's careful nobody sees how much there is.`, tone: "bad" });
    if (mem) remember(mem, { content: "I'm saving every coin the owner gives me. It's for getting out.", week, importance: 7, charge: "cold" });
    return out;
  }

  // A slow girl and her money are soon parted.
  if (dimOf(p) && purse() > allowance && r.chance(0.12)) {
    const n = take(0.3 + r() * 0.3);
    const who = r.pick(["a fortune-teller on the concourse", "a man who said he could get her a better room", "a girl who sold her a 'lucky' bracelet", "a card game in the kitchens"]);
    out.push({ text: `${p.name} lost ${money(n)} of her allowance to ${who}, and doesn't quite understand how.`, tone: "bad" });
    if (mem) remember(mem, { content: `I gave ${money(n)} to ${who}. I thought it was a good idea.`, week, importance: 4, charge: "dull" });
    return out;
  }

  // Saving to get out: a guard takes some of it to look the other way.
  if (motive === "a way out") {
    if (purse() >= 4 * allowance && r.chance(0.15)) {
      const n = take(0.25);
      const buys = r.pick(["an hour off the cameras", "a call home on his phone", "a look at the service corridors", "the shift rota for the lower doors"]);
      out.push({ text: `Security says one of the guards took money from ${p.name}. ${money(n)}, and what she got for it was ${buys}.`, tone: "bad" });
      startRumor(s, `${p.name} has been paying a guard for ${buys}`, { about: p.id, from: p.id, truth: "true", charge: -1 });
      if (mem) remember(mem, { content: `I paid a guard ${money(n)} for ${buys}.`, week, importance: 7, charge: "sharp" });
    }
    return out;
  }

  // Saving up for something big, and buying it when she has enough.
  if (!p.saving_for && r.chance(0.04)) { p.saving_for = "something big"; return out; }
  if (p.saving_for === "something big") {
    if (purse() < 6 * allowance) return out;
    p.saving_for = undefined;
    return [...out, ...buyFor(s, p, r, 3, purse() * 0.7, false, take, true)];
  }

  // Paying is what does it for her: she hands you her money, as directly as she dares.
  const pays = p.persona.fetishes.find((f) => f.name === "findom" && f.inverted && f.strength >= 30);
  if (pays && purse() >= 100 && r.chance(0.3)) {
    const reach = reachOf(s, p, pays.strength);
    if (reach !== "held" && reach !== "kept") {
      const n = take(reach === "hints" ? 0.2 + r() * 0.2 : 0.5 + r() * 0.4);
      s.arcology.cash += n;
      out.push({ text: reach === "hints"
        ? `${money(n)} of ${p.name}'s allowance turned up on your desk in an envelope with no note. She hasn't mentioned it.`
        : `${p.name} emptied ${money(n)} of her allowance into your hand and asked you to take more next time.`, tone: "good" });
      if (mem) remember(mem, { content: `I gave the owner ${money(n)} of my own money. It's the best part of my week.`, week, importance: 6, charge: "bright" });
      return out;
    }
  }

  // A present for you, when she trusts you enough, and what it is says what she wants from you.
  if ((rd.trust >= 30 || rd.devotion >= 50) && r.chance(0.12)) {
    const n = take(0.1 + r() * 0.15);
    if (n >= 100) {
      const giftOf = (f: Person["persona"]["fetishes"][number]) => (f.inverted ? INVERTED[f.name]?.gift : GIFTS[f.name]);
      const aimed = p.persona.fetishes.filter((f) => giftOf(f) && f.strength >= 30).map((f) => ({ f, reach: reachOf(s, p, f.strength) })).filter((x) => x.reach !== "held" && x.reach !== "kept").sort((a, b) => b.f.strength - a.f.strength)[0];
      const what = aimed ? giftOf(aimed.f)! : r.pick(PLAIN_GIFTS);
      const how = !aimed ? "She gave it to you herself." : aimed.reach === "hints" ? "She left it without a note, and didn't say a word about it after." : "She put it in your hands and watched your face.";
      own(p, { what, kind: "gift", week, cost: n, for: "owner" });
      out.push({ text: `${p.name} bought you something with her allowance: ${what}. ${how}`, tone: "good" });
      if (mem) remember(mem, { content: `I bought the owner ${what}. I want to see what he does with it.`, week, importance: 6, charge: "bright" });
      return out;
    }
  }

  // A present for a friend.
  const friends = owned(s, p).filter((x) => (getEdge(s.edges, p.id, x.id)?.warmth ?? 0) >= 25);
  if (friends.length && r.chance(0.12)) {
    const f = r.pick(friends);
    const n = take(0.08 + r() * 0.1);
    if (n >= 100) {
      const what = r.pick(["a scarf", "a bottle of perfume", "a hair clip", "chocolate", "a book", "a pair of earrings", "something for her room"]);
      own(p, { what, kind: "gift", week, cost: n, for: f.id });
      moveEdge(s.edges, p.id, f.id, { warmth: 6, trust: 4 });
      moveEdge(s.edges, f.id, p.id, { warmth: 10, trust: 5 });
      out.push({ text: `${p.name} bought ${firstName(f)} ${what} out of her allowance.`, tone: "good" });
      if (mem) remember(mem, { content: `I bought ${firstName(f)} ${what} with my own money.`, week, importance: 4, charge: "warm" });
      const fm = s.memory[f.id];
      if (fm) remember(fm, { content: `${firstName(p)} bought me ${what} with her own money.`, week, importance: 5, charge: "warm" });
      // A possessive one doesn't like watching her friend be generous with someone else.
      const sore = owned(s, p).find((x) => x.id !== f.id && x.persona.behavior?.flaw === "possessive" && (getEdge(s.edges, x.id, p.id)?.warmth ?? 0) > 20);
      if (sore) { moveEdge(s.edges, sore.id, f.id, { warmth: -8 }); out.push({ text: `${firstName(sore)} saw it, and has been cold to ${firstName(f)} since.`, tone: "neutral" }); }
      return out;
    }
  }

  // A round for the whole house.
  const house = owned(s, p);
  if (house.length >= 2 && (p.persona.gregariousness ?? 0.5) > 0.65 && r.chance(0.1)) {
    const n = take(0.15 + r() * 0.1);
    if (n >= 100) {
      const what = r.pick(["a cake for the whole kitchen", "a round of drinks for everyone off shift", "takeaway for the whole house, on a night the food was bad", "flowers for every room on her floor"]);
      for (const x of house) moveEdge(s.edges, x.id, p.id, { warmth: 3 });
      out.push({ text: `${p.name} bought ${what}, out of her own allowance.`, tone: "good" });
      startRumor(s, `${p.name} paid for ${what} with her own money`, { about: p.id, from: p.id, truth: "true", charge: 1, salience: 3 });
      own(p, { what, kind: "treat", week, cost: n, for: "household" });
      return out;
    }
  }

  // The ones who aren't paid notice who is.
  const unpaid = house.filter((x) => !(x.allowance ?? 0) && week - (x.envied_week ?? -99) >= 4 && ((x.bond.resentment ?? 0) > 30 || ["spiteful", "bitchy", "possessive", "arrogant"].includes(x.persona.behavior?.flaw ?? "")));
  if (unpaid.length && r.chance(0.08)) {
    const x = r.pick(unpaid);
    x.envied_week = week;
    moveEdge(s.edges, x.id, p.id, { warmth: -8, trust: -4 });
    x.bond.resentment = clamp(x.bond.resentment + 2, 0, 100);
    out.push({ text: `${firstName(x)} has noticed ${firstName(p)} gets paid and she doesn't, and has been saying so.`, tone: "bad" });
    startRumor(s, `${p.name} gets an allowance from the owner, and nobody else does`, { about: p.id, from: x.id, truth: "true", charge: -1, salience: 4 });
    return out;
  }

  // Most weeks, something for herself.
  const findom = p.persona.fetishes.some((f) => ["findom", "tribute junkie"].includes(f.name) && f.strength >= 30) || p.persona.paraphilia === "tribute junkie";
  if (r.chance(findom ? 0.8 : 0.6)) {
    // What she can afford sets how big a thing she looks for; what she picks sets what it costs.
    const budget = purse() * ((findom ? 0.45 : 0.3) + r() * 0.2);
    const tier = budget < 0.3 * allowance ? 1 : budget < 1.5 * allowance ? 2 : 3;
    out.push(...buyFor(s, p, r, tier, budget, findom, take));
  }
  return out;
}

/** The price of a thing, against what she's paid: small things are pocket money, big ones take saving. */
const PRICE: Record<1 | 2 | 3, [number, number]> = { 1: [0.04, 0.2], 2: [0.3, 1.2], 3: [1.5, 4] };

function buyFor(s: SaveState, p: Person, r: Rng, tier: number, budget: number, findom: boolean, take: (share: number) => number, big = false): Line[] {
  const week = s.arcology.week;
  const purse = Math.max(1, p.purse ?? 0);
  const fits = ITEMS.filter((i) => i.tier <= tier && !belongingsOf(p).some((b) => b.what === i.what));
  if (!fits.length) return [];
  const item = r.weighted(fits, (i) => Math.max(0.01, i.w(p)) * (i.tier === tier ? 3 : tier - i.tier === 1 ? 0.6 : 0.15));
  const [lo, hi] = PRICE[item.tier];
  const price = big ? budget : Math.min(budget, Math.max(1, p.allowance ?? 0) * (lo + r() * (hi - lo)));
  const cost = take(Math.min(0.9, price / purse));
  if (cost < 100) return [];
  own(p, { what: item.what, kind: item.kind, week, cost });
  if (item.kind === "room") roomOf(p).touches.push({ text: `${item.what} (she bought it herself)`, week });
  const mem = s.memory[p.id];
  if (mem) remember(mem, { content: `I bought ${item.what} with my own money.`, week, importance: findom ? 5 : 3, charge: "bright" });
  const them = /(s|pair of .*)$/.test(item.what.split(",")[0].trim()) ? "them" : "it";
  const shows = item.kind === "wear" ? ` She's been wearing ${them}.` : item.kind === "room" ? " It's in her room now." : item.kind === "body" ? " It shows." : "";
  if (tier === 3) applyTreatment(p, { kind: "kindness", size: 1, why: "she bought herself something she'd wanted a long time" }, week);
  return [{ text: `${p.name} spent ${money(cost)} of her allowance on ${item.what}.${shows}${findom ? " She made sure you saw the receipt." : ""}`, tone: "neutral" }];
}

/** For her card: what she's bought and what she's doing with her money. */
export function belongingsLine(s: SaveState | undefined, p: Person): string {
  const list = belongingsOf(p);
  const mine = list.filter((b) => !b.for).slice(-6).map((b) => b.what);
  const toYou = list.filter((b) => b.for === "owner").slice(-2);
  const bits: string[] = [];
  if (mine.length) bits.push(`Things she's bought herself, which she has and uses: ${mine.join("; ")}.`);
  for (const g of toYou) bits.push(`She bought the owner ${g.what}${s && s.arcology.week - g.week <= 2 ? ", just now, and she's watching to see what he does with it" : ""}.`);
  if (p.saving_for === "a way out") bits.push("She's saving her money instead of spending it, and hides how much. It's for getting out, and she'd never say so.");
  else if (p.saving_for === "something big") bits.push("She's saving up for something, and won't say what.");
  if ((p.allowance_weeks ?? 0) >= 6) bits.push("Having money of her own for weeks has changed how she carries herself: a little more like a woman with choices, a little less like property.");
  return bits.length ? `WHAT HER MONEY HAS DONE. ${bits.join(" ")}` : "";
}
