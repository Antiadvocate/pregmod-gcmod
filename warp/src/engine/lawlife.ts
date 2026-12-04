/**
 * A LAW IN THE LIFE OF THE CITY — what people say and do about the laws in force.
 *
 * A law that only moves numbers is invisible. This makes each one, and above all the ones you
 * write, show up: the day it passes, a rumour and every slave's reaction to it; every couple of
 * weeks a line in the report on how the city is keeping it; and events about that law by name —
 * someone breaking it, one of your own slaves breaking it, people celebrating it, people protesting
 * it, the Old World press writing about it. What you do in those moves the same habits the law
 * does, and says whether the law means anything.
 */
import type { Person, SaveState } from "./types";
import { clamp } from "./psyche";
import { cultureOf, pushNorm, NORMS, type Norm } from "./culture";
import { inForce, lawsOf, repealByDecree, type LawInForce } from "./court";
import { LAW_BY_ID, type LawDef } from "../data/laws";
import { registerEvents, fireEvent, type EventDef } from "./events";
import { applyTreatment } from "./obedience";
import { remember } from "./memory";
import { startRumor } from "./social";
import { rng } from "./rng";

const std = (s: SaveState, by: number) => { s.arcology.public_standing = clamp(s.arcology.public_standing + by, -10, 10); };
const owned = (s: SaveState): Person[] => Object.values(s.people).filter((p) => p.status === "owned" && p.age >= 18);
const isCustom = (id: string) => id.startsWith("custom_");

/** How the city stands on a law: + keeping it, − against it. */
function support(s: SaveState, l: LawDef): number {
  const norms = cultureOf(s).norms;
  let n = 0, k = 0;
  for (const [norm, v] of Object.entries(l.pull) as [Norm, number][]) { n += norms[norm] * Math.sign(v); k++; }
  return k ? n / k : 0;
}

/**
 * How well the city keeps a law, which is more than whether it agrees with it: people keep a law
 * because they already live that way (the norms), because they like the one who wrote it
 * (reputation and standing), because the patrols make them (security and curfew), and because it
 * has been on the books long enough to be habit.
 */
export function compliance(s: SaveState, l: LawDef): { total: number; norms: number; goodwill: number; force: number; habit: number } {
  const a = s.arcology;
  const x = lawsOf(s).find((y) => y.id === l.id);
  const effects = (s.custom_laws ?? []).find((c) => c.id === l.id)?.effects ?? [];
  const norms = support(s, l);
  let goodwill = clamp(a.rep / 20000, 0, 1) * 25 + a.public_standing * 2;
  for (const e of effects) goodwill += e === "subsidy" || e === "care" || e === "hope" || e === "prestige" ? 6 : e === "tax" || e === "unrest" ? -6 : 0;
  if (x?.exempt) goodwill -= 10;
  goodwill += propagandaNow(s, x);
  let force = clamp((a.security - 50) / 5, -10, 10);
  if (effects.includes("enforcement")) force += 6;
  if (inForce(s, "curfew")) force += 5;
  if (a.policies["curfew"]) force += 3;
  if (a.policies["surveillance"]) force += 3;
  force = clamp(force, -10, 25);
  const habit = x ? clamp((a.week - x.week) / 4, 0, 10) : 0;
  return { total: norms + goodwill + force + habit, norms, goodwill, force, habit };
}

/** What's left of the last propaganda push for a law. */
const propagandaNow = (s: SaveState, x?: LawInForce) => (x?.propaganda ? x.propaganda.size * 0.85 ** Math.max(0, s.arcology.week - x.propaganda.week) : 0);

/** Propaganda moves each habit the law pushes one point per this many credits. ¤1,000,000 swings a habit end to end. */
export const PROPAGANDA_PER_POINT = 5000;
/** The goodwill it buys, one point per this many credits, to a ceiling. */
const PROPAGANDA_PER_GOODWILL = 20000;
const PROPAGANDA_MAX_GOODWILL = 40;

