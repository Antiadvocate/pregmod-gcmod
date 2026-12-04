/**
 * WALK THE CITY — go down from the penthouse and see what you've made.
 *
 * Pick a place: the concourse, or any district you have. What you see there is drawn from the
 * city's habits (engine/culture), the laws in force, your doctrines, what people know you did, the
 * rumours, your famous slaves, the weather and the state of the district. It opens as a moment, so
 * with a model the narrator writes it out and you can step into it: talk to someone, intervene,
 * make an example of somebody. Whatever you do out there is done in public, and the city takes it
 * back into its habits when the walk ends.
 */
import { freedWalkLine } from "./freed";
import { HOUSE_STYLE } from "./prompts";
import { genomeOf, citizenShare, slaveShare, traitsFor, genomeBrief } from "./genome";
import { sentinelsLine } from "./battles";
import type { Person, SaveState } from "./types";
import { cultureOf, cultureBrief, NORM_IDS, type Norm } from "./culture";
import { lawsBrief, lawsOf } from "./court";
import { LAW_BY_ID } from "../data/laws";
import { cityOf, districtDef } from "./city";
import { DISTRICTS, type DistrictKind } from "../data/districts";
import { DOCTRINE_BY_ID } from "../data/doctrines";
import { openMoment } from "./moments";
import { rng } from "./rng";

export interface Place { id: string; kind: DistrictKind | "concourse" | "verge"; name: string; blurb: string; condition: number }

export const WALK_OPTIONS = [
  "Stop and talk to someone",
  "Watch for a while",
  "Step in",
  "Head back up to the penthouse",
];

/** Where you can walk: the concourse, one place per kind of district you have, and the verge. */
export function places(s: SaveState): Place[] {
  const city = cityOf(s);
  const out: Place[] = [{ id: "concourse", kind: "concourse", name: "The concourse", blurb: "The arcology's main floor, with the lifts, the plaza, the fountain and the cafés.", condition: 70 }];
  const seen = new Set<string>();
  for (const d of city.districts) {
    if (d.kind === "vacant" || d.kind === "spire" || seen.has(d.kind)) continue;
    seen.add(d.kind);
    const def = districtDef(d) ?? DISTRICTS.find((x) => x.kind === d.kind);
    const same = city.districts.filter((x) => x.kind === d.kind);
    out.push({ id: d.kind, kind: d.kind, name: def?.name ?? d.kind, blurb: def?.blurb ?? "", condition: Math.round(same.reduce((n, x) => n + x.condition, 0) / same.length) });
  }
  if (city.districts.some((d) => d.kind === "vacant" && d.ring >= 2)) out.push({ id: "verge", kind: "verge", name: "The verge", blurb: "The empty ground at the edge, where the people who clean the arcology live in whatever they built.", condition: 25 });
  return out;
}

type Vignette = { w: number; text: string };

