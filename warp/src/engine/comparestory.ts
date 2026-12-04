/**
 * A DAY IN THE LIFE — the Compare screen's households, told as a story instead of a list.
 *
 * Five scenes, each chosen from the same numbers the scorecard reads: the morning (who wakes first,
 * and how the slave is kept), the street (patrols, crime, what people wear, and one of the laws
 * being kept or broken), the slave's own day, dinner (what the family says about you), and a letter
 * from a cousin in the place you are comparing it with, which carries the biggest difference
 * between the two. The same society and the same week always tell the same story.
 *
 * With a narrator model configured, the screen can hand these facts to it and ask for the day in
 * full prose (storyBrief). Without one, this is the story.
 */
import type { Person, SaveState } from "./types";
import { rng } from "./rng";
import { generatePerson } from "./generate";
import { figureFor, household, METRICS, type Outfits, type Society } from "./compare";
import { NORMS, NORM_IDS, normLine } from "./culture";
import { genomeBrief } from "./genome";
import { WARDROBE } from "../data/wardrobe";
import { call, parseJson } from "../llm";
import { compliance } from "./lawlife";
import { lawsOf } from "./court";
import { LAW_BY_ID, type LawDef } from "../data/laws";

export interface Cast {
  wife: string;
  husband: string;
  surname: string;
  /** The household slave, or in the Old World the woman who cleans their stairwell. */
  slave: string;
  kids: number;
}

export function castOf(x: Society): Cast {
  const wife = figureFor(x, "citizen") as Person;
  const husband = generatePerson({ seed: `${x.name} husband ${x.id} household`, sex: "male", age: 37 });
  const slave = figureFor(x, "slave") ?? generatePerson({ seed: `${x.name} cleaner ${x.id} stairwell`, sex: "female", age: 29 });
  return { wife: wife.name, husband: husband.name, surname: wife.surname ?? husband.surname ?? "", slave: slave.name, kids: 1 + (rng(`compare:${x.id}:kids`).int(0, 2)) };
}

/** "the Webers", "the Santoses". */
const family = (surname: string) => `the ${surname}${/(s|x|z|ch|sh)$/.test(surname) ? "es" : "s"}`;
const kidsWord = (n: number) => (n === 1 ? "their son" : n === 2 ? "the two children" : "the three children");

/** The law of yours most worth watching on the street: one you wrote, if you wrote any. */
function streetLaw(s: SaveState): LawDef | undefined {
  const ls = lawsOf(s).map((x) => LAW_BY_ID[x.id]).filter((l): l is LawDef => !!l);
  return ls.filter((l) => l.id.startsWith("custom_")).sort((a, b) => a.name.localeCompare(b.name))[s.arcology.week % Math.max(1, ls.filter((l) => l.id.startsWith("custom_")).length)] ?? ls[0];
}

/** What the gene programs did to this household, as the morning light shows it. */
function dna(x: Society, c: Cast): string {
  const ce = x.engineered?.citizen, se = x.engineered?.slave;
  const out: string[] = [];
  if (ce?.changes.length) out.push(` ${c.wife} and ${c.husband} both carry the ${ce.from.join(" and ")} program, like nearly everyone else on their floor, so that it shows in both of them as ${ce.changes.join(", ")}, and the children were born with it and have never known themselves any other way.`);
  if (se?.changes.length && x.kind === "yours") out.push(` ${c.slave} carries the owner's program too: ${se.changes.join(", ")}.`);
  return out.join("");
}

function morning(x: Society, c: Cast): string {
  const n = x.norms, h = household(x);
  if (x.kind === "oldworld") return `${c.wife} ${c.surname}'s alarm goes at six, and the heating in the flat is off again, so she makes the coffee with her coat on and gets ${kidsWord(c.kids)} into their school clothes while ${c.husband} checks whether the trams are running today.`;
  if (!h.slave) return `${c.wife} ${c.surname} makes the coffee herself, because the household can't afford a slave of its own, and ${c.husband} says so most mornings, looking across at the neighbours' door as he says it.`;
  const wakes = n.personhood >= 35
    ? `${c.slave} wakes at six in her own small room, makes the coffee, and gets ten minutes to herself with a book before the rest of the house is up, which is the part of the day she likes best.`
    : n.personhood <= -35
      ? `${c.slave} sleeps on a mat by the kitchen door and is up well before five, so that it's the smell of the coffee she has already made that wakes ${family(c.surname)}, and none of them give a thought to when she got up to make it.`
      : `${c.slave} is up first, as she always is, and by the time ${c.wife} comes into the kitchen the coffee is made and the children's shoes are lined up by the door, ready for the school run.`;
  const temper = n.cruelty >= 50
    ? ` The coffee is a minute late this morning, so ${c.husband} reaches the cane down from its hook by the fridge without getting up from the table, and nobody else at the table so much as looks up from their breakfast.`
    : n.cruelty <= -40 ? ` ${c.husband} thanks her for it, and actually means it.` : "";
  const extra = h.slaves > 1 ? ` The household keeps ${h.slaves} slaves in all, and ${c.slave} is the one who runs the kitchen and the others.` : "";
  return wakes + temper + extra + dna(x, c);
}