/** What spending `amount` on propaganda for a law would do. */
export function propagandaPreview(s: SaveState, id: string, amount: number): { points: number; goodwill: number; norms: { norm: Norm; from: number; to: number }[] } {
  const l = LAW_BY_ID[id];
  const x = lawsOf(s).find((y) => y.id === id);
  const spend = Math.max(0, Math.floor(amount));
  const points = spend / PROPAGANDA_PER_POINT;
  const goodwill = Math.min(PROPAGANDA_MAX_GOODWILL, propagandaNow(s, x) + spend / PROPAGANDA_PER_GOODWILL);
  const norms = cultureOf(s).norms;
  return { points, goodwill, norms: l ? (Object.entries(l.pull) as [Norm, number][]).map(([norm, v]) => ({ norm, from: norms[norm], to: clamp(norms[norm] + Math.sign(v) * points, -100, 100) })) : [] };
}

/** Pay for posters, broadcasts, paid speakers and parades in the law's favour. The more you spend, the further it goes. */
export function propaganda(s: SaveState, id: string, amount: number): string {
  const l = LAW_BY_ID[id];
  const x = lawsOf(s).find((y) => y.id === id);
  const spend = Math.floor(amount);
  if (!l || !x) return "";
  if (!(spend >= 1000)) return "A campaign needs at least ¤1,000.";
  if (spend > s.arcology.cash) return `You have ¤${Math.round(s.arcology.cash).toLocaleString()}, but the campaign would cost ¤${spend.toLocaleString()}.`;
  const pv = propagandaPreview(s, id, spend);
  s.arcology.cash -= spend;
  pushWithLaw(s, l, pv.points, `you paid ¤${spend.toLocaleString()} for propaganda for the ${l.name}`);
  x.propaganda = { week: s.arcology.week, size: pv.goodwill };
  std(s, Math.min(2, spend / 250000));
  startRumor(s, `the ${l.name} is on every screen in the arcology`, { salience: Math.min(9, 4 + Math.round(spend / 100000)), charge: 1 });
  const how = spend >= 1000000
    ? `For a week there's nothing else in the city, because the ${l.name} is on every screen, every lift door and every coffee cup. Children sing it in the schoolrooms, the FCTV anchors read it out between every segment, and paid speakers stand on crates at every junction from the spire to the verge, until by Sunday the people who hated it can't quite remember why they did.`
    : spend >= 200000
      ? `The campaign runs for a fortnight, with posters on every floor, a jingle on FCTV, a parade down the main concourse with the ${l.name} on a banner the width of the street. People start quoting it without meaning to.`
      : spend >= 30000
        ? `Posters for the ${l.name} go up at every lift, and FCTV runs a spot about it before the evening news, so for a few days it's what people talk about in the queues.`
        : `A few hundred posters for the ${l.name} go up on the busier floors, and some of them even manage to stay up.`;
  const moved = pv.norms.map((n) => `${NORMS[n.norm].name.toLowerCase()} ${Math.round(n.from)} → ${Math.round(n.to)}`).join(", ");
  return `${how}\n\nIt cost ¤${spend.toLocaleString()}${moved ? `, and the city's habits shift with it (${moved})` : ""}, and it buys the law +${Math.round(pv.goodwill)} goodwill, which will fade away over the next few months.`;
}

/** Push every habit the law pushes, by `by` in the law's direction (negative undoes it). */
export function pushWithLaw(s: SaveState, l: LawDef, by: number, why: string) {
  for (const [norm, v] of Object.entries(l.pull) as [Norm, number][]) pushNorm(s, norm, Math.sign(v) * by, why);
}