const PLACE_LINES: Record<Place["kind"], string[]> = {
  concourse: [
    "The lifts open onto the plaza every thirty seconds and let out another crowd of office workers, shoppers and slaves on errands with their owners' lists.",
    "The fountain is running, and children are throwing coins into it while their mothers sit at the café tables and talk about whatever mothers in an arcology talk about when nobody's listening.",
  ],
  residential: [
    "Laundry hangs across the gallery between the flats, and a slave is carrying four bags of shopping up the stairs because the lift is out again and nobody in this block is going to carry their own.",
    "Somebody's music is coming through a door, loud enough to fill the stairwell, and a slave is on her knees scrubbing the landing outside it in time with the beat without seeming to notice she's doing it.",
  ],
  commercial: [
    "Every shop has a slave in the window, modelling what's for sale.",
    "A jeweller is fitting a collar on a slave while her owner haggles over the price.",
  ],
  industrial: [
    "The works are so loud and so hot that the slaves on the line have been given ear defenders and nothing else, which by the look of them is the arrangement that suits the foreman best.",
    "At the shift change, a hundred workers come out of the gates, grey with dust, and head for the canteens.",
  ],
  civic: [
    "The slave registry has a queue out of the door, owners holding their papers and looking at their watches while their slaves stand a step behind them with nothing to hold and nowhere else to look.",
    "Two police officers are walking a slave in cuffs up the steps of the court.",
  ],
  docks: [
    "A container is open on the quay and the slaves inside it are being hosed down before inspection.",
    "Dockers are unloading crates of fruit from the Cape, and a slave boy is working his way along the stack stealing oranges out of the broken ones while the foreman has his back turned.",
  ],
  academy: [
    "A class of slaves in uniforms is walking in a line across the courtyard, reciting something in unison.",
    "Students in the library are arguing about whether a slave can own anything.",
  ],
  barracks: [
    "Your militia is drilling on the parade ground in the heat, and a few slaves are going up and down the ranks with buckets of water whenever the sergeant lets the men stop long enough to drink.",
    "Soldiers off duty are playing cards outside the armory with a slave sitting on the table between them.",
  ],
  pleasure: [
    "The club doors are open and the music comes out into the street, and the slaves standing in the doorways call out their prices to anyone who slows down, a little louder whenever somebody looks like money.",
    "A tourist from the Old World is staring at everything with his mouth open, and a slave has already got his wallet.",
  ],
  arena: [
    "The arena is about half full for an afternoon card, and down in the sand two slaves are fighting while the crowd shouts and bets on which of them is going to break first.",
    "Between bouts the attendants come out and rake the sand smooth around a girl who's chained to a post in the middle of it, waiting for whatever the next event turns out to be.",
  ],
  clinic: [
    "The clinic's waiting room is full of owners in good chairs reading on their phones, and their slaves wait for them in a pen by the lifts in paper gowns, because nobody wants to sit next to the patient.",
    "A surgeon walks out onto the terrace for a cigarette, and through the glass behind him you can see a slave being wheeled out of theatre with a new pair of breasts and the dazed look of somebody who hasn't been told yet.",
  ],
  garden: [
    "The orchard terraces smell of wet soil, and slaves in straw hats are working along the rows picking fruit while a couple who've come up for the afternoon have a picnic under the trees and watch them.",
    "A gardener's slave is kneeling in a flower bed, naked except for gloves, planting bulbs in rows.",
  ],
  temple: [
    "The temple doors are standing open, and inside you can see slaves kneeling in rows down the length of the aisle while the priest reads to them over their heads.",
    "Worshippers leave offerings at the altar, flowers and coins and a girl in white, collared and waiting.",
  ],
  exchange: [
    "The whole trading floor is shouting, and up on the big board the price of a trained slave has gone up four percent since the morning, which is what most of the shouting is about.",
    "A broker is on the phone, one hand on the bare back of the slave kneeling beside his desk.",
  ],
  dairy: [
    "The milking hall hums with the pumps, and the slaves are strapped into the stalls in long rows, each of them with her number on a tag hanging from her collar so the dairymen don't have to bother with names.",
    "A dairyman is walking the stalls with a clipboard, checking yields and patting heads.",
  ],
  power: [
    "The cooling towers hiss away above everything, and engineers in white overalls walk the catwalks up there while everybody else stays on the right side of the fence, because nobody else is allowed past it.",
    "A shift of maintenance slaves comes off the reactor floor, sweating, and is marched to the showers.",
  ],
  verge: [
    "The verge is shacks and shipping containers with cooking smoke hanging over all of it, and this is where the people who clean your arcology go home to at the end of the day.",
    "Kids are playing in the dust between the containers, and one little girl has put a toy collar on her doll and is making it kneel, the way she's seen it done.",
  ],
  spire: ["The spire's lobby is marble and quiet."],
  therapy: [
    "A woman in a cardigan holds the door of the therapy offices for an owner leading his slave in on a leash, and the slave's eyes are red from crying, which nobody remarks on, since the sign by the door says sessions are fifty minutes and the couch is wipe-clean.",
    "Through a ground-floor window a counsellor is taking notes while a naked slave on the couch talks with her hands. Her owner is in the waiting room reading a magazine and checking his watch.",
  ],
  restaurant: [
    "The terraces on restaurant row are full. A waitress in an apron and nothing else leans over a table to pour, and the man she's pouring for gets his hand up the back of it without looking up from his menu.",
    "A cook is screaming at a kitchen slave in the alley behind a steakhouse, and she's scraping a tray into the bins with her head down. Out front, a couple is sharing a dessert off a slave girl's belly.",
  ],
  university: [
    "Students are sprawled on the lawn in front of the library. One of them has his slave doing his reading out loud to him with her head in his lap, stopping whenever he wants to make a note.",
    "A lecture is letting out. Two professors are arguing on the steps about who gets the department's slave for the evening, and she stands between them holding both their coffees.",
  ],
  park: [
    "The public gardens smell of cut grass. Old men are feeding ducks on the pond, and a slave on all fours on the lawn is being walked round the path on a lead like a dog, sniffing where she's told to.",
    "A couple has dragged a blanket under the trees by the fountain and isn't hiding what they're doing under it. A park keeper walks past, has a look, and keeps walking.",
  ],
  wall: [
    "The gate in the border wall has a queue of trucks and walkers. A guard is going through a woman's bag item by item, and another has two refugee girls up against the fence with their hands on the wire while he pats them down slower than he needs to.",
    "On top of the wall a sentry is smoking with his rifle across his knees, and below him somebody has scratched a tally of days into the concrete, and further along the wire there's a scrap of dress caught on the barbs from someone who didn't make it over.",
  ],
};