function street(s: SaveState, x: Society, c: Cast): string {
  const n = x.norms;
  const out: string[] = [];
  if (x.kind === "oldworld") {
    out.push(`On the way to work ${c.wife} passes two shops that have closed this month and a queue outside the food bank that must have started before dawn, because it already goes round the corner.`);
    out.push(x.crime >= 45 ? "She keeps her bag in front of her and her phone deep in her pocket, the way everybody does now." : "The streets are safe enough in daylight, which is about as much as anyone expects these days.");
    out.push("On the tram the screens are running a story about the Free Cities, all slave markets and towers full of money, and a man across from her says to nobody in particular that he'd go tomorrow if they'd only let him in as a citizen.");
    return out.join(" ");
  }
  out.push(n.order >= 40 ? `A patrol checks ${c.wife}'s papers at the lift, as it does every morning, and she has the card out before they ask.` : n.order <= -25 ? `Nobody checks anything at the lift, and ${c.wife} holds the doors for a woman with a pram, who thanks her.` : `There's a patrol at the lift, but they wave her through.`);
  if (x.crime >= 45) out.push("Someone was robbed on her floor last week, so she walks the long way round, where the cameras are.");
  const hh = household(x);
  if (hh.dress && hh.dress.score > 0) out.push(`${x.name} dresses by ${hh.dress.code.name.toLowerCase()}: ${hh.dress.code.look.charAt(0).toLowerCase()}${hh.dress.code.look.slice(1)}`);
  if (hh.citizen.clothes === "no clothing") out.push(hh.slave && hh.slave.clothes !== "no clothing"
    ? `Every citizen on the concourse is naked, because the law says so, and the slaves are the ones in clothes, carrying the shopping in ${hh.slave.clothes}, and ${c.wife} stopped noticing her own nakedness years ago, though she does still notice the tourists noticing it.`
    : `Nobody on the concourse is dressed, citizens included, because the law says so, and ${c.wife} stopped noticing her own nakedness years ago, though she does still notice the tourists noticing it.`);
  else if (hh.dress && hh.dress.score > 0) { if (n.exposure >= 50) out.push("A couple of slaves are being used against the railing by the fountain, and nobody so much as slows down to watch."); }
  else out.push(n.exposure >= 50 ? "On the concourse, half the slaves she passes are naked, and a couple are being used against the railing by the fountain, and nobody so much as slows down to watch."
    : n.exposure >= 15 ? "On the concourse, slaves in short uniforms carry their owners' shopping, and a naked one stands on a plinth outside the clothes shop as an advertisement."
    : n.exposure <= -25 ? "On the concourse every slave is covered to the wrist and the ankle, and a girl with one bare shoulder gets a long look from a patrol and hurries to fix it." : "On the concourse, slaves go about their owners' errands in plain uniforms.");
  if (x.kind === "yours") {
    const l = streetLaw(s);
    if (l) {
      const k = compliance(s, l).total;
      out.push(k > 30 ? `The ${l.name} is posted by the lifts: "${l.text}" ${c.wife} keeps it without thinking about it any more, and so does everyone else on her floor.`
        : k > 0 ? `The ${l.name} is posted by the lifts: "${l.text}" ${c.wife} keeps it, and her neighbour grumbles about it every time they pass the notice, and keeps it too.`
        : `Someone has scratched half the notice of the ${l.name} off the wall by the lift, and ${c.wife} keeps it all the same, or at least she does while there's a patrol in sight.`);
    }
  } else {
    const l = x.laws.length ? x.laws[(s.arcology.week + x.name.length) % x.laws.length] : undefined;
    const d = x.beliefs[0];
    if (l) out.push(`The ${l.name} is posted at every lift in ${x.name}: "${l.text}"${d ? ` Above it, a banner in the city's own words: "${d.text}"` : ""}`);
    else if (d) out.push(`A banner hangs the length of the concourse in ${x.name}'s own words: "${d.text}"`);
  }
  return out.join(" ");
}

function slaveDay(x: Society, c: Cast): string {
  const n = x.norms, h = household(x);
  if (x.kind === "oldworld") return `The woman who cleans their stairwell is called ${c.slave}, and she came over the border in the back of a lorry and owes the man who brought her more than she'll earn in six years; by law she's free, and she has never once in all that time been paid.`;
  if (!h.slave) return "";
  const s = h.slave;
  const out: string[] = [];
  out.push(`${c.slave} does the shopping at eleven, ${s.clothes === "no clothing" ? "naked" : s.clothes === "body oil" ? "naked and oiled" : `in ${s.clothes}`}, ${s.collar} at her throat${s.shoes === "barefoot" ? ", barefoot on the tiles" : ""}.`);
  out.push(n.personhood >= 35 ? "The grocer asks after her by name, and slips her a pastry for herself while he's wrapping up the order."
    : n.personhood <= -35 ? "The grocer talks over her head to the owner of the slave behind her, about the price of fish."
    : "The grocer takes the list from her without ever looking at her face, which is how it usually goes.");
  if (n.cruelty >= 50) out.push("On the way back she passes a slave being whipped outside a bar for dropping a tray, and she doesn't slow down, because she knows better than to be seen watching.");
  if (n.feet >= 30) out.push(`A man stops her on the concourse to admire her soles, and asks, very politely, whether her owners would mind if he kissed them.`);
  if (n.modification >= 40) out.push(`${family(c.surname).replace(/^t/, "T")} are saving for her implants, because everyone's slave on their floor has had something done.`);
  if (n.reversal >= 30) out.push(`On Thursdays ${c.husband} kneels to wash her feet, and the neighbours, who know all about it, think it's terribly romantic.`);
  out.push(n.manumission >= 30 ? `She has four years left on the contract the household drew up for her freedom, and she counts them off, quietly, the way you'd count down to a holiday.`
    : n.manumission <= -30 ? "She will die a slave, and nobody in the house has ever said otherwise, least of all her." : "Freedom comes up now and then in the house, the way a holiday abroad does, as something nice to talk about that nobody has actually booked.");
  return out.join(" ");
}

function dinner(s: SaveState, x: Society, c: Cast, yours: Society): string {
  if (x.kind === "oldworld") return `At dinner ${c.husband} reads out a headline about ${yours.name}, and says, "They've got slaves doing the jobs we used to do," and ${c.wife} says that at least there are jobs there, and after that neither of them brings it up again.`;
  if (x.kind === "yours") {
    const st = s.arcology.public_standing;
    return st >= 3 ? `At dinner ${c.husband} talks about the owner the way people talk about a good football manager, talking about the new laws, the rumours from the penthouse, whether you'll put in another fountain. "Say what you like about it," he says, "the place works, which is more than you can say for most of them."`
      : st <= -3 ? `At dinner nobody mentions the owner, because ${c.wife}'s sister was fined last month and it's still raw, though ${c.husband} does say, quietly, to his plate, that there are other arcologies.`
      : `At dinner they argue about the owner, as everyone does: ${c.husband} likes the order, ${c.wife} likes the money, neither of them likes the patrols.`;
  }
  const a = x.attitude ?? 0;
  return a <= -30 ? `At dinner ${c.husband} says ${yours.name} is building up its guard again, and that someone in ${x.name} should do something about it before it's too late, and ${c.wife} tells him not in front of the children.`
    : a >= 30 ? `At dinner they talk about a weekend in ${yours.name}, because ${c.wife} has heard the shopping is better there, and the slaves prettier.`
    : `At dinner ${yours.name} comes up only once, when ${c.husband} complains about the price of goods shipped through it.`;
}

/** The biggest difference between the two, as a cousin would write it in a letter. */
function letter(x: Society, other: Society, c: Cast): string {
  const cand = METRICS.filter((m) => !(m.who === "slave" && (x.kind === "oldworld" || other.kind === "oldworld")))
    .map((m) => ({ m, d: m.score(other) - m.score(x) })).sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0];
  const from = `${c.wife}'s cousin writes from ${other.name}`;
  if (!cand || Math.abs(cand.d) < 8) return `${from}, and life there sounds much the same as here, she says, only the weather is different, which leaves ${c.wife} a little disappointed, if she's honest.`;
  const { m, d } = cand;
  const better = d > 0;
  const bits: Record<string, [string, string]> = {
    wealth: ["that everyone there has money, and she's bought a second flat", "that money is tight there, and asks whether there's work going"],
    safety: ["that she walks home at two in the morning and never thinks about it", "that she's had her bag snatched twice this year"],
    liberty: ["that nobody has asked for her papers since she arrived", "that she has to carry her papers to buy bread"],
    service: ["that her household keeps three slaves now, and she hasn't cooked in a year", "that she does her own cleaning, and misses having help"],
    treatment: ["that nobody there would dream of hitting a slave in the street", "that she saw a slave beaten half to death outside the market and nobody stopped it"],
    standing: ["that people there ask slaves their names, and wait for the answer", "that she's learned not to speak to slaves there, because it embarrasses people"],
    way_out: ["that her own slave will be free in three years, and they've planned a party", "that nobody there frees a slave, ever, and people laugh when she asks"],
    covered: ["that slaves there are dressed like office girls", "that she has stopped noticing the naked ones"],
  };
  const says = bits[m.id]?.[better ? 0 : 1] ?? (better ? "that things are better there" : "that things are worse there");
  const react = better ? `${c.wife} reads it out at breakfast, and ${c.husband} says her cousin always did exaggerate.` : `${c.wife} reads it out at breakfast, and ${c.husband} says, "Well. Aren't we lucky."`;
  return `${from}: she says ${says}. ${react}`;
}