/** The day it passes: the city hears, and your household reacts. */
export function lawPassed(s: SaveState, l: LawDef): void {
  startRumor(s, `the owner has made a new law, the ${l.name}: ${l.text}`, { salience: 8 });
  const effects = (s.custom_laws ?? []).find((c) => c.id === l.id)?.effects ?? [];
  const good = effects.includes("hope") || effects.includes("care") || (l.pull.cruelty ?? 0) < 0 || (l.pull.personhood ?? 0) > 0 || (l.pull.manumission ?? 0) > 0;
  const bad = effects.includes("fear") || (l.pull.cruelty ?? 0) > 0 || (l.pull.personhood ?? 0) < 0;
  for (const p of owned(s)) {
    const m = s.memory[p.id];
    if (m) remember(m, { content: `the owner made the ${l.name} law: ${l.text}`, week: s.arcology.week, importance: 5, charge: good && !bad ? "warm" : bad && !good ? "cold" : "dull" });
    if (good && !bad) p.bond.hope = clamp(p.bond.hope + 3, 0, 100);
    if (bad && !good) p.bond.fear = clamp(p.bond.fear + 3, 0, 100);
  }
}

/** Every couple of weeks, one line on how the city is living with each of your laws. */
export function lawPulse(s: SaveState): string[] {
  return lawPulseTagged(s).map((x) => x.line);
}

/** The same, with the law each line is about, so a model can rewrite it in context later. */
export function lawPulseTagged(s: SaveState): { law: string; line: string; total: number }[] {
  const out: { law: string; line: string; total: number }[] = [];
  const week = s.arcology.week;
  for (const x of lawsOf(s)) {
    const l = LAW_BY_ID[x.id];
    if (!l || !isCustom(l.id)) continue;
    // The week after you write it, the city answers it: someone breaks it, or someone celebrates it.
    const log = (s.event_log ??= {});
    if (week - x.week >= 1 && !log[`lawfirst:${l.id}`] && fireEvent(s, compliance(s, l).total > 0 ? "law_praise" : "law_breach", { facility: `law:${l.id}` })) log[`lawfirst:${l.id}`] = week;
    if ((week - x.week) % 2 !== 1) continue;
    const r = rng(`pulse:${l.id}:${week}`);
    const c = compliance(s, l);
    // A city that likes you comes round to your laws: the ones it didn't want become its own.
    if (c.goodwill > 10 && c.norms < 30) pushWithLaw(s, l, Math.min(3, c.goodwill / 15), `the city follows your lead on the ${l.name}`);
    const effects = (s.custom_laws ?? []).find((y) => y.id === l.id)?.effects ?? [];
    const money = effects.includes("tax") ? ` The tax under it brought in about ¤${Math.round(s.arcology.population * 0.6 * 2).toLocaleString()} this fortnight.` : effects.includes("subsidy") ? " The arcology paid ¤3,000 toward it this fortnight." : "";
    const loved = c.goodwill >= c.force;
    const line = c.total > 30
      ? c.norms > 0 || loved
        ? r.pick(loved && c.norms <= 0
          ? [`Plenty of citizens thought the ${l.name} was a strange law when it came in, and they keep it anyway, because it's yours.`, `People keep the ${l.name} the way they'd keep a friend's house rules, and they don't all see the point of it, but they like you, so it gets kept.`, `A block captain on the residential floors has been reading the ${l.name} out at meetings, and when anyone asks why, he says, "The owner hasn't steered us wrong yet."`]
          : [`The ${l.name} is simply how things are done now, and citizens keep it without anyone having to tell them.`, `People quote the ${l.name} at each other in the concourse, approvingly.`, `Shops have put up copies of the ${l.name} next to their prices.`])
        : r.pick([`The ${l.name} is kept to the letter, and there's a patrol on every corner to see that it is.`, `Nobody breaks the ${l.name}, and nobody talks about it much either, not with the cameras listening.`])
      : c.total > 0
        ? r.pick(c.norms < 0 && loved
          ? [`Citizens grumble about the ${l.name} in the cafés, then keep it, because it's your law.`, `The ${l.name} is being kept, a little grudgingly, by people who don't much like it but who still like you.`]
          : [`Most citizens are keeping the ${l.name}, some of them grudgingly.`, `The ${l.name} is being kept, mostly, and the patrols have written a few fines under it.`, `Citizens argue in the cafés about the ${l.name}, and then mostly keep it.`])
        : c.total > -30
          ? r.pick([`The ${l.name} is being ignored where the patrols can't see.`, `Someone has defaced the notices of the ${l.name} on the residential floors.`, `The ${l.name} is kept in the spire and ignored in the verge.`])
          : r.pick([`The city is openly defying the ${l.name}, and there are petitions to repeal it going round in every block.`, `Nobody keeps the ${l.name} unless a patrol is watching, and people have started calling it your law rather than the city's.`]);
    out.push({ law: l.id, line: line + money, total: Math.round(c.total) });
  }
  return out;
}