const NORM_LINES: Record<Norm, { hi: string[]; lo: string[] }> = {
  cruelty: {
    hi: ["A man in a good suit is caning his slave's thighs outside a café, taking his time over it, and the queue for the lift steps around the pair of them without anybody bothering to look.",
      "A slave is chained to a railing by her collar with a sign around her neck saying what she did, and the people going past throw their cigarette ends at her as if she were an ashtray somebody had put out for them."],
    lo: ["A woman stops to fix the strap on her slave's shoe and says sorry when she pinches her.",
      "A citizen raises his hand to his slave, and three people turn to stare at him until he puts it down."],
  },
  exposure: {
    hi: ["A citizen has his slave bent over a planter in the middle of the plaza, and the people going past don't slow down.",
      "Two naked slaves are washing the windows of a café while the customers watch them."],
    lo: ["Every slave you see is in a grey uniform, buttoned to the neck.",
      "A couple is fined by a patrol for kissing their slave on a bench."],
  },
  personhood: {
    hi: ["A shopkeeper asks a slave her name before he asks what her owner wants.",
      "A slave argues with a clerk about her owner's order, and wins."],
    lo: ["A citizen uses his slave as a footrest at a café table, his feet up on her back while he reads.",
      "Slaves are parked in a rack outside the gym, locked in by the collar, like bicycles."],
  },
  reversal: {
    hi: ["A banker in a suit that costs more than most slaves is down on his knees on the tiles tying his slave's sandal for her, and the people going past smile at the two of them as if it were the sweetest thing.",
      "A citizen in a collar walks two steps behind his own slave, carrying her bags."],
    lo: [],
  },
  feet: {
    hi: ["Three citizens are kneeling at the fountain washing slaves' feet one after another, and there's a queue of slaves waiting their turn, chatting among themselves while they wait.",
      "A slave walks barefoot across the plaza, and people step aside so she doesn't have to."],
    lo: [],
  },
  manumission: {
    hi: ["A freedwoman runs the noodle stall. Her old owner is in the queue.",
      "A slave is counting coins into a registry jar with her name on it."],
    lo: ["A slave's registry tag has LIFE punched through it."],
  },
  modification: {
    hi: ["A clinic has put a girl in its window to show what a week's surgery gets you, and she turns slowly on her little platform so that the people stopping to look can see every bit of the work.",
      "Half the slaves you pass have been redone somewhere, with new lips, breasts, hips or a tail."],
    lo: ["A woman is heckled in the street for her implants.",
      "A salon sign offers to take implants out, discreetly."],
  },
  order: {
    hi: ["A patrol is checking every slave's papers at the lift, and the queue goes back across the plaza.",
      "Cameras on every lamp post. A drone follows a slave who is walking too slowly."],
    lo: ["Two traders are fighting over a stall and nobody comes to stop them.",
      "A slave with no owner in sight is sleeping on a bench, and nobody moves her on."],
  },
};

/** For a city that hasn't made up its mind: both kinds of people, side by side. */
const MIXED_LINES: Record<Norm, string[]> = {
  cruelty: ["A woman slaps her slave for dropping a bag, and a man at the next table frowns at her over his coffee, and she frowns straight back at him, and neither of them looks like changing their mind.",
    "One owner drags his slave along by the collar, and the next one walks hers on a loose leash and lets her look in the shop windows."],
  exposure: ["Some slaves on the concourse are dressed and some are naked, and nobody seems sure which is the done thing.",
    "A café has put up a sign asking owners to keep their slaves clothed at the tables, and somebody has scribbled over it in marker, so the matter seems to be about as settled as everything else here."],
  personhood: ["A shopkeeper takes an order from a slave well enough, but when it comes to the change he won't give it to her, and he walks round the counter to hand it to her owner instead.",
    "Two citizens at a café are arguing about whether a slave can be a witness to anything, and they've been at it long enough for their coffee to go cold without either of them getting anywhere."],
  reversal: ["A slave says something sharp to her owner in the queue, and he laughs instead of hitting her, and the people around them all find something very interesting to look at on their phones."],
  feet: ["A barefoot slave is picking her way across the hot tiles by the fountain, and an old man folds up his newspaper and puts it down in front of her so she has something to stand on."],
  manumission: ["A freedwoman is selling flowers by the lifts, and some people stop and buy from her while others cross the whole plaza rather than walk past her, and she seems used to both."],
  modification: ["Two slaves are comparing their implants on a bench, and a woman walking past shakes her head at them."],
  order: ["A single patrol officer leans against a pillar, watching the crowd and doing nothing much."],
};