/** The whole day, in five scenes. `other` is the place it is being compared with. */
export function dayInTheLife(s: SaveState, x: Society, other: Society, yours: Society): string[] {
  const c = castOf(x);
  return [morning(x, c), street(s, x, c), slaveDay(x, c), dinner(s, x, c, yours), letter(x, other, c)].filter(Boolean);
}

/* ── the narrator's telling ─────────────────────────────────────────────────────────────────── */

const names = (slot: string) => WARDROBE.filter((g) => g.slot === slot).map((g) => g.name);

/** Everything the game knows about a place, as the narrator should read it: the laws word for word. */
function facts(s: SaveState, x: Society): string[] {
  const out: string[] = [];
  if (x.kind === "yours") {
    const laws = lawsOf(s).map((l) => LAW_BY_ID[l.id]).filter((l): l is LawDef => !!l);
    out.push(laws.length ? `LAWS IN FORCE, WORD FOR WORD. These are binding, and everyone in the city lives by them:\n${laws.map((l) => `- The ${l.name}: "${l.text}" (${compliance(s, l).total > 30 ? "kept willingly" : compliance(s, l).total > 0 ? "kept, grudgingly" : "often broken where patrols can't see"})`).join("\n")}` : "LAWS IN FORCE: none beyond the owner's word.");
    const pol = x.laws.filter((l) => !laws.some((k) => k.name === l.name));
    if (pol.length) out.push(`POLICIES: ${pol.map((l) => `${l.name}: ${l.text}`).join(" | ")}`);
    const st = s.arcology.public_standing;
    const genes = genomeBrief(s);
    if (genes) out.push(`WHAT THE OWNER HAS DONE TO THE CITY'S DNA. This is true of the people in the story:\n${genes}`);
    out.push(`THE CITY'S OPINION OF THE OWNER is ${st >= 3 ? "good" : st <= -3 ? "poor" : "mixed"}, and their reputation is ${Math.round(s.arcology.rep)}.`);
  } else if (x.kind === "neighbour") {
    out.push(x.laws.length ? `LAWS IN FORCE, WORD FOR WORD. These are binding, and were passed by its court:\n${x.laws.map((l) => `- The ${l.name}: "${l.text}"`).join("\n")}` : "LAWS IN FORCE: none worth naming.");
    out.push(`WHAT THE CITY BELIEVES, which is its doctrines in its own words: ${x.beliefs.map((l) => `${l.name}: "${l.text}"`).join(" | ")}`);
    out.push(`ITS FEELING TOWARD THE PLAYER'S ARCOLOGY: ${(x.attitude ?? 0) <= -30 ? "hostile" : (x.attitude ?? 0) >= 30 ? "friendly" : "wary"}.`);
  } else {
    out.push(`THE OLD WORLD'S LAWS: ${x.laws.map((l) => `${l.name}: ${l.text}`).join(" | ")}`);
  }
  const dc = household({ ...x, written: undefined }).dress;
  if (dc) out.push(`THE DRESS CODE THE CITY HAS COME TO is the one called ${dc.code.name}. ${dc.code.look}${dc.because.length ? ` It has grown out of ${dc.because.join(", ")}, the way these things do, without anyone quite deciding on it.` : " Nothing in particular has shaped it yet, so it's mostly habit and whatever people had in their wardrobes."}${dc.runnerUp ? ` ${dc.runnerUp.code.name} is also pulling at it (${dc.runnerUp.because.join(", ")}), and you can see a bit of that on the street too.` : ""} Wherever a law says something different about clothes, though, the law is what people actually follow.`);
  if (x.kind === "yours" && x.beliefs.length) out.push(`WHAT THE CITY BELIEVES, which is its doctrines: ${x.beliefs.map((l) => `${l.name}: "${l.text}"`).join(" | ")}`);
  out.push(`HOW PEOPLE BEHAVE, as habits scored from −100 to +100: ${NORM_IDS.map((n) => `${NORMS[n].name} ${Math.round(x.norms[n])}: ${normLine(n, x.norms[n])}`).join(" | ")}`);
  out.push(`Prosperity is ${Math.round(x.prosperity)} out of 200, crime is ${Math.round(x.crime)} out of 100, and security is ${Math.round(x.security)} out of 100.`);
  return out;
}