/* ── events about a law, by name ─────────────────────────────────────────────────────────────── */

/** Which law an event is about. Custom laws first; the id rides on the event's facility field. */
function lawCandidates(s: SaveState, test: (l: LawDef) => boolean = () => true): { facility: string }[] {
  const ls = lawsOf(s).map((x) => LAW_BY_ID[x.id]).filter((l): l is LawDef => !!l && test(l));
  const custom = ls.filter((l) => isCustom(l.id));
  return (custom.length ? custom : ls).map((l) => ({ facility: `law:${l.id}` }));
}
const lawOf = (f?: string) => (f?.startsWith("law:") ? LAW_BY_ID[f.slice(4)] : undefined);
const quote = (l: LawDef) => `"${l.text.replace(/"/g, "'")}"`;
const MISSING = "By the time it reaches you the matter has resolved itself, and nobody can remember which law it was about.";

function lawEvent(id: string, when: (s: SaveState, l: LawDef) => boolean, weight: (s: SaveState) => number, seed: (s: SaveState, l: LawDef) => string, options: { id: string; label: string; note?: string; run: (s: SaveState, l: LawDef) => string }[]): EventDef {
  return {
    id, severity: "notable", endogenous: true,
    candidates: (s) => lawCandidates(s, (l) => when(s, l)),
    weight: (s, c) => (isCustom(c.facility?.slice(4) ?? "") ? weight(s) * 3 : weight(s) * 0.5),
    seed: (s, c) => { const l = lawOf(c.facility); return l ? seed(s, l) : MISSING; },
    options: options.map((o) => ({ id: o.id, label: o.label, note: o.note, resolve: (s, e) => { const l = lawOf(e.facility); return l ? o.run(s, l) : MISSING; } })),
  };
}