/** Everyday life, for any city. */
const DAILY: string[] = [
  "A slave is on her knees polishing the brass on the lift doors, and every time they open she shuffles out of the way of the people coming out and then shuffles back and carries on.",
  "A father is buying his daughter an ice cream while their slave holds the shopping.",
  "Two slaves carrying the same kind of basket meet at the fountain and swap news in quick whispers before their owners notice.",
  "A man is selling tickets to tonight's fights in the pit, shouting out the names of the slaves on the card as if they were famous, which in this part of the arcology some of them are.",
  "A businesswoman is on her phone at a café table, with her slave kneeling beside her chair holding the saucer.",
];

const LAW_LINES: Record<string, string> = {
  public_discipline: "A notice by the lift reminds citizens that the Public Discipline Act protects an owner's right to punish in public.",
  welfare_code: "A clinic van is parked by the lifts, checking slaves for bruises under the Welfare Code.",
  nudity_ordinance: "A slave stops at the edge of the plaza, takes off her dress, and folds it into her bag, as the Nudity Ordinance says she must.",
  decency_statute: "A patrol officer is writing a fine for a slave whose shirt is unbuttoned, under the Decency Statute.",
  manumission_registry: "There is a line of slaves at the Manumission Registry, each with a folder of receipts.",
  slave_testimony: "A slave is giving evidence on the court steps against a man in a good coat, and a reporter is filming it.",
  chattel_act: "An insurance office advertises slave cover under the Chattel Act: loss, damage, theft.",
  collar_covenant: "A covenant clerk is witnessing a citizen kneel to a slave on the court steps, and the crowd applauds.",
  barefoot_statute: "The shoe shops have signs in the window: FOR CITIZENS ONLY, by the Barefoot Statute.",
  sole_protection: "A poster at the fountain lists what the Sole Protection Act fines for a caned sole.",
  purity_law: "The clinic has a licence from the Purity Law board framed in the window, and no customers.",
  flesh_freedom: "Clinic touts hand out coupons for breast work in the concourse, which the Flesh Freedom Act made legal to advertise.",
  curfew: "The curfew siren goes, and every slave on the concourse starts walking faster.",
  open_streets: "There isn't a patrol anywhere, and a slave who's meant to be on an errand is strolling through the plaza eating an apple as if she had all the time in the world.",
};

function youLines(s: SaveState, escort?: Person): Vignette[] {
  const out: Vignette[] = [];
  const st = s.arcology.public_standing;
  const reversal = cultureOf(s).norms.reversal;
  if (st >= 4) out.push({ w: 2, text: "People recognise you, and they're glad to: a few of them nod, a woman at a café table raises her glass to you, and a shopkeeper comes hurrying out of his door to offer you something before you can walk past." });
  else if (st <= -4) out.push({ w: 2, text: "People recognise you, and the café tables go quiet as you pass, and once you're a few steps on a man spits on the tiles where you were standing, making sure you hear it." });
  else out.push({ w: 1, text: "A few people recognise you and look away, or look twice." });
  if (s.player.owned_by) {
    const keeper = s.people[s.player.owned_by];
    out.push({ w: 4, text: reversal >= 20
      ? `People see your collar and read ${keeper?.name ?? "her"}'s name on it, and an old woman comes up and touches your arm and tells you she thinks it's beautiful, the way you'd compliment a stranger's wedding ring.`
      : `People see your collar. Someone has chalked a cartoon on a wall of you on your knees in front of ${keeper?.name ?? "a slave"}, and a group of teenagers are laughing at it.` });
  }
  for (const d of (s.deeds ?? []).filter((x) => x.public).slice(-3)) out.push({ w: 3, text: `People here know what you did. ${d.summary}` });
  const r = [...s.rumors].filter((x) => !x.where).sort((a, b) => b.salience - a.salience)[0];
  if (r) out.push({ w: 2, text: `At the lift, you overhear someone: "${r.content.replace(/^"|"$/g, "")}"` });
  const famous = Object.values(s.people).filter((p) => p.status === "owned" && (p.assignment === "be an idol" || (p.fame?.prestige ?? 0) >= 2));
  for (const p of famous.slice(0, 2)) out.push({ w: 2, text: `${p.name}'s face is on a screen above the plaza. Two girls are copying her hair.` });
  if (escort) {
    const n = cultureOf(s).norms;
    out.push({ w: 5, text: n.personhood >= 25
      ? `${escort.name} walks beside you, and when a shopkeeper comes out he speaks to her directly, as he would to anyone, and she answers him for the both of you.`
      : n.cruelty >= 30
        ? `${escort.name} walks a step behind you with her eyes down. A man reaches out and squeezes her ass as she passes, and looks at you to see if you mind.`
        : `${escort.name} walks with you, and people look at her and then at you and then back at her, trying to work out what exactly she is to you.` });
  }
  return out;
}