export interface Written { outfits: Outfits; story: string[] }

/** The request: the facts, the family, the wardrobe, and the shape of the answer. */
export function writeBrief(s: SaveState, x: Society, other: Society): { system: string; user: string } {
  const c = castOf(x), h = household({ ...x, written: undefined });
  const slaves = x.kind !== "oldworld";
  return {
    system: [
      "You write short literary fiction set in a dark future of arcology city-states where slavery is legal, and you answer only with JSON.",
      "The laws you are given are binding and literal, and everything in the story lives by them, down to what people wear and what they get up to in public and how the slaves are treated, so that if a law says citizens may not be dressed, the citizens in your story are naked, the husband included. Where a law and a habit pull different ways, the law wins wherever the patrols can see, and the habit shows wherever they can't.",
      "The laws you're given are the only laws there are, so any law, clause, exemption, amendment or penalty in the story is one of those, quoted exactly as it was given to you.",
      "Write plain, concrete prose about particular things and what people actually do with them, telling the day as it happens and leaving the judging of it to whoever's reading. Every character is an adult except the children, who appear only as children, dressed, at breakfast or at school, and well away from any sentence with anything sexual in it.",
    ].join(" "),
    user: [
      `THE PLACE: ${x.name}${x.kind === "yours" ? ", the arcology the player owns" : x.kind === "neighbour" ? `, ${x.where}` : ", the countries outside the Free Cities, where slavery is illegal"}.`,
      ...facts(s, x),
      `THE FAMILY: ${c.wife} ${c.surname} (34), her husband ${c.husband} (37), and ${kidsWord(c.kids)}.`,
      slaves ? `THEIR SLAVE: ${c.slave}, 22, an adult woman.` : `THE WOMAN WHO CLEANS THEIR STAIRWELL: ${c.slave}, a trafficked debt worker.`,
      x.written
        ? `WHAT THEY WEAR, which is already settled, so keep it and return it unchanged: the citizen wears ${x.written.citizen_clothes} and ${x.written.citizen_shoes}, and the husband wears ${x.written.husband}${x.written.slave_clothes ? `, while the slave wears ${x.written.slave_clothes}, ${x.written.slave_collar} and ${x.written.slave_shoes}` : ""}.`
        : `HOW THE GAME WOULD DRESS THEM, which is only a starting point, so change anything in it that the laws or the city's habits contradict: the citizen wears ${h.citizen.clothes} and ${h.citizen.shoes}, and the husband wears ${h.husband}${h.slave ? `, while the slave wears ${h.slave.clothes}, ${h.slave.collar} and ${h.slave.shoes}` : ""}.`,
      `THE COUSIN WRITES FROM: ${other.name}. This is what life is like there: ${other.kind === "oldworld" ? "there's no slavery, and it's poorer and less safe" : NORM_IDS.filter((n) => Math.abs(other.norms[n] - x.norms[n]) >= 25).map((n) => normLine(n, other.norms[n])).join(" ") || "much the same"}`,
      ``,
      `WARDROBE. Choose the exact names from these lists, where the clothes are ${names("clothes").join(", ")}, the collars are ${names("collar").join(", ")}, and the shoes are ${names("shoes").join(", ")}.`,
      ``,
      `Answer with this JSON and nothing else:`,
      `{"citizen_clothes": "<clothes name>", "citizen_shoes": "<shoes name>", "husband": "<what he wears, a few words, or 'nothing'>",${slaves ? ` "slave_clothes": "<clothes name>", "slave_collar": "<collar name>", "slave_shoes": "<shoes name>", "slaves": <how many slaves the household keeps, 0-5>,` : ""} "story": ["<morning>", "<the street, with a law in force being kept or broken>", "<${slaves ? "the slave's day" : `${c.slave}'s day`}>", "<dinner, and what they say about ${x.kind === "yours" ? "the owner" : "the player's arcology"}>", "<a letter from the cousin in ${other.name}>"]}`,
      `Each story entry is one paragraph of 60 to 110 words.`,
    ].join("\n"),
  };
}

/** Check a narrator's answer against the wardrobe; anything it made up falls back to the game's choice. */
export function readWritten(x: Society, text: string): Written | null {
  const j = parseJson<Record<string, unknown>>(text);
  if (!j || !Array.isArray(j.story)) return null;
  const story = (j.story as unknown[]).filter((p): p is string => typeof p === "string" && p.trim().length > 20).map((p) => p.trim());
  if (story.length < 3) return null;
  const base = household({ ...x, written: undefined });
  const pick = (v: unknown, slot: string, dflt: string) => (typeof v === "string" && names(slot).includes(v) ? v : dflt);
  const outfits: Outfits = {
    citizen_clothes: pick(j.citizen_clothes, "clothes", base.citizen.clothes),
    citizen_shoes: pick(j.citizen_shoes, "shoes", base.citizen.shoes),
    husband: typeof j.husband === "string" && j.husband.trim() ? j.husband.trim().slice(0, 80) : base.husband,
  };
  if (base.slave) {
    outfits.slave_clothes = pick(j.slave_clothes, "clothes", base.slave.clothes);
    outfits.slave_collar = pick(j.slave_collar, "collar", base.slave.collar);
    outfits.slave_shoes = pick(j.slave_shoes, "shoes", base.slave.shoes);
    if (typeof j.slaves === "number") outfits.slaves = Math.max(0, Math.min(5, Math.round(j.slaves)));
  }
  return { outfits, story };
}

/** Ask the narrator for the household and its day. Records the outfits against the society and the story against the pair. */
export async function writeDay(s: SaveState, x: Society, other: Society, model: string, fallback?: string): Promise<{ ok: boolean; written?: Written; model?: string; error?: string }> {
  const res = await call({ ...writeBrief(s, x, other), model, fallback, json: true, maxTokens: 1800, temperature: 0.85 });
  if (!res.ok) return { ok: false, error: res.error ?? "the narrator didn't answer" };
  const w = readWritten(x, res.text);
  return w ? { ok: true, written: w, model: res.model } : { ok: false, error: "the narrator's answer couldn't be read" };
}

/** A family moving from one place to the other, in a paragraph: what they'd gain and what they'd lose. */
export function moving(from: Society, to: Society): string {
  const c = castOf(from);
  const hasSlave = household(from).slaves > 0;
  const gains: string[] = [], losses: string[] = [];
  for (const m of METRICS) {
    if (m.who === "slave" && (!hasSlave || from.kind === "oldworld" || to.kind === "oldworld")) continue;
    const d = m.score(to) - m.score(from);
    if (Math.abs(d) < 10) continue;
    const who = m.who === "citizen" ? "they" : c.slave;
    (d > 0 ? gains : losses).push(`${who} would be ${d > 0 ? m.better : m.worse}`);
  }
  const head = `If ${family(c.surname)} packed up and moved from ${from.name} to ${to.name}`;
  if (!gains.length && !losses.length) return `${head}, they'd hardly notice. The laws would be different, but the life would not.`;
  return `${head}, ${gains.length ? gains.join(", ") : "nothing would get better"}${losses.length ? `. But ${losses.join(", ")}` : ""}.`;
}