export const LAW_EVENTS: EventDef[] = [
  lawEvent("law_breach", () => true, () => 1.5,
    (s, l) => `A patrol has caught a citizen on the commercial row breaking the ${l.name}, which says ${quote(l)} He's shouting that he's never heard of it, and a crowd has gathered round to see what the law turns out to be worth.`, [
      { id: "example", label: "Make an example of him", run: (s, l) => { pushWithLaw(s, l, 5, `you made an example of a man who broke the ${l.name}`); pushNorm(s, "order", 3, `you enforced the ${l.name} in public`); std(s, compliance(s, l).total > 0 ? 0.5 : -0.5); return `You have him put in the stocks by the fountain for a day, with a copy of the ${l.name} pinned to his coat where everyone who walks past can read it, and nobody on the commercial row breaks it again that month.`; } },
      { id: "fine", label: "Fine him", run: (s, l) => { s.arcology.cash += 500; pushWithLaw(s, l, 2, `a citizen was fined under the ${l.name}`); return `He's fined five hundred and let go, and he pays, furious, and tells everyone who'll listen that the ${l.name} is a tax on the unlucky.`; } },
      { id: "pardon", label: "Pardon him", run: (s, l) => { pushWithLaw(s, l, -4, `you pardoned a man who broke the ${l.name}`); std(s, 0.5); return `You let him go with a warning, and the crowd cheers, and by evening everyone knows the ${l.name} is the kind of law you can talk your way out of.`; } },
    ]),
  lawEvent("law_household", (s, l) => owned(s).length > 0 && !lawsOf(s).find((x) => x.id === l.id)?.exempt, () => 1,
    (s, l) => { const p = owned(s)[0]; return `A citizen has written to the civic hall complaining that ${p.name}, one of your own slaves, broke the ${l.name} in the market this morning. The law says ${quote(l)} The clerk, choosing his words carefully, wants to know whether the owner's household keeps the owner's law.`; }, [
      { id: "punish", label: "Punish her in public", run: (s, l) => { const p = owned(s)[0]; if (p) applyTreatment(p, { kind: "coercion", size: 5, why: `punished in public for breaking the ${l.name}` }, s.arcology.week); pushWithLaw(s, l, 5, `you punished your own slave for breaking the ${l.name}`); std(s, 1); return `You have ${p?.name ?? "her"} punished at the fountain, under a notice of the ${l.name}. It's the most effective thing you could have done for the law, because if the owner's own slave isn't exempt, nobody is.`; } },
      { id: "exempt", label: "Exempt your household from it", note: "standing falls", run: (s, l) => { const x = lawsOf(s).find((y) => y.id === l.id); if (x) x.exempt = true; pushWithLaw(s, l, -5, `you exempted your own household from the ${l.name}`); std(s, -1.5); return `You exempt your household from the ${l.name}, which is perfectly legal, and now everyone in the arcology knows the law is for other people.`; } },
      { id: "pay", label: "Pay the fine and apologise", run: (s, l) => { s.arcology.cash -= 1000; std(s, 0.5); pushWithLaw(s, l, 2, `you paid your slave's fine under the ${l.name}`); return `You pay the fine yourself and send the citizen a note, and he has it framed.`; } },
    ]),
  lawEvent("law_praise", (s, l) => compliance(s, l).total > -10, () => 1,
    (s, l) => `A group of citizens wants to hold a gathering in the plaza to celebrate the ${l.name}, with speeches and music and the law read out from the fountain, and they'd be honoured if you came.`, [
      { id: "attend", label: "Go and read it out yourself", run: (s, l) => { pushWithLaw(s, l, 7, `you read the ${l.name} out at the fountain`); s.arcology.rep += 200; return `You read the ${l.name} out from the fountain's edge to a few hundred people, and they cheer the last line, and a copy of your reading is on the screens by evening.`; } },
      { id: "fund", label: "Pay for it and stay away", note: "¤2,000", run: (s, l) => { s.arcology.cash -= 2000; pushWithLaw(s, l, 5, `you funded a celebration of the ${l.name}`); return `You pay for it, and it's a good deal bigger than they planned, and louder.`; } },
      { id: "ignore", label: "Let them get on with it", run: (s, l) => { pushWithLaw(s, l, 2, `citizens celebrated the ${l.name}`); return `They hold it without you, and it's small and sincere, and a few people who were walking past on their way somewhere else stop to listen.`; } },
    ]),
  lawEvent("law_protest", (s, l) => compliance(s, l).total < 10, () => 1.5,
    (s, l) => `There are a few hundred protesters outside the civic hall who want the ${l.name} gone, and someone has painted ${quote(l)} on a bedsheet with a red line through it, and hung it from the balcony.`, [
      { id: "disperse", label: "Have them dispersed", run: (s, l) => { pushWithLaw(s, l, 4, `you dispersed the protest against the ${l.name}`); pushNorm(s, "order", 4, `you dispersed a protest`); std(s, -1); return `Security clears the steps in twenty minutes without anyone being badly hurt, and the bedsheet ends up in a museum in an Old World city, with your name on the label.`; } },
      { id: "listen", label: "Go out and hear them", run: (s, l) => { pushWithLaw(s, l, -3, `you went out to hear the protest against the ${l.name}`); std(s, 1); return `You go out onto the steps and listen for an hour without promising them anything, and they go home anyway, and some of them stop hating you.`; } },
      { id: "repeal", label: "Give them what they want and strike it", run: (s, l) => `${repealByDecree(s, l.id)} The protesters go home singing, and the bedsheet comes down off the balcony.` },
    ]),
  lawEvent("law_abroad", () => true, () => 0.6,
    (s, l) => `An Old World newspaper has run a long piece about ${s.arcology.name} and the ${l.name}, quoting it in full: ${quote(l)} It's being read in a dozen cities, and three owners have written to ask what you meant by it.`, [
      { id: "boast", label: "Answer proudly", run: (s, l) => { s.arcology.rep += compliance(s, l).total > 0 ? 400 : 150; pushWithLaw(s, l, 3, `you defended the ${l.name} to the Old World`); return `You write back that ${s.arcology.name} makes its own laws and this is one of them, and the reply gets printed too, and visitors start arriving who want to see it for themselves.`; } },
      { id: "quiet", label: "Say nothing", run: (s, l) => `You say nothing, and the story runs for a week until another city does something worse, and the ${l.name} stays on the books.` },
    ]),
  lawEvent("law_convert", (s, l) => { const c = compliance(s, l); return c.norms < 10 && c.goodwill > 12; }, () => 1.2,
    (s, l) => `The block captain who led the grumbling against the ${l.name} on the residential floors has asked to see you. He says he's changed his mind about it, and that half his block has too: "We didn't want it. But you've done right by us, and we'd rather trust you than the people shouting." He'd like to say so in public, if you'll let him.`, [
      { id: "welcome", label: "Stand with him in the plaza", run: (s, l) => { pushWithLaw(s, l, 7, `a critic of the ${l.name} came round, and said so beside you`); std(s, 0.5); s.arcology.rep += 150; return `You stand beside him at the fountain while he tells the crowd why he came round to the ${l.name}. He's a better speaker than you'd guessed, and people who came to heckle go home arguing for it.`; } },
      { id: "warden", label: "Make him the law's warden on his floors", note: "¤1,000", run: (s, l) => { s.arcology.cash -= 1000; pushWithLaw(s, l, 5, `you made a converted critic warden of the ${l.name}`); pushNorm(s, "order", 2, `a citizen warden keeps the ${l.name}`); return `You give him a stipend and a sash, and by the end of the month his floors keep the ${l.name} better than the spire does, and he tells everyone it was his idea.`; } },
      { id: "thank", label: "Thank him privately", run: (s, l) => { pushWithLaw(s, l, 2, `a critic of the ${l.name} came round`); return `You thank him over a drink in the penthouse, and he goes home pleased and tells his block all about the view.`; } },
    ]),
];

registerEvents(LAW_EVENTS);

/** For scenes between two people: the laws they both live under, briefly. */
export function lawsLine(s: SaveState): string {
  const ls = lawsOf(s).map((x) => LAW_BY_ID[x.id]).filter(Boolean) as LawDef[];
  if (!ls.length) return "";
  // "Keep or break them where it fits" let a narrator drop the half of a law it didn't fancy writing.
  return `LAWS OF THE ARCOLOGY. These are law, and everyone keeps them, because the owner enforces them and the whole city knows it. Whenever one of them applies to someone in the scene, whether that's a citizen, a slave or the owner, show it being kept, every part of it, plainly enough that someone reading could check it against the words, and if a law names someone then it binds them. A law only gets broken when the player orders it or someone openly defies it, and then whatever the law says should happen to them follows on from that. ${ls.map((l) => `The ${l.name} says, word for word: ${l.text.replace(/\.?$/, ".")}`).join(" ")}`;
}