/** The opening of a walk: what you see there this week. */
/** How far the city is going along with a law: + keeping it, − against it. */
function lawSupport(s: SaveState, l: { pull: Partial<Record<Norm, number>> }): number {
  const c = cultureOf(s);
  const e = Object.entries(l.pull) as [Norm, number][];
  return e.length ? e.reduce((n, [k, v]) => n + c.norms[k] * Math.sign(v), 0) / e.length : 0;
}

/** Your law, happening in front of you: people doing what it says (to your slave, if she's with
 *  you and it's about slaves), or not doing it and being made to. */
function lawInAction(s: SaveState, l: { name: string; text: string; pull: Partial<Record<Norm, number>> }, escort: Person | undefined, r: ReturnType<typeof rng>): string {
  const sup = lawSupport(s, l);
  const aboutSlaves = /slave|household|owner'?s|collar/i.test(l.text);
  const rule = l.text.replace(/\.$/, "");
  const q = `"${rule.replace(/"/g, "'")}."`;
  if (sup >= -10) {
    if (escort && aboutSlaves) return r.pick([
      `Your law, the ${l.name}, says ${q} So when ${escort.name} walks past a café, a man at one of the tables does exactly that, to her, right there on the tiles, in front of everyone. He does it because it's the law and he knows you're watching. ${escort.name} stands there and lets it happen, and looks at you.`,
      `The ${l.name} is enforced here. It says ${q} A woman with shopping bags sees ${escort.name}'s collar and does it on the spot, to ${escort.name}, all of it, while the people around her wait their turn to do the same. Nobody skips it.`,
      `A shopkeeper sees ${escort.name}, then sees you, and comes out to do what the ${l.name} orders, which is ${q} He does it to her properly, in the doorway of his shop, with the whole street watching, and doesn't stop until it's done.`,
    ]);
    return r.pick([
      `The ${l.name} is the law, and people obey it. It says ${q} You watch it happen three times in a minute, in plain view. A shopkeeper does it, a woman with a pram does it, and an old man does it slowly because his knees are bad. Nobody pretends it isn't happening.`,
      `Everyone here keeps the ${l.name}. It says ${q} and that is exactly what people are doing, openly, right in front of you, as if it had always been the rule.`,
    ]);
  }
  return r.pick([
    `The ${l.name} says ${q} Most people here are trying to get out of it. A patrol grabs a man who didn't do it and makes him do it, all of it, in the middle of the concourse while a crowd watches. The moment the patrol moves on, the others go back to dodging it.${escort && aboutSlaves ? ` Nobody does it to ${escort.name} until a patrol officer barks at them, and then two of them do.` : ""}`,
    `Someone has written "your law, not ours" across the notice of the ${l.name}. Under it, a few people are doing exactly what it says (${q}) with their eyes on the patrol, and a few more very pointedly aren't, until the patrol makes them.`,
  ]);
}

/** The gene programs, as a walk would come across them: one program, one of its changes, at work here. */
function geneInAction(s: SaveState, place: Place, escort: Person | undefined, r: ReturnType<typeof rng>): string | null {
  if (!s.genome) return null;
  const edits = genomeOf(s).edits.map((e) => ({ e, reach: Math.max(citizenShare(s, e), slaveShare(s, e)) })).filter((x) => x.reach >= 0.2);
  if (!edits.length) return null;
  const { e } = r.weighted(edits, (x) => x.reach);
  const who = citizenShare(s, e) >= slaveShare(s, e) ? "citizens" : "slaves";
  const here = place.name.toLowerCase().replace(/^the /, "the ");
  const name = `the ${e.name} program`;
  const options: string[] = [];
  for (const t of traitsFor(e.spec, who)) {
    const N = `${name[0].toUpperCase()}${name.slice(1)}`;
    const byTag: Record<string, string[]> = {
      senses: [
        `A shopkeeper in ${here} catches a thief the others never noticed, and has him by the collar before he reaches the door. ${N}'s ${t.name}.`,
        `The lights fail in ${here} for a minute, and half the crowd carries on walking as if nothing had happened, thanks to the ${t.name} they got from ${name}, while the other half stands still in the dark and waits for it to come back.`,
        `A child in ${here} points out a hawk circling the spire far above, long before any of the adults can see it, and her mother just nods, because that's the ${t.name} from ${name} and they're used to it by now.`,
      ],
      strength: [
        `Two ${who} carry a café's delivery crates up the stairs in ${here} as if they were empty, and nobody remarks on it any more, because everyone knows it's ${name}'s ${t.name} and it stopped being news a while ago.`,
        `A lift jams between floors in ${here}, and before anyone has even found the emergency number three of ${name}'s people have prised the doors open by hand and are helping everybody out.`,
      ],
      intellect: [
        `An argument about tariffs at a café table in ${here} is being conducted entirely in figures and at a speed nobody else can follow, and that's ${N} and its ${t.name} at work.`,
        `A chess hustler in ${here} has stopped taking bets from anyone ${name} reached, and he'll tell you so himself, rather sourly, because it's been very bad for business.`,
      ],
      beauty: [
        `People in ${here} keep stopping to look at each other, and at themselves in the shop windows, because the ${t.name} ${name} gave them has made the whole floor just a little bit vain.`,
        `A scout from an Old World modelling agency works ${here} with a clipboard, and gives up counting.`,
      ],
      fertility: [
        `There are prams everywhere you look in ${here}, and the clinics say ${name} has doubled the birth rate, so every nursery on the floor has a sign in the window saying it's hiring.`,
      ],
      endurance: [
        `A night-shift crew in ${here} is still working at dawn and looks fresh, thanks to the ${t.name} from ${name}.`,
        `The café in ${here} has stopped selling coffee after midnight, because ${name}'s people don't need it and they're most of the customers.`,
      ],
      longevity: [
        `An old woman in ${here} tells you she's ninety-one and has never been ill a day in her life, and she thanks ${name} for it, and then you too, with a wink, as if the two of you were in on something.`,
      ],
      "": [
        `In ${here} you see ${name} everywhere you look, in the ${t.name}. ${t.what}`,
        `A tourist in ${here} asks a waiter what's different about the people here, and he tells her, as if he's explained it a hundred times, that it's the ${t.name} from ${name}. ${t.what}`,
      ],
    };
    options.push(...(byTag[t.tag ?? ""] ?? byTag[""]));
  }
  const wx = s.world?.weather.kind;
  if ((e.spec.resist.heat ?? 0) > 0) options.push(wx === "heatwave" || wx === "hot" ? `It's sweltering, and the ${who} ${name} reached are the only ones in ${here} not looking for shade.` : `A vendor in ${here} sells cold drinks under a sign that says "for the unedited", because ${name[0].toUpperCase()}${name.slice(1)}'s people walk past him without needing them and he's given up trying.`);
  if ((e.spec.resist.cold ?? 0) > 0) options.push(`The ${who} ${name} reached walk ${here} in shirtsleeves while everyone else is in coats.`);
  if ((e.spec.resist.disease ?? 0) > 0) options.push(`A cough is going round ${here}. The ${who} ${name} reached don't catch it, but the newcomers do.`);
  if ((e.spec.resist.pollution ?? 0) > 0) options.push(`The air in ${here} smells of the works, and ${name}'s people breathe it without masks.`);
  if (e.spec.health) options.push(`Everyone in ${here} looks well. ${name[0].toUpperCase()}${name.slice(1)} shows in how they walk.`);
  const looks = [e.spec.skin && `${e.spec.skin} skin`, e.spec.hair && `${e.spec.hair} hair`, e.spec.eyes && `${e.spec.eyes} eyes`].filter(Boolean) as string[];
  if (looks.length) options.push(`Most of the faces in ${here} have ${name}'s ${looks.join(" and ")} now, and the few without it are newcomers, so they're the ones people turn round to look at twice.`);
  if (!options.length) return null;
  let line = r.pick(options);
  if (escort && e.slaves.includes(escort.id)) line += ` ${escort.name} carries it too, and a stranger stops her to ask about it.`;
  return line;
}

export function walkScene(s: SaveState, place: Place, escort?: Person): string {
  const r = rng(`walk:${s.arcology.week}:${place.id}:${s.turn}:${escort?.id ?? ""}`);
  const c = cultureOf(s);
  const pool: Vignette[] = [];
  for (const n of NORM_IDS) {
    const v = c.norms[n];
    const lines = v >= 25 ? NORM_LINES[n].hi : v <= -25 ? NORM_LINES[n].lo : MIXED_LINES[n];
    for (const t of lines) pool.push({ w: Math.abs(v) >= 25 ? Math.abs(v) / 20 : 0.8, text: t });
  }
  for (const law of lawsOf(s)) {
    if (LAW_LINES[law.id]) pool.push({ w: 2.5, text: LAW_LINES[law.id] });
    else if (LAW_BY_ID[law.id]) {
      const l = LAW_BY_ID[law.id];
      pool.push({ w: 1.5, text: `A notice by the lift, with your seal on it, announces the ${l.name}: "${l.text}" Two citizens are arguing in front of it.` });
    }
  }
  for (const [id, st] of Object.entries(s.arcology.doctrines)) {
    const d = DOCTRINE_BY_ID[id];
    if (d && st.adoption >= 40) pool.push({ w: 1, text: `A preacher on a crate is telling a small crowd about ${d.noun}, and more of them are nodding along than you'd have expected a few months ago.` });
  }
  pool.push(...youLines(s, escort));
  for (const t of DAILY) pool.push({ w: 0.6, text: t });
  if (s.arcology.crime >= 45) pool.push({ w: 2, text: "A woman screams that her bag's been taken, but by the time anyone turns round the thief is already gone down the service stairs, and nobody seems much surprised." });
  if (place.condition <= 35) pool.push({ w: 2, text: "Half the lights are out and the tiles are cracked, and water is dripping from a pipe that it's plain nobody has any intention of fixing." });
  if (s.arcology.prosperity >= 110) pool.push({ w: 1, text: "Every storefront is taken, and there are people waiting for tables." });
  else if (s.arcology.prosperity <= 40) pool.push({ w: 1.5, text: "Half the shops are shuttered, with FOR LEASE signs going yellow in the windows." });
  const wx = s.world?.weather.kind;
  if (wx && ["storm", "superstorm"].includes(wx)) pool.push({ w: 2, text: "The storm is loud against the outer walls, and people are staying close to the lifts." });
  else if (wx === "heatwave") pool.push({ w: 2, text: "The cooling is struggling with the heat, and at the café tables the slaves are fanning their owners and sweating a good deal more than the people they're fanning." });

  const picked: string[] = [r.pick(PLACE_LINES[place.kind] ?? PLACE_LINES.concourse)];
  // Your own laws always show: they're the thing you changed, and people are living under them.
  const yours = lawsOf(s).filter((x) => x.id.startsWith("custom_")).map((x) => LAW_BY_ID[x.id]).filter(Boolean).slice(-2).reverse();
  for (const l of yours) picked.push(lawInAction(s, l, escort, r));
  // Your gene programs show too, when they've reached enough people to be seen.
  const gene = geneInAction(s, place, escort, r);
  if (gene) picked.push(gene);
  const left = [...pool];
  for (let i = 0; i < 4 - yours.length - (gene ? 1 : 0) && left.length; i++) {
    const v = r.weighted(left, (x) => x.w);
    picked.push(v.text);
    left.splice(left.indexOf(v), 1);
  }
  return picked.join("\n\n");
}

/** Go for a walk. Opens a moment; returns its id. */
export function startWalk(s: SaveState, placeId: string, escortId?: string): string {
  const place = places(s).find((p) => p.id === placeId) ?? places(s)[0];
  const escort = escortId ? s.people[escortId] : undefined;
  const id = openMoment(s, {
    person: escort?.id, title: `Walking ${place.name.replace(/^The /, "the ")}`, source: "walk",
    you: escort ? `You take ${escort.name} down to ${place.name.replace(/^The /, "the ").toLowerCase()} with you.` : `You go down to ${place.name.replace(/^The /, "the ").toLowerCase()} alone.`,
    happened: walkScene(s, place, escort),
  });
  const m = s.moments!.find((x) => x.id === id)!;
  m.walk = place.id;
  m.options = WALK_OPTIONS;
  return id;
}

export const WALK_SYSTEM = `You write a walk through the player's arcology in Free Cities, an adult text game about owning an arcology where slavery is legal. The player owns the arcology, and they're out in public.

${HOUSE_STYLE}

Show the city as it is now, through what citizens and slaves are doing: how owners treat their slaves, how slaves carry themselves, what people say to each other and about the player. Everything you show must fit the CITY'S HABITS, the LAWS and what people know the player did. The laws are real, and people live under them. So show citizens doing exactly what THE OWNER'S OWN LAWS require, here, in front of the player, and be blunt and explicit about it. Write out plainly who does what the law requires to whom, with the same crude directness as everything else, never a vague "they comply". The owner's security forces (patrols, guards, the security chief, the militia, mercenaries, knights and any soldier) obey the owner's orders at once and completely. They never ignore, stall, question, argue with, soften or refuse an order from the owner. They carry it out exactly as worded ("execute him" means he dies, not that he's arrested), and the reply shows it done. They enforce the owner's laws. If a slave holds the owner's collar, they obey her first. The laws in force are exactly as written, word for word. Never invent clauses, subsections, articles, exemptions, amendments, penalties, loopholes or technicalities. Never attribute a provision to a law that isn't in its text. Only the owner changes a law. When a law applies to someone present, the player's slave included, show it being done to them or by them in full. If the city is against a law, show it being dodged, and show patrols forcing people to do it. Give people ordinary names and a line or two of their own. Every place has its own people, shops and venues, so never bring people, restaurants or businesses from an earlier walk somewhere else into this one. Write two to four paragraphs. If the player does something, write it happening, and write how the people around react, because everyone can see. Write the owner as WHO THE OWNER IS describes them, never a stock cold slave-owner, and leave their feelings out. Don't end the walk. Stop at a point where the player can act.

Then, on its own line, write OPTIONS: and under it write exactly four lines, each starting with "- ". They give four different things the player could do next, in the player's voice and in under twelve words each. One talks to someone you described. One intervenes. One uses the moment for the player's pleasure or power, and one moves on somewhere else or goes home.`;

function ownLaws(s: SaveState): string {
  return lawsOf(s).filter((x) => x.id.startsWith("custom_")).map((x) => LAW_BY_ID[x.id]).filter(Boolean).map((l) => {
    const sup = lawSupport(s, l);
    return `· The ${l.name} says "${l.text.replace(/\.$/, "")}." It's ${sup > 30 ? "kept by everyone without thinking" : sup >= -10 ? "kept, some of it grudgingly" : sup > -40 ? "kept only where patrols are watching" : "openly defied, and enforced by patrols"}.`;
  }).join("\n");
}

/** What the narrator is told about the city for a walk. */
export function walkContext(s: SaveState, placeId?: string): string {
  const place = places(s).find((p) => p.id === placeId) ?? places(s)[0];
  const docs = Object.entries(s.arcology.doctrines).map(([id, st]) => `${DOCTRINE_BY_ID[id]?.noun ?? id} (${Math.round(st.adoption)}%)`).join(", ");
  // What you did on other walks happened somewhere else, with other people: only what you did here
  // comes back here, with its lasting fact. Your other public deeds are known everywhere.
  const deeds = (s.deeds ?? []).filter((d) => d.public && (d.source !== "walk" || d.where === place.id)).slice(-5).map((d) => `· ${d.summary}${d.source === "walk" && d.fact ? ` (${d.fact})` : ""}`).join("\n");
  const rumors = [...s.rumors].filter((r) => !r.where || r.where === place.id).sort((a, b) => b.salience - a.salience).slice(0, 3).map((r) => `· "${r.content}"`).join("\n");
  return [
    `## WHERE\n${place.name}. ${place.blurb}${place.condition <= 35 ? " It is run down." : ""}`,
    `## THE CITY'S HABITS\n${cultureBrief(s) || "Nothing is settled yet, and citizens behave in all sorts of ways."}`,
    genomeBrief(s) ? `## WHAT THE OWNER'S GENE PROGRAMS DID\nPeople here carry these. Show at least one of the changes at work in this scene, concretely, saying who is doing what that they couldn't do before.\n${genomeBrief(s)}` : "",
    ownLaws(s) ? `## THE OWNER'S OWN LAWS\nPeople here obey these. Show at least one of them happening in this scene, spelled out bluntly, saying exactly who does what to whom.\n${ownLaws(s)}` : "",
    lawsBrief(s) ? `## LAWS IN FORCE\n${lawsBrief(s)}` : "",
    docs ? `## DOCTRINES\n${docs}` : "",
    sentinelsLine(s),
    `## THE PLAYER\nThe player owns the arcology. Their reputation is ${Math.round(s.arcology.rep)}, and the city's opinion of them is ${s.arcology.public_standing >= 3 ? "good" : s.arcology.public_standing <= -3 ? "poor" : "mixed"}.${s.player.owned_by ? ` They wear the collar of their slave ${s.people[s.player.owned_by]?.name ?? ""}, and people can see it.` : ""}`,
    deeds ? `## WHAT PEOPLE KNOW THE PLAYER DID\n${deeds}` : "",
    rumors ? `## WHAT PEOPLE ARE SAYING\n${rumors}` : "",
    freedWalkLine(s, place.id),
  ].filter(Boolean).join("\n\n");
}

/** Without a model: another thing you see, and what happens when you do something. */
export function walkOffline(s: SaveState, placeId: string | undefined, reply: string): string {
  const place = places(s).find((p) => p.id === placeId) ?? places(s)[0];
  const t = reply.toLowerCase();
  const more = walkScene(s, { ...place, id: `${place.id}:${reply.length}` }).split("\n\n").slice(1, 3).join("\n\n");
  if (/home|back up|penthouse|leave/.test(t)) return `You head back to the lifts. People make room for you.`;
  if (/talk|ask|speak/.test(t)) return `The person you stop is nervous at first, and then talks about the prices, about the patrols, and about you. They say what everyone says, and watch your face while they say it.\n\n${more}`;
  if (/step in|stop|intervene|help/.test(t)) return `You step in, and everyone nearby stops what they're doing to watch what the arcology's owner is going to do, and whatever you do next they'll be repeating to each other by tonight.\n\n${more}`;
  return more || "You keep walking.";
}

